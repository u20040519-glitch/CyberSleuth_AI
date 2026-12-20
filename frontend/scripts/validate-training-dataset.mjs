// =============================================================================
// CYBERSLEUTH AI - Training dataset validation runner
// =============================================================================
// For every file in public/training-datasets:
//   1. Recompute SHA-256 and compare with the manifest (integrity check).
//   2. Run the deterministic local engine for its type (text / wav).
//   3. Record PASS/FAIL and print a summary.
//
// This validates deterministic processing - it is NOT model training.
//
// Run: node scripts/validate-training-dataset.mjs
// =============================================================================

import { execSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, rmSync, existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const frontend = join(here, '..')
const tmp = join(frontend, '.validation-tmp')

execSync(
  `"${join(frontend, 'node_modules', '.bin', 'esbuild.cmd')}" src/utils/localTextForensics.ts src/utils/localAudioForensics.ts --bundle --format=cjs --platform=node --outdir=.validation-tmp --out-extension:.js=.cjs`,
  { cwd: frontend, stdio: 'pipe' },
)
const require = createRequire(import.meta.url)
const textEngine = require(join(tmp, 'localTextForensics.cjs'))
const audioEngine = require(join(tmp, 'localAudioForensics.cjs'))

const root = join(frontend, 'public', 'training-datasets')
const cases = readdirSync(root).filter((d) => existsSync(join(root, d, 'metadata', 'manifest.json')))

const results = []
for (const slug of cases) {
  const manifest = JSON.parse(readFileSync(join(root, slug, 'metadata', 'manifest.json'), 'utf8'))
  for (const f of manifest.files) {
    const abs = join(frontend, 'public', f.path.split('/').slice(0).join('/'))
    let entry = { file: `${slug}/${f.filename}`, type: f.mime, integrity: 'FAIL', engine: 'n/a', detail: '' }
    try {
      const bytes = readFileSync(abs)
      const sha = createHash('sha256').update(bytes).digest('hex')
      entry.integrity = sha === f.sha256 ? 'PASS' : 'FAIL'
      const t0 = Date.now()
      if (f.mime === 'audio/wav') {
        const info = audioEngine.analyzeWavBytes(new Uint8Array(bytes))
        entry.engine = info.sampleRate === 8000 && Math.abs(info.duration - 1.5) < 0.01 ? 'PASS' : 'FAIL'
        entry.detail = `${info.duration}s @ ${info.sampleRate}Hz RMS ${info.rmsDbfs}dBFS`
      } else if (f.mime.startsWith('text/') || f.mime === 'application/json') {
        const res = textEngine.analyzeText(bytes.toString('utf8'), f.filename)
        entry.engine = res.status === 'completed' && res.findings.length > 0 ? 'PASS' : 'FAIL'
        entry.detail = `entropy ${res.metadata.entropy}, ioc types ${res.metadata.ioc_types}`
      } else {
        entry.engine = 'SKIP (binary container verified by integrity only)'
      }
      entry.ms = Date.now() - t0
    } catch (err) {
      entry.detail = String(err?.message || err)
    }
    results.push(entry)
  }
}

rmSync(tmp, { recursive: true, force: true })

const total = results.length
const integrityPass = results.filter((r) => r.integrity === 'PASS').length
const engineRuns = results.filter((r) => r.engine === 'PASS' || r.engine === 'FAIL')
const enginePass = results.filter((r) => r.engine === 'PASS').length
const skipped = results.filter((r) => r.engine.startsWith('SKIP')).length

for (const r of results.filter((r) => r.integrity !== 'PASS' || r.engine === 'FAIL')) {
  console.log(`FAIL ${r.file} [${r.type}] integrity=${r.integrity} engine=${r.engine} ${r.detail}`)
}

console.log('')
console.log(`files: ${total} | integrity PASS: ${integrityPass}/${total}`)
console.log(`engine runs: ${engineRuns.length} | PASS: ${enginePass} | FAIL: ${engineRuns.length - enginePass} | skipped (binary): ${skipped}`)
console.log(`test pass rate: ${Math.round(((integrityPass + enginePass) / (total + engineRuns.length)) * 100)}%`)
process.exit(integrityPass === total && enginePass === engineRuns.length ? 0 : 1)
