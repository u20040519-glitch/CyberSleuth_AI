// =============================================================================
// CYBERSLEUTH AI - Forensic Reports
// =============================================================================
// Report dashboard: statistics, search/case/type/date filters, report cards,
// a full report preview (all sections sourced from the actual investigation,
// evidence and analysis data - unavailable sections are explicitly marked
// "Not Available" / "Not Analysed") and PDF download.
//
// Root cause of the historic blank page: the previous version read
// `selectedInvestigation[f]` in an unguarded forEach, which threw a
// TypeError whenever no investigation was selected and unmounted the whole
// React tree. Every read here is guarded, and the route is additionally
// wrapped in RouteErrorBoundary.
// =============================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Card, CardHeader } from '@/ui/Card'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Download,
  Eye,
  FileText,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import { analysisAPI, correlationAPI, evidenceAPI, investigationsAPI, reportsAPI } from '@/services/api'
import { formatBytes, formatDateTime } from '@/utils/format'
import { useNavigate } from 'react-router-dom'
import { useNotification } from '@/components/ApiStatus'
import { buildPdf, downloadBlob, type PdfSection } from '@/utils/simplePdf'
import { runLocalEngine } from '@/utils/localEngine'

const NA = 'Not Available'

type Bucket = 'generated' | 'pending' | 'failed'

function statusBucket(report: any): Bucket {
  const status = String(report?.status || '').toLowerCase()
  if (['error', 'failed'].includes(status)) return 'failed'
  if (['generating', 'pending', 'processing', 'queued'].includes(status)) return 'pending'
  return 'generated'
}

function statusLabel(report: any): string {
  const status = String(report?.status || '').toLowerCase()
  if (['ready', 'generated', 'completed', 'complete', 'success'].includes(status)) return 'Generated'
  if (['error', 'failed'].includes(status)) return 'Failed'
  if (['generating', 'pending', 'processing', 'queued'].includes(status)) return 'Generating'
  return report?.status ? String(report.status) : 'Generated'
}

function statusChipClass(report: any): string {
  const bucket = statusBucket(report)
  if (bucket === 'failed') return 'border-error/50 bg-error/10 text-error'
  if (bucket === 'pending') return 'border-warning/50 bg-warning/10 text-warning'
  return 'border-success/50 bg-success/10 text-success'
}

function reportType(report: any): string {
  return String(report?.report_type || report?.metadata?.report_type || 'Full forensic report')
}

function errDetail(err: any, fallback: string): string {
  return err?.response?.data?.detail || err?.message || fallback
}

function safeFilename(report: any): string {
  return String(report?.title || 'cybersleuth-report').replace(/[^a-z0-9-_]+/gi, '_').slice(0, 80)
}

type ReportContext = {
  inv: any | null
  evidence: any[]
  analyses: any[]
  correlations: any | null
}

type ReportSectionData = PdfSection

export function ReportsPage() {
  const navigate = useNavigate()
  const { showError, showSuccess } = useNotification()

  const [investigations, setInvestigations] = useState<any[]>([])
  const [reports, setReports] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [genInvId, setGenInvId] = useState('')
  const [generating, setGenerating] = useState(false)
  const [genError, setGenError] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [caseFilter, setCaseFilter] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const [preview, setPreview] = useState<any | null>(null)
  const [previewCtx, setPreviewCtx] = useState<ReportContext | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState<string | null>(null)

  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  const generateRef = useRef<HTMLDivElement>(null)
  const generateSelectRef = useRef<HTMLSelectElement>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [invRes, repRes] = await Promise.all([investigationsAPI.list(), reportsAPI.list()])
      setInvestigations(Array.isArray(invRes?.data) ? invRes.data : [])
      setReports(Array.isArray(repRes?.data) ? repRes.data : [])
    } catch (err: any) {
      setError(errDetail(err, 'Reports could not be loaded. Check your connection and try again.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const invById = useMemo(() => {
    const map = new Map<string, any>()
    for (const inv of investigations) if (inv?.id) map.set(String(inv.id), inv)
    return map
  }, [investigations])

  const stats = useMemo(() => {
    const s = { total: reports.length, generated: 0, pending: 0, failed: 0 }
    for (const report of reports) s[statusBucket(report)] += 1
    return s
  }, [reports])

  const caseOptions = useMemo(() => {
    const ids = new Set<string>()
    for (const inv of investigations) {
      const caseId = String(inv?.case_id || '').trim()
      if (caseId) ids.add(caseId)
    }
    return [...ids].sort()
  }, [investigations])

  const typeOptions = useMemo(() => {
    const types = new Set<string>()
    for (const report of reports) types.add(reportType(report))
    return [...types].sort()
  }, [reports])

  const filtersActive = Boolean(search || caseFilter || typeFilter || dateFrom || dateTo)

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase()
    return reports.filter((report) => {
      const inv = invById.get(String(report?.investigation_id || ''))
      const caseId = String(inv?.case_id || '')
      if (query) {
        const haystack = [report?.title, report?.id, caseId, inv?.title]
          .map((value) => String(value || '').toLowerCase())
        if (!haystack.some((value) => value.includes(query))) return false
      }
      if (caseFilter && caseId !== caseFilter) return false
      if (typeFilter && reportType(report) !== typeFilter) return false
      const day = String(report?.generated_at || '').slice(0, 10)
      if (dateFrom && (!day || day < dateFrom)) return false
      if (dateTo && (!day || day > dateTo)) return false
      return true
    })
  }, [reports, invById, search, caseFilter, typeFilter, dateFrom, dateTo])

  const clearFilters = () => {
    setSearch('')
    setCaseFilter('')
    setTypeFilter('')
    setDateFrom('')
    setDateTo('')
  }

  const focusGenerate = useCallback(() => {
    generateRef.current?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'start',
    })
    window.setTimeout(() => generateSelectRef.current?.focus(), 350)
  }, [])

  const handleGenerate = async () => {
    if (!genInvId) {
      setGenError('Select an investigation first.')
      focusGenerate()
      return
    }
    setGenerating(true)
    setGenError(null)
    try {
      await reportsAPI.generate(genInvId)
      await load()
      showSuccess('Report generated from the investigation data')
    } catch (err: any) {
      setGenError(errDetail(err, 'Report generation failed.'))
      showError('Report generation failed')
    } finally {
      setGenerating(false)
    }
  }

  /** Load the real context a report is built from: investigation, evidence, analyses, correlations. */
  const loadReportContext = useCallback(
    async (report: any): Promise<ReportContext> => {
      const investigationId = String(report?.investigation_id || '')
      const inv = invById.get(investigationId) ?? null
      let evidence: any[] = Array.isArray(inv?.evidence) ? inv.evidence : []
      let analyses: any[] = []
      let correlations: any = null
      if (investigationId) {
        const [evidenceRes, analysesRes, correlationRes] = await Promise.allSettled([
          evidenceAPI.list({ investigation_id: investigationId }),
          analysisAPI.results({ investigation_id: investigationId }),
          correlationAPI.get(investigationId),
        ])
        if (evidenceRes.status === 'fulfilled' && Array.isArray(evidenceRes.value?.data)) {
          evidence = evidenceRes.value.data
        }
        if (analysesRes.status === 'fulfilled' && Array.isArray(analysesRes.value?.data)) {
          analyses = analysesRes.value.data
        }
        if (correlationRes.status === 'fulfilled') correlations = correlationRes.value?.data ?? null

        // Real browser-engine pass over the case evidence (capped): the
        // report then reflects the actual bytes, not only stored rows.
        const localAnalyses: any[] = []
        for (const item of evidence.slice(0, 8)) {
          try {
            const blob = (await evidenceAPI.download(item.id)).data as Blob
            const file = new File([blob], item.original_filename || item.filename || 'evidence', {
              type: item.mime_type || blob.type || '',
            })
            const outcome = await runLocalEngine(file)
            if (!outcome) continue
            localAnalyses.push({
              id: `local-${item.id}`,
              module: `${outcome.engine} (local)`,
              status: 'completed',
              evidence_id: item.id,
              result_data: {
                summary: outcome.result.summary,
                findings: outcome.result.findings,
                timeline: outcome.result.timeline || [],
                limitations: outcome.result.limitations || [],
              },
            })
          } catch {
            // The file is not part of the demo snapshot - skip honestly.
          }
        }
        analyses = [...analyses, ...localAnalyses]
      }
      return { inv, evidence, analyses, correlations }
    },
    [invById],
  )

  const openPreview = async (report: any) => {
    setPreview(report)
    setPreviewCtx(null)
    setPreviewError(null)
    setPreviewLoading(true)
    try {
      const ctx = await loadReportContext(report)
      setPreviewCtx(ctx)
    } catch (err: any) {
      setPreviewError(errDetail(err, 'Preview data could not be loaded.'))
    } finally {
      setPreviewLoading(false)
    }
  }

  const closePreview = () => {
    setPreview(null)
    setPreviewCtx(null)
    setPreviewError(null)
  }

  const handleDownload = async (report: any) => {
    setDownloadingId(String(report?.id || ''))
    try {
      const res = await reportsAPI.download(report.id)
      const blob = res?.data
      if (blob instanceof Blob && blob.size > 0) {
        downloadBlob(blob, `${safeFilename(report)}.pdf`)
        showSuccess('Report downloaded')
        return
      }
      throw new Error('The server returned an empty file.')
    } catch (serverErr) {
      // No server-rendered file (demo snapshot reports): build a real PDF
      // locally from the actual loaded report/investigation data.
      try {
        const ctx = await loadReportContext(report)
        const sections = buildReportSections(report, ctx)
        const inv = ctx.inv
        const title = String(report?.title || 'Forensic Report')
        const subtitle = [
          `Case: ${inv?.case_id || NA}`,
          `Generated: ${formatDateTime(report?.generated_at)}`,
          `Report ID: ${report?.id || NA}`,
        ].join('  |  ')
        downloadBlob(buildPdf(title, subtitle, sections), `${safeFilename(report)}.pdf`)
        showSuccess('PDF generated locally from the actual report data')
      } catch (err: any) {
        showError(errDetail(err, 'Download failed'))
      }
    } finally {
      setDownloadingId(null)
    }
  }

  const statCards = [
    { label: 'Total Reports', value: stats.total, icon: FileText, tone: 'text-primary-cyan border-primary-cyan/40 bg-primary-cyan/10' },
    { label: 'Generated', value: stats.generated, icon: CheckCircle2, tone: 'text-success border-success/40 bg-success/10' },
    { label: 'Pending', value: stats.pending, icon: Clock3, tone: 'text-warning border-warning/40 bg-warning/10' },
    { label: 'Failed', value: stats.failed, icon: AlertCircle, tone: 'text-error border-error/40 bg-error/10' },
  ]

  const body = (() => {
    if (loading) {
      return (
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 text-secondary">
          <RefreshCw size={26} className="animate-spin text-primary-cyan" />
          <p className="text-sm">Loading reports…</p>
        </div>
      )
    }
    if (error && reports.length === 0) {
      return (
        <div className="panel flex min-h-[40vh] flex-col items-center justify-center gap-4 p-8 text-center">
          <AlertCircle size={36} className="text-error" />
          <div>
            <h3 className="font-semibold text-main">Reports could not be loaded</h3>
            <p className="mx-auto mt-1 max-w-md text-sm text-secondary">{error}</p>
          </div>
          <Button variant="primary" onClick={() => void load()} className="gap-2">
            <RefreshCw size={14} /> Retry
          </Button>
        </div>
      )
    }
    if (reports.length === 0) {
      return (
        <EmptyState
          icon={FileText}
          title="No forensic reports generated yet."
          description="Generate a report from an existing investigation - it compiles the actual evidence, hashes and analysis results."
          action={
            <Button variant="primary" onClick={focusGenerate} className="gap-2">
              <Plus size={15} /> Generate a report
            </Button>
          }
        />
      )
    }
    if (filtered.length === 0) {
      return (
        <EmptyState
          icon={Search}
          title="No reports match the current filters."
          description="Adjust the search, case, type or date filters to see more reports."
          action={
            <Button variant="secondary" onClick={clearFilters}>
              Clear filters
            </Button>
          }
        />
      )
    }
    return (
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {filtered.map((report: any) => {
          const inv = invById.get(String(report?.investigation_id || ''))
          const metadata = report?.metadata || {}
          const modules = Array.isArray(metadata.modules) && metadata.modules.length > 0
            ? metadata.modules.join(', ')
            : metadata.analysis_count
              ? `${metadata.analysis_count} completed analys${metadata.analysis_count === 1 ? 'is' : 'es'} (names in preview)`
              : NA
          const evidenceCount = metadata.evidence_count ?? inv?.evidence_count ?? NA
          const isDownloading = downloadingId === String(report?.id || '')
          return (
            <Card key={String(report?.id)} className="flex flex-col gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-primary-cyan/40 bg-primary-cyan/10 text-primary-cyan">
                  <FileText size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-main" title={report?.title}>
                    {report?.title || 'Forensic report'}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-secondary" title={inv?.title}>
                    {inv?.title || 'Investigation not available'}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${statusChipClass(report)}`}>
                  {statusLabel(report)}
                </span>
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                <div className="flex min-w-0 gap-1.5">
                  <dt className="shrink-0 text-secondary/60">Report ID</dt>
                  <dd className="truncate font-mono text-secondary" title={report?.id}>{report?.id || NA}</dd>
                </div>
                <div className="flex min-w-0 gap-1.5">
                  <dt className="shrink-0 text-secondary/60">Case ID</dt>
                  <dd className="truncate text-secondary" title={inv?.case_id}>{inv?.case_id || NA}</dd>
                </div>
                <div className="flex min-w-0 gap-1.5">
                  <dt className="shrink-0 text-secondary/60">Type</dt>
                  <dd className="truncate text-secondary">{reportType(report)}</dd>
                </div>
                <div className="flex min-w-0 gap-1.5">
                  <dt className="shrink-0 text-secondary/60">Generated</dt>
                  <dd className="truncate text-secondary">{formatDateTime(report?.generated_at)}</dd>
                </div>
                <div className="flex min-w-0 gap-1.5">
                  <dt className="shrink-0 text-secondary/60">Evidence</dt>
                  <dd className="text-secondary">{evidenceCount} item{evidenceCount === 1 ? '' : 's'}</dd>
                </div>
                <div className="flex min-w-0 gap-1.5">
                  <dt className="shrink-0 text-secondary/60">Modules</dt>
                  <dd className="truncate text-secondary" title={modules}>{modules}</dd>
                </div>
              </dl>

              <div className="mt-auto flex items-center gap-2 border-t border-border/50 pt-3">
                <Button variant="secondary" size="sm" onClick={() => void openPreview(report)} className="gap-1.5">
                  <Eye size={13} /> View
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => void handleDownload(report)}
                  disabled={isDownloading}
                  className="gap-1.5"
                >
                  <Download size={13} /> {isDownloading ? 'Preparing…' : 'Download PDF'}
                </Button>
                {report?.file_size ? (
                  <span className="ml-auto font-mono text-[10px] text-secondary/40">{formatBytes(report.file_size)}</span>
                ) : null}
              </div>
            </Card>
          )
        })}
      </div>
    )
  })()

  return (
    <div className="min-h-full">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          <Button variant="ghost" onClick={() => navigate(-1)} className="text-secondary/60 hover:text-main lg:hidden" aria-label="Back">
            <ArrowLeft size={20} />
          </Button>
          <div>
            <h2 className="text-2xl font-bold uppercase tracking-wide text-main">Forensic Reports</h2>
            <p className="text-secondary">Investigation report management.</p>
          </div>
        </div>
        <Button variant="primary" onClick={focusGenerate} className="gap-2">
          <Plus size={15} /> Generate New Report
        </Button>
      </div>

      {/* Statistics */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {statCards.map((stat) => (
          <div key={stat.label} className="panel flex items-center gap-3 px-4 py-3">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${stat.tone}`}>
              <stat.icon size={16} />
            </span>
            <div className="min-w-0">
              <p className="text-xl font-bold leading-tight text-main">{stat.value}</p>
              <p className="truncate text-[11px] uppercase tracking-wider text-secondary/70">{stat.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Generate panel */}
        <div className="lg:col-span-4">
          <div ref={generateRef}>
            <Card>
              <CardHeader title="Generate Report" subtitle="Compiles the investigation's actual data into a PDF." />
              <div className="space-y-3">
                <div className="space-y-2">
                  <label className="label" htmlFor="report-investigation">Investigation</label>
                  <select
                    id="report-investigation"
                    ref={generateSelectRef}
                    className="input"
                    value={genInvId}
                    onChange={(e) => { setGenInvId(e.target.value); setGenError(null) }}
                  >
                    <option value="">Select an investigation…</option>
                    {investigations.map((inv) => (
                      <option key={String(inv.id)} value={String(inv.id)}>
                        {inv.case_id || inv.id} — {inv.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="rounded-lg border border-border/50 bg-secondary/50 p-3">
                  <p className="mb-2 text-xs font-semibold text-secondary/70">Report includes</p>
                  <ul className="space-y-1 text-xs text-secondary">
                    <li>• Investigation overview, objectives and examiner notes</li>
                    <li>• Evidence inventory with SHA-256 hashes</li>
                    <li>• Chain-of-custody records</li>
                    <li>• Module-wise findings (DeepTrace, SpyTrace, VoiceProof, CyberSleuth)</li>
                    <li>• Timeline and correlation results</li>
                    <li>• Limitations and conclusion - "Not Analysed" where evidence is missing</li>
                  </ul>
                </div>
                {genError ? (
                  <p role="alert" className="flex items-start gap-1.5 text-xs text-error">
                    <AlertCircle size={13} className="mt-0.5 shrink-0" /> {genError}
                  </p>
                ) : null}
                <Button variant="primary" onClick={() => void handleGenerate()} disabled={generating} className="w-full">
                  {generating ? (
                    <span className="flex items-center justify-center gap-2">
                      <RefreshCw size={14} className="animate-spin" /> Generating PDF…
                    </span>
                  ) : (
                    <span className="flex items-center justify-center gap-2">
                      <FileText size={15} /> Generate Report
                    </span>
                  )}
                </Button>
              </div>
            </Card>
          </div>
        </div>

        {/* Recent reports */}
        <div className="space-y-4 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold uppercase tracking-widest text-secondary/80">
              Recent Reports {filtered.length !== reports.length ? `(${filtered.length} of ${reports.length})` : `(${reports.length})`}
            </h3>
            {error && reports.length > 0 ? (
              <button onClick={() => void load()} className="flex items-center gap-1 text-xs text-error hover:underline">
                <RefreshCw size={12} /> {error} — Retry
              </button>
            ) : null}
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-secondary/50" />
              <input
                type="search"
                className="input pl-8"
                placeholder="Search title, report ID, case…"
                aria-label="Search reports"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select className="input w-auto" aria-label="Filter by case" value={caseFilter} onChange={(e) => setCaseFilter(e.target.value)}>
              <option value="">All cases</option>
              {caseOptions.map((caseId) => (
                <option key={caseId} value={caseId}>{caseId}</option>
              ))}
            </select>
            <select className="input w-auto" aria-label="Filter by report type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">All types</option>
              {typeOptions.map((type) => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
            <input
              type="date"
              className="input w-auto"
              aria-label="From date"
              title="From date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
            <input
              type="date"
              className="input w-auto"
              aria-label="To date"
              title="To date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
            {filtersActive ? (
              <button
                onClick={clearFilters}
                className="flex items-center gap-1 rounded-md border border-border/60 px-2 py-1.5 text-xs text-secondary transition hover:border-primary-cyan/50 hover:text-primary-cyan"
              >
                <X size={12} /> Clear
              </button>
            ) : null}
          </div>

          {body}
        </div>
      </div>

      {/* Report preview */}
      {preview ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={closePreview}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Report preview: ${preview.title || 'Forensic report'}`}
            className="panel flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden !bg-background/95"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-start gap-3 border-b border-primary-cyan/30 bg-gradient-to-r from-primary-cyan/10 to-transparent p-5">
              <FileText size={20} className="mt-0.5 shrink-0 text-primary-cyan" />
              <div className="min-w-0 flex-1">
                <p className="mb-0.5 text-[9px] font-bold uppercase tracking-[0.25em] text-primary-cyan/80">
                  Synora AI · Forensic Report
                </p>
                <h3 className="truncate font-bold text-main">{preview.title || 'Forensic report'}</h3>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                  <span className="rounded border border-border/70 bg-secondary/40 px-1.5 py-0.5 font-mono text-secondary">
                    {previewCtx?.inv?.case_id || NA}
                  </span>
                  <span className="rounded border border-border/70 bg-secondary/40 px-1.5 py-0.5 text-secondary">
                    {formatDateTime(preview.generated_at)}
                  </span>
                  <span className="rounded border border-success/40 bg-success/10 px-1.5 py-0.5 text-success">{statusLabel(preview)}</span>
                  <span className="rounded border border-border/70 bg-secondary/40 px-1.5 py-0.5 text-secondary">{reportType(preview)}</span>
                </div>
              </div>
              <Button variant="ghost" size="sm" onClick={closePreview} aria-label="Close preview">
                <X size={16} />
              </Button>
            </header>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {previewLoading ? (
                <div className="flex flex-col items-center justify-center gap-3 py-10 text-secondary">
                  <RefreshCw size={24} className="animate-spin text-primary-cyan" />
                  <p className="text-sm">Loading report data…</p>
                </div>
              ) : previewError ? (
                <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
                  <AlertCircle size={30} className="text-error" />
                  <p className="max-w-sm text-sm text-secondary">{previewError}</p>
                  <Button variant="secondary" onClick={() => void openPreview(preview)} className="gap-1.5">
                    <RefreshCw size={13} /> Retry
                  </Button>
                </div>
              ) : (
                <>
                  <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
                    Every section below is compiled from the actual investigation, evidence and analysis data.
                    Sections without available data are marked "Not Available" or "Not Analysed" - never invented.
                  </p>
                  {buildReportSections(preview, previewCtx ?? { inv: null, evidence: [], analyses: [], correlations: null }).map((section, index) => (
                    <PreviewSection key={section.heading} title={section.heading} lines={section.lines} index={index + 1} />
                  ))}
                </>
              )}
            </div>

            <footer className="flex items-center justify-between gap-2 border-t border-border/60 p-4">
              <span className="truncate font-mono text-[10px] text-secondary/40" title={preview.id}>{preview.id}</span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={closePreview}>Close</Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => void handleDownload(preview)}
                  disabled={downloadingId === String(preview.id || '')}
                  className="gap-1.5"
                >
                  <Download size={13} /> {downloadingId === String(preview.id || '') ? 'Preparing…' : 'Download PDF'}
                </Button>
              </div>
            </footer>
          </div>
        </div>
      ) : null}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Preview section rendering
// ---------------------------------------------------------------------------

function PreviewSection({ title, lines, index }: { title: string; lines: string[]; index: number }) {
  const unavailable = lines.length === 1 && (lines[0] === NA || lines[0].startsWith('Not Analysed'))
  return (
    <section className="relative rounded-r-lg border-l-2 border-primary-cyan/50 bg-secondary/20 py-2.5 pl-4 pr-2">
      <h4 className="mb-2 flex items-baseline gap-2 text-[11px] font-bold uppercase tracking-widest text-primary-cyan">
        <span className="font-mono text-[10px] text-secondary/40">{String(index).padStart(2, '0')}</span>
        {title}
      </h4>
      <div className={`space-y-1 text-sm ${unavailable ? 'italic text-secondary/60' : 'text-secondary'}`}>
        {lines.map((line, lineIndex) => {
          if (line === '') return <div key={lineIndex} className="h-1" />
          const kv = /^([A-Za-z][A-Za-z0-9 /()_-]{1,40}):\s(.+)$/.exec(line)
          return (
            <p key={lineIndex} className={line.startsWith('- ') || /^\d+\./.test(line) ? 'pl-1' : ''}>
              {kv ? (
                <>
                  <span className="font-medium text-text-main">{kv[1]}:</span>{' '}
                  <span className={/^[0-9a-f]{32,}$/i.test(kv[2]) ? 'break-all font-mono text-[12px]' : ''}>{kv[2]}</span>
                </>
              ) : line}
            </p>
          )
        })}
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------
// Report sections - single source of truth for preview AND the generated PDF
// ---------------------------------------------------------------------------

function findingLines(findings: any): string[] {
  if (!findings) return []
  const rows = Array.isArray(findings) ? findings : [findings]
  return rows.map((finding) => {
    if (typeof finding === 'string') return `- ${finding}`
    if (finding && typeof finding === 'object') {
      const severity = finding.severity ? `[${String(finding.severity).toUpperCase()}] ` : ''
      const label = finding.label || finding.title || finding.name || ''
      const detail = finding.detail || finding.description || finding.message || ''
      const text = [label, detail].filter(Boolean).join(': ')
      return `- ${severity}${text || JSON.stringify(finding).slice(0, 200)}`
    }
    return `- ${String(finding)}`
  })
}

function correlationLines(correlations: any, analysisCount = 0): string[] {
  if (!correlations) {
    return [
      'Not Analysed - the correlation engine has not been run for this case.',
      `${analysisCount} analysis result(s) were available to correlate. Run Correlation from the Investigation Engine to populate this section.`,
    ]
  }
  const lines: string[] = []
  const connections = Array.isArray(correlations.connections) ? correlations.connections : []
  const timeline = Array.isArray(correlations.timeline) ? correlations.timeline : []
  const nodes = Array.isArray(correlations.graph?.nodes) ? correlations.graph.nodes : []
  const edges = Array.isArray(correlations.graph?.edges) ? correlations.graph.edges : []
  lines.push(`Connections recorded: ${connections.length}`)
  lines.push(`Timeline links: ${timeline.length}`)
  lines.push(`Graph: ${nodes.length} nodes, ${edges.length} edges`)
  for (const connection of connections.slice(0, 8)) {
    if (typeof connection === 'string') lines.push(`- ${connection}`)
    else if (connection && typeof connection === 'object') {
      const from = connection.from_label || connection.source_label || connection.source || ''
      const to = connection.to_label || connection.target_label || connection.target || ''
      const kind = connection.kind || connection.type || 'related'
      lines.push(`- ${from} → ${to} (${kind})`)
    }
  }
  const repeated = nodes.filter((node: any) => Number(node?.count || 0) > 1)
  if (repeated.length > 0) {
    lines.push('Shared / repeated entities:')
    for (const node of repeated.slice(0, 8)) {
      lines.push(`- ${node.label || node.id} (${node.type || 'entity'}${node.module ? `, ${node.module}` : ''}) x${node.count}`)
    }
  }
  if (connections.length === 0 && repeated.length === 0) {
    lines.push('No cross-evidence associations were recorded by the correlation engine.')
  }
  lines.push('Note: a recorded connection is a computed association, not a verified match.')
  return lines
}

function buildReportSections(report: any, ctx: ReportContext): ReportSectionData[] {
  const { inv, analyses, correlations } = ctx
  const cp = inv?.case_profile || null
  const evidence: any[] = ctx.evidence.length > 0 ? ctx.evidence : Array.isArray(inv?.evidence) ? inv.evidence : []
  const metadata = report?.metadata || {}
  const modulesRun = [...new Set(analyses.map((a) => a?.module).filter(Boolean))] as string[]
  const correlationConnections = Array.isArray(correlations?.connections) ? correlations.connections.length : 0

  const overviewLines = [
    `Case ID: ${inv?.case_id || NA}`,
    `Investigation: ${inv?.title || NA}`,
    `Category: ${inv?.category || NA}`,
    `Status: ${inv?.status || NA}`,
    `Priority: ${inv?.priority || NA}`,
    `Location: ${cp?.location || inv?.location || NA}`,
    `Period: ${cp?.date_range || (inv?.created_at ? `Opened ${formatDateTime(inv.created_at)}${inv?.updated_at ? `, last update ${formatDateTime(inv.updated_at)}` : ''}` : NA)}`,
    `Background: ${cp?.background || inv?.description || NA}`,
  ]

  const objectiveLines = Array.isArray(cp?.objectives) && cp.objectives.length > 0
    ? cp.objectives.map((objective: string, index: number) => `${index + 1}. ${objective}`)
    : ['No investigation objectives are recorded for this case.']

  const inventoryLines = evidence.length > 0
    ? [
        `Evidence items: ${evidence.length}`,
        ...evidence.map((item) =>
          `${item.original_filename || item.filename || item.id} — ${item.mime_type || 'unknown type'} — ${formatBytes(item.file_size)} — status: ${item.status || 'unknown'}`,
        ),
      ]
    : [NA]

  const hashLines = evidence.length > 0 && evidence.some((item) => item.sha256_hash)
    ? evidence.map((item) => `${item.original_filename || item.filename || item.id}: ${item.sha256_hash || NA}`)
    : [NA]

  const custodyLines = evidence.length > 0
    ? [
        'Custody trail from Evidence Vault upload records:',
        ...evidence.map((item) => {
          const explicit = item.chain_of_custody || item.custody
          if (Array.isArray(explicit) && explicit.length > 0) {
            return `${item.original_filename || item.id}: ${explicit.map((entry: any) => String(entry)).join(' | ')}`
          }
          return `${item.original_filename || item.filename || item.id} — uploaded ${formatDateTime(item.uploaded_at)} by ${item.uploaded_by_name || item.uploaded_by || 'unknown'} — storage: ${item.storage_path || NA}`
        }),
      ]
    : [NA]

  const methodologyLines = Array.isArray(cp?.techniques) && cp.techniques.length > 0
    ? cp.techniques.map((technique: string) => `- ${technique}`)
    : [`No case-specific methodology is recorded. Modules actually run for this case: ${modulesRun.join(', ') || 'none'}.`]

  const findingSections: string[] = []
  if (analyses.length > 0) {
    for (const analysis of analyses) {
      const data = analysis?.result_data || {}
      findingSections.push(`${analysis.module || 'unknown module'} — status: ${analysis.status || 'unknown'} (${analysis.evidence_id || 'evidence n/a'})`)
      if (data.summary) findingSections.push(`  Summary: ${data.summary}`)
      const rows = findingLines(data.findings)
      if (rows.length > 0) findingSections.push(...rows.map((row) => `  ${row}`))
      findingSections.push('')
    }
  }
  const findingsLines = analyses.length > 0
    ? [`${analyses.length} completed analysis result(s):`, ...findingSections.filter((line, index) => !(line === '' && findingSections[index - 1] === ''))]
    : ['Not Analysed - no completed analysis results are available for this investigation.']

  const timelineEvents: { timestamp: any; label: string }[] = []
  for (const analysis of analyses) {
    const entries = analysis?.result_data?.timeline
    if (Array.isArray(entries)) {
      for (const entry of entries) {
        timelineEvents.push({
          timestamp: entry?.timestamp,
          label: `${analysis.module || 'module'}: ${entry?.label || entry?.event || entry?.details || ''}`,
        })
      }
    }
  }
  if (Array.isArray(correlations?.timeline)) {
    for (const entry of correlations.timeline) {
      timelineEvents.push({
        timestamp: entry?.timestamp,
        label: `correlation: ${entry?.label || entry?.event || entry?.description || ''}`,
      })
    }
  }
  for (const item of evidence) {
    if (item?.uploaded_at) {
      timelineEvents.push({ timestamp: item.uploaded_at, label: `evidence uploaded: ${item.original_filename || item.filename || item.id}` })
    }
  }
  const timeValue = (value: any) => {
    const t = value ? new Date(value).getTime() : NaN
    return Number.isNaN(t) ? Infinity : t
  }
  timelineEvents.sort((a, b) => timeValue(a.timestamp) - timeValue(b.timestamp))
  const timelineLines = timelineEvents.length > 0
    ? [
        `${timelineEvents.length} event(s), merged from module analyses, correlation and evidence records:`,
        ...timelineEvents.slice(0, 60).map((event) => `${formatDateTime(event.timestamp)} — ${event.label}`),
        ...(timelineEvents.length > 60 ? [`… ${timelineEvents.length - 60} more event(s) omitted from this view`] : []),
      ]
    : [NA]

  const limitationLines = Array.isArray(cp?.limitations) && cp.limitations.length > 0
    ? cp.limitations.map((limitation: string) => `- ${limitation}`)
    : ['No case-specific limitations are recorded for this investigation.']

  const notesLines = [
    inv?.notes ? String(inv.notes) : 'No free-text examiner note was recorded for this case.',
    '',
    'Examination record (derived from the stored data):',
    `- Evidence items examined: ${evidence.length}`,
    `- Analysis results referenced: ${analyses.length}${modulesRun.length > 0 ? ` (modules: ${modulesRun.join(', ')})` : ''}`,
    `- Correlation entries: ${correlations ? correlationConnections : 'no correlation result stored'}`,
    `- Report generated ${formatDateTime(report?.generated_at)} by ${report?.generated_by || 'the system'}.`,
  ]

  const conclusionLines = [
    cp?.outcome || 'No documented case outcome is stored for this investigation.',
    '',
    `Basis: ${evidence.length} evidence item(s) and ${analyses.length} analysis result(s) available at generation time.`,
    'Conclusions are limited to the evidence and analysis results actually available above; nothing was inferred beyond them.',
  ]

  const appendixLines = [
    `Report ID: ${report?.id || NA}`,
    `Report type: ${reportType(report)}`,
    `Case slug: ${inv?.case_slug || inv?.slug || NA}`,
    `Investigation ID: ${inv?.id || report?.investigation_id || NA}`,
    `Generated at: ${formatDateTime(report?.generated_at)}`,
    `Generated by: ${report?.generated_by || NA}`,
    `File size: ${report?.file_size ? formatBytes(report.file_size) : NA}`,
    `Report SHA-256: ${report?.sha256_hash || NA}`,
    `Storage path: ${report?.storage_path || NA}`,
    `Analysis results included: ${metadata.analysis_count ?? analyses.length}`,
    `Evidence items included: ${metadata.evidence_count ?? evidence.length}`,
    `Correlation entries: ${metadata.correlation_count ?? correlationConnections}`,
    `Modules included: ${modulesRun.join(', ') || 'none'}`,
    `Correlation result ID: ${correlations?.id || NA}`,
    'Generator: Synora AI · CyberSleuth · client-side PDF (dependency-free writer)',
    'Integrity note: SHA-256 values above identify files and reports; they do not prove content authenticity.',
    cp?.synthetic_notice ? `Notice: ${cp.synthetic_notice}` : '',
    metadata.classification ? `Classification: ${metadata.classification}` : '',
    metadata.demo || metadata.library_case
      ? 'Demo-mode report: assembled from the embedded snapshot; synthetic rows are labelled SYNTHETIC-TRAINING and are not original case exhibits.'
      : '',
  ].filter((line) => line !== '' && !line.endsWith(': Not Available'))

  return [
    { heading: 'Case Overview', lines: overviewLines },
    { heading: 'Investigation Objectives', lines: objectiveLines },
    { heading: 'Evidence Inventory', lines: inventoryLines },
    { heading: 'Evidence Hashes (SHA-256)', lines: hashLines },
    { heading: 'Chain of Custody', lines: custodyLines },
    { heading: 'Analysis Methodology', lines: methodologyLines },
    { heading: 'Findings (Module-wise)', lines: findingsLines },
    { heading: 'Timeline', lines: timelineLines },
    { heading: 'Correlation Results', lines: correlationLines(correlations, analyses.length) },
    { heading: 'Limitations', lines: limitationLines },
    { heading: 'Examiner Notes', lines: notesLines },
    { heading: 'Conclusion', lines: conclusionLines },
    { heading: 'Appendices', lines: appendixLines.length > 0 ? appendixLines : [NA] },
  ]
}
