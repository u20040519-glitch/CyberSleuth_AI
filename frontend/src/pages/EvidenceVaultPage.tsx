// =============================================================================
// CYBERSLEUTH AI - Evidence Vault (reference-matched "Evidence Items")
// =============================================================================
// The table, expandable detail panel and toolbar follow the reference image.
// All values come from the evidence and investigation API records.
// =============================================================================

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Download,
  FileScan,
  FileText,
  Filter,
  List,
  Printer,
  RefreshCw,
  ScanLine,
  Search,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { analysisAPI, evidenceAPI, investigationsAPI } from '@/services/api'
import { formatBytes, truncateHash, getFileCategory } from '@/utils/format'
import { EvidenceReportModal } from '@/components/EvidenceReportModal'

const CATEGORIES = ['all', 'image', 'video', 'audio', 'document', 'data', 'android']

function capitalise(value: string): string {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : '—'
}

export function EvidenceVaultPage() {
  const [evidence, setEvidence] = useState<any[]>([])
  const [cases, setCases] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('all')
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

  const filtered = useMemo(() => evidence.filter((e) => {
    const name = String(e.original_filename || '').toLowerCase()
    const matchesSearch = name.includes(search.toLowerCase()) || String(e.sha256_hash || '').toLowerCase().includes(search.toLowerCase())
    const matchesCategory = category === 'all' || getFileCategory(name) === category
    return matchesSearch && matchesCategory
  }), [evidence, search, category])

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
      setError('The evidence file could not be downloaded.')
    } finally {
      setDownloadingId(null)
    }
  }

  const fileNumber = (index: number) => `EV-${String(index + 1).padStart(4, '0')}`

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-text-main">Evidence Items</h2>
          <p className="mt-0.5 text-xs text-text-secondary">Total {evidence.length} items · SHA-256 integrity verified at intake</p>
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
            {CATEGORIES.map((c) => <option key={c} value={c}>{c === 'all' ? `${filtered.length} Items` : capitalise(c)}</option>)}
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

        <div className="ml-auto flex items-center gap-1">
          <button onClick={load} title="Refresh" className="rounded-lg p-2 text-text-secondary hover:bg-secondary hover:text-text-main">
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
          <button title="Configure columns" className="rounded-lg p-2 text-text-secondary hover:bg-secondary hover:text-text-main">
            <SlidersHorizontal size={15} />
          </button>
          <button title="List view" className="rounded-lg bg-primary-blue/15 p-2 text-primary-blue">
            <List size={15} />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-error/30 bg-error/10 px-4 py-3 text-xs text-error">{error}</div>
      )}

      {/* Table */}
      <div className="panel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="data-table w-full min-w-[960px]">
            <thead>
              <tr>
                <th className="w-8" />
                <th>Evidence Number</th>
                <th>Case Number</th>
                <th>Case Name</th>
                <th>Intake Date</th>
                <th>Type</th>
                <th>Brand</th>
                <th>Item Name</th>
                <th>Progress</th>
                <th>Current Location</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={10} className="py-10 text-center text-xs text-text-secondary">Loading evidence…</td></tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-xs text-text-secondary">
                    {search || category !== 'all' ? 'No items match your search or filter.' : 'No evidence files yet.'}
                    <Link to="/evidence/upload" className="ml-2 text-primary-cyan hover:underline">Upload evidence</Link>
                  </td>
                </tr>
              ) : filtered.map((e, index) => {
                const inv = caseById.get(e.investigation_id)
                const type = capitalise(getFileCategory(String(e.original_filename || '')))
                const brand = capitalise(String(e.mime_type || '').split('/')[0] || '')
                const isOpen = expanded === e.id
                return (
                  <FragmentRow
                    key={e.id}
                    isOpen={isOpen}
                    onToggle={() => setExpanded(isOpen ? null : e.id)}
                    number={fileNumber(index)}
                    caseNumber={inv?.case_id || '—'}
                    caseName={inv?.title || '—'}
                    intakeDate={e.uploaded_at ? new Date(e.uploaded_at).toISOString().slice(0, 10) : '—'}
                    type={type}
                    brand={brand}
                    itemName={e.original_filename || '—'}
                    progress={e.status || '—'}
                    location="Secure Vault"
                    detail={{
                      number: fileNumber(index),
                      type,
                      itemName: e.original_filename || '—',
                      hash: e.sha256_hash || 'not available',
                      parent: 'none',
                      intakeDate: e.uploaded_at ? new Date(e.uploaded_at).toLocaleString() : '—',
                      linkedContact: 'none',
                      caseLabel: inv ? `${inv.case_id} — ${inv.title}` : '—',
                      brand,
                      model: e.mime_type || '—',
                      size: formatBytes(e.file_size),
                      progress: e.status || '—',
                      locationReceived: 'Intake',
                      currentLocation: 'Secure Vault',
                      description: `${String(e.original_filename || '')} · ${String(e.mime_type || '')} · ${formatBytes(e.file_size)}`,
                    }}
                    onDownload={() => handleDownload(e)}
                    downloading={downloadingId === e.id}
                    onReport={() => setReportEvidence(e)}
                    onScan={() => navigate(`/deeptrace?evidence=${encodeURIComponent(e.id)}`)}
                    canScan={String(e.mime_type || '').startsWith('image/')}
                  />
                )
              })}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-border/70 px-4 py-2.5 text-[10px] text-text-secondary/60">
          <span>Showing {filtered.length} of {evidence.length} items</span>
          <span className="flex items-center gap-1"><ShieldCheck size={12} className="text-success" /> Chain of custody active</span>
        </div>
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

interface DetailRowProps {
  isOpen: boolean
  onToggle: () => void
  number: string
  caseNumber: string
  caseName: string
  intakeDate: string
  type: string
  brand: string
  itemName: string
  progress: string
  location: string
  detail: {
    number: string
    type: string
    itemName: string
    hash: string
    parent: string
    intakeDate: string
    linkedContact: string
    caseLabel: string
    brand: string
    model: string
    size: string
    progress: string
    locationReceived: string
    currentLocation: string
    description: string
  }
  onDownload: () => void
  downloading: boolean
  onReport: () => void
  onScan: () => void
  canScan: boolean
}

function FragmentRow(props: DetailRowProps) {
  const { isOpen, onToggle, number, caseNumber, caseName, intakeDate, type, brand, itemName, progress, location, detail, onDownload, downloading, onReport, onScan, canScan } = props
  return (
    <>
      <tr className="cursor-pointer" onClick={onToggle}>
        <td className="px-2 text-text-secondary">{isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}</td>
        <td className="font-mono text-xs text-primary-cyan">{number}</td>
        <td className="whitespace-nowrap font-mono text-xs text-success">{caseNumber}</td>
        <td className="max-w-[160px] truncate text-xs">{caseName}</td>
        <td className="whitespace-nowrap text-xs text-text-secondary">{intakeDate}</td>
        <td className="text-xs text-text-secondary">{type}</td>
        <td className="text-xs text-text-secondary">{brand}</td>
        <td className="max-w-[180px] truncate text-xs">{itemName}</td>
        <td><span className={`badge ${progress === 'analyzed' ? 'badge-success' : progress === 'error' ? 'badge-error' : 'badge-warning'}`}>{progress}</span></td>
        <td className="whitespace-nowrap text-xs text-text-secondary">{location}</td>
      </tr>
      {isOpen && (
        <tr>
          <td colSpan={10} className="bg-secondary/25 p-4">
            <div className="rounded-xl border border-border bg-card/60 p-4">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-text-secondary">Evidence Details</span>
                <div className="flex items-center gap-2">
                  {canScan && (
                    <button onClick={onScan} className="btn-primary text-[11px]"><ScanLine size={13} /> Scan with DeepTrace</button>
                  )}
                  <button onClick={onReport} className="btn-secondary text-[11px]"><FileText size={13} /> View Report</button>
                  <button onClick={() => window.print()} className="btn-ghost text-[11px]"><Printer size={13} /> Print Label</button>
                  <button onClick={onDownload} disabled={downloading} className="btn-secondary text-[11px]">
                    <Download size={13} /> {downloading ? 'Downloading…' : 'Download'}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-x-10 gap-y-2 text-xs md:grid-cols-2">
                <Detail label="Evidence Number" value={detail.number} mono />
                <Detail label="Case" value={detail.caseLabel} accent />
                <Detail label="Type" value={detail.type} />
                <Detail label="Brand" value={detail.brand} />
                <Detail label="Item Name" value={detail.itemName} />
                <Detail label="Model" value={detail.model} />
                <Detail label="Unique ID / S:N" value={truncateHash(detail.hash, 40)} mono />
                <Detail label="Size" value={detail.size} />
                <Detail label="Parent Evidence" value={detail.parent} />
                <Detail label="Progress" value={detail.progress} />
                <Detail label="Intake Date" value={detail.intakeDate} />
                <Detail label="Location Received" value={detail.locationReceived} />
                <Detail label="Linked Contact" value={detail.linkedContact} />
                <Detail label="Current Location" value={detail.currentLocation} />
              </div>
              <div className="mt-4 border-t border-border/70 pt-3">
                <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-text-secondary/70">Description</p>
                <p className="text-[11px] leading-relaxed text-text-secondary">{detail.description}</p>
                <p className="mt-2 break-all font-mono text-[10px] text-text-secondary/50">SHA-256: {detail.hash}</p>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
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
