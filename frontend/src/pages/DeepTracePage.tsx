import { useEffect, useRef, useState, useCallback } from 'react'
import {
  AlertCircle,
  FileText,
  Image as ImageIcon,
  ScanFace,
  ScanLine,
  Search,
  SlidersHorizontal,
  Upload,
  Zap,
  CheckCircle,
  FileText as FileIcon,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { ModuleAnalysisPage } from '@/components/ModuleAnalysisPage'
import { ForensicAnalysisView } from '@/components/ForensicAnalysisView'
import { EvidenceReportModal } from '@/components/EvidenceReportModal'
import { analysisAPI, evidenceAPI, investigationsAPI } from '@/services/api'
import { analyzeImageLocally } from '@/utils/localImageForensics'
import { useNotification } from '@/components/ApiStatus'

type Tab = 'analysis' | 'run' | 'details'

type ExifFinding = {
  label: string
  detail: string
  method: 'measured' | 'heuristic' | 'model'
  severity: 'info' | 'warning' | 'danger'
  value: any
}

type ModuleResult = {
  id: string
  evidence_id: string
  module: 'deeptrace' | 'spytrace' | 'voiceproof' | 'cybersleuth'
  status: 'completed' | 'unavailable' | 'failed'
  reason?: string
  summary: string
  confidence_score: number | null
  created_at: string
  completed_at: string
  findings: ExifFinding[]
  timeline: any[]
  metadata: any
  dimensions: string
}

type SuspiciousRegion = {
  x: number
  y: number
  width: number
  height: number
  label: string
  ev: any
}

export function DeepTracePage() {
  const { showError, showSuccess } = useNotification()
  const [searchParams] = useSearchParams()
  const [tab, setTab] = useState<Tab>('analysis')
  const [result, setResult] = useState<ModuleResult | null>(null)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [imageName, setImageName] = useState('')
  const [currentEvidenceId, setCurrentEvidenceId] = useState('')
  const [reportOpen, setReportOpen] = useState(false)
  const [investigations, setInvestigations] = useState<any[]>([])
  const [evidence, setEvidence] = useState<any[]>([])
  const [investigationId, setInvestigationId] = useState('')
  const [evidenceId, setEvidenceId] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [scanning, setScanning] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [selectedRegion, setSelectedRegion] = useState<SuspiciousRegion | null>(null)
  const [query, setQuery] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const objectUrl = useRef<string | null>(null)
  const autoScanned = useRef(false)

  // Initialize: load investigations and evidence on mount
  useEffect(() => {
    let alive = true
    investigationsAPI.list().then((res) => {
      if (!alive) return
      const rows = Array.isArray(res.data) ? res.data : []
      setInvestigations(rows)
      if (rows.length > 0) setInvestigationId(rows[0].id)
    }).catch(() => undefined)
    evidenceAPI.list().then(async (res) => {
      if (!alive) return
      const rows = Array.isArray(res.data) ? res.data : []
      setEvidence(rows)
      const requested = searchParams.get('evidence')
      if (requested && !autoScanned.current) {
        autoScanned.current = true
        const found = rows.find((e) => e.id === requested)
        if (found) {
          setEvidenceId(found.id)
          if (found.investigation_id) setInvestigationId(found.investigation_id)
          await runScan(found.id, found)
        }
      }
    }).catch(() => undefined)
    return () => {
      alive = false
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const setPreviewUrl = (url: string | null) => {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    objectUrl.current = url
    setImageUrl(url)
  }

  // Enhanced run scan with better error handling
  const runScan = useCallback(async (idOverride?: string, rowOverride?: any) => {
    setError('')
    setStatus('')
    let id = idOverride || evidenceId
    let name = imageName

    if (!idOverride && file) {
      if (!investigationId) {
        showError('Select an investigation first, then scan the image.')
        return
      }
      try {
        setStatus('Uploading image…')
        const uploaded = await evidenceAPI.upload(file, investigationId)
        id = uploaded?.data?.id
        name = file.name
        setPreviewUrl(URL.createObjectURL(file))
        setImageName(file.name)
        setEvidence((prev) => [{ ...(uploaded?.data || {}), id }, ...prev])
      } catch {
        setError('The image could not be uploaded. Check that the API is running.')
        setStatus('')
        return
      }
    } else if (id) {
      const row = rowOverride || evidence.find((e) => e.id === id)
      name = row?.original_filename || 'Evidence image'
      try {
        setStatus('Loading evidence image…')
        const res = await evidenceAPI.download(id)
        setPreviewUrl(URL.createObjectURL(res.data as Blob))
        setImageName(name)
      } catch {
        // The record exists but has no stored file in this snapshot: continue
        // so the stored analysis result still runs, and say so plainly.
        setPreviewUrl(null)
        setImageName(name)
        setStatus('Preview unavailable - this record has no stored file in the demo snapshot. Running its stored analysis…')
      }
    } else {
      setError('Choose an uploaded image or select a file to scan.')
      return
    }

    if (!id) {
      setError('No evidence id was returned for this image.')
      setStatus('')
      return
    }

    try {
      setScanning(true)
      setCurrentEvidenceId(id)
      setStatus('Running real deepfake detection…')
      let next: any = null
      try {
        const res = await analysisAPI.deeptrace(id, {})
        const payload = res.data
        next = payload?.result_data ? { ...payload.result_data, _record: payload } : payload
      } catch {
        next = null
      }

      // Real browser-side analysis of the image bytes. Always runs, so an
      // uploaded image is genuinely processed even when the backend has no
      // stored result for it (demo snapshot).
      let local: Awaited<ReturnType<typeof analyzeImageLocally>> | null = null
      try {
        const blob = file || (imageUrl ? await (await fetch(imageUrl)).blob() : null)
        const looksImage = blob && (String(blob.type || '').startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif)$/i.test(name))
        if (blob && looksImage) {
          setStatus('Running local forensic analysis (metadata, hashes, ELA)…')
          local = await analyzeImageLocally(new File([blob], name, { type: blob.type }))
        }
      } catch {
        local = null
      }

      if (local) {
        next = next && next.status !== 'unavailable'
          ? {
              ...next,
              findings: [
                ...(next.findings || []),
                ...local.findings.map((f) => ({ ...f, label: `Local · ${f.label}` })),
              ],
              local_scan: local,
            }
          : {
              status: 'completed',
              summary: 'Local browser analysis - the backend has no stored result for this image.',
              filename: name,
              mime: local.mime,
              dimensions: local.dimensions,
              sha256: local.sha256,
              findings: local.findings,
              limitations: local.limitations,
              local_scan: local,
              metadata: { engine: 'local-browser', md5: local.md5, dhash: local.dHash },
            }
      }

      if (!next) {
        setError('The detection request failed. Check the backend and retry.')
        setStatus('')
        showError('Analysis failed - please try again')
        return
      }

      setResult(next)
      setTab('analysis')
      const statusMsg = next?.status === 'unavailable'
        ? 'Scan finished. This snapshot has no stored analysis for that image.'
        : local
        ? 'Scan complete - backend result plus real local analysis.'
        : 'Scan complete - real detection result loaded.'
      setStatus(statusMsg)
      showSuccess('DeepTrace analysis completed')
    } finally {
      setScanning(false)
    }
  }, [investigationId, showError, showSuccess])


  // Clear region selection
  const clearRegion = useCallback(() => {
    setSelectedRegion(null)
    setTab('analysis')
  }, [])

  const scannedEvidence = evidence.find((e) => e.id === currentEvidenceId) || null
  const scannedCase = investigations.find((i) => i.id === scannedEvidence?.investigation_id) || null

  const findings: any[] = Array.isArray(result?.findings) ? result.findings : []
  const timeline: any[] = Array.isArray(result?.timeline) ? result.timeline : []
  const q = query.trim().toLowerCase()
  const filteredFindings = q
    ? findings.filter((f) => `${f.label || ''} ${f.detail || ''}`.toLowerCase().includes(q))
    : findings
  const severityCounts = findings.reduce<Record<string, number>>((acc, f) => {
    const key = String(f.severity || 'info').toLowerCase()
    acc[key] = (acc[key] || 0) + 1
    return acc
  }, {})
  const severityTone = (s: string) => {
    const key = s.toLowerCase()
    if (['critical', 'high', 'danger', 'error'].includes(key)) return 'text-error border-error/40 bg-error/10'
    if (['medium', 'warning', 'moderate'].includes(key)) return 'text-warning border-warning/40 bg-warning/10'
    if (['success', 'ok', 'pass'].includes(key)) return 'text-success border-success/40 bg-success/10'
    return 'text-primary-cyan border-primary-cyan/40 bg-primary-cyan/10'
  }
  const dotTone = (s: string) => {
    const key = String(s || '').toLowerCase()
    if (['critical', 'high', 'danger', 'error'].includes(key)) return 'bg-error'
    if (['medium', 'warning', 'moderate'].includes(key)) return 'bg-warning'
    if (['success', 'ok', 'pass'].includes(key)) return 'bg-success'
    return 'bg-primary-cyan'
  }

  return (
    <div className="space-y-4 min-h-screen">
      {/* ---------------------------------------------------------- header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary-cyan/30 bg-primary-cyan/10 text-primary-cyan shadow-[0_0_20px_rgba(56,217,255,0.25)]">
            <ImageIcon size={20} />
          </span>
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight text-text-main">
              DeepTrace AI
              <span className="rounded-full border border-primary-purple/40 bg-primary-purple/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-primary-purple">
                Image &amp; video forensics
              </span>
            </h2>
            <p className="mt-0.5 text-xs text-text-secondary">Manipulation and authenticity analysis</p>
          </div>
        </div>
        <div className="flex items-center gap-1 rounded-full border border-border bg-card p-1">
          <button
            onClick={() => setTab('analysis')}
            className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
              tab === 'analysis'
                ? 'bg-white text-[#080B14] shadow-[0_0_16px_rgba(255,255,255,0.25)]'
                : 'text-text-secondary hover:text-text-main'
            }`}
          >
            <ScanFace size={14} /> Analysis View
          </button>
          <button
            onClick={() => setTab('run')}
            className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
              tab === 'run'
                ? 'bg-white text-[#080B14] shadow-[0_0_16px_rgba(255,255,255,0.25)]'
                : 'text-text-secondary hover:text-text-main'
            }`}
          >
            <SlidersHorizontal size={14} /> Run Analysis
          </button>
          <button
            onClick={() => setTab('details')}
            className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
              tab === 'details'
                ? 'bg-white text-[#080B14] shadow-[0_0_16px_rgba(255,255,255,0.25)]'
                : 'text-text-secondary hover:text-text-main'
            }`}
          >
            <Zap size={14} /> Details
          </button>
        </div>
      </div>

      {/* --------------------------------------------------- scan controls */}
      <section className="panel">
        <div className="panel-head">
          <div className="flex items-center gap-2">
            <ScanLine size={15} className="text-primary-cyan" />
            <span className="panel-title uppercase tracking-[0.18em]">Preview · Scan Control</span>
          </div>
          <span className="text-[10px] text-text-secondary/60">
            {imageUrl ? `Loaded: ${imageName}` : 'Choose an uploaded image or a file to scan'}
          </span>
        </div>
        <div className="panel-body flex flex-wrap items-end gap-3">
          <label className="min-w-[180px] flex-1">
            <span className="label">Investigation</span>
            <select className="input" value={investigationId} onChange={(e) => setInvestigationId(e.target.value)}>
              <option value="">Select investigation…</option>
              {investigations.map((inv) => (
                <option key={inv.id} value={inv.id}>{inv.case_id} — {inv.title}</option>
              ))}
            </select>
          </label>
          <label className="min-w-[180px] flex-1">
            <span className="label">Uploaded evidence</span>
            <select
              className="input"
              value={evidenceId}
              onChange={(e) => { setEvidenceId(e.target.value); setFile(null); if (fileInput.current) fileInput.current.value = '' }}
            >
              <option value="">Select an image…</option>
              {evidence.map((e) => (
                <option key={e.id} value={e.id}>{e.original_filename}</option>
              ))}
            </select>
          </label>
          <label className="min-w-[180px] flex-1">
            <span className="label">Or choose image file</span>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              onChange={(e) => {
                const chosen = e.target.files?.[0] || null
                setFile(chosen)
                if (chosen) {
                  setEvidenceId('')
                  setImageName(chosen.name)
                  setPreviewUrl(URL.createObjectURL(chosen))
                  setResult(null)
                }
              }}
              className="input file:mr-3 file:rounded file:border-0 file:bg-primary-cyan/15 file:px-3 file:py-1 file:text-[11px] file:text-primary-cyan"
            />
          </label>
          <button onClick={() => runScan()} disabled={scanning} className="btn-primary text-xs disabled:opacity-60">
            {scanning ? <ScanLine size={14} className="animate-pulse" /> : <Upload size={14} />}
            {scanning ? 'Scanning…' : 'Scan Image'}
          </button>
          {currentEvidenceId && (
            <button onClick={() => setReportOpen(true)} className="btn-secondary text-xs">
              <FileText size={14} /> View Report
            </button>
          )}
        </div>
        {(error || status) && (
          <div className={`flex items-center gap-2 border-t border-border/60 px-4 py-2 text-[11px] ${error ? 'text-error' : 'text-success'}`}>
            {error ? <AlertCircle size={13} /> : <ScanLine size={13} />}
            {error || status}
          </div>
        )}
      </section>

      {tab === 'analysis' ? (
        <div className="mt-1">
          {result ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.7fr_1fr]">
              {/* ------------------------------------------- PREVIEW stage */}
              <section className="panel overflow-hidden">
                <div className="panel-head">
                  <span className="panel-title uppercase tracking-[0.22em]">Preview</span>
                  <div className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" />
                    <span className="max-w-[200px] truncate font-mono text-[10px] text-text-secondary/70">
                      {imageName || 'evidence'}
                    </span>
                  </div>
                </div>
                <div className="panel-body">
                  <ForensicAnalysisView
                    result={result}
                    imageUrl={imageUrl}
                    imageName={imageName}
                  />
                </div>
              </section>

              {/* ------------------------------------------- LOGGING rail */}
              <section className="panel h-fit lg:sticky lg:top-20">
                <div className="panel-head">
                  <span className="panel-title uppercase tracking-[0.22em]">Logging</span>
                  <span className="text-[10px] text-text-secondary/60">{findings.length} findings</span>
                </div>
                <div className="panel-body space-y-4">
                  {/* tag search */}
                  <div className="relative">
                    <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary/50" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search tags…"
                      className="input !pl-9 text-xs"
                      aria-label="Search findings"
                    />
                  </div>

                  {/* findings */}
                  <div>
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-text-secondary/70">
                      Findings ({filteredFindings.length})
                    </p>
                    <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                      {filteredFindings.length === 0 ? (
                        <p className="text-[11px] text-text-secondary/60">No matching findings.</p>
                      ) : (
                        filteredFindings.map((f, i) => (
                          <div
                            key={i}
                            className="flex items-start gap-2 rounded-lg border border-border/60 bg-secondary/40 px-2.5 py-2 transition-colors hover:border-primary-cyan/30"
                          >
                            <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${dotTone(f.severity)}`} />
                            <div className="min-w-0">
                              <p className="truncate text-[11px] font-semibold text-text-main">{f.label}</p>
                              <p className="text-[10px] leading-snug text-text-secondary/70">{f.detail}</p>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* severity labels */}
                  <div>
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-text-secondary/70">
                      Labels ({Object.keys(severityCounts).length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(severityCounts).map(([sev, n]) => (
                        <span
                          key={sev}
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${severityTone(sev)}`}
                        >
                          {sev} · {n}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* real meta as text chips */}
                  <div>
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-text-secondary/70">Text</p>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        result.status,
                        result.dimensions,
                        (result as any).mime,
                        result.confidence_score !== null && result.confidence_score !== undefined
                          ? `${Math.round(Number(result.confidence_score) * 100)}% confidence`
                          : null,
                        (result as any).filename,
                      ]
                        .filter(Boolean)
                        .map((chip, i) => (
                          <span
                            key={i}
                            className="rounded-full border border-primary-blue/40 bg-primary-blue/10 px-2.5 py-0.5 text-[10px] font-medium text-primary-blue"
                          >
                            {String(chip)}
                          </span>
                        ))}
                    </div>
                  </div>

                  {/* timeline tracks */}
                  <div>
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-text-secondary/70">
                      Timeline ({timeline.length})
                    </p>
                    {timeline.length === 0 ? (
                      <p className="text-[11px] text-text-secondary/60">No timeline events recorded.</p>
                    ) : (
                      <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                        {timeline.slice(0, 20).map((ev, i) => (
                          <div key={i} className="flex items-center gap-2 rounded-md px-1 py-1 hover:bg-secondary/60">
                            <span className="w-24 shrink-0 font-mono text-[9px] text-primary-blue">
                              {ev.timestamp ? new Date(ev.timestamp).toLocaleTimeString() : '--:--:--'}
                            </span>
                            <span className="h-px flex-1 bg-border/70" />
                            <span className="max-w-[55%] truncate text-[10px] text-text-main">{ev.label}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            </div>
          ) : (
            <div className="empty-state">
              <FileIcon size={48} className="mx-auto text-primary-cyan/40 mb-3" />
              <h3 className="text-xl font-medium text-text-secondary mb-1">No analysis loaded</h3>
              <p className="text-muted-fg mb-6">Select an investigation and upload an image, or choose a file to scan, to begin forensic analysis.</p>
              <button onClick={() => setTab('run')} className="btn-primary">Run Forensic Analysis</button>
            </div>
          )}
        </div>
      ) : (
        <ModuleAnalysisPage
          module="deeptrace"
          title="DeepTrace AI"
          tagline="Image forensics. Error Level Analysis, noise residual analysis, copy-move detection and EXIF review."
          purpose="Detect manipulation in photographs and screen captures."
          outputs="EXIF findings, ELA/noise/copy-move heuristics, geometry checks, timeline of EXIF capture times."
          misuseWarning="Unusual metadata does not mean a deepfake. Every finding states whether it is measured or heuristic; model predictions are never presented as verdicts."
          acceptedMimes={['image/']}
          acceptLabel="JPG, PNG, TIFF, WEBP, BMP"
          accentIcon={ImageIcon}
          accentColor="text-primary-blue"
          runButtonLabel="Run Forensic Analysis"
          onResult={runScan}
        />
      )}

      {tab === 'details' && selectedRegion ? (
        <div className="mt-4 p-6 bg-primary-cyan/5 rounded-xl border border-primary-cyan/20">
          <h3 className="text-sm font-semibold text-primary-cyan uppercase tracking-wider mb-4">Suspicious Region Examination</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h4 className="text-xs font-medium text-primary-cyan uppercase tracking-wider mb-2">Region Coordinates</h4>
              <p className="text-muted-fg font-mono">{`x: ${selectedRegion.x}, y: ${selectedRegion.y}`}</p>
              <p className="text-muted-fg font-mono">{`w: ${selectedRegion.width}, h: ${selectedRegion.height}`}</p>
            </div>
            <div>
              <h4 className="text-xs font-medium text-primary-cyan uppercase tracking-wider mb-2">Associated Findings</h4>
              {selectedRegion.ev ? (
                <ul className="text-xs text-muted-fg space-y-1">
                  {selectedRegion.ev.findings?.map((f: any, idx: number) => (
                    <li key={idx}>
                      <span className="font-medium">{f.label}:</span> {f.detail}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-fg">No findings associated with this region</p>
              )}
            </div>
          </div>
          <button
            onClick={() => {
              clearRegion()
              showSuccess('Region examination completed')
            }}
            className="mt-3 btn-secondary text-xs">
            <CheckCircle size={12} /> Close Examination
          </button>
        </div>
      ) : tab === 'details' && !selectedRegion ? (
        <div className="mt-4 text-center text-muted-fg">
          <p>Select a suspicious region from the analysis results to examine in detail.</p>
        </div>
      ) : null}

      {reportOpen && scannedEvidence && (
        <EvidenceReportModal
          evidence={scannedEvidence}
          result={result}
          investigation={scannedCase}
          onClose={() => setReportOpen(false)}
        />
      )}
    </div>
  )
}