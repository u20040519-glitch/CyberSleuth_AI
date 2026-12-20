// =============================================================================
// CYBERSLEUTH AI - Local audio forensics engine (WAV / PCM)
// =============================================================================
// Real signal measurements on uncompressed WAV audio: duration, sample rate,
// RMS level, peak, clipping and silence ratio. Splice/clone detection needs a
// model and is reported as unavailable instead of being faked.
// =============================================================================

export interface AudioFinding {
  label: string
  detail: string
  method: 'measured' | 'heuristic'
  severity: 'info' | 'warning' | 'danger'
}

export interface AudioScanResult {
  status: 'completed'
  engine: 'local-audio'
  summary: string
  findings: AudioFinding[]
  limitations: string[]
  metadata: Record<string, string>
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
  while (offset + 8 <= bytes.length) {
    const id = tag(offset)
    const size = dv.getUint32(offset + 4, true)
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
    }
    offset += 8 + size + (size % 2)
  }
  if (!fmt || dataOffset < 0) throw new Error('WAV is missing fmt or data chunks.')
  if (fmt.audioFormat !== 1 || fmt.bitsPerSample !== 16) throw new Error('Only 16-bit PCM WAV is analysed locally.')

  const samples = dataBytes / 2
  let sumSq = 0
  let peak = 0
  let clipped = 0
  let silent = 0
  for (let i = 0; i < samples; i++) {
    const v = dv.getInt16(dataOffset + i * 2, true) / 32768
    sumSq += v * v
    const a = Math.abs(v)
    if (a > peak) peak = a
    if (a >= 0.999) clipped++
    if (a < 0.001) silent++
  }
  const rms = Math.sqrt(sumSq / Math.max(1, samples))
  return {
    sampleRate: fmt.sampleRate,
    channels: fmt.channels,
    bitsPerSample: fmt.bitsPerSample,
    dataBytes,
    duration: Math.round((samples / fmt.channels / fmt.sampleRate) * 1000) / 1000,
    rmsDbfs: rms > 0 ? Math.round(20 * Math.log10(rms) * 10) / 10 : -Infinity,
    peak: Math.round(peak * 1000) / 1000,
    clippingRatio: Math.round((clipped / Math.max(1, samples)) * 10000) / 100,
    silenceRatio: Math.round((silent / Math.max(1, samples)) * 10000) / 100,
  }
}

export function analyzeAudioBytes(bytes: Uint8Array, filename: string): AudioScanResult {
  const info = analyzeWavBytes(bytes)
  const findings: AudioFinding[] = [
    {
      label: 'Container',
      detail: `PCM WAV, ${info.channels} channel(s), ${info.sampleRate} Hz, ${info.bitsPerSample}-bit, ${info.duration}s.`,
      method: 'measured',
      severity: 'info',
    },
    {
      label: 'Level',
      detail: `RMS ${info.rmsDbfs} dBFS, peak ${info.peak}. ${info.clippingRatio > 0.1 ? 'Clipping present - audio may be over-driven.' : 'No significant clipping.'}`,
      method: 'measured',
      severity: info.clippingRatio > 0.1 ? 'warning' : 'info',
    },
    {
      label: 'Silence ratio',
      detail: `${info.silenceRatio}% near-silent samples. High silence with abrupt edges could indicate concatenation - requires review, not proof.`,
      method: 'measured',
      severity: 'info',
    },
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
    summary: `Audio analysis: ${info.duration}s, ${info.sampleRate} Hz, RMS ${info.rmsDbfs} dBFS.`,
    findings,
    limitations: [
      'Level and silence measurements do not determine whether audio was edited.',
      'Splice and voice-clone detection require the backend models.',
    ],
    metadata: {
      engine: 'local-audio',
      duration_s: String(info.duration),
      sample_rate: String(info.sampleRate),
      rms_dbfs: String(info.rmsDbfs),
      filename,
    },
  }
}

export async function analyzeAudioLocally(file: File): Promise<AudioScanResult> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  return analyzeAudioBytes(bytes, file.name)
}
