// Loads the local build in headless Chrome, logs in, opens /reports and
// reports any console errors or render exceptions plus what the page shows.
// Usage: node scripts/reports_page_test.mjs [--url http://127.0.0.1:4173]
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

const profile = await mkdtemp(join(tmpdir(), 'cybersleuth-reports-'))
const port = 9344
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

  // wait for login form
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

  // navigate to /reports
  const before = errors.length
  await send('Page.navigate', { url: args.url + '/reports' })
  await wait(5000)

  const info = await evaluate(`(() => {
    const text = document.body.innerText || ''
    return {
      path: location.pathname,
      heading: !!Array.from(document.querySelectorAll('h2,h3')).find(h => /forensic reports/i.test(h.textContent)),
      textLen: text.length,
      snippet: text.slice(0, 400).replace(/\\s+/g, ' '),
      rootChildren: document.getElementById('root')?.childElementCount ?? -1,
      cards: Array.from(document.querySelectorAll('button')).filter(b => b.textContent.trim() === 'View').length,
      stats: (text.match(/(\\d+)\\s+TOTAL REPORTS/i) || [])[1] || null,
    }
  })()`)

  console.log('page info:', JSON.stringify(info, null, 2))
  console.log('exceptions:', errors.length ? errors.slice(before) : 'none')
  console.log('console errors/warnings:', consoleMsgs.length ? consoleMsgs.slice(-8) : 'none')

  let pass = info.rootChildren > 0 && info.heading && errors.length === before

  // 2. open the preview dialog on the first report
  const previewBefore = errors.length
  await evaluate(`(() => {
    const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'View')
    if (btn) btn.click()
    return !!btn
  })()`)
  await wait(3000)
  const preview = await evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]')
    if (!dialog) return { open: false }
    const text = (dialog.innerText || '').toLowerCase()
    return {
      open: true,
      sections: ['Case Overview', 'Evidence Inventory', 'Evidence Hashes', 'Chain of Custody',
        'Findings', 'Timeline', 'Correlation Results', 'Limitations', 'Examiner Notes',
        'Conclusion', 'Appendices'].filter((s) => text.includes(s.toLowerCase())),
      honesty: /not available|not analysed/.test(text),
      naCount: (text.match(/not available|not analysed/gi) || []).length,
      naLines: (document.querySelector('[role="dialog"]')?.innerText || '').split('\\n').filter((l) => /not available|not analysed/i.test(l)).slice(0, 12),
      sectionCount: document.querySelectorAll('[role="dialog"] section').length,
      disclaimer: /never invented|not invented/.test(text),
    }
  })()`)
  console.log('preview:', JSON.stringify(preview))
  if (!preview.open || preview.sections.length < 11 || !preview.honesty) pass = false
  if (errors.length > previewBefore) {
    console.log('preview exceptions:', errors.slice(previewBefore))
    pass = false
  }

  // 3. download the PDF from the preview footer and verify a real PDF arrives
  const downloadDir = join(profile, 'downloads')
  await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir })
  const dlBefore = errors.length
  await evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]')
    const btn = dialog && Array.from(dialog.querySelectorAll('button')).find(b => /Download PDF/.test(b.textContent))
    if (btn) btn.click()
    return !!btn
  })()`)
  let downloaded = null
  for (let i = 0; i < 15 && !downloaded; i += 1) {
    await wait(1000)
    try {
      const files = await (await import('node:fs/promises')).readdir(downloadDir)
      const pdf = files.find((f) => f.endsWith('.pdf'))
      if (pdf) {
        const data = await (await import('node:fs/promises')).readFile(join(downloadDir, pdf))
        downloaded = { file: pdf, validHeader: data.subarray(0, 5).toString() === '%PDF-', size: data.length }
      }
    } catch {}
  }
  console.log('download:', JSON.stringify(downloaded))
  if (!downloaded || !downloaded.validHeader || downloaded.size < 500) pass = false
  if (errors.length > dlBefore) {
    console.log('download exceptions:', errors.slice(dlBefore))
    pass = false
  }

  // 4. open the LAST report (a library case with real training-dataset files)
  //    and verify the local engine pass adds analysis content.
  const lastBefore = errors.length
  await evaluate(`(() => {
    const close = Array.from(document.querySelectorAll('[role="dialog"] button')).find(b => /close/i.test(b.textContent))
    if (close) close.click()
    return true
  })()`)
  await wait(1200)
  const viewCount = await evaluate(`(() => {
    const btns = Array.from(document.querySelectorAll('button')).filter(b => b.textContent.trim() === 'View')
    if (btns.length) btns[btns.length - 1].click()
    return btns.length
  })()`)
  await wait(10000)
  const lastPreview = await evaluate(`(() => {
    const dialog = document.querySelector('[role="dialog"]')
    if (!dialog) return { open: false }
    const text = dialog.innerText || ''
    return {
      open: true,
      naCount: (text.match(/not available|not analysed/gi) || []).length,
      localModules: (text.match(/\\(local\\)/g) || []).length,
      completedLine: (text.match(/(\\d+) completed analysis result\\(s\\)/) || [])[1] || null,
      hasTimeline: /merged from module analyses/.test(text),
      length: text.length,
    }
  })()`)
  console.log('last report preview:', JSON.stringify(lastPreview), 'viewButtons:', viewCount)
  if (!lastPreview.open || !lastPreview.localModules || lastPreview.localModules < 1) {
    console.log('last report did not include local engine analyses')
    pass = false
  }
  if (errors.length > lastBefore) {
    console.log('last preview exceptions:', errors.slice(lastBefore))
    pass = false
  }

  console.log(pass ? '\nPASS - /reports rendered, preview opened, PDF downloaded.' : '\nFAIL - see above.')
  await cleanup()
  process.exit(pass ? 0 : 1)
} catch (err) {
  console.error('FAIL -', err.message)
  await cleanup()
  process.exit(1)
}
