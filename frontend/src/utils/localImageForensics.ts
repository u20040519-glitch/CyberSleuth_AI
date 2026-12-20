// =============================================================================
// CYBERSLEUTH AI - Local image forensics engine (browser)
// =============================================================================
// Real processing of an uploaded image in the browser: metadata, hashes,
// perceptual hash, histogram and Error Level Analysis. No result is invented;
// OCR / object detection / face counting need a configured model and report
// "unavailable" here instead of faking output.
//
// Limitations are always returned with the results: ELA and EXIF anomalies are
// indicators for review, never proof of manipulation.
// =============================================================================

export interface LocalFinding {
  label: string
  detail: string
  method: 'measured' | 'heuristic'
  severity: 'info' | 'warning' | 'danger'
}

export interface LocalScanResult {
  status: 'completed'
  engine: 'local-browser'
  filename: string
  mime: string
  size: number
  dimensions: string
  sha256: string
  md5: string
  dHash: string
  exif: Record<string, string>
  histogram: { mean: number; bins: number[] }
  ela: { meanError: number; maxError: number; peakRegion: { x: number; y: number; mean: number } | null }
  findings: LocalFinding[]
  limitations: string[]
}

// ---------------------------------------------------------------------------
// MD5 (RFC 1321) - kept for hash compatibility with older forensic tools.
// ---------------------------------------------------------------------------
export function md5(bytes: Uint8Array): string {
  const S = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
  ]
  const K = new Uint32Array(64)
  for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32)
  const padded = new Uint8Array(Math.ceil((bytes.length + 9) / 64) * 64)
  padded.set(bytes)
  padded[bytes.length] = 0x80
  const dv = new DataView(padded.buffer)
  const bitLen = bytes.length * 8
  dv.setUint32(padded.length - 8, bitLen >>> 0, true)
  dv.setUint32(padded.length - 4, Math.floor(bitLen / 2 ** 32), true)
  let a0 = 0x67452301
  let b0 = 0xefcdab89
  let c0 = 0x98badcfe
  let d0 = 0x10325476
  const M = new Uint32Array(16)
  for (let off = 0; off < padded.length; off += 64) {
    for (let j = 0; j < 16; j++) M[j] = dv.getUint32(off + j * 4, true)
    let A = a0
    let B = b0
    let C = c0
    let D = d0
    for (let i = 0; i < 64; i++) {
      let F: number
      let g: number
      if (i < 16) { F = (B & C) | (~B & D); g = i }
      else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16 }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16 }
      else { F = C ^ (B | ~D); g = (7 * i) % 16 }
      F = (F + A + K[i] + M[g]) >>> 0
      A = D
      D = C
      C = B
      B = (B + ((F << S[i]) | (F >>> (32 - S[i])))) >>> 0
    }
    a0 = (a0 + A) >>> 0
    b0 = (b0 + B) >>> 0
    c0 = (c0 + C) >>> 0
    d0 = (d0 + D) >>> 0
  }
  return [a0, b0, c0, d0]
    .map((n) => n.toString(16).padStart(8, '0').match(/../g)!.reverse().join(''))
    .join('')
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  if (!globalThis.crypto?.subtle) return 'unavailable (requires a secure context)'
  const digest = await crypto.subtle.digest('SHA-256', bytes as unknown as ArrayBuffer)
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

// ---------------------------------------------------------------------------
// Minimal EXIF/TIFF parser (JPEG APP1). Values are best-effort.
// ---------------------------------------------------------------------------
const EXIF_TAGS: Record<number, string> = {
  0x010f: 'Make', 0x0110: 'Model', 0x0112: 'Orientation', 0x0131: 'Software', 0x0132: 'DateTime',
  0x8769: 'ExifIFD', 0x8825: 'GpsIFD',
}
const EXIF_SUB_TAGS: Record<number, string> = {
  0x9003: 'DateTimeOriginal', 0xa002: 'PixelXDimension', 0xa003: 'PixelYDimension',
}
const GPS_TAGS: Record<number, string> = {
  1: 'GpsLatitudeRef', 2: 'GpsLatitude', 3: 'GpsLongitudeRef', 4: 'GpsLongitude',
}

export function parseExifJpeg(bytes: Uint8Array): Record<string, string> {
  const out: Record<string, string> = {}
  // locate `Exif\0\0`
  let start = -1
  const limit = Math.min(bytes.length - 6, 131072)
  for (let i = 0; i < limit; i++) {
    if (bytes[i] === 0x45 && bytes[i + 1] === 0x78 && bytes[i + 2] === 0x69 && bytes[i + 3] === 0x66 && bytes[i + 4] === 0) {
      start = i + 6
      break
    }
  }
  if (start < 0 || start + 8 > bytes.length) return out
  const dv = new DataView(bytes.buffer, bytes.byteOffset)
  const little = bytes[start] === 0x49
  const u16 = (o: number) => dv.getUint16(o, little)
  const u32 = (o: number) => dv.getUint32(o, little)
  if (u16(start + 2) !== 42) return out
  const readIfd = (offset: number, names: Record<number, string>) => {
    if (offset + 2 > bytes.length) return
    const count = u16(offset)
    if (count > 256) return
    for (let i = 0; i < count; i++) {
      const e = offset + 2 + i * 12
      if (e + 12 > bytes.length) return
      const tag = u16(e)
      const type = u16(e + 2)
      const n = u32(e + 4)
      const name = names[tag]
      if (!name) continue
      if (name === 'ExifIFD' || name === 'GpsIFD') {
        readIfd(u32(e + 8), name === 'ExifIFD' ? EXIF_SUB_TAGS : GPS_TAGS)
      } else if (type === 2) {
        const off = n <= 4 ? e + 8 : u32(e + 8)
        let s = ''
        for (let k = 0; k < n && off + k < bytes.length; k++) {
          const ch = bytes[off + k]
          if (ch === 0) break
          s += String.fromCharCode(ch)
        }
        out[name] = s.trim()
      } else if (type === 3) {
        out[name] = String(u16(e + 8))
      } else if (type === 5) {
        const off = u32(e + 8)
        if (off + 8 <= bytes.length) {
          const num = u32(off)
          const den = u32(off + 4) || 1
          out[name] = String(Math.round((num / den) * 100) / 100)
        }
      }
    }
  }
  readIfd(start + 4, EXIF_TAGS)
  return out
}

// ---------------------------------------------------------------------------
// Canvas helpers (browser only)
// ---------------------------------------------------------------------------
function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.onload = () => { URL.revokeObjectURL(url); resolve(img) }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('The image could not be decoded.')) }
    img.src = url
  })
}

function drawTo(img: HTMLImageElement, w?: number, h?: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = w ?? img.naturalWidth
  canvas.height = h ?? img.naturalHeight
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas
}

function grayAt(ctx: CanvasRenderingContext2D, x: number, y: number): number {
  const d = ctx.getImageData(x, y, 1, 1).data
  return 0.299 * d[0] + 0.587 * d[1] + 0.114 * d[2]
}

/** 64-bit difference hash (dHash), hex encoded. */
export function dHashOf(img: HTMLImageElement): string {
  const canvas = drawTo(img, 9, 8)
  const ctx = canvas.getContext('2d')!
  let bits = ''
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++)
      bits += grayAt(ctx, x, y) < grayAt(ctx, x + 1, y) ? '1' : '0'
  let hex = ''
  for (let i = 0; i < 64; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16)
  return hex
}

/** 16-bin luma histogram + overall mean. */
export function histogramOf(img: HTMLImageElement): { mean: number; bins: number[] } {
  const canvas = drawTo(img, Math.min(200, img.naturalWidth), Math.min(200, img.naturalHeight))
  const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
  const bins = new Array(16).fill(0)
  let sum = 0
  for (let i = 0; i < data.length; i += 4) {
    const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]
    sum += l
    bins[Math.min(15, Math.floor(l / 16))]++
  }
  return { mean: Math.round((sum / (data.length / 4)) * 10) / 10, bins }
}

/** Error Level Analysis: recompress at a fixed quality and measure the error. */
export async function elaOf(img: HTMLImageElement): Promise<{
  meanError: number
  maxError: number
  peakRegion: { x: number; y: number; mean: number } | null
}> {
  const canvas = drawTo(img)
  const ctx = canvas.getContext('2d')!
  const original = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const recompressed = await loadImage(await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), 'image/jpeg', 0.9)))
  const rc = drawTo(recompressed).getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
  let sum = 0
  let max = 0
  const region = 32
  const gw = Math.max(1, Math.floor(canvas.width / region))
  const gh = Math.max(1, Math.floor(canvas.height / region))
  const grid = new Array(gw * gh).fill(0)
  const counts = new Array(gw * gh).fill(0)
  for (let y = 0; y < canvas.height; y++)
    for (let x = 0; x < canvas.width; x++) {
      const i = (y * canvas.width + x) * 4
      const e =
        Math.abs(original.data[i] - rc.data[i]) +
        Math.abs(original.data[i + 1] - rc.data[i + 1]) +
        Math.abs(original.data[i + 2] - rc.data[i + 2])
      sum += e
      if (e > max) max = e
      const gi = Math.floor(y / region) * gw + Math.floor(x / region)
      grid[gi] += e
      counts[gi]++
    }
  let best = -1
  for (let i = 0; i < grid.length; i++) if (counts[i] && grid[i] / counts[i] > (best < 0 ? 0 : grid[best] / counts[best])) best = i
  return {
    meanError: Math.round((sum / (canvas.width * canvas.height)) * 10) / 10,
    maxError: max,
    peakRegion: best >= 0 ? { x: (best % gw) * region, y: Math.floor(best / gw) * region, mean: Math.round(grid[best] / counts[best]) } : null,
  }
}

/** Pixel-level comparison of two images (second is scaled to the first). */
export async function compareImages(a: Blob, b: Blob): Promise<{ similarity: number; mse: number; dimensionNote: string }> {
  const ia = await loadImage(a)
  const ib = await loadImage(b)
  const canvas = drawTo(ia)
  const ctx = canvas.getContext('2d')!
  const ca = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const cbCanvas = drawTo(ib, canvas.width, canvas.height)
  const cb = cbCanvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height)
  let se = 0
  for (let i = 0; i < ca.data.length; i += 4) {
    se += (ca.data[i] - cb.data[i]) ** 2 + (ca.data[i + 1] - cb.data[i + 1]) ** 2 + (ca.data[i + 2] - cb.data[i + 2]) ** 2
  }
  const mse = se / ((ca.data.length / 4) * 3)
  return {
    similarity: Math.round((1 - mse / 65025) * 1000) / 10,
    mse: Math.round(mse * 10) / 10,
    dimensionNote: `${ia.naturalWidth}x${ia.naturalHeight} vs ${ib.naturalWidth}x${ib.naturalHeight} (second scaled for comparison)`,
  }
}

// ---------------------------------------------------------------------------
// Orchestrator
// ---------------------------------------------------------------------------
export async function analyzeImageLocally(file: File): Promise<LocalScanResult> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const [sha256, md5Hex] = [await sha256Hex(bytes), md5(bytes)]
  const img = await loadImage(file)
  const dimensions = `${img.naturalWidth}x${img.naturalHeight}`
  const exif = /jpe?g$/i.test(file.type) || /\.jpe?g$/i.test(file.name) ? parseExifJpeg(bytes) : {}
  const dHash = dHashOf(img)
  const histogram = histogramOf(img)
  const ela = await elaOf(img)

  const findings: LocalFinding[] = []
  const exifKeys = Object.keys(exif)
  if (exifKeys.length === 0) {
    findings.push({
      label: 'No EXIF metadata block found',
      detail: 'Common for screenshots, re-saved or stripped images. Absence of metadata is an observation, not proof of editing.',
      method: 'measured',
      severity: 'info',
    })
  } else {
    findings.push({
      label: 'EXIF metadata present',
      detail: exifKeys.map((k) => `${k}: ${exif[k]}`).join(' · ').slice(0, 400),
      method: 'measured',
      severity: 'info',
    })
  }
  findings.push({
    label: 'Error Level Analysis',
    detail: `Mean recompression error ${ela.meanError}, max ${ela.maxError}${ela.peakRegion ? `, hottest 32x32 region at x=${ela.peakRegion.x}, y=${ela.peakRegion.y} (mean ${ela.peakRegion.mean})` : ''}. A hot region is an indicator for review only - high-quality recompression, resizing or noise can mimic edits.`,
    method: 'heuristic',
    severity: ela.peakRegion && ela.peakRegion.mean > Math.max(8, ela.meanError * 4) ? 'warning' : 'info',
  })
  findings.push({
    label: 'Perceptual hash (dHash)',
    detail: `dHash ${dHash}. Use it to detect near-duplicates; it does not identify the source file.`,
    method: 'measured',
    severity: 'info',
  })
  findings.push({
    label: 'Luminance histogram',
    detail: `Mean luma ${histogram.mean}/255. Distribution: ${histogram.bins.join(',')}.`,
    method: 'measured',
    severity: 'info',
  })
  findings.push({
    label: 'OCR / object detection / face counting',
    detail: 'Not run: these need a configured model or the backend service. No output is shown rather than a fabricated one.',
    method: 'measured',
    severity: 'info',
  })

  return {
    status: 'completed',
    engine: 'local-browser',
    filename: file.name,
    mime: file.type || 'application/octet-stream',
    size: file.size,
    dimensions,
    sha256,
    md5: md5Hex,
    dHash,
    exif,
    histogram,
    ela,
    findings,
    limitations: [
      'ELA and EXIF checks indicate areas for review; they never prove manipulation.',
      'Hashes prove file identity/integrity, not safety or authenticity of the content.',
      'Browser analysis cannot run the backend forensic models (OCR, object detection, face regions).',
    ],
  }
}
