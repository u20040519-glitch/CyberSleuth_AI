// =============================================================================
// CYBERSLEUTH AI - Research dataset import interface
// =============================================================================
// Imports an ALREADY OBTAINED image-forensics dataset from a local folder into
// the DeepTrace training area. This script never downloads or scrapes: you get
// the dataset from its official/authorised source first (see
// docs/RESEARCH_DATASETS.md), then point this script at the folder.
//
// For every image it records: evidence id, SHA-256, size, dimensions (read
// from the file header), format, category (authentic/manipulated/unknown from
// the folder layout), dataset id, license and attribution.
//
// Usage:
//   node scripts/import-research-dataset.mjs --dataset casia-v2 --dir "D:\datasets\CASIA2"
//   node scripts/import-research-dataset.mjs --dataset comofod --dir "D:\datasets\CoMoFoD" --out public/datasets/comofod
// =============================================================================

import { createHash } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const frontend = join(here, '..')

const DATASETS = {
  'casia-v2': {
    name: 'CASIA v2.0 Image Tampering Detection',
    source: 'CASIA (Chinese Academy of Sciences) - obtained via an authorised research distribution',
    license: 'Research use only - check the terms of the distribution you obtained it from',
    access: 'Requires agreement with the distributor',
  },
  comofod: {
    name: 'CoMoFoD - Copy-Move Forgery Detection Database',
    source: 'University of Zagreb, Faculty of Electrical Engineering and Computing - https://www.vcl.fer.hr/comofod/',
    license: 'Free for research use with attribution',
    access: 'Download from the official page',
  },
  columbia: {
    name: 'Columbia Image Splicing Detection Evaluation Dataset',
    source: 'Columbia University DVMM Lab',
    license: 'Academic research use',
    access: 'Request from the DVMM lab distribution page',
  },
  imd2020: {
    name: 'IMD2020 - Image Manipulation Dataset',
    source: 'AImageLab, University of Modena - https://github.com/aimagelab/IMD2020',
    license: 'See the repository license',
    access: 'Clone/download from the official repository',
  },
  'nist-nimble': {
    name: 'NIST Nimble / Open Media Forensics Challenge',
    source: 'NIST - https://www.nist.gov/itl/iad/mig/open-media-forensics-challenge',
    license: 'Authorised access terms',
    access: 'Requires NIST authorisation',
  },
}

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback
}

const datasetId = arg('dataset')
const dir = arg('dir')
const outDir = arg('out', join(frontend, 'public', 'datasets', datasetId || 'unknown'))

if (!datasetId || !dir) {
  console.error('Usage: node scripts/import-research-dataset.mjs --dataset <id> --dir <folder> [--out <folder>]')
  console.error('Known dataset ids:', Object.keys(DATASETS).join(', '))
  process.exit(1)
}
const meta = DATASETS[datasetId]
if (!meta) {
  console.error(`Unknown dataset "${datasetId}". Known: ${Object.keys(DATASETS).join(', ')}`)
  process.exit(1)
}

// ---------------------------------------------------------------------------
// Header-only dimension readers (no image library needed)
// ---------------------------------------------------------------------------
function readDimensions(buf, ext) {
  try {
    if (ext === '.png') return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
    if (ext === '.gif') return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) }
    if (ext === '.bmp') return { width: buf.readInt32LE(18), height: Math.abs(buf.readInt32LE(22)) }
    if (ext === '.jpg' || ext === '.jpeg') {
      let o = 2
      while (o < buf.length - 9) {
        if (buf[o] !== 0xff) { o++; continue }
        const marker = buf[o + 1]
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
          return { height: buf.readUInt16BE(o + 5), width: buf.readUInt16BE(o + 7) }
        }
        o += 2 + buf.readUInt16BE(o + 2)
      }
    }
  } catch {
    return null
  }
  return null
}

function categoryFor(relPath) {
  const p = relPath.toLowerCase()
  if (/(^|[/\\])(au|auth|authentic|orig|original)([/\\]|_|-|$)/.test(p)) return 'authentic'
  if (/(^|[/\\])(tp|tamper|tampered|forg|forged|manip|manipulated|fake)([/\\]|_|-|$)/.test(p)) return 'manipulated'
  if (/(mask|gt|ground)/.test(p)) return 'ground-truth-mask'
  return 'unknown'
}

// ---------------------------------------------------------------------------
// Walk + record
// ---------------------------------------------------------------------------
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.bmp', '.gif', '.tif', '.tiff'])
const records = []
let index = 0

function walk(folder) {
  for (const entry of readdirSync(folder)) {
    const abs = join(folder, entry)
    const st = statSync(abs)
    if (st.isDirectory()) { walk(abs); continue }
    const ext = extname(entry).toLowerCase()
    if (!IMAGE_EXTS.has(ext)) continue
    const buf = readFileSync(abs)
    const sha256 = createHash('sha256').update(buf).digest('hex')
    const dims = readDimensions(buf, ext)
    index++
    records.push({
      evidenceId: `${datasetId}-${String(index).padStart(5, '0')}`,
      dataset: datasetId,
      datasetName: meta.name,
      sourceAttribution: meta.source,
      license: meta.license,
      accessConditions: meta.access,
      relativePath: relative(dir, abs),
      format: ext.replace('.', '').toUpperCase(),
      size: st.size,
      sha256,
      width: dims?.width ?? null,
      height: dims?.height ?? null,
      category: categoryFor(relative(dir, abs)),
      importedAt: new Date().toISOString(),
    })
  }
}

walk(dir)
mkdirSync(join(outDir, 'metadata'), { recursive: true })
const manifest = {
  dataset: datasetId,
  ...meta,
  importedAt: new Date().toISOString(),
  sourceFolder: basename(dir),
  note: 'Images are not redistributed by this repository. This manifest references a local import only.',
  counts: {
    total: records.length,
    authentic: records.filter((r) => r.category === 'authentic').length,
    manipulated: records.filter((r) => r.category === 'manipulated').length,
    masks: records.filter((r) => r.category === 'ground-truth-mask').length,
    unknown: records.filter((r) => r.category === 'unknown').length,
  },
  files: records,
}
writeFileSync(join(outDir, 'metadata', 'import-manifest.json'), JSON.stringify(manifest, null, 2))
writeFileSync(
  join(outDir, 'metadata', 'README.txt'),
  `${meta.name}\nSource: ${meta.source}\nLicense: ${meta.license}\nAccess: ${meta.access}\n\nImported ${records.length} files on ${manifest.importedAt}.\nThe image files themselves are NOT copied into the repository - only this manifest.\n`,
)
console.log(`Imported ${records.length} files -> ${join(outDir, 'metadata', 'import-manifest.json')}`)
console.log(`Categories: authentic=${manifest.counts.authentic} manipulated=${manifest.counts.manipulated} masks=${manifest.counts.masks} unknown=${manifest.counts.unknown}`)
