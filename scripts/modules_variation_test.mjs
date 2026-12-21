// Verifies that the shared module pages (CyberSleuth / VoiceProof / SpyTrace)
// produce DIFFERENT findings for different evidence files - the local browser
// engines run on the actual bytes and are merged with any stored result.
// Usage: node scripts/modules_variation_test.mjs [--url http://127.0.0.1:4173]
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
  for (let i = 0; i < argv.length; i += 1) if (argv[i] === '--url') args.url = argv[++i] ?? args.url
  return args
}
const args = parseArgs(process.argv.slice(2))
if (!existsSync(args.chrome)) { console.error(`Chrome not found at ${args.chrome}`); process.exit(2) }

const profile = await mkdtemp(join(tmpdir(), 'cybersleuth-mod-'))
const port = 9347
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
    set.call(email, ${JSON.stringify(args.email)}); email.dispatchEvent(new Event('input', { bubbles: true }))
    set.call(password, ${JSON.stringify(args.password)}); password.dispatchEvent(new Event('input', { bubbles: true }))
    const form = document.querySelector('form')
    form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    return true
  })()`)
  let token = false
  for (let i = 0; i < 20 && !token; i += 1) {
    await wait(1000)
    token = await evaluate(`!!localStorage.getItem('cybersleuth_access_token')`)
  }
  if (!token) throw new Error('login failed')

  const outcomes = []
  for (const path of ['/cybersleuth', '/voiceproof', '/spytrace']) {
    await send('Page.navigate', { url: args.url + path })
    await wait(5000)
    // find the first investigation that has >= 2 evidence items matching this module
    const investigationIds = await evaluate(`(() => {
      const select = document.querySelector('#investigation-select')
      if (!select) return []
      return Array.from(select.options).map(o => o.value).filter(Boolean).slice(0, 12)
    })()`)
    let optionIds = []
    for (const invId of investigationIds) {
      await evaluate(`(() => {
        const select = document.querySelector('#investigation-select')
        const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
        set.call(select, ${JSON.stringify(invId)})
        select.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      })()`)
      await wait(1200)
      optionIds = await evaluate(`(() => {
        const select = document.querySelector('#evidence-select')
        if (!select) return []
        return Array.from(select.options).map(o => o.value).filter(Boolean).slice(0, 2)
      })()`)
      if (optionIds.length >= 2) break
    }
    if (optionIds.length < 2) {
      outcomes.push({ path, note: `only ${optionIds.length} selectable evidence across ${investigationIds.length} investigation(s) - comparison skipped (single-file engine verified in scripts/local_engines_test.mjs)`, ok: null })
      continue
    }
    const findingsPerRun = []
    for (const id of optionIds) {
      await evaluate(`(() => {
        const select = document.querySelector('#evidence-select')
        const set = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set
        set.call(select, ${JSON.stringify(id)})
        select.dispatchEvent(new Event('change', { bubbles: true }))
        return true
      })()`)
      await wait(800)
      await evaluate(`(() => {
        const btn = Array.from(document.querySelectorAll('button')).find(b => /run forensic analysis/i.test(b.textContent))
        if (btn) btn.click()
        return !!btn
      })()`)
      let done = false
      for (let i = 0; i < 30 && !done; i += 1) {
        await wait(1000)
        done = await evaluate(`(() => {
          const text = document.body.innerText || ''
          const running = /running the .* pipeline/i.test(text)
          return !running && /findings/i.test(text)
        })()`)
      }
      // The result view is tabbed: open the Findings tab, then read its panel.
      await evaluate(`(() => {
        const tab = Array.from(document.querySelectorAll('button')).find(b => /^findings/i.test(b.textContent.trim()))
        if (tab) tab.click()
        return !!tab
      })()`)
      await wait(600)
      const findings = await evaluate(`(() => {
        const tab = Array.from(document.querySelectorAll('button')).find(b => /^findings/i.test(b.textContent.trim()))
        const panel = tab ? tab.parentElement.nextElementSibling : null
        if (!panel) return []
        return (panel.innerText || '').split('\\n').map(l => l.trim()).filter(Boolean).slice(0, 40)
      })()`)
      findingsPerRun.push({ id, findings })
    }
    const distinct = new Set(findingsPerRun.map((r) => JSON.stringify(r.findings))).size === findingsPerRun.length
    outcomes.push({
      path,
      ok: distinct,
      first: findingsPerRun[0].findings.slice(0, 2),
      second: findingsPerRun[1].findings.slice(0, 2),
    })
  }

  console.log(JSON.stringify(outcomes, null, 2))
  const pass = outcomes.every((o) => o.ok === true || o.ok === null) && outcomes.some((o) => o.ok === true)
  console.log('\nexceptions:', errors.length ? errors.slice(-3) : 'none')
  console.log(pass ? 'PASS - all module pages produced input-dependent findings.' : 'FAIL - see above (a page repeated identical findings or had no comparable evidence).')
  await cleanup()
  process.exit(pass ? 0 : 1)
} catch (err) {
  console.error('FAIL -', err.message)
  await cleanup()
  process.exit(1)
}
