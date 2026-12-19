import { useEffect, useRef, useState, useCallback } from 'react'
import {
  AlertCircle,
  FileText,
  Image as ImageIcon,
  ScanFace,
  ScanLine,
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
        setError('The evidence image could not be loaded.')
        setStatus('')
        return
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
      const res = await analysisAPI.deeptrace(id, {})
      const payload = res.data
      const next = payload?.result_data ? { ...payload.result_data, _record: payload } : payload
      setResult(next)
      setTab('analysis')
      const statusMsg = next?.status === 'unavailable'
        ? 'Scan finished. This snapshot has no stored analysis for that image.'
        : 'Scan complete — real detection result loaded.'
      setStatus(statusMsg)
      // Show success notification
      showSuccess('DeepTrace analysis completed')
    } catch {
      setError('The detection request failed. Check the backend and retry.')
      setStatus('')
      showError('Analysis failed - please try again')
    } finally {
      setScanning(false)
    }
  }, [investigationId, showError, showSuccess, showSuccess])


  // Clear region selection
  const clearRegion = useCallback(() => {
    setSelectedRegion(null)
    setTab('analysis')
  }, [])

  const scannedEvidence = evidence.find((e) => e.id === currentEvidenceId) || null
  const scannedCase = investigations.find((i) => i.id === scannedEvidence?.investigation_id) || null


  return (
    <div className="space-y-4 min-h-screen">
      <section className="panel">
        <div className="panel-head">
          <div className="flex items-center gap-2">
            <ScanLine size={15} className="text-primary-cyan" />
            <span className="panel-title">Scan Image · Deepfake Detection</span>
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight text-text-main">
            <ImageIcon size={20} className="text-primary-cyan" /> DeepTrace AI
          </h2>
          <p className="mt-1 text-xs text-text-secondary">Image and video forensics · manipulation and authenticity analysis</p>
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-1">
          <button
            onClick={() => setTab('analysis')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs ${tab === 'analysis' ? 'bg-primary-cyan/15 text-primary-cyan' : 'text-text-secondary hover:text-text-main'}`}
          >
            <ScanFace size={14} /> Analysis View
          </button>
          <button
            onClick={() => setTab('run')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs ${tab === 'run' ? 'bg-primary-cyan/15 text-primary-cyan' : 'text-text-secondary hover:text-text-main'}`}
          >
            <SlidersHorizontal size={14} /> Run Analysis
          </button>
          <button
            onClick={() => setTab('details')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs ${tab === 'details' ? 'bg-primary-cyan/15 text-primary-cyan' : 'text-text-secondary hover:text-text-main'}`}
          >
            <Zap size={14} /> Details
          </button>
        </div>
      </div>

      {tab === 'analysis' ? (
        <div className="mt-4">
          {result ? (
            <ForensicAnalysisView
              result={result}
              imageUrl={imageUrl}
              imageName={imageName}
            />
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