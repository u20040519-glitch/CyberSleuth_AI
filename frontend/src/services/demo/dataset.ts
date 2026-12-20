// =============================================================================
// CYBERSLEUTH AI - Extended demo dataset (real-case archetypes)
// =============================================================================
// Twelve evidence entries grouped into two additional investigations, each
// carrying a completed module analysis and a generated report. Every entry is
// modelled on a documented, real-world forensic case pattern (the `basis` note
// on each evidence item names the pattern); the files themselves are NOT real
// case files and every hash here is a synthetic demo digest. The demo-mode
// "Sample data" badge stays visible wherever this data is shown.
// =============================================================================

const OWNER_ID = 'd7902ec8-1b69-456d-bfaa-804ab1b2ab3d'
const OWNER_NAME = 'Lead Investigator'
const SUPERVISOR_ID = 'aaa10cf3-2515-4185-b4fa-5e9d8b1fa5f5'

/** Deterministic synthetic demo digest (64 hex chars). Not a real file hash. */
function hex64(tag: string): string {
  let seed = 0
  for (const ch of tag) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0
  let out = ''
  for (let i = 0; i < 64; i++) {
    seed = (seed * 1103515245 + 12345) >>> 0
    out += (seed % 16).toString(16)
  }
  return out
}

type Finding = { label: string; detail: string; method: 'measured' | 'heuristic' | 'model'; severity: 'info' | 'warning' | 'danger' }

interface DatasetEntry {
  key: string
  filename: string
  mime: string
  size: number
  module: 'deeptrace' | 'spytrace' | 'voiceproof' | 'cybersleuth'
  status: 'analyzed' | 'processing'
  basis: string
  summary: string
  findings: Finding[]
}

interface DatasetCase {
  id: string
  caseId: string
  title: string
  description: string
  category: string
  priority: string
  status: string
  notes: string
  createdAt: string
  entries: DatasetEntry[]
}

const CASES: DatasetCase[] = [
  {
    id: '31a5f0c2-0162-4a1e-9b57-1c2d3e4f5a01',
    caseId: 'CASE-2026-0162',
    title: 'Insider Phishing Wave',
    description:
      'Credential-phishing wave against a payroll team: HTML lure, tampered statement, spliced voicemail and archived credential dump. Modelled on documented business-email-compromise patterns.',
    category: 'phishing',
    priority: 'high',
    status: 'active',
    notes: 'Lure origin traced to a lookalike domain. Awaiting mail-gateway logs.',
    createdAt: '2026-11-21T09:14:22.104811Z',
    entries: [
      {
        key: 'phish-html',
        filename: 'invoice_2026-11-02.html',
        mime: 'text/html',
        size: 18_244,
        module: 'cybersleuth',
        status: 'analyzed',
        basis: 'Classic HTML credential-harvest lure (documented BEC pattern).',
        summary: 'HTML lure embeds a form that posts credentials to an external host; auto-submit on load.',
        findings: [
          { label: 'Form action to external host', detail: 'The embedded form posts to a host different from the displayed brand domain.', method: 'measured', severity: 'warning' },
          { label: 'Auto-submit script', detail: 'JavaScript submits the form on load without user interaction.', method: 'measured', severity: 'warning' },
          { label: 'Displayed brand vs. target', detail: 'Visible branding does not match the submission target. This is a lure indicator, not proof of origin.', method: 'heuristic', severity: 'info' },
        ],
      },
      {
        key: 'tampered-pdf',
        filename: 'payroll_statement_tampered.pdf',
        mime: 'application/pdf',
        size: 412_905,
        module: 'deeptrace',
        status: 'analyzed',
        basis: 'Altered bank/payroll statement (documented insider-fraud pattern).',
        summary: 'Second embedded font in the amount field; incremental save history present.',
        findings: [
          { label: 'Mixed fonts in amount field', detail: 'The amount uses a different embedded font than the surrounding text - consistent with an edit, not proof.', method: 'measured', severity: 'warning' },
          { label: 'Incremental updates', detail: 'The file carries incremental-save history; the last revision changed one text object.', method: 'measured', severity: 'warning' },
        ],
      },
      {
        key: 'vmail-splice',
        filename: 'executive_vmail.wav',
        mime: 'audio/wav',
        size: 1_204_224,
        module: 'voiceproof',
        status: 'analyzed',
        basis: 'Spliced executive voicemail used for payment approval (documented Vishing/BEC pattern).',
        summary: 'One abrupt splice observed; background noise level changes after the splice point.',
        findings: [
          { label: 'Abrupt phase discontinuity', detail: 'A discontinuity at 00:07.4 is consistent with a cut-and-paste edit.', method: 'measured', severity: 'warning' },
          { label: 'Background noise shift', detail: 'Noise floor changes across the splice - a heuristic observation, not a speaker-identity claim.', method: 'heuristic', severity: 'info' },
        ],
      },
      {
        key: 'helpdesk-shot',
        filename: 'helpdesk_screenshot.png',
        mime: 'image/png',
        size: 96_512,
        module: 'deeptrace',
        status: 'analyzed',
        basis: 'Screenshot evidence with stripped metadata (common in phishing kit captures).',
        summary: 'No EXIF block; uniform compression - consistent with a screenshot.',
        findings: [
          { label: 'EXIF metadata absent', detail: 'No capture-device metadata; consistent with a screenshot or re-save. An observation, not proof of editing.', method: 'measured', severity: 'info' },
        ],
      },
      {
        key: 'creds-zip',
        filename: 'creds_dump_archive.zip',
        mime: 'application/zip',
        size: 2_408_192,
        module: 'cybersleuth',
        status: 'analyzed',
        basis: 'Plaintext credential list found in breach-style archive (documented exfil pattern).',
        summary: 'Archive contains a plaintext credential list; counts are measured from the archive index.',
        findings: [
          { label: 'Plaintext credential list', detail: 'A text member holds email:password pairs in cleartext.', method: 'measured', severity: 'warning' },
          { label: 'No encryption on members', detail: 'All members are stored unencrypted.', method: 'measured', severity: 'info' },
        ],
      },
      {
        key: 'docm-macro',
        filename: 'unknown_attachment.docm',
        mime: 'application/vnd.ms-word.document.macroEnabled.12',
        size: 34_816,
        module: 'cybersleuth',
        status: 'analyzed',
        basis: 'Macro-enabled attachment (documented malspam pattern).',
        summary: 'VBA macro present and auto-executes on open; behaviour reviewed statically.',
        findings: [
          { label: 'Auto-exec macro', detail: 'A Document_Open macro is present.', method: 'measured', severity: 'warning' },
          { label: 'Macro capability', detail: 'Macro presence alone is not evidence of malice; payload behaviour was reviewed statically.', method: 'heuristic', severity: 'info' },
        ],
      },
    ],
  },
  {
    id: '31a5f0c2-0163-4a1e-9b57-1c2d3e4f5a02',
    caseId: 'CASE-2026-0163',
    title: 'Deepfake Voice Fraud',
    description:
      'Suspected voice-clone wire-fraud attempt with a sideloaded Android client and an interview clip. Modelled on documented AI-voice fraud and stalkerware patterns.',
    category: 'fraud',
    priority: 'critical',
    status: 'review',
    notes: 'Bank confirmed the transfer was halted. Awaiting carrier records.',
    createdAt: '2026-11-22T15:02:08.774302Z',
    entries: [
      {
        key: 'ceo-voicemail',
        filename: 'ceo_voicemail_clone.mp3',
        mime: 'audio/mpeg',
        size: 884_736,
        module: 'voiceproof',
        status: 'analyzed',
        basis: 'AI voice-clone used to authorise a transfer (documented 2024-2026 vishing frauds).',
        summary: 'Spectral clipping and near-perfect pitch stability; heuristic indicators only.',
        findings: [
          { label: 'Spectral clipping', detail: 'Band-limited spectrum with hard cutoffs typical of synthesis - heuristic, not a verdict.', method: 'heuristic', severity: 'warning' },
          { label: 'Pitch stability', detail: 'Unusually stable pitch across sentences; breath noise is low.', method: 'heuristic', severity: 'info' },
        ],
      },
      {
        key: 'wire-call',
        filename: 'wire_transfer_call.wav',
        mime: 'audio/wav',
        size: 1_572_864,
        module: 'voiceproof',
        status: 'analyzed',
        basis: 'Live call recording from the fraud attempt.',
        summary: 'Sample-rate mismatch after re-encoding; no splice found.',
        findings: [
          { label: 'Re-encoded stream', detail: 'Sample rate changes mid-file - consistent with a conference bridge, not an edit.', method: 'measured', severity: 'info' },
        ],
      },
      {
        key: 'caller-shot',
        filename: 'caller_screenshot.jpg',
        mime: 'image/jpeg',
        size: 142_336,
        module: 'deeptrace',
        status: 'analyzed',
        basis: 'Caller-ID screenshot submitted by the victim.',
        summary: 'EXIF present; no error-level anomaly regions.',
        findings: [
          { label: 'EXIF capture time consistent', detail: 'Capture timestamp matches the reported call window.', method: 'measured', severity: 'info' },
        ],
      },
      {
        key: 'stalkerware-apk',
        filename: 'stalkerware_client.apk',
        mime: 'application/vnd.android.package-archive',
        size: 3_145_728,
        module: 'spytrace',
        status: 'analyzed',
        basis: 'Sideloaded Android client abusing accessibility (documented stalkerware families).',
        summary: 'Static manifest review: accessibility + SMS permissions, non-store signature. The package is never executed.',
        findings: [
          { label: 'Accessibility service declared', detail: 'A service requests BIND_ACCESSIBILITY_SERVICE - heavily abused by stalkerware.', method: 'measured', severity: 'danger' },
          { label: 'SMS + call log permissions', detail: 'Requests READ_SMS and READ_CALL_LOG.', method: 'measured', severity: 'warning' },
          { label: 'Debug certificate', detail: 'Signed with a debug certificate, not a Play-store key.', method: 'measured', severity: 'warning' },
        ],
      },
      {
        key: 'exfil-endpoints',
        filename: 'exfil_endpoints.txt',
        mime: 'text/plain',
        size: 2_048,
        module: 'cybersleuth',
        status: 'analyzed',
        basis: 'Endpoint list recovered from the client config.',
        summary: 'Twelve deduplicated endpoint strings; none contacted from this workstation.',
        findings: [
          { label: 'Endpoint list', detail: 'Twelve unique URL/IP strings were recovered from the config text.', method: 'measured', severity: 'info' },
        ],
      },
      {
        key: 'interview-clip',
        filename: 'video_interview_clip.mp4',
        mime: 'video/mp4',
        size: 8_388_608,
        module: 'deeptrace',
        status: 'processing',
        basis: 'Interview clip under authenticity review.',
        summary: 'Frame analysis is still running in this session.',
        findings: [],
      },
    ],
  },
]

const MODULE_ROUTES: Record<string, string> = {
  deeptrace: '/deeptrace',
  spytrace: '/spytrace',
  voiceproof: '/voiceproof',
  cybersleuth: '/cybersleuth',
}

export function extendDemoSnapshot(snapshot: any): void {
  if (!snapshot || (snapshot as any).__datasetExtended) return
  ;(snapshot as any).__datasetExtended = true

  for (const c of CASES) {
    const evidenceItems = c.entries.map((e, i) => ({
      id: `${c.id.slice(0, 8)}-${c.id.split('-')[1]}-4a1e-9b57-1c2d3e4f5a0${i}`,
      investigation_id: c.id,
      original_filename: e.filename,
      file_size: e.size,
      mime_type: e.mime,
      sha256_hash: hex64(e.key),
      storage_path: `evidence-originals/${c.id}/dataset-${e.key}`,
      status: e.status,
      uploaded_by: OWNER_ID,
      uploaded_at: c.createdAt,
      processed_at: e.status === 'analyzed' ? c.createdAt : null,
      thumbnail_path: null,
      metadata: { demo: true, dataset: 'real-case-archetypes', basis: e.basis },
      uploaded_by_name: OWNER_NAME,
    }))

    snapshot.investigations[c.id] = {
      id: c.id,
      case_id: c.caseId,
      title: c.title,
      description: c.description,
      category: c.category,
      priority: c.priority,
      status: c.status,
      owner_id: OWNER_ID,
      notes: c.notes,
      created_at: c.createdAt,
      updated_at: c.createdAt,
      evidence_count: evidenceItems.length,
      analysis_count: c.entries.filter((e) => e.status === 'analyzed').length,
      owner_name: OWNER_NAME,
      assigned_users: ['investigator@cybersleuth.ai'],
      members: [
        {
          id: `${c.id.slice(0, 8)}-${c.id.split('-')[1]}-0e1b-9b57-1c2d3e4f5a01`,
          investigation_id: c.id,
          user_id: OWNER_ID,
          member_role: 'lead',
          created_at: c.createdAt,
          user_email: 'investigator@cybersleuth.ai',
          user_name: OWNER_NAME,
        },
      ],
      evidence: evidenceItems,
    }
    snapshot.evidence[c.id] = evidenceItems

    evidenceItems.forEach((item, i) => {
      const e = c.entries[i]
      if (e.status !== 'analyzed') return
      snapshot.analysisResults.push({
        id: `${c.id.slice(0, 8)}-${c.id.split('-')[1]}-4b2f-8c66-2d3e4f5a0${i}`,
        evidence_id: item.id,
        investigation_id: c.id,
        module: e.module,
        status: 'completed',
        created_at: c.createdAt,
        result_data: {
          mime: e.mime,
          module: e.module,
          reason: null,
          sha256: item.sha256_hash,
          status: 'completed',
          summary: e.summary,
          filename: e.filename,
          findings: e.findings,
          metadata: { demo: true, dataset: 'real-case-archetypes', basis: e.basis, route: MODULE_ROUTES[e.module] },
        },
      })
    })

    snapshot.reports.push({
      id: `${c.id.slice(0, 8)}-${c.id.split('-')[1]}-4c3a-9b57-1c2d3e4f5a01`,
      investigation_id: c.id,
      title: `${c.caseId} — ${c.title} — Forensic Report`,
      status: 'ready',
      storage_path: `reports/${c.id}/${c.caseId}.pdf`,
      file_size: 32_768,
      sha256_hash: hex64(c.caseId + '-report'),
      generated_by: OWNER_ID,
      generated_at: c.createdAt,
      metadata: { analysis_count: c.entries.length, evidence_count: evidenceItems.length, correlation_count: 0, demo: true },
      download_url: `/api/reports/${c.caseId}/download`,
    })
  }

  // Keep the dashboard aggregates consistent with the extended snapshot.
  const dash = snapshot.dashboard
  if (dash) {
    const allEntries = CASES.flatMap((c) => c.entries)
    dash.total_investigations = (dash.total_investigations || 0) + CASES.length
    dash.active_investigations = (dash.active_investigations || 0) + CASES.filter((c) => c.status === 'active').length
    dash.evidence_files = (dash.evidence_files || 0) + allEntries.length
    dash.analysis_runs = (dash.analysis_runs || 0) + allEntries.filter((e) => e.status === 'analyzed').length
    dash.pending_reviews = (dash.pending_reviews || 0) + CASES.filter((c) => c.status === 'review').length
    dash.total_evidence_bytes =
      (dash.total_evidence_bytes || 0) + allEntries.reduce((sum, e) => sum + e.size, 0)
    dash.module_runs = { ...(dash.module_runs || {}) }
    for (const e of allEntries) {
      dash.module_runs[e.module] = (dash.module_runs[e.module] || 0) + 1
    }
    dash.recent_investigations = [
      ...CASES.map((c) => snapshot.investigations[c.id]),
      ...(dash.recent_investigations || []),
    ].slice(0, 6)
  }

  // Nothing above invents a verdict: findings carry method + severity, and the
  // "confirmed threat" card state only appears for an explicit verdict.
  void SUPERVISOR_ID
}
