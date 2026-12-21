// =============================================================================
// Local browser engines - node harness
// =============================================================================
// Bundles the real TS engines with esbuild and runs them on real files:
//   - audio: two different WAV files from the archive
//   - text : the demo notes TXT and chat-export JSON
//   - apk  : two synthetic but structurally valid APK ZIPs (different
//            manifests/dex strings) - no real APK is distributed with the repo
// Verifies each engine returns input-dependent output and prints key metadata.
// Run: node scripts/local_engines_test.mjs
// =============================================================================

import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repo = join(here, '..')
const frontend = join(repo, 'frontend')
const tmp = join(frontend, '.engines-tmp')
const esbuild = join(frontend, 'node_modules', '.bin', 'esbuild.cmd')

for (const entry of ['localApkForensics', 'localAudioForensics', 'localTextForensics']) {
  execSync(
    `"${esbuild}" src/utils/${entry}.ts --bundle --format=cjs --platform=node --outdir=.engines-tmp --out-extension:.js=.cjs`,
    { cwd: frontend, stdio: 'pipe' },
  )
}
const require = createRequire(import.meta.url)
const apkEngine = require(join(tmp, 'localApkForensics.cjs'))
const audioEngine = require(join(tmp, 'localAudioForensics.cjs'))
const textEngine = require(join(tmp, 'localTextForensics.cjs'))

const failures = []
function check(name, ok, detail = '') {
  if (!ok) failures.push(name)
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' - ' + detail : ''}`)
}

// ---------------------------------------------------------------------------
// audio: two different real WAV files must produce different measurements
// ---------------------------------------------------------------------------
const wavA = new Uint8Array(readFileSync(join(frontend, 'public/demo/files/67e1e46323024069829501175733b085-field-call-recording.wav')))
const wavB = new Uint8Array(readFileSync(join(repo, 'backend/datasets/india_cases/IN-CYBER-002/evidence/synthetic_call_sample.wav')))
const audioA = await audioEngine.analyzeAudioBytes(wavA, 'field-call-recording.wav')
const audioB = await audioEngine.analyzeAudioBytes(wavB, 'synthetic_call_sample.wav')
check('audio: A decoded', audioA.metadata.decoded === 'yes', `rms=${audioA.metadata.rms_dbfs} gaps=${audioA.metadata.silence_gaps} jumps=${audioA.metadata.level_jumps}`)
check('audio: B decoded', audioB.metadata.decoded === 'yes', `rms=${audioB.metadata.rms_dbfs} gaps=${audioB.metadata.silence_gaps} jumps=${audioB.metadata.level_jumps}`)
check('audio: outputs differ', JSON.stringify(audioA.metadata) !== JSON.stringify(audioB.metadata))
check('audio: sha256 present', /^[0-9a-f]{64}$/.test(audioA.metadata.sha256))
check('audio: chunk inventory recorded', /fmt/.test(audioA.metadata.chunks) && /data/.test(audioA.metadata.chunks), audioA.metadata.chunks)
check('audio: INFO tags read from LIST chunk', audioB.metadata.info_tags !== 'none', audioB.metadata.info_tags)
check('audio: dynamics recorded', audioA.metadata.crest_db !== undefined && audioA.metadata.bitrate_kbps !== undefined,
  `crest=${audioA.metadata.crest_db} dB bitrate=${audioA.metadata.bitrate_kbps} kbps`)
const nonWav = await audioEngine.analyzeAudioBytes(new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0, 1, 2]), 'mystery.mp3')
check('audio: non-WAV identified, not faked', nonWav.metadata.decoded === 'no' && nonWav.metadata.container === 'MP3', nonWav.summary)

// ---------------------------------------------------------------------------
// text: notes TXT vs chat-export JSON must produce different sections
// ---------------------------------------------------------------------------
const notes = readFileSync(join(frontend, 'public/demo/files/ce351964b183426fa92eccd276464177-case-notes.txt'), 'utf8')
const chatJson = readFileSync(join(frontend, 'public/demo/files/49a3fc0da9804018a4ac38b14ffb2ef2-chat-export-2026-11.json'), 'utf8')
const textA = textEngine.analyzeText(notes, 'case-notes.txt')
const textB = textEngine.analyzeText(chatJson, 'chat-export.json')
check('text: A analysed', textA.findings.length >= 4, `entropy=${textA.metadata.entropy} ts=${textA.metadata.timestamps}`)
check('text: B analysed', textB.findings.length >= 4, `entropy=${textB.metadata.entropy} ts=${textB.metadata.timestamps}`)
check('text: outputs differ', JSON.stringify(textA.metadata) !== JSON.stringify(textB.metadata))
check('text: JSON validity detected', textB.metadata.json_valid === 'true')
check('text: timeline built from timestamps', (textB.timeline || []).length > 0 || textB.metadata.timestamps === '0',
  `B timeline=${(textB.timeline || []).length}`)
const cardText = textEngine.analyzeText('payment card on file: 4111 1111 1111 1111 and a random id 987654321012345', 'payment.txt')
check('text: Luhn validates card-like numbers', cardText.metadata.card_candidates === '2 (1 luhn-valid)', cardText.metadata.card_candidates)
const secretText = textEngine.analyzeText('-----BEGIN RSA PRIVATE KEY-----\nAKIAABCDEFGHIJKLMNOP\n', 'leak.txt')
check('text: secret patterns flagged', /PEM private key/.test(secretText.metadata.secret_patterns) && /AWS access key id/.test(secretText.metadata.secret_patterns), secretText.metadata.secret_patterns)
check('text: encoding profile recorded', ['yes', 'no'].includes(textA.metadata.bom) && textA.metadata.crlf_pct !== undefined)

// ---------------------------------------------------------------------------
// apk: two structurally valid APK ZIPs with different manifests/dex strings
// ---------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()
function crc32(buf) {
  let c = 0xffffffff
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function zip(files) {
  const locals = []
  const centrals = []
  let offset = 0
  for (const f of files) {
    const name = Buffer.from(f.name)
    const data = Buffer.isBuffer(f.data) ? f.data : Buffer.from(f.data)
    const flags = f.flags || 0
    const crc = crc32(data)
    const lh = Buffer.alloc(30)
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(flags, 6)
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22)
    lh.writeUInt16LE(name.length, 26)
    const local = Buffer.concat([lh, name, data])
    const ch = Buffer.alloc(46)
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6)
    ch.writeUInt16LE(flags, 8)
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24)
    ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(offset, 42)
    centrals.push(Buffer.concat([ch, name]))
    locals.push(local)
    offset += local.length
  }
  const cd = Buffer.concat(centrals)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(files.length, 8); eocd.writeUInt16LE(files.length, 10)
  eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(offset, 16)
  return new Uint8Array(Buffer.concat([...locals, cd, eocd]))
}
function stringPool(strings) {
  const parts = []
  const offsets = []
  let dataLen = 0
  for (const s of strings) {
    const b = Buffer.from(s, 'utf8')
    const chunk = Buffer.concat([Buffer.from([b.length, b.length]), b, Buffer.from([0])])
    offsets.push(dataLen)
    parts.push(chunk)
    dataLen += chunk.length
  }
  const offsetsBuf = Buffer.alloc(strings.length * 4)
  offsets.forEach((o, i) => offsetsBuf.writeUInt32LE(o, i * 4))
  const stringsData = Buffer.concat(parts)
  const headerSize = 28
  const stringsStart = headerSize + offsetsBuf.length
  const head = Buffer.alloc(headerSize)
  head.writeUInt16LE(0x0001, 0); head.writeUInt16LE(headerSize, 2)
  head.writeUInt32LE(stringsStart + stringsData.length, 4)
  head.writeUInt32LE(strings.length, 8); head.writeUInt32LE(0x100, 16)
  head.writeUInt32LE(stringsStart, 20)
  return Buffer.concat([head, offsetsBuf, stringsData])
}
function manifestXml(strings) {
  const pool = stringPool(strings)
  const head = Buffer.alloc(8)
  head.writeUInt16LE(0x0003, 0); head.writeUInt16LE(8, 2); head.writeUInt32LE(8 + pool.length, 4)
  return Buffer.concat([head, pool])
}
function dexWith(strings, counts = { strings: 42, methods: 17, classes: 5 }) {
  const header = Buffer.alloc(112)
  header.write('dex\n035\0', 0, 'binary')
  header.writeUInt32LE(counts.strings, 56)
  header.writeUInt32LE(9, 64)
  header.writeUInt32LE(counts.methods, 88)
  header.writeUInt32LE(counts.classes, 96)
  return Buffer.concat([header, ...strings.map((s) => Buffer.concat([Buffer.from(s, 'ascii'), Buffer.from([0])]))])
}

const manifestA = ['android.permission.INTERNET', 'android.permission.ACCESS_FINE_LOCATION',
  'com.synth.tracker.MainActivity', 'com.synth.tracker.LocationService', 'com.synth.tracker.Receiver']
const manifestB = ['android.permission.INTERNET', 'android.permission.SEND_SMS', 'android.permission.READ_SMS',
  'android.permission.READ_CONTACTS', 'android.permission.CAMERA', 'android.permission.RECORD_AUDIO',
  'android.permission.READ_PHONE_STATE', 'android.permission.SYSTEM_ALERT_WINDOW',
  'com.synth.smsx.MainActivity', 'com.synth.smsx.SmsService']

const apkA = zip([
  { name: 'AndroidManifest.xml', data: manifestXml(manifestA) },
  { name: 'classes.dex', data: dexWith(['Landroid/location/LocationManager;', 'http://api.synth-a.invalid/v1', 'normal code string here']) },
  { name: 'META-INF/CERT.RSA', data: Buffer.from('fake-cert-a'.repeat(8)) },
  { name: 'res/layout/main.xml', data: Buffer.from('<xml/>') },
])
const apkB = zip([
  { name: 'AndroidManifest.xml', data: manifestXml(manifestB) },
  { name: 'classes.dex', data: dexWith(['Landroid/telephony/SmsManager;', 'Ljava/lang/Runtime;->exec', 'Ldalvik/system/DexClassLoader;', 'http://c2.synth-b.invalid/gate', '192.0.2.55'], { strings: 120, methods: 88, classes: 33 }) },
  { name: 'classes2.dex', data: dexWith(['Landroid/provider/ContactsContract;', 'getDeviceId'], { strings: 30, methods: 12, classes: 4 }) },
  { name: 'META-INF/CERT.RSA', data: Buffer.from('fake-cert-b'.repeat(8)) },
  { name: 'assets/payload.bin', data: Buffer.from('APK Sig Block 42 fake marker') },
  { name: 'res/raw/hidden.dat', data: Buffer.from('x'.repeat(64)), flags: 1 },
])

const apkResultA = await apkEngine.analyzeApkBytes(apkA, 'synth-a.apk')
const apkResultB = await apkEngine.analyzeApkBytes(apkB, 'synth-b.apk')
check('apk: A parsed', apkResultA.metadata.zip_entries === '4', `entries=${apkResultA.metadata.zip_entries} perms=${apkResultA.metadata.permissions} band=${apkResultA.metadata.review_band}`)
check('apk: B parsed', apkResultB.metadata.zip_entries === '6', `entries=${apkResultB.metadata.zip_entries} dex=${apkResultB.metadata.dex_files} perms=${apkResultB.metadata.permissions} band=${apkResultB.metadata.review_band}`)
check('apk: package candidates differ', apkResultA.metadata.package_candidate !== apkResultB.metadata.package_candidate,
  `${apkResultA.metadata.package_candidate} vs ${apkResultB.metadata.package_candidate}`)
check('apk: permissions differ', apkResultA.metadata.permissions !== apkResultB.metadata.permissions,
  `${apkResultA.metadata.permissions} vs ${apkResultB.metadata.permissions}`)
check('apk: network indicators in B', Number(apkResultB.metadata.network_indicators) > 0, apkResultB.metadata.network_indicators)
check('apk: dynamic code found in B only', Number(apkResultB.metadata.dynamic_code_refs) > 0 && apkResultA.metadata.dynamic_code_refs === '0')
check('apk: review bands differ', apkResultA.metadata.review_band !== apkResultB.metadata.review_band,
  `${apkResultA.metadata.review_band} vs ${apkResultB.metadata.review_band}`)
check('apk: sha256 present', /^[0-9a-f]{64}$/.test(apkResultA.metadata.sha256))
check('apk: dex header stats parsed', Number(apkResultB.metadata.dex_classes) === 37 && Number(apkResultB.metadata.dex_methods) === 100,
  `classes=${apkResultB.metadata.dex_classes} methods=${apkResultB.metadata.dex_methods} versions=${apkResultB.metadata.dex_versions}`)
check('apk: signing block detected in B only', apkResultB.metadata.signing_block === 'v2/v3' && apkResultA.metadata.signing_block === 'none')
check('apk: encrypted entry flagged', apkResultB.metadata.encrypted_entries === '1' && apkResultA.metadata.encrypted_entries === '0')
check('apk: asset/res breakdown', apkResultB.metadata.asset_entries === '1' && Number(apkResultB.metadata.res_entries) === 1,
  `assets=${apkResultB.metadata.asset_entries} res=${apkResultB.metadata.res_entries}`)
check('apk: dex versions recorded', apkResultB.metadata.dex_versions === '035')
let rejected = false
try { await apkEngine.analyzeApkBytes(zip([{ name: 'readme.txt', data: Buffer.from('plain zip') }]), 'plain.zip') } catch { rejected = true }
check('apk: plain ZIP rejected honestly', rejected)

console.log('\n' + (failures.length === 0 ? 'ALL LOCAL ENGINE CHECKS PASSED' : `FAILURES: ${failures.join(', ')}`))
process.exit(failures.length === 0 ? 0 : 1)
