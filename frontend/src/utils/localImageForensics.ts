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
  summary: string
  filename: string
  mime: string
  size: number
  dimensions: string
  sha256: string
  md5: string
  dHash: string
  exif: Record<string, string>
  histogram: { mean: number; bins: number[] }
  ela: { meanError: number; maxError: number; peakRegion: { x: number; y: number; mean: number } | null; regions?: { x: number; y: number; mean: number }[] }
  copyMove: { ratio: number; regions: CopyMoveRegion[] }
  compression: { estimatedQuality: number; blockiness: number }
  findings: LocalFinding[]
  limitations: string[]
  metadata?: Record<string, string>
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
// Copy-move detection (pure, node-testable)
// ---------------------------------------------------------------------------
export interface GrayImage {
  width: number
  height: number
  data: Uint8Array
}

export interface CopyMoveRegion {
  x1: number
  y1: number
  x2: number
  y2: number
  score: number
}

/**
 * Block-matching copy-move detector. Blocks are matched by a quantised
 * signature and verified by SAD; a shift must repeat enough times to count as
 * a copied region. Deterministic for the same input.
 */
export function detectCopyMove(
  img: GrayImage,
  blockSize = 16,
  stride = 8,
  minVotes = 2,
): { ratio: number; regions: CopyMoveRegion[]; matchedBlocks: number; blocks: { x: number; y: number }[] } {
  const { width, height, data } = img
  const bw = Math.floor((width - blockSize) / stride) + 1
  const bh = Math.floor((height - blockSize) / stride) + 1
  if (bw < 2 || bh < 2) return { ratio: 0, regions: [], matchedBlocks: 0, blocks: [] }

  const blockMean = (x: number, y: number) => {
    let s = 0
    for (let j = 0; j < blockSize; j += 2)
      for (let i = 0; i < blockSize; i += 2) s += data[(y + j) * width + (x + i)]
    return s / ((blockSize / 2) * (blockSize / 2))
  }

  // Bucket blocks by a coarse 4-quadrant signature.
  const buckets = new Map<string, { x: number; y: number }[]>()
  for (let by = 0; by < bh; by++)
    for (let bx = 0; bx < bw; bx++) {
      const x = bx * stride
      const y = by * stride
      const q = [
        blockMean(x, y),
        blockMean(x + blockSize / 2, y),
        blockMean(x, y + blockSize / 2),
        blockMean(x + blockSize / 2, y + blockSize / 2),
      ].map((v) => Math.round(v / 16))
      const key = q.join(',')
      if (!buckets.has(key)) buckets.set(key, [])
      buckets.get(key)!.push({ x, y })
    }

  const sad = (ax: number, ay: number, bx2: number, by2: number) => {
    let s = 0
    for (let j = 0; j < blockSize; j += 2)
      for (let i = 0; i < blockSize; i += 2)
        s += Math.abs(data[(ay + j) * width + ax + i] - data[(by2 + j) * width + bx2 + i])
    return s / ((blockSize / 2) * (blockSize / 2))
  }

  const votes = new Map<string, { dx: number; dy: number; pairs: { x1: number; y1: number; x2: number; y2: number }[] }>()
  for (const positions of buckets.values()) {
    if (positions.length < 2 || positions.length > 12) continue
    for (let a = 0; a < positions.length; a++)
      for (let b = a + 1; b < positions.length; b++) {
        const p = positions[a]
        const q = positions[b]
        const dx = q.x - p.x
        const dy = q.y - p.y
        if (Math.abs(dx) < blockSize && Math.abs(dy) < blockSize) continue
        if (sad(p.x, p.y, q.x, q.y) > 6) continue
        const key = `${dx},${dy}`
        if (!votes.has(key)) votes.set(key, { dx, dy, pairs: [] })
        votes.get(key)!.pairs.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y })
      }
  }

  const regions: CopyMoveRegion[] = []
  const blocks: { x: number; y: number }[] = []
  let matchedBlocks = 0
  for (const v of votes.values()) {
    if (v.pairs.length < minVotes) continue
    matchedBlocks += v.pairs.length
    for (const p of v.pairs) blocks.push({ x: p.x1, y: p.y1 }, { x: p.x2, y: p.y2 })
    const xs = v.pairs.flatMap((p) => [p.x1, p.x2])
    const ys = v.pairs.flatMap((p) => [p.y1, p.y2])
    regions.push({
      x1: Math.min(...xs),
      y1: Math.min(...ys),
      x2: Math.max(...xs) + blockSize,
      y2: Math.max(...ys) + blockSize,
      score: v.pairs.length,
    })
  }
  regions.sort((a, b) => b.score - a.score)
  return {
    ratio: Math.round((matchedBlocks / (bw * bh)) * 10000) / 100,
    regions: regions.slice(0, 10),
    matchedBlocks,
    blocks,
  }
}

// ---------------------------------------------------------------------------
// Mask metrics (ground-truth validation, pure)
// ---------------------------------------------------------------------------
export function maskMetrics(
  predicted: Uint8Array,
  truth: Uint8Array,
): { iou: number; dice: number; precision: number; recall: number; tp: number; fp: number; fn: number } {
  let tp = 0
  let fp = 0
  let fn = 0
  const n = Math.min(predicted.length, truth.length)
  for (let i = 0; i < n; i++) {
    const p = predicted[i] > 127
    const t = truth[i] > 127
    if (p && t) tp++
    else if (p && !t) fp++
    else if (!p && t) fn++
  }
  const union = tp + fp + fn
  return {
    iou: union === 0 ? 1 : Math.round((tp / union) * 1000) / 1000,
    dice: tp * 2 + fp + fn === 0 ? 1 : Math.round(((2 * tp) / (2 * tp + fp + fn)) * 1000) / 1000,
    precision: tp + fp === 0 ? 1 : Math.round((tp / (tp + fp)) * 1000) / 1000,
    recall: tp + fn === 0 ? 1 : Math.round((tp / (tp + fn)) * 1000) / 1000,
    tp,
    fp,
    fn,
  }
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
  regions: { x: number; y: number; mean: number }[]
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
  const ranked = grid
    .map((total, i) => ({ i, mean: counts[i] ? Math.round(total / counts[i]) : 0 }))
    .filter((r) => r.mean > 0)
    .sort((a, b) => b.mean - a.mean)
    .slice(0, 3)
    .map((r) => ({ x: (r.i % gw) * region, y: Math.floor(r.i / gw) * region, mean: r.mean }))
  return {
    meanError: Math.round((sum / (canvas.width * canvas.height)) * 10) / 10,
    maxError: max,
    peakRegion: best >= 0 ? { x: (best % gw) * region, y: Math.floor(best / gw) * region, mean: Math.round(grid[best] / counts[best]) } : null,
    regions: ranked,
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

/** Grayscale downscale for block-level algorithms. */
export function toGray(img: HTMLImageElement, maxSide = 256): GrayImage {
  const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
  const w = Math.max(1, Math.round(img.naturalWidth * scale))
  const h = Math.max(1, Math.round(img.naturalHeight * scale))
  const canvas = drawTo(img, w, h)
  const d = canvas.getContext('2d')!.getImageData(0, 0, w, h).data
  const gray = new Uint8Array(w * h)
  for (let i = 0; i < gray.length; i++)
    gray[i] = Math.round(0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2])
  return { width: w, height: h, data: gray }
}

/** JPEG compression profile: blockiness + estimated last-save quality. */
export async function compressionProfile(img: HTMLImageElement): Promise<{ estimatedQuality: number; blockiness: number }> {
  const gray = toGray(img)
  let boundary = 0
  let boundaryN = 0
  let inner = 0
  let innerN = 0
  for (let y = 0; y < gray.height; y++)
    for (let x = 1; x < gray.width; x++) {
      const diff = Math.abs(gray.data[y * gray.width + x] - gray.data[y * gray.width + x - 1])
      if (x % 8 === 0) { boundary += diff; boundaryN++ } else { inner += diff; innerN++ }
    }
  const blockiness = Math.round((boundary / Math.max(1, boundaryN) - inner / Math.max(1, innerN)) * 100) / 100

  const canvas = drawTo(img, Math.min(160, img.naturalWidth), Math.min(160, img.naturalHeight))
  const ctx = canvas.getContext('2d')!
  const ref = ctx.getImageData(0, 0, canvas.width, canvas.height).data
  let best = { q: 0, err: Infinity }
  for (const q of [95, 90, 80, 70, 60]) {
    const blob = await new Promise<Blob>((res) => canvas.toBlob((b) => res(b!), 'image/jpeg', q / 100))
    const re = await loadImage(blob)
    const rd = drawTo(re, canvas.width, canvas.height).getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
    let err = 0
    for (let i = 0; i < ref.length; i += 4) err += Math.abs(ref[i] - rd[i])
    err /= ref.length / 4
    if (err < best.err) best = { q, err }
  }
  return { estimatedQuality: best.q, blockiness }
}

/** Presentation-only enhancement; returns a data URL preview. */
export function enhanceImage(
  img: HTMLImageElement,
  opts: { grayscale?: boolean; brightness?: number; contrast?: number } = {},
): string {
  const canvas = drawTo(img)
  const filters: string[] = []
  if (opts.grayscale) filters.push('grayscale(1)')
  if (opts.brightness !== undefined) filters.push(`brightness(${opts.brightness})`)
  if (opts.contrast !== undefined) filters.push(`contrast(${opts.contrast})`)
  if (filters.length === 0) return canvas.toDataURL('image/png')
  const out = document.createElement('canvas')
  out.width = canvas.width
  out.height = canvas.height
  const octx = out.getContext('2d')!
  octx.filter = filters.join(' ')
  octx.drawImage(canvas, 0, 0)
  return out.toDataURL('image/png')
}

// ---------------------------------------------------------------------------
// Orchestrator
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Structural parsing (bytes only - no canvas needed)
// ---------------------------------------------------------------------------
/** Magic-byte file signature (independent of the declared extension). */
export function fileSignature(bytes: Uint8Array): string {
  const b = bytes
  const ascii = (o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n))
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'PNG'
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'JPEG'
  if (b.length >= 6 && ascii(0, 3) === 'GIF') return 'GIF'
  if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'WEBP'
  if (b.length >= 2 && b[0] === 0x42 && b[1] === 0x4d) return 'BMP'
  if (b.length >= 4 && ((b[0] === 0x49 && b[1] === 0x49) || (b[0] === 0x4d && b[1] === 0x4d))) return 'TIFF'
  return 'unknown'
}

/** PNG chunk inventory (type + payload length, stops at IEND). */
export function pngChunks(bytes: Uint8Array): { type: string; length: number }[] {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const out: { type: string; length: number }[] = []
  let offset = 8
  while (offset + 12 <= bytes.length && out.length < 200) {
    const length = dv.getUint32(offset)
    const type = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7])
    out.push({ type, length })
    if (type === 'IEND') break
    offset += 12 + length
  }
  return out
}

/** JPEG quantization tables from the DQT segments (before SOS). */
export function jpegQuantTables(bytes: Uint8Array): { id: number; precision: number; first: number; values: number[] }[] {
  const tables: { id: number; precision: number; first: number; values: number[] }[] = []
  let offset = 2
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) { offset++; continue }
    const marker = bytes[offset + 1]
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { offset += 2; continue }
    if (marker === 0xda) break // start of scan
    const len = (bytes[offset + 2] << 8) | bytes[offset + 3]
    if (marker === 0xdb) {
      let p = offset + 4
      const end = offset + 2 + len
      while (p < end && p < bytes.length) {
        const pq = bytes[p] >> 4
        const id = bytes[p] & 15
        p++
        const values: number[] = []
        for (let i = 0; i < 64 && p < bytes.length; i++) {
          if (pq === 0) { values.push(bytes[p]); p++ }
          else { values.push((bytes[p] << 8) | bytes[p + 1]); p += 2 }
        }
        tables.push({ id, precision: pq ? 16 : 8, first: values[0] ?? 0, values })
      }
      if (tables.length > 4) break
    }
    offset += 2 + len
  }
  return tables
}

/** Variance of the Laplacian - standard blur/sharpness proxy. */
export function sharpnessOf(gray: GrayImage): number {
  let sum = 0
  let sumSq = 0
  let n = 0
  for (let y = 1; y < gray.height - 1; y++) {
    for (let x = 1; x < gray.width - 1; x++) {
      const i = y * gray.width + x
      const lap = 4 * gray.data[i] - gray.data[i - 1] - gray.data[i + 1] - gray.data[i - gray.width] - gray.data[i + gray.width]
      sum += lap
      sumSq += lap * lap
      n++
    }
  }
  const mean = sum / Math.max(1, n)
  return Math.round((sumSq / Math.max(1, n) - mean * mean) * 10) / 10
}

/** Mean RGB channels and mean HSV saturation (0-100). */
export function channelStats(img: HTMLImageElement): { r: number; g: number; b: number; saturation: number } {
  const canvas = drawTo(img, Math.min(160, img.naturalWidth), Math.min(160, img.naturalHeight))
  const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
  let r = 0
  let g = 0
  let b = 0
  let sat = 0
  let n = 0
  for (let i = 0; i < data.length; i += 4) {
    r += data[i]
    g += data[i + 1]
    b += data[i + 2]
    const mx = Math.max(data[i], data[i + 1], data[i + 2])
    const mn = Math.min(data[i], data[i + 1], data[i + 2])
    sat += mx === 0 ? 0 : (mx - mn) / mx
    n++
  }
  return {
    r: Math.round(r / Math.max(1, n)),
    g: Math.round(g / Math.max(1, n)),
    b: Math.round(b / Math.max(1, n)),
    saturation: Math.round((sat / Math.max(1, n)) * 1000) / 10,
  }
}

export async function analyzeImageLocally(file: File): Promise<LocalScanResult> {
  const supported =
    /^image\/(png|jpe?g|webp|bmp|gif)$/i.test(file.type) ||
    /\.(png|jpe?g|webp|bmp|gif)$/i.test(file.name)
  if (!supported) {
    throw new Error(
      `Unsupported file type "${file.type || file.name}". DeepTrace accepts JPG, JPEG, PNG, WEBP, BMP and GIF (TIFF is not decodable by browsers).`,
    )
  }
  const bytes = new Uint8Array(await file.arrayBuffer())
  const [sha256, md5Hex] = [await sha256Hex(bytes), md5(bytes)]
  const img = await loadImage(file)
  const dimensions = `${img.naturalWidth}x${img.naturalHeight}`
  const exif = /jpe?g$/i.test(file.type) || /\.jpe?g$/i.test(file.name) ? parseExifJpeg(bytes) : {}
  const dHash = dHashOf(img)
  const histogram = histogramOf(img)
  const ela = await elaOf(img)
  const gray = toGray(img)
  const copyMove = detectCopyMove(gray)
  const compression = await compressionProfile(img)
  const magic = fileSignature(bytes)
  const chunks = magic === 'PNG' ? pngChunks(bytes) : []
  const quantTables = magic === 'JPEG' ? jpegQuantTables(bytes) : []
  const sharpness = sharpnessOf(gray)
  const channels = channelStats(img)

  // High-pass noise/texture proxy: mean |Laplacian| on the downscaled grey image.
  let lapSum = 0
  let lapCount = 0
  for (let y = 1; y < gray.height - 1; y++) {
    for (let x = 1; x < gray.width - 1; x++) {
      const i = y * gray.width + x
      const lap = 4 * gray.data[i] - gray.data[i - 1] - gray.data[i + 1] - gray.data[i - gray.width] - gray.data[i + gray.width]
      lapSum += Math.abs(lap)
      lapCount++
    }
  }
  const noiseLevel = Math.round((lapSum / Math.max(1, lapCount)) * 10) / 10

  const totalPixels = histogram.bins.reduce((a, b) => a + b, 0)
  const lowClip = Math.round(((histogram.bins[0] || 0) / Math.max(1, totalPixels)) * 1000) / 10
  const highClip = Math.round(((histogram.bins[15] || 0) / Math.max(1, totalPixels)) * 1000) / 10
  const occupiedBins = histogram.bins.filter((b) => b > 0).length

  const findings: LocalFinding[] = []

  findings.push({
    label: 'File identity',
    detail: `${dimensions} ${file.type || 'unknown type'}, ${(file.size / 1024).toFixed(1)} KiB. SHA-256 ${sha256.slice(0, 24)}…, MD5 ${md5Hex}.`,
    method: 'measured',
    severity: 'info',
  })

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
    label: 'File signature & structure',
    detail:
      `${magic} signature detected; declared type ${file.type || 'unknown'}. ` +
      (magic === 'PNG'
        ? `PNG chunks: ${chunks.length} (${[...new Set(chunks.map((c) => c.type))].join(', ')})${chunks.some((c) => ['tEXt', 'iTXt', 'zTXt'].includes(c.type)) ? '; embedded text metadata present.' : '; no text metadata chunk.'}`
        : magic === 'JPEG' && quantTables.length > 0
          ? `JPEG quantization tables: ${quantTables.length}; luminance DC step ${quantTables[0].first} (lower = higher quality).`
          : 'No chunk-level structure is parsed for this format.'),
    method: 'measured',
    severity: magic !== 'unknown' && file.type && !file.type.toUpperCase().includes(magic === 'JPEG' ? 'JPEG' : magic) && !(magic === 'JPEG' && /jpg/i.test(file.type)) ? 'warning' : 'info',
  })

  findings.push({
    label: 'Sharpness / focus',
    detail: `Laplacian variance ${sharpness} - ${sharpness < 50 ? 'very low: heavy blur, upscaling or smoothing' : sharpness < 300 ? 'moderate focus' : 'sharp edges'}.`,
    method: 'measured',
    severity: sharpness < 50 ? 'warning' : 'info',
  })

  findings.push({
    label: 'Colour statistics',
    detail: `Mean channels R ${channels.r} G ${channels.g} B ${channels.b}, saturation ${channels.saturation}%.`,
    method: 'measured',
    severity: 'info',
  })

  const elaPeakMean = ela.peakRegion?.mean ?? 0
  const elaRatio = ela.meanError > 0 ? Math.round((elaPeakMean / ela.meanError) * 10) / 10 : 0
  findings.push({
    label: 'Error Level Analysis',
    detail:
      `Mean recompression error ${ela.meanError}, max ${ela.maxError}. ` +
      (ela.regions && ela.regions.length > 0
        ? `Hot 32x32 regions: ${ela.regions.map((r) => `(${r.x},${r.y}) mean ${r.mean}`).join(', ')}; peak/mean ratio ${elaRatio}×. `
        : '') +
      'A hot region is an indicator for review only - high-quality recompression, resizing or noise can mimic edits.',
    method: 'heuristic',
    severity: elaRatio >= 4 ? 'warning' : 'info',
  })

  findings.push({
    label: 'Copy-move detection (block matching)',
    detail:
      copyMove.matchedBlocks === 0
        ? 'No repeated block pairs found at the current thresholds.'
        : `${copyMove.regions.length} repeated region(s), ${copyMove.matchedBlocks} verified block pair(s), ${copyMove.ratio}% of blocks matched. Strongest: ${copyMove.regions
            .slice(0, 3)
            .map((r, i) => `#${i + 1} (${r.x1},${r.y1})-(${r.x2},${r.y2}) score ${r.score}`)
            .join('; ')}. Legitimate repeated textures (bricks, text, tiles) also match.`,
    method: 'heuristic',
    severity: copyMove.matchedBlocks > 0 && copyMove.ratio >= 1 ? 'warning' : 'info',
  })

  findings.push({
    label: 'Noise / texture residual',
    detail: `Mean |Laplacian| ${noiseLevel}/255 - ${noiseLevel < 3 ? 'very smooth (possible denoise or synthetic fill)' : noiseLevel < 12 ? 'normal photographic texture' : 'high local noise'}.${elaRatio >= 4 && noiseLevel < 4 ? ' Smooth residual combined with a hot ELA region warrants review.' : ''}`,
    method: 'measured',
    severity: elaRatio >= 4 && noiseLevel < 4 ? 'warning' : 'info',
  })

  findings.push({
    label: 'Compression analysis',
    detail: `Estimated last-save JPEG quality ≈ ${compression.estimatedQuality}, blockiness ${compression.blockiness}. ${compression.blockiness > 0.3 ? 'Strong 8×8 grid - likely re-encoded.' : 'Weak block grid.'} A re-encode at a different quality than the original capture can indicate re-saving - it does not prove manipulation.`,
    method: 'heuristic',
    severity: compression.blockiness > 0.3 ? 'warning' : 'info',
  })

  findings.push({
    label: 'Luminance histogram',
    detail: `Mean luma ${histogram.mean}/255, ${occupiedBins}/16 bins occupied, clipping at black ${lowClip}% / white ${highClip}%. Distribution: ${histogram.bins.join(',')}.`,
    method: 'measured',
    severity: lowClip > 20 || highClip > 20 ? 'warning' : 'info',
  })

  findings.push({
    label: 'Perceptual hash (dHash)',
    detail: `dHash ${dHash}. Use it to detect near-duplicates; it does not identify the source file.`,
    method: 'measured',
    severity: 'info',
  })

  findings.push({
    label: 'OCR / object detection / face counting',
    detail: 'Not run: these need a configured model or the backend service. No output is shown rather than a fabricated one.',
    method: 'measured',
    severity: 'info',
  })

  const reviewIndicators = findings.filter((f) => f.severity === 'warning').length
  return {
    status: 'completed',
    engine: 'local-browser',
    summary: `Image analysis: ${dimensions} ${file.type || ''}, ELA peak/mean ${elaRatio}×, ${copyMove.regions.length} copy-move region(s), ${reviewIndicators} indicator(s) for review.`,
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
    copyMove: { ratio: copyMove.ratio, regions: copyMove.regions },
    compression,
    findings,
    limitations: [
      'ELA and EXIF checks indicate areas for review; they never prove manipulation.',
      'Hashes prove file identity/integrity, not safety or authenticity of the content.',
      'Browser analysis cannot run the backend forensic models (OCR, object detection, face regions).',
    ],
    metadata: {
      engine: 'local-browser',
      sha256,
      md5: md5Hex,
      dimensions,
      signature: magic,
      png_chunks: String(chunks.length),
      jpeg_quant_tables: String(quantTables.length),
      sharpness: String(sharpness),
      saturation_pct: String(channels.saturation),
      ela_mean: String(ela.meanError),
      ela_peak: String(elaPeakMean),
      copy_move_ratio: String(copyMove.ratio),
      noise_residual: String(noiseLevel),
      estimated_quality: String(compression.estimatedQuality),
      dhash: dHash,
    },
  }
}
