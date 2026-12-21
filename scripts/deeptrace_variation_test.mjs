// Repro/diagnostic for DeepTrace: feeds two DIFFERENT images through the real
// Run-UI file input and prints the findings each scan produced, so we can see
// whether the analysis is genuinely input-dependent.
// Usage: node scripts/deeptrace_variation_test.mjs [--url http://127.0.0.1:4173]
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

function parseArgs(argv) {
  const args = {
    url: 'http://127.0.0.1:4173',
    email: 'investigator@cybersleuth.ai',
    password: 'Investigator!2026',
    chrome: process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  }
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--url') args.url = argv[++i] ?? args.url
  }
  return args
}

const args = parseArgs(process.argv.slice(2))
if (!existsSync(args.chrome)) { console.error(`Chrome not found at ${args.chrome}`); process.exit(2) }

const IMAGES = [
  'frontend/public/datasets/india_cases/IN-FORENSIC-007/evidence/original_sample.png',
  'frontend/public/datasets/india_cases/IN-FORENSIC-007/evidence/modified_sample.png',
  'frontend/public/datasets/india_cases/IN-CYBER-002/evidence/screenshot_message.png',
].map((p) => resolve(p))
for (const p of IMAGES) if (!existsSync(p)) { console.error(`Missing image ${p}`); process.exit(2) }

const profile = await mkdtemp(join(tmpdir(), 'cybersleuth-dt-'))
const port = 9346
const chrome = spawn(args.chrome, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
  '--disable-extensions', `--user-data-dir=${profile}`,
  `--remote-debugging-port=${port}`, 'about:blank',
], { stdio: 'ignore' })

const cleanup = async () => {
  chrome.kill()
  await new Promise((r) => setTimeout(r, 800))
  try { await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }) } catch {}
}

async function waitForDevTools() {
  for (let i = 0; i < 60; i += 1) {
    try { const r = await fetch(`http://127.0.0.1:${port}/json/version`); if (r.ok) return } catch {}
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('Chrome did not start')
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

try {
  await waitForDevTools()
  const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(args.url + '/login')}`, { method: 'PUT' })).json()
  const socket = new WebSocket(tab.webSocketDebuggerUrl)
  let nextId = 1
  const pending = new Map()
  const errors = []
  socket.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) reject(new Error(msg.error.message))
      else resolve(msg.result)
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails
      errors.push(d.exception?.description || d.text || 'unknown exception')
    }
  })
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve)
    socket.addEventListener('error', reject)
  })
  const send = (method, params = {}) => {
    const id = nextId++
    socket.send(JSON.stringify({ id, method, params }))
    return new Promise((resolve, reject) => pending.set(id, { resolve, reject }))
  }
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || 'eval failed')
    return result.result.value
  }
  await send('Runtime.enable')
  await send('Page.enable')

  let ready = false
  for (let i = 0; i < 30 && !ready; i += 1) {
    await wait(1000)
    ready = await evaluate(`!!document.querySelector('input[name="email"]')`)
  }
  if (!ready) throw new Error('login form did not render')
  await evaluate(`(() => {
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    const email = document.querySelector('input[name="email"]')
    const password = document.querySelector('input[name="password"]')
    set.call(email, ${JSON.stringify(args.email)})
    email.dispatchEvent(new Event('input', { bubbles: true }))
    set.call(password, ${JSON.stringify(args.password)})
    password.dispatchEvent(new Event('input', { bubbles: true }))
    const form = document.querySelector('form')
    form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    return true
  })()`)
  let token = false
  for (let i = 0; i < 20; i += 1) {
    await wait(1000)
    token = await evaluate(`!!localStorage.getItem('cybersleuth_access_token')`)
    if (token) break
  }
  if (!token) throw new Error('login failed')

  await send('Page.navigate', { url: args.url + '/deeptrace' })
  await wait(6000)

  const results = []
  for (const imagePath of IMAGES) {
    const bytes = readFileSync(imagePath)
    const b64 = bytes.toString('base64')
    const name = imagePath.split(/[\\/]/).pop()
    const mime = name.endsWith('.png') ? 'image/png' : 'image/jpeg'

    // feed the real file input and press Scan Image
    const fed = await evaluate(`(() => {
      const input = document.querySelector('input[type="file"]')
      if (!input) return { ok: false, reason: 'no file input' }
      const b64 = ${JSON.stringify(b64)}
      const raw = atob(b64)
      const arr = new Uint8Array(raw.length)
      for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i)
      const file = new File([arr], ${JSON.stringify(name)}, { type: ${JSON.stringify(mime)} })
      const dt = new DataTransfer()
      dt.items.add(file)
      input.files = dt.files
      input.dispatchEvent(new Event('change', { bubbles: true }))
      return { ok: true, size: arr.length }
    })()`)
    await wait(1500)
    await evaluate(`(() => {
      const btn = Array.from(document.querySelectorAll('button')).find(b => /scan image/i.test(b.textContent))
      if (btn) btn.click()
      return !!btn
    })()`)

    // wait for scan completion (button returns to "Scan Image" and findings appear)
    let done = false
    for (let i = 0; i < 40 && !done; i += 1) {
      await wait(1000)
      done = await evaluate(`(() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => /scan image|scanning/i.test(b.textContent))
        const text = document.body.innerText || ''
        return !!btn && !/scanning/i.test(btn.textContent) && /findings/i.test(text)
      })()`)
    }

    const scraped = await evaluate(`(() => {
      const text = document.body.innerText || ''
      const chipSection = Array.from(document.querySelectorAll('p')).find(p => p.textContent.trim() === 'Text')
      const chips = chipSection ? Array.from(chipSection.parentElement.querySelectorAll('span')).map(s => s.textContent.trim()) : []
      const findingNodes = Array.from(document.querySelectorAll('.max-h-56 > div'))
      const findings = findingNodes.map(n => {
        const ps = Array.from(n.querySelectorAll('p')).map(p => p.textContent.trim())
        return ps[0] + ' :: ' + (ps[1] || '')
      })
      const summaryLine = (text.match(/(\\d+) findings/) || [])[1] || null
      return { chips, findings, findingCount: summaryLine, firstChars: text.slice(0, 160).replace(/\\s+/g, ' ') }
    })()`)
    results.push({ image: name, size: bytes.length, fed, ...scraped })
  }

  console.log(JSON.stringify(results, null, 2))
  const signatures = results.map((r) => JSON.stringify(r.findings))
  const allDifferent = new Set(signatures).size === signatures.length
  console.log('\nAll three scans distinct:', allDifferent)
  console.log('exceptions:', errors.length ? errors.slice(-3) : 'none')
  await cleanup()
  process.exit(allDifferent ? 0 : 1)
} catch (err) {
  console.error('FAIL -', err.message)
  await cleanup()
  process.exit(1)
}
