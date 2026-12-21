// Loads the local build in headless Chrome, logs in, opens /archive (Indian
// Case Archive), verifies the simulation banner, the 10 case packs loaded from
// disk, the pack detail modal (evidence table with SHA-256, expected results,
// actual engine output) and that no render exception occurs.
// Usage: node scripts/archive_page_test.mjs [--url http://127.0.0.1:4173]
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

function parseArgs(argv) {
  const args = {
    url: 'http://127.0.0.1:4173',
    email: 'investigator@cybersleuth.ai',
    password: 'Investigator!2026',
    chrome: process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  }
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i]
    if (a === '--url') args.url = argv[++i] ?? args.url
    else if (a === '--email') args.email = argv[++i] ?? args.email
    else if (a === '--password') args.password = argv[++i] ?? args.password
    else if (a === '--chrome') args.chrome = argv[++i] ?? args.chrome
  }
  return args
}

const args = parseArgs(process.argv.slice(2))
if (!existsSync(args.chrome)) {
  console.error(`Chrome not found at ${args.chrome}`)
  process.exit(2)
}

const profile = await mkdtemp(join(tmpdir(), 'cybersleuth-archive-'))
const port = 9345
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
  const consoleMsgs = []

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
    if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
      consoleMsgs.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '))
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
  console.log('login page loaded')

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
  console.log('logged in:', token)
  if (!token) throw new Error('login failed')

  const before = errors.length
  await send('Page.navigate', { url: args.url + '/archive' })
  await wait(6000)

  const info = await evaluate(`(() => {
    const text = document.body.innerText || ''
    const cards = Array.from(document.querySelectorAll('button')).filter(b => /open pack/i.test(b.textContent))
    return {
      path: location.pathname,
      heading: /indian case archive/i.test(text),
      banner: /educational case simulation/i.test(text) && /synthetic training evidence/i.test(text),
      cards: cards.length,
      caseIds: (text.match(/IN-(CYBER|FORENSIC|FINANCIAL)-\\d{3}/g) || []).length,
      rootChildren: document.getElementById('root')?.childElementCount ?? -1,
      snippet: text.slice(0, 300).replace(/\\s+/g, ' '),
    }
  })()`)
  console.log('archive page:', JSON.stringify(info, null, 2))

  let pass = info.rootChildren > 0 && info.heading && info.banner && info.cards === 10 && info.caseIds >= 10
  if (errors.length > before) {
    console.log('exceptions on load:', errors.slice(before))
    pass = false
  }

  // search filter
  await evaluate(`(() => {
    const input = document.querySelector('input[placeholder*="Search by ID"]')
    if (!input) return false
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    set.call(input, 'jamtara')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  await wait(1000)
  const filtered = await evaluate(`Array.from(document.querySelectorAll('button')).filter(b => /open pack/i.test(b.textContent)).length`)
  console.log('filtered cards for "jamtara":', filtered)
  if (filtered !== 1) pass = false
  await evaluate(`(() => {
    const input = document.querySelector('input[placeholder*="Search by ID"]')
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    set.call(input, '')
    input.dispatchEvent(new Event('input', { bubbles: true }))
    return true
  })()`)
  await wait(800)

  // open the first pack detail
  const modalBefore = errors.length
  await evaluate(`(() => {
    const btn = Array.from(document.querySelectorAll('button')).find(b => /open pack/i.test(b.textContent))
    if (btn) btn.click()
    return !!btn
  })()`)
  let modal = { open: false }
  for (let i = 0; i < 15 && !modal.open; i += 1) {
    await wait(1000)
    modal = await evaluate(`(() => {
      const overlay = document.querySelector('[role="dialog"]')
      if (!overlay) return { open: false }
      const text = (overlay.innerText || '')
      if (/loading case pack/i.test(text)) return { open: false }
      const lower = text.toLowerCase()
      return {
        open: true,
        banner: /educational case simulation/i.test(text) && /not original case exhibit/i.test(text),
        sections: ['Case Overview', 'Verified Public Facts', 'Evidence Inventory',
          'Expected Test Results', 'Engine Analysis', 'Limitations']
          .filter((s) => lower.includes(s.toLowerCase())),
        evidenceRows: overlay.querySelectorAll('tbody tr').length,
        hasSha: /\\b[0-9a-f]{12}…/.test(text),
        engineChips: /completed: \\d+/.test(text) || /not analysed/i.test(text),
        downloadLinks: overlay.querySelectorAll('a[download]').length,
      }
    })()`)
  }
  console.log('pack detail:', JSON.stringify(modal, null, 2))
  if (!modal.open || !modal.banner || modal.sections.length < 6 || modal.evidenceRows < 5 || !modal.hasSha || !modal.engineChips || modal.downloadLinks < 4) pass = false
  if (errors.length > modalBefore) {
    console.log('modal exceptions:', errors.slice(modalBefore))
    pass = false
  }

  // verify a manifest download actually serves bytes from disk
  const fetchCheck = await evaluate(`(async () => {
    const link = Array.from(document.querySelectorAll('a[download]')).find(a => /case_info\\.json/.test(a.getAttribute('href') || ''))
    if (!link) return { ok: false, reason: 'no link' }
    try {
      const res = await fetch(link.href)
      const data = await res.json()
      return { ok: res.ok && !!data.case_id, caseId: data.case_id }
    } catch (e) { return { ok: false, reason: String(e) } }
  })()`)
  console.log('case_info.json fetch:', JSON.stringify(fetchCheck))
  if (!fetchCheck.ok) pass = false

  console.log('console errors/warnings:', consoleMsgs.length ? consoleMsgs.slice(-8) : 'none')
  console.log(pass ? '\nPASS - /archive rendered with 10 packs, detail modal and real downloads.' : '\nFAIL - see above.')
  await cleanup()
  process.exit(pass ? 0 : 1)
} catch (err) {
  console.error('FAIL -', err.message)
  await cleanup()
  process.exit(1)
}
