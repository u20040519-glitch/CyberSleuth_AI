import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ChevronDown,
  Download,
  FileScan,
  FileText,
  Filter,
  Printer,
  RefreshCw,
  ScanLine,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { analysisAPI, evidenceAPI, investigationsAPI } from '@/services/api'
import { formatBytes, getFileCategory, formatTimeAgo } from '@/utils/format'
import { EvidenceReportModal } from '@/components/EvidenceReportModal'
import { ThreatFileCard, deriveEvidenceState, type ThreatState } from '@/components/ThreatFileCard'
import { useNotification } from '@/components/ApiStatus'

const CATEGORIES = ['all', 'image', 'video', 'audio', 'document', 'data', 'android']

const STATE_FILTERS: { key: 'all' | ThreatState; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'collected', label: 'Collected' },
  { key: 'suspicious', label: 'Suspicious' },
  { key: 'threat', label: 'Confirmed threat' },
  { key: 'analysing', label: 'Under analysis' },
  { key: 'verified', label: 'Verified' },
]

// Threat-themed filter tabs: each state keeps its own neon tone.
const FILTER_TONES: Record<string, { active: string; idle: string }> = {
  all: {
    active: 'border-white/40 bg-white/10 text-white shadow-[0_0_16px_rgba(255,255,255,0.18)]',
    idle: 'hover:border-white/30 hover:text-white',
  },
  collected: {
    active: 'border-primary-cyan/60 bg-primary-cyan/15 text-primary-cyan shadow-[0_0_16px_rgba(56,217,255,0.35)]',
    idle: 'hover:border-primary-cyan/40 hover:text-primary-cyan',
  },
  suspicious: {
    active: 'border-warning/60 bg-warning/15 text-warning shadow-[0_0_16px_rgba(245,158,11,0.35)]',
    idle: 'hover:border-warning/40 hover:text-warning',
  },
  threat: {
    active: 'border-error/60 bg-error/15 text-error shadow-[0_0_16px_rgba(239,68,68,0.40)]',
    idle: 'hover:border-error/40 hover:text-error',
  },
  analysing: {
    active: 'border-primary-purple/60 bg-primary-purple/15 text-primary-purple shadow-[0_0_16px_rgba(137,87,255,0.40)]',
    idle: 'hover:border-primary-purple/40 hover:text-primary-purple',
  },
  verified: {
    active: 'border-success/60 bg-success/15 text-success shadow-[0_0_16px_rgba(34,197,94,0.35)]',
    idle: 'hover:border-success/40 hover:text-success',
  },
}

function capitalise(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : '—'
}

export function EvidenceVaultPage() {
  const { showError } = useNotification()
  const [evidence, setEvidence] = useState<any[]>([])
  const [cases, setCases] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
  const [stateFilter, setStateFilter] = useState<'all' | ThreatState>('all')
  const [expanded, setExpanded] = useState<string | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [resultsByEvidence, setResultsByEvidence] = useState<Map<string, any>>(new Map())
  const [reportEvidence, setReportEvidence] = useState<any | null>(null)
  const navigate = useNavigate()

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    Promise.all([evidenceAPI.list(), investigationsAPI.list(), analysisAPI.results()])
      .then(([e, c, r]) => {
        setEvidence(Array.isArray(e.data) ? e.data : [])
        setCases(Array.isArray(c.data) ? c.data : [])
        const map = new Map<string, any>()
        const rows = Array.isArray(r.data) ? r.data : []
        rows
          .slice()
          .sort((a: any, b: any) => String(a.created_at || '').localeCompare(String(b.created_at || '')))
          .forEach((row: any) => {
            if (!row?.evidence_id) return
            const payload = row?.result_data ? { ...row.result_data, _record: row } : row
            map.set(row.evidence_id, payload)
          })
        setResultsByEvidence(map)
        setLoading(false)
      })
      .catch(() => {
        setError('Evidence could not be loaded. Start the API and retry.')
        setLoading(false)
      })
  }, [])

  useEffect(() => { load() }, [load])

  const caseById = useMemo(() => new Map(cases.map((c) => [c.id, c])), [cases])

  const searched = useMemo(() => evidence.filter((e) => {
    const name = String(e.original_filename || '').toLowerCase()
    const matchesSearch = name.includes(search.toLowerCase()) || String(e.sha256_hash || '').toLowerCase().includes(search.toLowerCase())
    const matchesCategory = category === 'all' || getFileCategory(name) === category
    return matchesSearch && matchesCategory
  }), [evidence, search, category])

  const stateOf = useCallback(
    (e: any): ThreatState => deriveEvidenceState(e, resultsByEvidence.get(e.id) || null),
    [resultsByEvidence],
  )

  const stateCounts = useMemo(() => {
    const counts: Record<string, number> = { all: searched.length }
    searched.forEach((e) => {
      const s = stateOf(e)
      counts[s] = (counts[s] || 0) + 1
    })
    return counts
  }, [searched, stateOf])

  const filtered = useMemo(
    () => (stateFilter === 'all' ? searched : searched.filter((e) => stateOf(e) === stateFilter)),
    [searched, stateFilter, stateOf],
  )

  const handleDownload = async (item: any) => {
    setDownloadingId(item.id)
    try {
      const res = await evidenceAPI.download(item.id)
      const url = URL.createObjectURL(res.data as Blob)
      const link = document.createElement('a')
      link.href = url
      link.download = item.original_filename || 'evidence'
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch {
      showError('The evidence file could not be downloaded.')
    } finally {
      setDownloadingId(null)
    }
  }

  const fileNumber = (index: number) => `EV-${String(index + 1).padStart(4, '0')}`

  return (
    <div className="space-y-4 min-h-screen">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-text-main">Evidence Items</h2>
          <p className="mt-0.5 text-xs text-text-secondary">
            {evidence.length} items · SHA-256 integrity verified at intake
          </p>
        </div>
        <Link to="/evidence/upload" className="btn-primary text-xs">
          <FileScan size={14} /> Create Evidence
        </Link>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs text-text-secondary">
          <Filter size={13} />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="bg-transparent text-text-main outline-none"
            aria-label="Filter by type"
          >
            {CATEGORIES.map((c) => <option key={c} value={c}>{c === 'all' ? 'All types' : capitalise(c)}</option>)}
          </select>
          <ChevronDown size={12} />
        </label>

        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary/60" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Evidence"
            className="input w-full pl-9 text-xs"
          />
        </div>

        <button onClick={load} title="Refresh" className="ml-auto rounded-lg p-2 text-text-secondary hover:bg-secondary hover:text-text-main">
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* State filters */}
      <div className="flex flex-wrap items-center gap-1.5">
        {STATE_FILTERS.map((f) => {
          const active = stateFilter === f.key
          const count = stateCounts[f.key] ?? 0
          const tone = FILTER_TONES[f.key]
          return (
            <button
              key={f.key}
              onClick={() => setStateFilter(f.key)}
              className={`rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-wider transition-all duration-200 ${
                active
                  ? tone.active
                  : `border-border/60 text-text-secondary ${tone.idle}`
              }`}
            >
              {f.label} <span className="opacity-60">{count}</span>
            </button>
          )
        })}
      </div>

      {error && (
        <div className="rounded-lg border border-error/30 bg-error/10 px-4 py-3 text-xs text-error">
          {error}
        </div>
      )}

      {/* Card grid */}
      {loading ? (
        <div className="panel p-10 text-center text-xs text-text-secondary">Loading evidence…</div>
      ) : filtered.length === 0 ? (
        <div className="panel p-10 text-center text-xs text-text-secondary">
          {search || category !== 'all' || stateFilter !== 'all' ? 'No items match your search or filter.' : 'No evidence files yet.'}
          <Link to="/evidence/upload" className="ml-2 text-primary-cyan hover:underline">Upload evidence</Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((e, index) => {
            const inv = caseById.get(e.investigation_id)
            const state = stateOf(e)
            const isOpen = expanded === e.id
            const categoryName = getFileCategory(String(e.original_filename || ''))
            const categoryColor =
              categoryName === 'image' ? 'text-primary-cyan' :
              categoryName === 'audio' ? 'text-primary-purple' :
              categoryName === 'video' ? 'text-[#EC4899]' :
              categoryName === 'android' ? 'text-warning' :
              'text-primary-blue'
            const icon =
              state === 'threat' ? <ShieldAlert size={20} /> :
              state === 'suspicious' ? <AlertTriangle size={20} /> :
              state === 'verified' ? <ShieldCheck size={20} /> :
              categoryName === 'image' ? <ScanLine size={20} className={categoryColor} /> :
              <FileText size={20} className={categoryColor} />
            return (
              <ThreatFileCard
                key={e.id}
                fileName={e.original_filename || '—'}
                fileType={String(e.mime_type || capitalise(categoryName))}
                fileSize={formatBytes(e.file_size)}
                caseId={inv?.case_id}
                uploadedAt={formatTimeAgo(e.uploaded_at) || undefined}
                hash={e.sha256_hash || null}
                status={e.status || 'uploaded'}
                state={state}
                icon={icon}
                expanded={isOpen}
                onOpen={() => setExpanded(isOpen ? null : e.id)}
                actions={
                  <>
                    <button
                      onClick={() => handleDownload(e)}
                      disabled={downloadingId === e.id}
                      className="rounded-md border border-border/60 px-2 py-1 text-[10px] text-text-secondary transition hover:border-primary-purple/40 hover:text-primary-purple"
                    >
                      <Download size={11} className="mr-1 inline" />{downloadingId === e.id ? 'Downloading…' : 'Download'}
                    </button>
                    <button
                      onClick={() => setReportEvidence(e)}
                      className="rounded-md border border-border/60 px-2 py-1 text-[10px] text-text-secondary transition hover:border-primary-purple/40 hover:text-primary-purple"
                    >
                      <FileText size={11} className="mr-1 inline" />Report
                    </button>
                    {String(e.mime_type || '').startsWith('image/') && (
                      <button
                        onClick={() => navigate(`/deeptrace?evidence=${encodeURIComponent(e.id)}`)}
                        className="rounded-md border border-border/60 px-2 py-1 text-[10px] text-text-secondary transition hover:border-primary-purple/40 hover:text-primary-purple"
                      >
                        <ScanLine size={11} className="mr-1 inline" />Scan
                      </button>
                    )}
                    <button
                      onClick={() => window.print()}
                      className="ml-auto rounded-md p-1 text-text-secondary/50 transition hover:text-text-main"
                      title="Print label"
                    >
                      <Printer size={11} />
                    </button>
                  </>
                }
                expandedContent={
                  <div>
                    <div className="grid grid-cols-1 gap-x-8 gap-y-1 text-xs md:grid-cols-2">
                      <Detail label="Evidence Number" value={fileNumber(index)} mono />
                      <Detail label="Case" value={inv ? `${inv.case_id} — ${inv.title}` : '—'} accent />
                      <Detail label="Item Name" value={e.original_filename || '—'} />
                      <Detail label="MIME" value={e.mime_type || '—'} />
                      <Detail label="Size" value={formatBytes(e.file_size)} />
                      <Detail label="Progress" value={e.status || '—'} />
                      <Detail label="Intake Date" value={e.uploaded_at ? formatTimeAgo(e.uploaded_at) : '—'} />
                      <Detail label="Current Location" value="Secure Vault" />
                    </div>
                    <div className="mt-3 border-t border-border/70 pt-3">
                      <p className="mt-1 break-all font-mono text-[10px] text-text-secondary/50">SHA-256: {e.sha256_hash || 'not available'}</p>
                      <p className="mt-1 text-[9px] text-text-secondary/40">Hash verified = file integrity, not malware safety.</p>
                    </div>
                  </div>
                }
              />
            )
          })}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-border/70 px-1 py-2.5 text-[10px] text-text-secondary/60">
        <span>Showing {filtered.length} of {evidence.length} items</span>
        <span className="flex items-center gap-1"><ShieldCheck size={12} className="text-success" /> Chain of custody active</span>
      </div>

      {reportEvidence && (
        <EvidenceReportModal
          evidence={reportEvidence}
          result={resultsByEvidence.get(reportEvidence.id) || null}
          investigation={caseById.get(reportEvidence.investigation_id)}
          onClose={() => setReportEvidence(null)}
        />
      )}
    </div>
  )
}

function Detail({ label, value, mono, accent }: { label: string; value: string; mono?: boolean; accent?: boolean }) {
  return (
    <div className="flex gap-3 border-b border-border/40 py-1">
      <span className="w-36 shrink-0 text-text-secondary/70">{label}</span>
      <span className={`min-w-0 flex-1 ${mono ? 'font-mono' : ''} ${accent ? 'text-success' : 'text-text-main'}`}>{value}</span>
    </div>
  )
}
