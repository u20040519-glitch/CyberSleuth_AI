// =============================================================================
// CYBERSLEUTH AI - Evidence-specific forensic report
// =============================================================================
// Builds a human-readable assessment from the evidence record and the real
// analysis result. Nothing is invented: when a field is missing, the report
// says so instead of filling it with a generic claim.
// =============================================================================

export interface ReportFinding {
  label: string
  detail: string
  severity: string
  method: string
}

export interface EvidenceReport {
  reference: string
  generatedAt: string
  evidence: {
    filename: string
    type: string
    mime: string
    size: string
    hash: string
    uploadedAt: string
    status: string
    caseId: string
    caseTitle: string
  }
  verdict: 'indicators' | 'no-indicators' | 'pending'
  confidence: number | null
  findings: ReportFinding[]
  sections: Array<{ title: string; body: string }>
}

function severe(value: string): boolean {
  return ['critical', 'high', 'error', 'danger'].includes(String(value || '').toLowerCase())
}

function formatSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(Number(bytes))) return 'not recorded'
  const n = Number(bytes)
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

function dateOf(value?: string): string {
  if (!value) return 'not recorded'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? 'not recorded' : d.toLocaleString()
}

export function buildEvidenceReport(evidence: any, result: any | null, investigation?: any): EvidenceReport {
  const rawFindings: any[] = Array.isArray(result?.findings) ? result.findings : []
  const resultStatus = String(result?.status || '').toLowerCase()
  const hasAnalysis = Boolean(result) && resultStatus !== 'unavailable'
  const findings: ReportFinding[] = rawFindings.map((f) => ({
    label: String(f?.label || 'Observation'),
    detail: String(f?.detail || 'No detail supplied.'),
    severity: String(f?.severity || 'info'),
    method: String(f?.method || 'measured'),
  }))
  const risky = findings.filter((f) => severe(f.severity))
  const confidence = hasAnalysis && Number.isFinite(Number(result?.confidence_score))
    ? Number(result.confidence_score)
    : null

  const filename = String(evidence?.original_filename || 'Unnamed evidence')
  const mime = String(evidence?.mime_type || 'not recorded')
  const type = mime.split('/')[0] || 'unknown'
  const hash = String(evidence?.sha256_hash || '')
  const uploaded = dateOf(evidence?.uploaded_at)
  const status = String(evidence?.status || 'not recorded')
  const caseId = String(investigation?.case_id || evidence?.case_id || 'not linked')
  const caseTitle = String(investigation?.title || 'not linked')
  const reference = `EVR-${String(evidence?.id || '').slice(0, 8).toUpperCase() || 'DRAFT'}`

  const verdict: EvidenceReport['verdict'] = !hasAnalysis
    ? 'pending'
    : risky.length > 0 ? 'indicators' : 'no-indicators'

  const observations = findings.length === 0
    ? hasAnalysis
      ? 'The module returned no individual observations for this item, so no automated finding can be reported.'
      : 'No analysis result is stored for this item yet. Only intake and integrity information is available.'
    : findings.map((f) => `${f.label}: ${f.detail} (${f.severity}, ${f.method}).`).join(' ')

  const assessment = verdict === 'indicators'
    ? `The recorded checks contain ${risky.length} high-severity observation${risky.length === 1 ? '' : 's'}. On the evidence available, this item should be treated as requiring manual verification before it is relied upon.`
    : verdict === 'no-indicators'
      ? 'The recorded checks did not flag high-severity anomalies. This is not proof of authenticity; it means the automated checks found no strong contrary evidence in the available data.'
      : 'An assessment cannot be made yet because the forensic module has not produced a result for this item.'

  const recommendation = verdict === 'indicators'
    ? 'Preserve the original file, verify the hash chain, and corroborate with an independent source before using this item in a finding.'
    : verdict === 'no-indicators'
      ? 'Retain the original and its hash record. Corroborate with independent sources before using the item as evidence; automated checks are advisory only.'
      : 'Run the relevant forensic module on this item, then review the findings together with the original file before drawing a conclusion.'

  const sections: Array<{ title: string; body: string }> = [
    {
      title: '1. Item examined',
      body: `${filename} is a ${type} file (${mime}) of ${formatSize(evidence?.file_size)}. It was received on ${uploaded} and is currently recorded as ${status}. It is linked to case ${caseId}${caseTitle !== 'not linked' ? ` — ${caseTitle}` : ''}.`,
    },
    {
      title: '2. Integrity',
      body: hash
        ? `The stored SHA-256 fingerprint is ${hash}. Re-hash verification against the stored original should be performed before any further handling.`
        : 'No SHA-256 fingerprint is recorded for this item. Its integrity cannot be confirmed from the available record.',
    },
    {
      title: '3. Observations',
      body: observations,
    },
    {
      title: '4. Assessment',
      body: assessment,
    },
    {
      title: '5. Recommendation',
      body: recommendation,
    },
    {
      title: '6. Limitations',
      body: 'Automated forensic checks are advisory and can produce both false positives and false negatives. This report reflects only the metadata and module results held in this workspace; it is not a substitute for examiner review.',
    },
  ]

  return {
    reference,
    generatedAt: new Date().toISOString(),
    evidence: { filename, type, mime, size: formatSize(evidence?.file_size), hash, uploadedAt: uploaded, status, caseId, caseTitle },
    verdict,
    confidence,
    findings,
    sections,
  }
}

export function reportToText(report: EvidenceReport): string {
  const lines = [
    'CYBERSLEUTH AI - EVIDENCE EXAMINATION REPORT',
    '==========================================',
    `Reference: ${report.reference}`,
    `Generated: ${dateOf(report.generatedAt)}`,
    `Item: ${report.evidence.filename}`,
    `Case: ${report.evidence.caseId} - ${report.evidence.caseTitle}`,
    `Assessment: ${report.verdict === 'indicators' ? 'Manipulation indicators present' : report.verdict === 'no-indicators' ? 'No high-severity indicators recorded' : 'Awaiting analysis'}`,
    '',
    ...report.sections.flatMap((s) => [s.title.toUpperCase(), s.body, '']),
  ]
  return lines.join('\n')
}
