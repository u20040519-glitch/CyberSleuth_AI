// =============================================================================
// CYBERSLEUTH AI - Local audio forensics engine (WAV / PCM deep metrics)
// =============================================================================
// Real signal measurements on PCM WAV audio: duration, sample rate, RMS,
// peak, clipping, DC offset, zero-crossing rate, silence-gap map, per-window
// energy profile and abrupt-level-jump (splice candidate) detection.
// Non-WAV audio is identified by container magic and hashed, but not decoded.
// Splice/clone detection with a model is reported as unavailable - never faked.
// =============================================================================

import { sha256Hex } from './localImageForensics'

export interface AudioFinding {
  label: string
  detail: string
  method: 'measured' | 'heuristic'
  severity: 'info' | 'warning' | 'danger'
}

export interface AudioScanResult {
  status: 'completed'
  engine: 'local-audio'
  sha256?: string
  summary: string
  findings: AudioFinding[]
  limitations: string[]
  metadata: Record<string, string>
}

export interface SilenceSegment {
  start: number
  end: number
  duration: number
}

export interface WavInfo {
  sampleRate: number
  channels: number
  bitsPerSample: number
  dataBytes: number
  duration: number
  rmsDbfs: number
  peak: number
  clippingRatio: number
  silenceRatio: number
  dcOffset: number
  zeroCrossingRate: number
  silenceSegments: SilenceSegment[]
  longestSilence: number
  activeSegments: number
  energyWindows: number[]
  maxJumpDb: number
  jumpCount: number
  chunks: { id: string; size: number }[]
  infoTags: Record<string, string>
  trailingBytes: number
  bitrateKbps: number
  crestFactorDb: number
  stereoCorrelation: number | null
}

export function isWav(bytes: Uint8Array, filename = ''): boolean {
  if (bytes.length < 44) return false
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3])
  return magic === 'RIFF' && filename.toLowerCase().endsWith('.wav') ? true : magic === 'RIFF'
}

/** Parse a PCM WAV file and measure its signal. Throws for non-PCM payloads. */
export function analyzeWavBytes(bytes: Uint8Array): WavInfo {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const tag = (o: number) => String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3])
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('Not a RIFF/WAVE file.')
  let offset = 12
  let fmt: { audioFormat: number; channels: number; sampleRate: number; bitsPerSample: number } | null = null
  let dataOffset = -1
  let dataBytes = 0
  let dataChunkEnd = -1
  const chunks: { id: string; size: number }[] = []
  const infoTags: Record<string, string> = {}
  const tagNames: Record<string, string> = { INAM: 'title', IART: 'artist', ISFT: 'software', ICMT: 'comment', ICRD: 'created', ISBJ: 'subject', IENG: 'engineer', IGNR: 'genre', ITCH: 'technician' }
  while (offset + 8 <= bytes.length) {
    const id = tag(offset)
    const size = dv.getUint32(offset + 4, true)
    chunks.push({ id: id.trim(), size })
    if (id === 'fmt ') {
      fmt = {
        audioFormat: dv.getUint16(offset + 8, true),
        channels: dv.getUint16(offset + 10, true),
        sampleRate: dv.getUint32(offset + 12, true),
        bitsPerSample: dv.getUint16(offset + 22, true),
      }
    } else if (id === 'data') {
      dataOffset = offset + 8
      dataBytes = Math.min(size, bytes.length - dataOffset)
      dataChunkEnd = dataOffset + dataBytes
    } else if (id === 'LIST' && offset + 12 <= bytes.length && tag(offset + 8) === 'INFO') {
      let p = offset + 12
      const end = Math.min(offset + 8 + size, bytes.length)
      while (p + 8 <= end) {
        const subId = tag(p)
        const subSize = dv.getUint32(p + 4, true)
        const raw = bytes.subarray(p + 8, Math.min(p + 8 + subSize, end))
        let text = ''
        for (const byte of raw) if (byte >= 32 && byte < 127) text += String.fromCharCode(byte)
        if (text.trim()) infoTags[tagNames[subId] || subId] = text.trim().slice(0, 120)
        p += 8 + subSize + (subSize % 2)
      }
    }
    offset += 8 + size + (size % 2)
  }
  if (!fmt || dataOffset < 0) throw new Error('WAV is missing fmt or data chunks.')
  if (fmt.audioFormat !== 1) throw new Error('Only PCM WAV is analysed locally.')
  if (fmt.bitsPerSample !== 16 && fmt.bitsPerSample !== 8) throw new Error('Only 8/16-bit PCM WAV is analysed locally.')

  const bytesPerSample = fmt.bitsPerSample / 8
  const samples = dataBytes / bytesPerSample
  const frames = samples / fmt.channels
  const duration = Math.round((frames / fmt.sampleRate) * 1000) / 1000

  const readSample = (index: number): number => {
    const at = dataOffset + index * bytesPerSample
    if (fmt.bitsPerSample === 16) return dv.getInt16(at, true) / 32768
    return (bytes[at] - 128) / 128
  }

  let sumSq = 0
  let sum = 0
  let peak = 0
  let clipped = 0
  let silent = 0
  let crossings = 0
  let previous = 0
  let crossLR = 0
  let sumL2 = 0
  let sumR2 = 0
  const mono: number[] = []
  const monoCount = Math.floor(frames)
  for (let f = 0; f < monoCount; f++) {
    let value = 0
    for (let c = 0; c < fmt.channels; c++) value += readSample(f * fmt.channels + c)
    value /= fmt.channels
    mono.push(value)
    sumSq += value * value
    sum += value
    const a = Math.abs(value)
    if (a > peak) peak = a
    if (a >= 0.999) clipped++
    if (a < 0.003) silent++
    if ((value >= 0 && previous < 0) || (value < 0 && previous >= 0)) crossings++
    previous = value
    if (fmt.channels === 2) {
      const l = readSample(f * 2)
      const r = readSample(f * 2 + 1)
      crossLR += l * r
      sumL2 += l * l
      sumR2 += r * r
    }
  }
  const rms = Math.sqrt(sumSq / Math.max(1, monoCount))
  const stereoCorrelation =
    fmt.channels === 2 && sumL2 > 0 && sumR2 > 0
      ? Math.round((crossLR / Math.sqrt(sumL2 * sumR2)) * 1000) / 1000
      : null

  // Silence-gap map (runs of near-silence >= 100 ms).
  const minSilenceFrames = Math.round(fmt.sampleRate * 0.1)
  const silenceSegments: SilenceSegment[] = []
  let runStart = -1
  for (let f = 0; f <= monoCount; f++) {
    const isSilent = f < monoCount && Math.abs(mono[f]) < 0.003
    if (isSilent && runStart < 0) runStart = f
    if (!isSilent && runStart >= 0) {
      const len = f - runStart
      if (len >= minSilenceFrames) {
        silenceSegments.push({
          start: Math.round((runStart / fmt.sampleRate) * 1000) / 1000,
          end: Math.round((f / fmt.sampleRate) * 1000) / 1000,
          duration: Math.round((len / fmt.sampleRate) * 1000) / 1000,
        })
      }
      runStart = -1
    }
  }
  const longestSilence = silenceSegments.reduce((m, s) => Math.max(m, s.duration), 0)
  const activeSegments = silenceSegments.length > 0 ? silenceSegments.length + 1 : monoCount > 0 ? 1 : 0

  // Per-0.5 s window RMS profile and abrupt level jumps.
  const windowFrames = Math.max(1, Math.round(fmt.sampleRate * 0.5))
  const energyWindows: number[] = []
  for (let start = 0; start < monoCount; start += windowFrames) {
    let acc = 0
    const end = Math.min(monoCount, start + windowFrames)
    for (let f = start; f < end; f++) acc += mono[f] * mono[f]
    const wRms = Math.sqrt(acc / Math.max(1, end - start))
    energyWindows.push(wRms > 0 ? Math.round(20 * Math.log10(wRms) * 10) / 10 : -100)
  }
  let maxJumpDb = 0
  let jumpCount = 0
  for (let i = 1; i < energyWindows.length; i++) {
    const jump = Math.abs(energyWindows[i] - energyWindows[i - 1])
    if (jump > maxJumpDb) maxJumpDb = jump
    if (jump >= 20) jumpCount++
  }

  return {
    sampleRate: fmt.sampleRate,
    channels: fmt.channels,
    bitsPerSample: fmt.bitsPerSample,
    dataBytes,
    duration,
    rmsDbfs: rms > 0 ? Math.round(20 * Math.log10(rms) * 10) / 10 : -Infinity,
    peak: Math.round(peak * 1000) / 1000,
    clippingRatio: Math.round((clipped / Math.max(1, monoCount)) * 10000) / 100,
    silenceRatio: Math.round((silent / Math.max(1, monoCount)) * 10000) / 100,
    dcOffset: Math.round((sum / Math.max(1, monoCount)) * 10000) / 10000,
    zeroCrossingRate: Math.round((crossings / Math.max(1, monoCount)) * 10000) / 100,
    silenceSegments: silenceSegments.slice(0, 20),
    longestSilence,
    activeSegments,
    energyWindows: energyWindows.slice(0, 60),
    maxJumpDb: Math.round(maxJumpDb * 10) / 10,
    jumpCount,
    chunks,
    infoTags,
    trailingBytes: dataChunkEnd >= 0 ? Math.max(0, bytes.length - dataChunkEnd) : 0,
    bitrateKbps: Math.round((fmt.sampleRate * fmt.channels * fmt.bitsPerSample) / 1000),
    crestFactorDb: rms > 0 && peak > 0 ? Math.round(20 * Math.log10(peak / rms) * 10) / 10 : 0,
    stereoCorrelation,
  }
}

function sniffContainer(bytes: Uint8Array): { kind: string; detail: string } {
  const head = (o: number, n: number) => String.fromCharCode(...bytes.subarray(o, o + n))
  if (bytes.length >= 12 && head(0, 3) === 'ID3') return { kind: 'MP3', detail: 'ID3v2 tag header' }
  if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0) return { kind: 'MP3/AAC', detail: 'MPEG frame sync' }
  if (bytes.length >= 4 && head(0, 4) === 'fLaC') return { kind: 'FLAC', detail: 'fLaC marker' }
  if (bytes.length >= 4 && head(0, 4) === 'OggS') return { kind: 'OGG', detail: 'OggS page header' }
  if (bytes.length >= 12 && head(4, 4) === 'ftyp') return { kind: 'M4A/MP4', detail: 'ISO BMFF ftyp box' }
  if (bytes.length >= 4 && head(0, 4) === 'FORM') return { kind: 'AIFF', detail: 'FORM chunk' }
  return { kind: 'unknown', detail: 'no recognised audio container magic' }
}

export async function analyzeAudioBytes(bytes: Uint8Array, filename: string): Promise<AudioScanResult> {
  const sha256 = await sha256Hex(bytes)
  const baseMeta = { engine: 'local-audio', sha256, filename, size: String(bytes.length) }

  if (!isWav(bytes, filename)) {
    const container = sniffContainer(bytes)
    return {
      status: 'completed',
      engine: 'local-audio',
      sha256,
      summary: `Audio container identified: ${container.kind} (${container.detail}), ${(bytes.length / 1024).toFixed(1)} KiB - not decoded locally.`,
      findings: [
        {
          label: 'Container identification',
          detail: `${container.kind} (${container.detail}), ${(bytes.length / 1024).toFixed(1)} KiB.`,
          method: 'measured',
          severity: 'info',
        },
        {
          label: 'Signal analysis',
          detail: 'Not run: local decoding supports PCM WAV only. No level/silence numbers are shown rather than invented ones.',
          method: 'measured',
          severity: 'info',
        },
        {
          label: 'Splice / voice-clone detection',
          detail: 'Not run: needs a configured model or the backend service.',
          method: 'measured',
          severity: 'info',
        },
      ],
      limitations: [
        'Only the container was identified for this format; no waveform measurements were made.',
        'Container identification does not prove a file is authentic or unedited.',
      ],
      metadata: { ...baseMeta, container: container.kind, decoded: 'no' },
    }
  }

  const info = analyzeWavBytes(bytes)
  const findings: AudioFinding[] = [
    {
      label: 'Container & format',
      detail: `PCM WAV, ${info.channels} channel(s), ${info.sampleRate} Hz, ${info.bitsPerSample}-bit, ${info.duration}s (${info.activeSegments} active segment(s)).`,
      method: 'measured',
      severity: 'info',
    },
    {
      label: 'Level statistics',
      detail: `RMS ${info.rmsDbfs} dBFS, peak ${info.peak}, DC offset ${info.dcOffset}. ${info.clippingRatio > 0.1 ? `Clipping on ${info.clippingRatio}% of samples - audio may be over-driven.` : 'No significant clipping.'}`,
      method: 'measured',
      severity: info.clippingRatio > 0.1 ? 'warning' : 'info',
    },
    {
      label: 'Silence map',
      detail: `${info.silenceRatio}% near-silent samples, ${info.silenceSegments.length} silence gap(s) >= 100 ms, longest ${info.longestSilence}s${info.silenceSegments.length > 0 ? ` (first gaps: ${info.silenceSegments.slice(0, 4).map((s) => `${s.start}-${s.end}s`).join(', ')})` : ''}.`,
      method: 'measured',
      severity: info.silenceRatio > 60 ? 'warning' : 'info',
    },
    {
      label: 'Energy profile',
      detail: `${info.energyWindows.length} window(s) of 0.5 s: min ${Math.min(...info.energyWindows)} dB, max ${Math.max(...info.energyWindows)} dB. ${info.jumpCount} abrupt level jump(s) >= 20 dB (max ${info.maxJumpDb} dB) - splice candidates for review, not proof.`,
      method: 'heuristic',
      severity: info.jumpCount >= 2 ? 'warning' : 'info',
    },
    {
      label: 'Spectral proxy (zero-crossing rate)',
      detail: `${info.zeroCrossingRate}% zero crossings - a rough brightness/noisiness proxy; not a spectrogram.`,
      method: 'measured',
      severity: 'info',
    },
    {
      label: 'Container chunks & embedded tags',
      detail: `Chunks: ${info.chunks.map((c) => c.id).join(', ')}. ` +
        (Object.keys(info.infoTags).length > 0
          ? `INFO tags: ${Object.entries(info.infoTags).map(([k, v]) => `${k}="${v}"`).join(', ')}.`
          : 'No LIST/INFO text tags.') +
        (info.trailingBytes > 0 ? ` ${info.trailingBytes} trailing byte(s) after the data chunk - possible appended payload.` : ''),
      method: 'measured',
      severity: info.trailingBytes > 0 ? 'warning' : 'info',
    },
    {
      label: 'Dynamics & bitrate',
      detail: `Crest factor ${info.crestFactorDb} dB (peak/RMS), nominal bitrate ${info.bitrateKbps} kbps.`,
      method: 'measured',
      severity: 'info',
    },
    ...(info.stereoCorrelation !== null
      ? [{
          label: 'Stereo field',
          detail: `L/R correlation ${info.stereoCorrelation} (${info.stereoCorrelation > 0.95 ? 'near-mono - one channel may be duplicated' : info.stereoCorrelation < -0.2 ? 'wide or out-of-phase' : 'normal stereo spread'}).`,
          method: 'measured' as const,
          severity: (info.stereoCorrelation > 0.99 ? 'warning' : 'info') as 'warning' | 'info',
        }]
      : []),
    {
      label: 'Splice / voice-clone detection',
      detail: 'Not run: needs a configured model or the backend service. No output is shown rather than a fabricated one.',
      method: 'measured',
      severity: 'info',
    },
  ]
  return {
    status: 'completed',
    engine: 'local-audio',
    sha256,
    summary: `Audio analysis: ${info.duration}s, ${info.sampleRate} Hz, RMS ${info.rmsDbfs} dBFS, ${info.silenceSegments.length} silence gap(s), ${info.jumpCount} level jump(s).`,
    findings,
    limitations: [
      'Level, silence and jump measurements do not determine whether audio was edited.',
      'Splice and voice-clone detection require the backend models.',
    ],
    metadata: {
      ...baseMeta,
      duration_s: String(info.duration),
      sample_rate: String(info.sampleRate),
      channels: String(info.channels),
      bits: String(info.bitsPerSample),
      rms_dbfs: String(info.rmsDbfs),
      peak: String(info.peak),
      silence_ratio: String(info.silenceRatio),
      silence_gaps: String(info.silenceSegments.length),
      longest_silence: String(info.longestSilence),
      level_jumps: String(info.jumpCount),
      zcr: String(info.zeroCrossingRate),
      dc_offset: String(info.dcOffset),
      chunks: info.chunks.map((c) => c.id).join(','),
      info_tags: Object.entries(info.infoTags).map(([k, v]) => `${k}=${v}`).join('; ') || 'none',
      trailing_bytes: String(info.trailingBytes),
      bitrate_kbps: String(info.bitrateKbps),
      crest_db: String(info.crestFactorDb),
      stereo_correlation: info.stereoCorrelation === null ? 'n/a' : String(info.stereoCorrelation),
      decoded: 'yes',
    },
  }
}

export async function analyzeAudioLocally(file: File): Promise<AudioScanResult> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  return analyzeAudioBytes(bytes, file.name)
}
