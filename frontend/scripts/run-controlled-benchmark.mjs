// =============================================================================
// CYBERSLEUTH AI - Controlled copy-move benchmark with exact ground truth
// =============================================================================
// Builds a deterministic benchmark of authentic and copy-moved images where
// the ground-truth mask is known exactly (the pasted region), runs the real
// detector from localImageForensics.ts and reports classification and
// localisation metrics.
//
// This is a CONTROLLED benchmark, not a research dataset: it measures the
// detector on images it constructs. Results are saved to
// docs/benchmark-results.json.
//
// Run: node scripts/run-controlled-benchmark.mjs
// =============================================================================

import { execSync } from 'node:child_process'
import { writeFileSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const frontend = join(here, '..')
const tmp = join(frontend, '.benchmark-tmp')

execSync(
  `"${join(frontend, 'node_modules', '.bin', 'esbuild.cmd')}" src/utils/localImageForensics.ts --bundle --format=cjs --platform=neutral --outdir=.benchmark-tmp --out-extension:.js=.cjs`,
  { cwd: frontend, stdio: 'pipe' },
)
const require = createRequire(import.meta.url)
const { detectCopyMove, maskMetrics } = require(join(tmp, 'localImageForensics.cjs'))

const W = 128
const H = 128
const BLOCK = 16
const PASTE = 32

function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1103515245 + 12345) >>> 0
    return s / 2 ** 32
  }
}

function makeTexture(seed) {
  const rand = rng(seed)
  const data = new Uint8Array(W * H)
  for (let i = 0; i < data.length; i++) data[i] = Math.floor(rand() * 220) + 10
  return data
}

const results = []
for (let i = 0; i < 20; i++) {
  const isCopyMove = i >= 10
  const data = makeTexture(1000 + i)
  const gt = new Uint8Array(W * H)
  let sx = 8
  let sy = 8
  let tx = 72
  let ty = 72
  if (isCopyMove) {
    sx = 8 + (i % 4) * 8
    sy = 8 + (i % 3) * 8
    tx = 64 + (i % 3) * 8
    ty = 64 + (i % 4) * 8
    for (let y = 0; y < PASTE; y++)
      for (let x = 0; x < PASTE; x++) {
        data[(ty + y) * W + tx + x] = data[(sy + y) * W + sx + x]
        gt[(ty + y) * W + tx + x] = 255
      }
  }
  const res = detectCopyMove({ width: W, height: H, data }, BLOCK, 8, process.env.MIN_VOTES ? Number(process.env.MIN_VOTES) : undefined)
  const predicted = new Uint8Array(W * H)
  for (const b of res.blocks)
    for (let y = 0; y < BLOCK; y++)
      for (let x = 0; x < BLOCK; x++) {
        const px = b.x + x
        const py = b.y + y
        if (px < W && py < H) predicted[py * W + px] = 255
      }
  const metrics = maskMetrics(predicted, gt)
  const predictedPositive = res.regions.length > 0
  results.push({ i, isCopyMove, predictedPositive, ...metrics })
}

const tp = results.filter((r) => r.isCopyMove && r.predictedPositive).length
const fp = results.filter((r) => !r.isCopyMove && r.predictedPositive).length
const fn = results.filter((r) => r.isCopyMove && !r.predictedPositive).length
const tn = results.filter((r) => !r.isCopyMove && !r.predictedPositive).length
const accuracy = (tp + tn) / results.length
const precision = tp + fp === 0 ? 0 : tp / (tp + fp)
const recall = tp + fn === 0 ? 0 : tp / (tp + fn)
const f1 = precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall)
const positives = results.filter((r) => r.isCopyMove)
const meanIou = positives.reduce((s, r) => s + r.iou, 0) / positives.length
const meanDice = positives.reduce((s, r) => s + r.dice, 0) / positives.length
const meanPixelPrecision = positives.reduce((s, r) => s + r.precision, 0) / positives.length
const meanPixelRecall = positives.reduce((s, r) => s + r.recall, 0) / positives.length

const report = {
  generatedAt: new Date().toISOString(),
  notice: 'Controlled synthetic benchmark - not a research dataset. Ground truth is exact by construction.',
  detector: 'block-matching copy-move (localImageForensics.detectCopyMove)',
  images: results.length,
  classification: {
    tp, fp, fn, tn,
    accuracy: Math.round(accuracy * 1000) / 1000,
    precision: Math.round(precision * 1000) / 1000,
    recall: Math.round(recall * 1000) / 1000,
    f1: Math.round(f1 * 1000) / 1000,
    confusionMatrix: { predictedPositive: { actualPositive: tp, actualNegative: fp }, predictedNegative: { actualPositive: fn, actualNegative: tn } },
  },
  localization: {
    meanIou: Math.round(meanIou * 1000) / 1000,
    meanDice: Math.round(meanDice * 1000) / 1000,
    meanPixelPrecision: Math.round(meanPixelPrecision * 1000) / 1000,
    meanPixelRecall: Math.round(meanPixelRecall * 1000) / 1000,
    note: 'Predicted mask includes both the source and the pasted copy; ground truth marks the pasted region only, so precision is structurally ~0.5.',
  },
  perImage: results.map((r) => ({ image: `controlled-${String(r.i).padStart(2, '0')}`, copyMove: r.isCopyMove, detected: r.predictedPositive, iou: r.iou, dice: r.dice, tp: r.tp, fp: r.fp, fn: r.fn })),
}

writeFileSync(join(frontend, '..', 'docs', 'benchmark-results.json'), JSON.stringify(report, null, 2))
rmSync(tmp, { recursive: true, force: true })

console.log('Controlled copy-move benchmark (20 images: 10 authentic, 10 copy-moved)')
console.log(`Classification: accuracy ${report.classification.accuracy} precision ${report.classification.precision} recall ${report.classification.recall} F1 ${report.classification.f1}`)
console.log(`Confusion matrix: TP ${tp} FP ${fp} FN ${fn} TN ${tn}`)
console.log(`Localisation (positives): IoU ${report.localization.meanIou} Dice ${report.localization.meanDice} pixel-precision ${report.localization.meanPixelPrecision} pixel-recall ${report.localization.meanPixelRecall}`)
console.log('Saved docs/benchmark-results.json')
