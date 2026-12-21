// =============================================================================
// CYBERSLEUTH AI - Indian Case Archive
// =============================================================================
// Browse view for the 10 Indian forensic case packs that live on disk under
//   backend/datasets/india_cases/<CASE-ID>/          (source of truth)
//   frontend/public/datasets/india_cases/<CASE-ID>/  (served to this app)
//
// Every pack is real generated data: case_info.json, evidence_manifest.json
// (SHA-256 computed from actual bytes), expected_results.json, analysis/
// (actual engine output from scripts/run_case_engines.py) and README.md.
//
// HONESTY RULES:
//  - The page always shows the EDUCATIONAL CASE SIMULATION banner and the
//    synthetic-evidence notice from the pack itself (never reworded).
//  - Engine results shown here are whatever the engines really returned;
//    failures/unavailable states are displayed, not hidden.
//  - VERIFIED_PUBLIC_FACTS / SYNTHETIC_TRAINING_EVIDENCE /
//    SIMULATED_ANALYSIS_RESULTS / EXPECTED_TEST_RESULTS stay labelled apart.
// =============================================================================

import { useCallback, useEffect, useState } from 'react'
import { Card } from '@/ui/Card'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  RefreshCw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react'

const CASE_IDS = [
  'IN-CYBER-001',
  'IN-CYBER-002',
  'IN-CYBER-003',
  'IN-FORENSIC-004',
  'IN-FINANCIAL-005',
  'IN-CYBER-006',
  'IN-FORENSIC-007',
  'IN-FORENSIC-008',
  'IN-FORENSIC-009',
  'IN-FORENSIC-010',
]

const BASE = import.meta.env.BASE_URL
const packUrl = (caseId: string, rel = '') =>
  `${BASE}datasets/india_cases/${caseId}/${rel}`.replace(/\/{2,}/g, '/').replace(':/', '://')

type CaseInfo = {
  case_id: string
  archive_slug?: string
  name: string
  category: string
  location: string
  year: number
  banner?: string
  synthetic_notice?: string
  procedural_status?: string
  public_facts?: string[]
  background?: string
  objectives?: string[]
  evidence_count?: number
}

type ManifestEntry = {
  evidence_id: string
  filename: string
  relative_path: string
  mime_type: string
  file_size: number
  sha256: string
  evidence_category: string
  compatible_analysis_modules: string[]
  expected_findings: string[]
  examiner_notes?: string
}

type PackDetail = {
  manifest: any
  expected: any
  results: any | null
}

async function fetchJson(url: string): Promise<any> {
  const res = await fetch(url, { cache: 'no-store' })
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} (${url})`)
  return res.json()
}

function errDetail(err: any, fallback: string): string {
  return err?.message || fallback
}

function formatBytesLocal(n: number): string {
  if (!Number.isFinite(n)) return '—'
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(1)} MB`
}

// -----------------------------------------------------------------------------
// Detail modal
// -----------------------------------------------------------------------------
function CaseDetail({
  caseId,
  info,
  onClose,
}: {
  caseId: string
  info: CaseInfo
  onClose: () => void
}) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [detail, setDetail] = useState<PackDetail | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [manifest, expected, results] = await Promise.all([
        fetchJson(packUrl(caseId, 'evidence_manifest.json')),
        fetchJson(packUrl(caseId, 'expected_results.json')),
        fetchJson(packUrl(caseId, 'analysis/analysis_results.json')).catch(() => null),
      ])
      setDetail({ manifest, expected, results })
    } catch (err) {
      setError(errDetail(err, 'The case pack could not be loaded.'))
    } finally {
      setLoading(false)
    }
  }, [caseId])

  useEffect(() => {
    load()
  }, [load])

  const entries: ManifestEntry[] = detail?.manifest?.evidence ?? []
  const expectedResults: any[] = detail?.expected?.EXPECTED_TEST_RESULTS ?? []
  const simulated: any[] = detail?.expected?.SIMULATED_ANALYSIS_RESULTS ?? []
  const runs: any[] = detail?.results?.runs ?? []
  const statusCounts: Record<string, number> = detail?.results?.status_counts ?? {}
  const correlation = detail?.results?.correlation ?? null
  const corrOk = correlation && correlation.status !== 'error'

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-3 md:p-8">
      <div role="dialog" aria-modal="true" className="w-full max-w-5xl rounded-xl border border-border bg-background shadow-2xl">
        {/* header */}
        <div className="flex items-start justify-between gap-3 border-b border-border/60 p-4 md:p-5">
          <div>
            <div className="text-xs uppercase tracking-wider text-secondary">
              {info.category} · {info.location} · {info.year}
            </div>
            <h2 className="mt-1 text-lg font-semibold text-text-main md:text-xl">
              {info.case_id} — {info.name}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg border border-border p-2 text-secondary transition-colors hover:border-error/60 hover:text-error"
          >
            <X size={16} />
          </button>
        </div>

        {/* simulation banner (always visible) */}
        <div className="border-b border-error/30 bg-error/10 px-4 py-3 text-xs text-error md:px-5">
          <strong>{info.banner || 'EDUCATIONAL CASE SIMULATION — PUBLIC FACTS + SYNTHETIC TRAINING EVIDENCE'}</strong>
          <span className="block pt-1 text-text-muted">
            {info.synthetic_notice || 'SYNTHETIC EDUCATIONAL EVIDENCE — NOT ORIGINAL CASE EXHIBIT'}
          </span>
        </div>

        <div className="max-h-[70vh] overflow-y-auto p-4 md:p-5">
          {loading && (
            <div className="flex items-center gap-2 py-10 text-sm text-secondary">
              <RefreshCw size={16} className="animate-spin" /> Loading case pack…
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-error/50 bg-error/10 p-4 text-sm text-error">
              <div className="flex items-center gap-2 font-medium">
                <AlertCircle size={16} /> {error}
              </div>
              <Button variant="secondary" size="sm" className="mt-3" onClick={load}>
                <RefreshCw size={14} className="mr-1" /> Retry
              </Button>
            </div>
          )}

          {!loading && !error && detail && (
            <div className="space-y-6 text-sm">
              {/* overview */}
              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-secondary">
                  Case Overview
                </h3>
                <p className="text-text-muted">{info.background}</p>
                {info.procedural_status && (
                  <p className="mt-2 rounded-lg border border-border bg-surface px-3 py-2 text-text-muted">
                    <span className="font-medium text-text-main">Procedural status:</span>{' '}
                    {info.procedural_status}
                  </p>
                )}
              </section>

              {/* verified public facts */}
              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-secondary">
                  Verified Public Facts
                </h3>
                <ul className="space-y-1">
                  {(info.public_facts ?? []).map((fact, i) => (
                    <li key={i} className="flex gap-2 text-text-muted">
                      <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-success" />
                      <span>{fact}</span>
                    </li>
                  ))}
                  {(info.public_facts ?? []).length === 0 && (
                    <li className="text-text-muted">Not Available</li>
                  )}
                </ul>
              </section>

              {/* objectives */}
              {(info.objectives ?? []).length > 0 && (
                <section>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-secondary">
                    Learning Objectives
                  </h3>
                  <ul className="list-inside list-disc space-y-1 text-text-muted">
                    {info.objectives!.map((obj, i) => (
                      <li key={i}>{obj}</li>
                    ))}
                  </ul>
                </section>
              )}

              {/* evidence inventory */}
              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-secondary">
                  Evidence Inventory (SYNTHETIC_TRAINING_EVIDENCE) — {entries.length} files
                </h3>
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface text-secondary">
                      <tr>
                        <th className="px-3 py-2 font-medium">File</th>
                        <th className="px-3 py-2 font-medium">Category</th>
                        <th className="px-3 py-2 font-medium">Size</th>
                        <th className="px-3 py-2 font-medium">SHA-256</th>
                        <th className="px-3 py-2 font-medium">Modules</th>
                        <th className="px-3 py-2 font-medium" />
                      </tr>
                    </thead>
                    <tbody>
                      {entries.map((e) => (
                        <tr key={e.evidence_id} className="border-t border-border/60">
                          <td className="px-3 py-2 font-mono text-text-main">{e.filename}</td>
                          <td className="px-3 py-2 text-text-muted">{e.evidence_category}</td>
                          <td className="px-3 py-2 text-text-muted">{formatBytesLocal(e.file_size)}</td>
                          <td className="px-3 py-2 font-mono text-text-muted" title={e.sha256}>
                            {e.sha256.slice(0, 12)}…
                          </td>
                          <td className="px-3 py-2 text-text-muted">
                            {(e.compatible_analysis_modules ?? []).join(', ') || 'document review only'}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <a
                              href={packUrl(caseId, e.relative_path)}
                              download
                              className="inline-flex items-center gap-1 text-error hover:underline"
                            >
                              <Download size={12} /> Get
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* expected test results */}
              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-secondary">
                  Expected Test Results (EXPECTED_TEST_RESULTS)
                </h3>
                <ul className="space-y-1">
                  {expectedResults.map((item, i) => (
                    <li key={i} className="rounded-lg border border-border bg-surface px-3 py-2 text-text-muted">
                      <span className="font-medium text-text-main">{item.module}:</span>{' '}
                      {item.expectation}
                    </li>
                  ))}
                  {expectedResults.length === 0 && <li className="text-text-muted">Not Available</li>}
                </ul>
                {simulated.length > 0 && (
                  <p className="mt-2 text-xs text-warning">
                    SIMULATED_ANALYSIS_RESULTS (illustrative, not engine output): {simulated.length}{' '}
                    entries — see expected_results.json.
                  </p>
                )}
              </section>

              {/* actual engine results */}
              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-secondary">
                  Engine Analysis (actual output)
                </h3>
                {!detail.results && (
                  <p className="text-text-muted">
                    Not Analysed — analysis_results.json is not present for this pack.
                  </p>
                )}
                {detail.results && (
                  <>
                    <div className="flex flex-wrap gap-2">
                      {Object.entries(statusCounts).map(([status, count]) => (
                        <span
                          key={status}
                          className={`rounded-full border px-2.5 py-0.5 text-xs ${
                            status === 'completed'
                              ? 'border-success/50 bg-success/10 text-success'
                              : status === 'failed' || status === 'error'
                                ? 'border-error/50 bg-error/10 text-error'
                                : 'border-warning/50 bg-warning/10 text-warning'
                          }`}
                        >
                          {status}: {count}
                        </span>
                      ))}
                      {corrOk && (
                        <span className="rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs text-text-muted">
                          correlation: timeline {correlation.timeline?.length ?? 0} · connections{' '}
                          {correlation.connections?.length ?? 0}
                        </span>
                      )}
                    </div>
                    <div className="mt-3 overflow-x-auto rounded-lg border border-border">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-surface text-secondary">
                          <tr>
                            <th className="px-3 py-2 font-medium">Module</th>
                            <th className="px-3 py-2 font-medium">Evidence</th>
                            <th className="px-3 py-2 font-medium">Status</th>
                            <th className="px-3 py-2 font-medium">Findings</th>
                          </tr>
                        </thead>
                        <tbody>
                          {runs.map((r, i) => (
                            <tr key={i} className="border-t border-border/60">
                              <td className="px-3 py-2 text-text-main">{r.module}</td>
                              <td className="px-3 py-2 font-mono text-text-muted">{r.filename}</td>
                              <td
                                className={`px-3 py-2 ${
                                  r.status === 'completed'
                                    ? 'text-success'
                                    : r.status === 'failed' || r.status === 'error'
                                      ? 'text-error'
                                      : 'text-warning'
                                }`}
                              >
                                {r.status}
                                {(r.status === 'failed' || r.status === 'error') && (
                                  <span className="block max-w-md truncate text-text-muted" title={r.module_result?.reason || r.error || ''}>
                                    {r.module_result?.reason || r.error || ''}
                                  </span>
                                )}
                              </td>
                              <td className="px-3 py-2 text-text-muted">{r.finding_count ?? '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="mt-2 text-xs text-text-muted">
                      Generated {detail.results.generated_at} by {detail.results.generator}.
                    </p>
                  </>
                )}
              </section>

              {/* limitations */}
              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-secondary">
                  Limitations
                </h3>
                <ul className="list-inside list-disc space-y-1 text-text-muted">
                  {(detail.expected?.limitations ?? []).map((item: string, i: number) => (
                    <li key={i}>{item}</li>
                  ))}
                  {(detail.expected?.limitations ?? []).length === 0 && <li>Not Available</li>}
                </ul>
              </section>

              <p className="rounded-lg border border-border bg-surface px-3 py-2 text-xs text-text-muted">
                Full pack metadata:{' '}
                <a className="text-error hover:underline" href={packUrl(caseId, 'case_info.json')} download>
                  case_info.json
                </a>{' · '}
                <a className="text-error hover:underline" href={packUrl(caseId, 'evidence_manifest.json')} download>
                  evidence_manifest.json
                </a>{' · '}
                <a className="text-error hover:underline" href={packUrl(caseId, 'expected_results.json')} download>
                  expected_results.json
                </a>{' · '}
                <a className="text-error hover:underline" href={packUrl(caseId, 'README.md')} download>
                  README.md
                </a>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// -----------------------------------------------------------------------------
// Page
// -----------------------------------------------------------------------------
export function CaseArchivePage() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [cases, setCases] = useState<CaseInfo[]>([])
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<CaseInfo | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const settled = await Promise.allSettled(CASE_IDS.map((id) => fetchJson(packUrl(id, 'case_info.json'))))
      const loaded = settled
        .filter((s): s is PromiseFulfilledResult<any> => s.status === 'fulfilled')
        .map((s) => s.value as CaseInfo)
      if (loaded.length === 0) {
        const first = settled.find((s): s is PromiseRejectedResult => s.status === 'rejected')
        throw new Error(errDetail(first?.reason, 'No case packs could be loaded.'))
      }
      setCases(loaded)
    } catch (err) {
      setError(errDetail(err, 'The Indian Case Archive could not be loaded.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const query = search.trim().toLowerCase()
  const visible = cases.filter(
    (c) =>
      !query ||
      c.case_id.toLowerCase().includes(query) ||
      (c.name || '').toLowerCase().includes(query) ||
      (c.category || '').toLowerCase().includes(query) ||
      (c.location || '').toLowerCase().includes(query),
  )

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {/* banner */}
      <div className="flex items-start gap-3 rounded-xl border border-error/40 bg-error/10 px-4 py-3">
        <ShieldAlert size={18} className="mt-0.5 shrink-0 text-error" />
        <div className="text-sm">
          <span className="font-semibold text-error">EDUCATIONAL CASE SIMULATION — PUBLIC FACTS + SYNTHETIC TRAINING EVIDENCE</span>
          <p className="mt-0.5 text-text-muted">
            10 Indian forensic case packs generated on disk under{' '}
            <code className="text-text-main">backend/datasets/india_cases/</code> with SHA-256 manifests,
            expected results and actual engine output. Nothing here is an original case exhibit.
          </p>
        </div>
      </div>

      {/* header + search */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-text-main">
            <BookOpen size={18} className="text-error" /> Indian Case Archive
          </h1>
          <p className="text-sm text-text-muted">{cases.length} case packs · real files on disk</p>
        </div>
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-secondary" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ID, name, category, location…"
            className="w-full rounded-lg border border-border bg-surface py-2 pl-9 pr-3 text-sm text-text-main placeholder:text-secondary md:w-80"
          />
        </div>
      </div>

      {/* states */}
      {loading && (
        <Card className="flex items-center gap-2 p-8 text-sm text-secondary">
          <RefreshCw size={16} className="animate-spin" /> Loading case packs from disk…
        </Card>
      )}

      {error && !loading && (
        <Card className="border-error/50 bg-error/5 p-6">
          <div className="flex items-center gap-2 text-sm font-medium text-error">
            <AlertCircle size={16} /> {error}
          </div>
          <Button variant="secondary" size="sm" className="mt-3" onClick={load}>
            <RefreshCw size={14} className="mr-1" /> Retry
          </Button>
        </Card>
      )}

      {!loading && !error && visible.length === 0 && (
        <EmptyState
          icon={Search}
          title="No matching cases"
          description={cases.length === 0 ? 'The archive is empty.' : 'Try a different search term.'}
        />
      )}

      {!loading && !error && visible.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((c) => (
            <Card key={c.case_id} className="flex flex-col p-4 transition-colors hover:border-error/50">
              <div className="flex items-start justify-between gap-2">
                <span className="font-mono text-xs text-error">{c.case_id}</span>
                <span className="rounded-full border border-border px-2 py-0.5 text-[10px] uppercase tracking-wide text-secondary">
                  {c.year}
                </span>
              </div>
              <h2 className="mt-2 font-semibold text-text-main">{c.name}</h2>
              <p className="mt-1 text-xs text-text-muted">{c.category}</p>
              <p className="mt-1 text-xs text-text-muted">
                {c.location} · {c.evidence_count ?? '—'} evidence files
              </p>
              <p className="mt-2 line-clamp-3 flex-1 text-xs text-text-muted">{c.background}</p>
              <div className="mt-3 flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-wide text-warning">
                  Synthetic evidence
                </span>
                <Button size="sm" variant="secondary" onClick={() => setSelected(c)}>
                  <FileText size={13} className="mr-1" /> Open pack
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {selected && (
        <CaseDetail caseId={selected.case_id} info={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  )
}
