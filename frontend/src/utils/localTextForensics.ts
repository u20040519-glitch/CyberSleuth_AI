// =============================================================================
// CYBERSLEUTH AI - Local text forensics engine (browser + node-testable)
// =============================================================================
// Deterministic analysis of text-like evidence (TXT/CSV/JSON/logs): Shannon
// entropy, IOC extraction, structural checks and indicator keywords. Every
// finding is a measurement of the text itself - never a malware verdict.
// =============================================================================

export interface TextFinding {
  label: string
  detail: string
  method: 'measured' | 'heuristic'
  severity: 'info' | 'warning' | 'danger'
}

export interface TextScanResult {
  status: 'completed'
  engine: 'local-text'
  summary: string
  findings: TextFinding[]
  limitations: string[]
  metadata: Record<string, string>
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

export function analyzeText(text: string, filename = 'evidence.txt'): TextScanResult {
  const lines = text.split(/\r?\n/)
  const nonEmpty = lines.filter((l) => l.trim().length > 0)
  const entropy = shannonEntropy(text)
  const iocs = extractIocs(text)
  const lower = text.toLowerCase()
  const wordHits = INDICATOR_WORDS.map((w) => ({ word: w, count: lower.split(w).length - 1 })).filter((h) => h.count > 0)

  const findings: TextFinding[] = [
    {
      label: 'Structure',
      detail: `${nonEmpty.length} non-empty lines, ${text.length} characters, ${new Set(text.split(/\s+/)).size} distinct tokens.`,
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
    severity: iocNames.length > 0 ? 'info' : 'info',
  })

  const jsonValid = (() => {
    if (!/\.json$/i.test(filename) && !text.trim().startsWith('{') && !text.trim().startsWith('[')) return null
    try { JSON.parse(text); return true } catch { return false }
  })()
  if (jsonValid !== null) {
    findings.push({
      label: 'JSON validity',
      detail: jsonValid ? 'Parses as valid JSON.' : 'Declared/looks like JSON but does not parse - truncated or malformed.',
      method: 'measured',
      severity: jsonValid ? 'info' : 'warning',
    })
  }

  if (/\.csv$/i.test(filename)) {
    const rows = nonEmpty.filter((l) => !l.startsWith('#'))
    const cols = (rows[0] || '').split(',').length
    findings.push({
      label: 'CSV shape',
      detail: `${Math.max(0, rows.length - 1)} data rows, ${cols} columns per header row.`,
      method: 'measured',
      severity: 'info',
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
    summary: `Text analysis: ${nonEmpty.length} lines, entropy ${entropy}, ${iocNames.length} IOC pattern type(s).`,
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
    },
  }
}

export function isTextLike(mime: string, filename: string): boolean {
  const m = mime.toLowerCase()
  const f = filename.toLowerCase()
  return (
    m.startsWith('text/') ||
    m === 'application/json' ||
    ['.txt', '.csv', '.json', '.log', '.md', '.xml', '.html', '.htm', '.tsv'].some((ext) => f.endsWith(ext))
  )
}

export async function analyzeTextLocally(file: File): Promise<TextScanResult> {
  const text = await file.text()
  return analyzeText(text, file.name)
}
