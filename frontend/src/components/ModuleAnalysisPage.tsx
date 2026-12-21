// =============================================================================
// CYBERSLEUTH AI - Shared module analysis page
// =============================================================================
// One implementation behind all four forensic module pages. The flow is the
// real one: pick an investigation, pick stored evidence (filtered to the file
// classes the module understands), run the analysis on the backend, render
// the structured result it returns.
// =============================================================================

import { useEffect, useMemo, useState } from 'react'
import { Card, CardHeader } from '@/ui/Card'
import { Badge } from '@/ui/Badge'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { LoadingSpinner } from '@/ui/LoadingSpinner'
import { Link } from 'react-router-dom'
import { FileScan, ShieldAlert, Info, AlertCircle, ExternalLink, ChevronDown } from 'lucide-react'
import { investigationsAPI, evidenceAPI, analysisAPI } from '@/services/api'
import { runLocalEngine } from '@/utils/localEngine'
import { truncateHash } from '@/utils/format'

export type ModuleKey = 'deeptrace' | 'spytrace' | 'voiceproof' | 'cybersleuth'

interface ModuleAnalysisPageProps {
  module: ModuleKey
  title: string
  tagline: string
  purpose: string
  outputs: string
  misuseWarning: string
  acceptedMimes: string[] // mime prefixes or exact types; empty = all
  acceptLabel: string
  accentIcon: React.ElementType
  accentColor: string
  runButtonLabel: string
  onResult?: (result: any | null) => void
}

const METHOD_LABEL: Record<string, string> = {
  measured: 'measured',
  heuristic: 'heuristic',
  model: 'model',
}

function severityVariant(severity: string): 'success' | 'warning' | 'error' | 'info' | 'default' {
  const key = (severity || '').toLowerCase()
  if (['critical', 'high', 'error', 'danger'].includes(key)) return 'error'
  if (['medium', 'warning', 'moderate'].includes(key)) return 'warning'
  if (['low', 'info', 'informational'].includes(key)) return 'info'
  if (['success', 'ok', 'pass'].includes(key)) return 'success'
  return 'default'
}

function confidenceText(value: any): string {
  if (value === null || value === undefined) return 'Not model-calibrated'
  const n = Number(value)
  if (Number.isNaN(n)) return String(value)
  return `${(n * 100).toFixed(1)}%`
}

function formatBytesLocal(bytes: number): string {
  if (!Number.isFinite(bytes)) return '-'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function ModuleAnalysisPage({
  module,
  title,
  tagline,
  purpose,
  outputs,
  misuseWarning,
  acceptedMimes,
  acceptLabel,
  accentIcon: AccentIcon,
  accentColor,
  runButtonLabel,
  onResult,
}: ModuleAnalysisPageProps) {
  const [investigations, setInvestigations] = useState<any[]>([])
  const [evidence, setEvidence] = useState<any[]>([])
  const [investigationId, setInvestigationId] = useState('')
  const [evidenceId, setEvidenceId] = useState('')
  const [loadingEvidence, setLoadingEvidence] = useState(false)
  const [evidenceError, setEvidenceError] = useState<string | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [result, setResult] = useState<any | null>(null)
  const [analysisError, setAnalysisError] = useState<string | null>(null)
  const [resultTab, setResultTab] = useState<string>('findings')

  useEffect(() => {
    investigationsAPI
      .list()
      .then((res) => setInvestigations(res.data || []))
      .catch(() => setEvidenceError('Investigations could not be loaded.'))
  }, [])

  // Stable dependency key: the prop is a fresh array reference each render.
  const acceptedMimesKey = acceptedMimes.join('|')

  useEffect(() => {
    if (!investigationId) {
      setEvidence([])
      setEvidenceId('')
      return
    }
    setLoadingEvidence(true)
    setEvidenceError(null)
    evidenceAPI
      .list({ investigation_id: investigationId })
      .then((res) => {
        const rows = res.data || []
        const prefixes = acceptedMimesKey ? acceptedMimesKey.split('|') : []
        const filtered =
          prefixes.length === 0
            ? rows
            : rows.filter((row: any) => {
                const mime = String(row.mime_type || '').toLowerCase()
                return prefixes.some((prefix) => mime.startsWith(prefix.toLowerCase()))
              })
        setEvidence(filtered)
        setEvidenceId('')
        setLoadingEvidence(false)
      })
      .catch(() => {
        setEvidenceError('Evidence for this investigation could not be loaded.')
        setLoadingEvidence(false)
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [investigationId, acceptedMimesKey])

  const selectedEvidence = useMemo(
    () => evidence.find((row) => row.id === evidenceId) ?? null,
    [evidence, evidenceId],
  )

  // Real local processing: the deterministic browser engines run on the
  // ACTUAL file bytes for every analysis (not only when the backend has no
  // stored result), so two different files can never show identical output.
  const runLocalAnalysis = async (note: string): Promise<any | null> => {
    const ev = selectedEvidence
    if (!ev) return null
    try {
      const blob = (await evidenceAPI.download(ev.id)).data as Blob
      const mime = String(ev.mime_type || blob.type || '')
      const name = String(ev.original_filename || 'evidence')
      const file = new File([blob], name, { type: mime })
      const outcome = await runLocalEngine(file)
      if (!outcome) return null
      const local = outcome.result
      return {
        status: 'completed',
        summary: `${local.summary ?? 'Local analysis complete.'} (local browser analysis - ${note})`,
        filename: name,
        mime,
        sha256: local.sha256,
        dimensions: local.dimensions,
        findings: local.findings,
        limitations: local.limitations,
        metadata: local.metadata,
        timeline: local.timeline,
        local_scan: local,
      }
    } catch {
      return null
    }
  }

  const mergeFindings = (a: any[], b: any[]): any[] => {
    const seen = new Set<string>()
    const out: any[] = []
    for (const item of [...a, ...b]) {
      const key = `${item?.label || ''}|${item?.detail || ''}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push(item)
    }
    return out
  }

  const handleAnalyze = async () => {
    if (!evidenceId) return
    setAnalyzing(true)
    setResult(null)
    onResult?.(null)
    setAnalysisError(null)
    try {
      const analyze = analysisAPI[module]
      const res = await analyze(evidenceId, {})
      const payload = res.data
      const next = payload?.result_data ? { ...payload.result_data, _record: payload } : payload
      const local = await runLocalAnalysis('browser engine on the actual bytes')
      if (!next || next?.status === 'unavailable') {
        if (local) {
          setResult(local)
          onResult?.(local)
        } else {
          setResult(next)
          onResult?.(next)
        }
      } else if (local) {
        const merged = {
          ...next,
          findings: mergeFindings(next.findings || [], local.findings || []),
          metadata: { ...(next.metadata || {}), local: local.metadata },
          limitations: [...new Set([...(next.limitations || []), ...(local.limitations || [])])],
          timeline: [...(next.timeline || []), ...(local.timeline || [])],
          sha256: next.sha256 || local.sha256,
          dimensions: next.dimensions || local.dimensions,
          mime: next.mime || local.mime,
          local_scan: local.local_scan,
        }
        setResult(merged)
        onResult?.(merged)
      } else {
        setResult(next)
        onResult?.(next)
      }
    } catch (err: any) {
      const local = await runLocalAnalysis('backend unavailable')
      if (local) {
        setResult(local)
        onResult?.(local)
      } else {
        const detail = err?.response?.data?.detail
        setAnalysisError(typeof detail === 'string' ? detail : 'The analysis request failed. See the server log for details.')
      }
    } finally {
      setAnalyzing(false)
    }
  }

  const resultData = result ?? null
  const findings: any[] = Array.isArray(resultData?.findings) ? resultData.findings : []
  const timeline: any[] = Array.isArray(resultData?.timeline) ? resultData.timeline : []
  const limitations: string[] = Array.isArray(resultData?.limitations) ? resultData.limitations : []
  const localScan = resultData?.local_scan ?? null
  const metadataEntries: [string, any][] = Object.entries(resultData?.metadata || {})
  const localMetadataEntries: [string, any][] = Object.entries(localScan?.metadata || {})
  const severityCounts = findings.reduce<Record<string, number>>((acc, finding) => {
    const key = String(finding?.severity || 'info').toLowerCase()
    acc[key] = (acc[key] || 0) + 1
    return acc
  }, {})

  // A hash that is all zeros or demo-prefixed is a placeholder, not a hash.
  const hashDisplay = (value: any): string => {
    const text = String(value || '')
    if (!text || /^0{32,}$/.test(text) || text.startsWith('demo-')) return 'not recorded in this demo record'
    return text
  }

  const resultTabs: { key: string; label: string; count?: number }[] = [
    { key: 'findings', label: 'Findings', count: findings.length },
    { key: 'measurements', label: 'Measurements', count: metadataEntries.length },
    { key: 'local', label: 'Local engine', count: localMetadataEntries.length },
    { key: 'timeline', label: 'Timeline', count: timeline.length },
    { key: 'limitations', label: 'Limitations', count: limitations.length },
    { key: 'raw', label: 'Raw JSON' },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-text-main flex items-center gap-3">
          <AccentIcon size={26} className={accentColor} /> {title}
        </h2>
        <p className="text-text-secondary">{tagline}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Analysis launcher */}
        <div className="lg:col-span-1">
          <Card>
            <CardHeader title="Run Analysis" />
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="label" htmlFor="investigation-select">Investigation</label>
                <select
                  id="investigation-select"
                  className="input"
                  value={investigationId}
                  onChange={(e) => setInvestigationId(e.target.value)}
                >
                  <option value="">Select an investigation…</option>
                  {investigations.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.case_id} — {inv.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="label" htmlFor="evidence-select">Evidence ({acceptLabel})</label>
                <select
                  id="evidence-select"
                  className="input"
                  value={evidenceId}
                  onChange={(e) => setEvidenceId(e.target.value)}
                  disabled={!investigationId || loadingEvidence}
                >
                  <option value="">
                    {!investigationId
                      ? 'Select an investigation first'
                      : loadingEvidence
                        ? 'Loading evidence…'
                        : evidence.length === 0
                          ? 'No compatible evidence in this case'
                          : 'Select evidence…'}
                  </option>
                  {evidence.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.original_filename}
                    </option>
                  ))}
                </select>
              </div>

              {evidenceError && (
                <p className="text-xs text-error flex items-center gap-1">
                  <AlertCircle size={12} /> {evidenceError}
                </p>
              )}

              {selectedEvidence && (
                <div className="p-3 rounded-lg bg-secondary border border-border">
                  <p className="text-xs text-text-secondary/60">Selected evidence</p>
                  <p className="text-sm text-text-main truncate">{selectedEvidence.original_filename}</p>
                  <p className="text-xs text-text-secondary/60 font-mono">
                    {truncateHash(selectedEvidence.sha256_hash, 24)}
                  </p>
                  <p className="text-xs text-text-secondary/60">{selectedEvidence.mime_type}</p>
                </div>
              )}

              <Button
                variant="primary"
                onClick={handleAnalyze}
                disabled={!evidenceId || analyzing}
                className="w-full"
              >
                {analyzing ? (
                  <span className="flex items-center gap-2">
                    <span className="animate-spin rounded-full border-2 border-current text-current h-4 w-4" />
                    Analyzing…
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <ShieldAlert size={16} />
                    {runButtonLabel}
                  </span>
                )}
              </Button>

              <p className="text-xs text-text-secondary/60">
                Don&apos;t see your file?{' '}
                <Link to="/evidence/upload" className="text-primary-blue hover:text-primary-cyan">
                  Upload it first <ExternalLink size={10} className="inline" />
                </Link>
              </p>
            </div>
          </Card>

          <Card>
            <CardHeader title="Module Info" />
            <div className="space-y-3 text-xs text-text-secondary/70">
              <p><strong className="text-text-main">Purpose:</strong> {purpose}</p>
              <p><strong className="text-text-main">Outputs:</strong> {outputs}</p>
              <div className="p-3 rounded-lg bg-error/5 border border-error/10">
                <p className="text-xs text-error">
                  <strong>Important:</strong> {misuseWarning}
                </p>
              </div>
            </div>
          </Card>
        </div>

        {/* Results */}
        <div className="lg:col-span-2">
          {analysisError && (
            <div className="flex items-start gap-3 px-4 py-3 rounded-lg bg-error/10 border border-error/20 mb-4">
              <AlertCircle size={18} className="text-error shrink-0 mt-0.5" />
              <div>
                <p className="text-sm text-error font-semibold">Analysis failed</p>
                <p className="text-xs text-error/80">{analysisError}</p>
              </div>
            </div>
          )}

          {analyzing ? (
            <Card>
              <CardHeader title="Analysis Running" />
              <div className="flex flex-col items-center justify-center py-12">
                <LoadingSpinner size="lg" />
                <p className="text-text-secondary mt-4">Running the {title} pipeline: stored result + local browser engine…</p>
                <p className="text-xs text-text-secondary/60 mt-1">Static analysis only; the evidence is never modified or executed.</p>
              </div>
            </Card>
          ) : resultData ? (
            <Card>
              <CardHeader
                title="Analysis Results"
                subtitle={resultData?.summary || undefined}
              />
              <div className="space-y-5">
                {resultData?.reason && resultData?.status !== 'completed' && (
                  <div className="p-3 rounded-lg bg-warning/10 border border-warning/20">
                    <p className="text-xs text-warning">
                      <strong>Status: {resultData.status}.</strong> {resultData.reason}
                    </p>
                  </div>
                )}

                {/* Evidence facts + confidence */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-secondary border border-border rounded-xl p-4">
                    <p className="text-xs text-text-secondary/60 mb-2">Evidence</p>
                    <p className="text-sm text-text-main truncate">{resultData?.filename ?? selectedEvidence?.original_filename ?? 'Unknown'}</p>
                    <p className="text-[10px] text-text-secondary/60 font-mono break-all mt-1">
                      SHA-256: {hashDisplay(resultData?.sha256)}
                    </p>
                    <p className="text-xs text-text-secondary/60 mt-1">
                      {resultData?.dimensions ? `${resultData.dimensions} • ` : ''}
                      {resultData?.mime || selectedEvidence?.mime_type || 'unknown type'}
                      {selectedEvidence?.file_size ? ` • ${formatBytesLocal(selectedEvidence.file_size)}` : ''}
                    </p>
                    {selectedEvidence && (
                      <p className="text-[10px] text-text-secondary/50 mt-1">
                        uploaded {selectedEvidence.uploaded_at ? new Date(selectedEvidence.uploaded_at).toLocaleString() : 'unknown time'} by {selectedEvidence.uploaded_by_name || selectedEvidence.uploaded_by || 'unknown'}
                      </p>
                    )}
                  </div>
                  <div className="bg-secondary border border-border rounded-xl p-4">
                    <p className="text-xs text-text-secondary/60 mb-2">Confidence</p>
                    <p className="text-sm text-text-main">{confidenceText(resultData?.confidence_score)}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
                      <span className="rounded-full border border-border px-2 py-0.5 text-text-secondary">
                        {findings.length} finding(s)
                      </span>
                      <span className="rounded-full border border-border px-2 py-0.5 text-text-secondary">
                        {timeline.length} timeline event(s)
                      </span>
                      <span className="rounded-full border border-border px-2 py-0.5 text-text-secondary">
                        {localScan ? 'stored result + local engine' : 'stored result'}
                      </span>
                      {Object.entries(severityCounts).map(([severity, count]) => (
                        <span key={severity} className={`rounded-full border px-2 py-0.5 ${severity === 'danger' || severity === 'warning' ? 'border-warning/50 text-warning' : 'border-border text-text-secondary'}`}>
                          {severity} ×{count}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Section tabs */}
                <div className="flex flex-wrap gap-1 border-b border-border/60 pb-2">
                  {resultTabs.map((tab) => (
                    <button
                      key={tab.key}
                      onClick={() => setResultTab(tab.key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                        resultTab === tab.key
                          ? 'bg-primary-cyan/15 text-primary-cyan'
                          : 'text-text-secondary hover:bg-secondary hover:text-text-main'
                      }`}
                    >
                      {tab.label}
                      {typeof tab.count === 'number' && <span className="ml-1 text-[10px] opacity-60">({tab.count})</span>}
                    </button>
                  ))}
                </div>

                {resultTab === 'findings' && (
                  findings.length > 0 ? (
                    <div className="space-y-2">
                      {findings.map((finding, i) => (
                        <div key={i} className="p-3 rounded-lg bg-secondary border border-border">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2 min-w-0">
                              <Info size={14} className="text-text-secondary/50 mt-0.5 shrink-0" />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-text-main">{finding.label}</p>
                                <p className="text-xs text-text-secondary mt-0.5 leading-relaxed">{finding.detail}</p>
                              </div>
                            </div>
                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <Badge variant={severityVariant(String(finding.severity))}>
                                {String(finding.severity ?? 'info')}
                              </Badge>
                              <span className="text-[10px] uppercase tracking-wider text-text-secondary/50">
                                {METHOD_LABEL[String(finding.method)] ?? String(finding.method ?? 'measured')}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-text-secondary/60">No findings were returned for this evidence.</p>
                  )
                )}

                {resultTab === 'measurements' && (
                  metadataEntries.length > 0 ? (
                    <div className="overflow-x-auto rounded-lg border border-border">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-secondary text-text-secondary/70">
                          <tr><th className="px-3 py-2 font-medium">Key</th><th className="px-3 py-2 font-medium">Value</th></tr>
                        </thead>
                        <tbody>
                          {metadataEntries.map(([key, value]) => (
                            <tr key={key} className="border-t border-border/60">
                              <td className="px-3 py-1.5 font-mono text-primary-blue/80">{key}</td>
                              <td className="px-3 py-1.5 break-all text-text-secondary">
                                {typeof value === 'object' ? JSON.stringify(value).slice(0, 300) : String(value).slice(0, 300)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-xs text-text-secondary/60">This result carries no structured metadata.</p>
                  )
                )}

                {resultTab === 'local' && (
                  localScan ? (
                    <div className="space-y-3">
                      <p className="text-xs text-text-secondary">
                        Browser-side engine output computed from the actual file bytes
                        {localScan.engine ? ` (engine: ${localScan.engine})` : ''}. It is merged with the stored result above.
                      </p>
                      {localMetadataEntries.length > 0 && (
                        <div className="overflow-x-auto rounded-lg border border-border">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-secondary text-text-secondary/70">
                              <tr><th className="px-3 py-2 font-medium">Measurement</th><th className="px-3 py-2 font-medium">Value</th></tr>
                            </thead>
                            <tbody>
                              {localMetadataEntries.map(([key, value]) => (
                                <tr key={key} className="border-t border-border/60">
                                  <td className="px-3 py-1.5 font-mono text-primary-blue/80">{key}</td>
                                  <td className="px-3 py-1.5 break-all text-text-secondary">{String(value).slice(0, 300)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                      <details className="rounded-lg bg-secondary border border-border">
                        <summary className="flex items-center gap-2 p-3 cursor-pointer text-xs font-semibold text-text-secondary/70 hover:text-text-main">
                          <ChevronDown size={14} /> Full local scan object (JSON)
                        </summary>
                        <pre className="text-[10px] font-mono text-text-secondary overflow-x-auto p-3 pt-0 max-h-64">
                          {JSON.stringify(localScan, null, 2)}
                        </pre>
                      </details>
                    </div>
                  ) : (
                    <p className="text-xs text-text-secondary/60">
                      No local engine ran for this file type. Supported: images, WAV audio, text-like files and APK packages.
                    </p>
                  )
                )}

                {resultTab === 'timeline' && (
                  timeline.length > 0 ? (
                    <div className="space-y-2">
                      {timeline.slice(0, 60).map((event, i) => (
                        <div key={i} className="flex items-center gap-3 p-2.5 rounded-lg bg-secondary border border-border">
                          <span className="text-[10px] font-mono text-primary-blue w-40 shrink-0">
                            {event.timestamp ? new Date(event.timestamp).toLocaleString() : 'undated'}
                          </span>
                          <p className="text-xs text-text-main flex-1">{event.label || event.event || 'event'}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-text-secondary/60">No timeline events were extracted from this evidence.</p>
                  )
                )}

                {resultTab === 'limitations' && (
                  limitations.length > 0 ? (
                    <ul className="space-y-1.5">
                      {limitations.map((item, i) => (
                        <li key={i} className="flex items-start gap-2 text-xs text-text-secondary">
                          <Info size={12} className="text-warning mt-0.5 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-text-secondary/60">No limitations were recorded for this result.</p>
                  )
                )}

                {resultTab === 'raw' && (
                  <details open className="rounded-lg bg-secondary border border-border">
                    <summary className="flex items-center gap-2 p-3 cursor-pointer text-xs font-semibold text-text-secondary/70 hover:text-text-main">
                      <ChevronDown size={14} /> Full result object (JSON)
                    </summary>
                    <pre className="text-[10px] font-mono text-text-secondary overflow-x-auto p-3 pt-0 max-h-96">
                      {JSON.stringify((() => { const view = { ...resultData }; delete view._record; delete view.local_scan; return view })(), null, 2)}
                    </pre>
                  </details>
                )}
              </div>
            </Card>
          ) : (
            <EmptyState
              icon={FileScan}
              title="No analysis yet"
              description="Select the investigation and evidence above, then run the module to see real findings here."
              action={null}
            />
          )}
        </div>
      </div>
    </div>
  )
}
