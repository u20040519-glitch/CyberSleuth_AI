// =============================================================================
// CYBERSLEUTH AI - Local text forensics engine (browser + node-testable)
// =============================================================================
// Deterministic analysis of text-like evidence (TXT/CSV/JSON/logs): Shannon
// entropy, IOC extraction, extracted timestamps -> timeline, log-level
// census, script/exec indicators, base64 blobs, structural checks and
// indicator keywords. Every finding is a measurement of the text itself -
// never a malware verdict.
// =============================================================================

import { sha256Hex } from './localImageForensics'

export interface TextFinding {
  label: string
  detail: string
  method: 'measured' | 'heuristic'
  severity: 'info' | 'warning' | 'danger'
}

export interface TextTimelineEvent {
  timestamp: string
  label: string
}

export interface TextScanResult {
  status: 'completed'
  engine: 'local-text'
  sha256?: string
  summary: string
  findings: TextFinding[]
  limitations: string[]
  metadata: Record<string, string>
  timeline?: TextTimelineEvent[]
}

const IOC_PATTERNS: { name: string; regex: RegExp }[] = [
  { name: 'IPv4', regex: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g },
  { name: 'URL', regex: /https?:\/\/[^\s"'<>)]+/g },
  { name: 'email', regex: /[\w.+-]+@[\w-]+\.[\w.-]+/g },
  { name: 'domain', regex: /\b(?:[a-z0-9-]+\.)+(?:com|net|org|io|in|biz|info|example|ru|cn)\b/gi },
  { name: 'sha256', regex: /\b[a-f0-9]{64}\b/gi },
  { name: 'md5', regex: /\b[a-f0-9]{32}\b/gi },
]

// Indicator KEYWORDS are only names found in the text - not detections.
const INDICATOR_WORDS = [
  'phishing', 'malware', 'ransomware', 'suspicious', 'unauthorized', 'unauthorised',
  'fraud', 'exfil', 'credential', 'password', 'macro', 'anomaly', 'warning', 'error',
]

const SCRIPT_TOKENS = [
  'eval(', 'exec(', 'powershell', 'cmd.exe', 'os.system', 'subprocess',
  '/bin/sh', 'base64 -d', 'chmod +x', 'rm -rf', 'Invoke-WebRequest', 'certutil',
]

const TIMESTAMP_PATTERNS: RegExp[] = [
  /\b(20\d{2}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\b/g,
  /\b(\d{1,2}[/-]\d{1,2}[/-]\d{4}(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?)\b/g,
]

/** Shannon entropy in bits per character. */
export function shannonEntropy(text: string): number {
  if (!text) return 0
  const counts = new Map<string, number>()
  for (const ch of text) counts.set(ch, (counts.get(ch) || 0) + 1)
  let h = 0
  for (const n of counts.values()) {
    const p = n / text.length
    h -= p * Math.log2(p)
  }
  return Math.round(h * 1000) / 1000
}

export function extractIocs(text: string): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const { name, regex } of IOC_PATTERNS) {
    const matches = text.match(regex)
    if (matches) out[name] = [...new Set(matches)].slice(0, 50)
  }
  return out
}

/** Pull timestamp-like strings with their line context (up to 50 events). */
export function extractTimeline(text: string): TextTimelineEvent[] {
  const events: TextTimelineEvent[] = []
  const seen = new Set<string>()
  const lines = text.split(/\r?\n/)
  for (const line of lines) {
    for (const pattern of TIMESTAMP_PATTERNS) {
      pattern.lastIndex = 0
      const match = pattern.exec(line)
      if (!match) continue
      const timestamp = match[1]
      const key = `${timestamp}|${line.slice(0, 60)}`
      if (seen.has(key)) continue
      seen.add(key)
      events.push({ timestamp, label: line.trim().slice(0, 100) })
      if (events.length >= 50) return events
      break // one timestamp per line is enough for the timeline
    }
  }
  return events
}

/** Luhn checksum - true for well-formed payment-card numbers. */
export function luhnValid(digits: string): boolean {
  let sum = 0
  let alt = false
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i])
    if (alt) {
      n *= 2
      if (n > 9) n -= 9
    }
    sum += n
    alt = !alt
  }
  return sum % 10 === 0
}

/** Card-number-like sequences, each validated with Luhn. */
export function findCardNumbers(text: string): { candidate: string; valid: boolean }[] {
  const matches = text.match(/\b(?:\d[ -]?){12,18}\d\b/g) || []
  return [...new Set(matches)].map((raw) => {
    const digits = raw.replace(/\D/g, '')
    return { candidate: raw.trim(), valid: digits.length >= 13 && digits.length <= 19 && luhnValid(digits) }
  })
}

const SECRET_PATTERNS: { name: string; regex: RegExp }[] = [
  { name: 'PEM private key', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { name: 'JWT', regex: /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{6,}\b/g },
  { name: 'AWS access key id', regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: 'Google API key', regex: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { name: 'UPI id', regex: /\b[\w.-]{2,}@(?:okhdfcbank|oksbi|okaxis|okicici|ybl|paytm|upi)\b/gi },
]

function jsonDepth(value: unknown, depth = 1): number {
  if (Array.isArray(value)) return value.length === 0 ? depth : Math.max(...value.map((v) => jsonDepth(v, depth + 1)))
  if (value && typeof value === 'object') {
    const values = Object.values(value as Record<string, unknown>)
    return values.length === 0 ? depth : Math.max(...values.map((v) => jsonDepth(v, depth + 1)))
  }
  return depth
}

export function analyzeText(text: string, filename = 'evidence.txt'): TextScanResult {
  const lines = text.split(/\r?\n/)
  const nonEmpty = lines.filter((l) => l.trim().length > 0)
  const entropy = shannonEntropy(text)
  const iocs = extractIocs(text)
  const lower = text.toLowerCase()
  const wordHits = INDICATOR_WORDS.map((w) => ({ word: w, count: lower.split(w).length - 1 })).filter((h) => h.count > 0)
  const timeline = extractTimeline(text)

  const longestLine = lines.reduce((m, l) => Math.max(m, l.length), 0)
  const controlChars = [...text].filter((ch) => ch.charCodeAt(0) < 9 || (ch.charCodeAt(0) > 13 && ch.charCodeAt(0) < 32)).length
  const nonAscii = [...text].filter((ch) => ch.charCodeAt(0) > 127).length
  const nonAsciiRatio = text.length ? Math.round((nonAscii / text.length) * 1000) / 10 : 0

  const logLevels = ['FATAL', 'ERROR', 'WARN', 'INFO', 'DEBUG', 'TRACE'].map((level) => ({
    level,
    count: (text.match(new RegExp(`\\b${level}`, 'gi')) || []).length,
  })).filter((l) => l.count > 0)

  const scriptTokens = SCRIPT_TOKENS.map((token) => ({ token, count: lower.split(token.toLowerCase()).length - 1 })).filter((t) => t.count > 0)
  const base64Runs = (text.match(/[A-Za-z0-9+/]{60,}={0,2}/g) || []).length

  // Encoding profile
  const hasBom = text.charCodeAt(0) === 0xfeff
  const crlfCount = (text.match(/\r\n/g) || []).length
  const lfCount = (text.match(/\n/g) || []).length
  const crlfRatio = lfCount === 0 ? 0 : Math.round((crlfCount / lfCount) * 100)
  const nulBytes = (text.match(/\x00/g) || []).length

  // Secret-material and card-like patterns (indicators only).
  const secretHits = SECRET_PATTERNS.map((p) => ({ name: p.name, count: (text.match(p.regex) || []).length })).filter((p) => p.count > 0)
  const cardCandidates = findCardNumbers(text)
  const validCards = cardCandidates.filter((c) => c.valid)

  // Repeated lines
  const lineCounts = new Map<string, number>()
  for (const line of nonEmpty) {
    const trimmed = line.trim().slice(0, 160)
    lineCounts.set(trimmed, (lineCounts.get(trimmed) || 0) + 1)
  }
  const repeated = [...lineCounts.entries()].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]).slice(0, 3)

  const findings: TextFinding[] = [
    {
      label: 'Structure',
      detail: `${nonEmpty.length} non-empty lines, ${text.length} characters, ${new Set(text.split(/\s+/)).size} distinct tokens, longest line ${longestLine}, non-ASCII ${nonAsciiRatio}%${controlChars > 0 ? `, ${controlChars} control character(s)` : ''}.`,
      method: 'measured',
      severity: 'info',
    },
    {
      label: 'Shannon entropy',
      detail: `${entropy} bits/char. Above ~7.5 usually means packed/encrypted or base64-like content; ordinary logs sit around 4-5.`,
      method: 'measured',
      severity: entropy > 7.5 ? 'warning' : 'info',
    },
  ]

  const iocNames = Object.keys(iocs)
  findings.push({
    label: 'Indicators of compromise (IOC patterns)',
    detail: iocNames.length === 0
      ? 'No IP/URL/email/domain/hash patterns found.'
      : iocNames.map((n) => `${n}: ${iocs[n].length} unique (e.g. ${iocs[n][0].slice(0, 60)})`).join(' · '),
    method: 'measured',
    severity: 'info',
  })

  findings.push({
    label: 'Extracted timestamps',
    detail: timeline.length === 0
      ? 'No timestamp-like strings found - no timeline could be built.'
      : `${timeline.length} timestamped line(s); first "${timeline[0].timestamp}", last "${timeline[timeline.length - 1].timestamp}".`,
    method: 'measured',
    severity: 'info',
  })

  if (logLevels.length > 0) {
    findings.push({
      label: 'Log-level census',
      detail: logLevels.map((l) => `${l.level} ×${l.count}`).join(', ') + '. Counts are lexical matches, not severity judgements.',
      method: 'measured',
      severity: logLevels.some((l) => l.level === 'FATAL' || l.level === 'ERROR') ? 'warning' : 'info',
    })
  }

  if (scriptTokens.length > 0) {
    findings.push({
      label: 'Script / command indicators',
      detail: scriptTokens.map((t) => `${t.token} ×${t.count}`).join(', ') + '. These are code-looking strings in the text - not proof of execution.',
      method: 'heuristic',
      severity: 'warning',
    })
  }
  if (base64Runs > 0) {
    findings.push({
      label: 'Long base64-like runs',
      detail: `${base64Runs} run(s) of 60+ base64 characters - could be an embedded payload, key material or just a long ID.`,
      method: 'measured',
      severity: 'warning',
    })
  }

  findings.push({
    label: 'Encoding profile',
    detail: `${hasBom ? 'UTF-8 BOM present' : 'No BOM'}, ${crlfRatio}% CRLF line endings, ${nulBytes} NUL byte(s)${nulBytes > 0 ? ' - embedded binary content?' : ''}.${repeated.length > 0 ? ` Most repeated line ×${repeated[0][1]}: "${repeated[0][0].slice(0, 60)}".` : ''}`,
    method: 'measured',
    severity: nulBytes > 0 ? 'warning' : 'info',
  })

  findings.push({
    label: 'Secret-material patterns',
    detail: secretHits.length === 0
      ? 'No private-key/JWT/AWS/API-key/UPI patterns found.'
      : secretHits.map((s) => `${s.name} ×${s.count}`).join(', ') + '. Pattern presence is an indicator - verify before handling.',
    method: 'measured',
    severity: secretHits.length > 0 ? 'danger' : 'info',
  })

  findings.push({
    label: 'Card-number-like sequences (Luhn)',
    detail: cardCandidates.length === 0
      ? 'No 13-19 digit sequences found.'
      : `${cardCandidates.length} candidate(s), ${validCards.length} pass the Luhn checksum${validCards.length > 0 ? ` (e.g. ${validCards[0].candidate.slice(0, 8)}…)` : ''}. Luhn-valid numbers may be real payment-card data.`,
    method: 'heuristic',
    severity: validCards.length > 0 ? 'danger' : 'info',
  })

  const jsonValid = (() => {
    if (!/\.json$/i.test(filename) && !text.trim().startsWith('{') && !text.trim().startsWith('[')) return null
    try { JSON.parse(text); return true } catch { return false }
  })()
  if (jsonValid !== null) {
    let jsonShape = ''
    if (jsonValid) {
      try {
        const parsed = JSON.parse(text)
        if (Array.isArray(parsed)) jsonShape = ` array with ${parsed.length} element(s), depth ${jsonDepth(parsed)}`
        else if (parsed && typeof parsed === 'object') jsonShape = ` object with ${Object.keys(parsed).length} top-level key(s): ${Object.keys(parsed).slice(0, 8).join(', ')}; depth ${jsonDepth(parsed)}`
      } catch { /* unreachable */ }
    }
    findings.push({
      label: 'JSON validity',
      detail: jsonValid ? `Parses as valid JSON${jsonShape}.` : 'Declared/looks like JSON but does not parse - truncated or malformed.',
      method: 'measured',
      severity: jsonValid ? 'info' : 'warning',
    })
  }

  if (/\.csv$/i.test(filename)) {
    const rows = nonEmpty.filter((l) => !l.startsWith('#'))
    const columnCounts = rows.slice(1).map((l) => l.split(',').length)
    const inconsistent = columnCounts.filter((c) => c !== (columnCounts[0] ?? 0)).length
    const headers = (rows[0] || '').split(',').map((h) => h.trim())
    const body = rows.slice(1, 51).map((l) => l.split(','))
    const profile = headers.slice(0, 8).map((h, i) => {
      const values = body.map((r) => (r[i] || '').trim()).filter(Boolean)
      const numeric = values.filter((v) => /^-?\d+(?:\.\d+)?$/.test(v)).length
      return `${h || `col${i}`}: ${new Set(values).size} distinct${values.length > 0 ? `, ${Math.round((numeric / values.length) * 100)}% numeric` : ''}`
    })
    findings.push({
      label: 'CSV shape',
      detail: `${Math.max(0, rows.length - 1)} data rows, ${headers.length} header columns${inconsistent > 0 ? `, ${inconsistent} row(s) with a different column count (ragged rows)` : ', consistent column count'}. Column profile: ${profile.join(' · ')}.`,
      method: 'measured',
      severity: inconsistent > 0 ? 'warning' : 'info',
    })
  }

  if (wordHits.length > 0) {
    findings.push({
      label: 'Indicator keywords',
      detail: wordHits.map((h) => `${h.word} ×${h.count}`).join(', ') + '. Keyword presence alone is not evidence of wrongdoing.',
      method: 'heuristic',
      severity: 'info',
    })
  }

  return {
    status: 'completed',
    engine: 'local-text',
    summary: `Text analysis: ${nonEmpty.length} lines, entropy ${entropy}, ${iocNames.length} IOC type(s), ${timeline.length} timestamped line(s).`,
    findings,
    limitations: [
      'IOC patterns and keywords are indicators for review, not proof of maliciousness.',
      'No file is executed; this is static text examination only.',
    ],
    metadata: {
      engine: 'local-text',
      entropy: String(entropy),
      ioc_types: String(iocNames.length),
      json_valid: jsonValid === null ? 'n/a' : String(jsonValid),
      lines: String(nonEmpty.length),
      chars: String(text.length),
      longest_line: String(longestLine),
      timestamps: String(timeline.length),
      log_levels: logLevels.map((l) => `${l.level}:${l.count}`).join(' ') || 'none',
      script_tokens: String(scriptTokens.length),
      base64_runs: String(base64Runs),
      non_ascii_pct: String(nonAsciiRatio),
      bom: hasBom ? 'yes' : 'no',
      crlf_pct: String(crlfRatio),
      nul_bytes: String(nulBytes),
      secret_patterns: secretHits.map((s) => `${s.name}:${s.count}`).join(' ') || 'none',
      card_candidates: `${cardCandidates.length} (${validCards.length} luhn-valid)`,
      ioc_detail: iocNames.map((n) => `${n}=${iocs[n].slice(0, 3).join('|')}`).join('; ') || 'none',
      repeated_lines: repeated.map(([l, n]) => `x${n}:${l.slice(0, 40)}`).join(' ; ') || 'none',
    },
    timeline,
  }
}

export function isTextLike(mime: string, filename: string): boolean {
  const m = mime.toLowerCase()
  const f = filename.toLowerCase()
  return (
    m.startsWith('text/') ||
    m === 'application/json' ||
    ['.txt', '.csv', '.json', '.log', '.md', '.xml', '.html', '.htm', '.tsv', '.eml'].some((ext) => f.endsWith(ext))
  )
}

export async function analyzeTextLocally(file: File): Promise<TextScanResult> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const text = await file.text()
  const result = analyzeText(text, file.name)
  result.sha256 = await sha256Hex(bytes)
  result.metadata.sha256 = result.sha256
  return result
}
