import { useEffect, useState } from 'react'
import { Card, CardHeader } from '@/ui/Card'
import { Button } from '@/ui/Button'
import { EmptyState } from '@/ui/EmptyState'
import { FileText, Download } from 'lucide-react'
import { investigationsAPI, reportsAPI } from '@/services/api'
import { formatDateTime, formatBytes } from '@/utils/format'
import { useNavigate } from 'react-router-dom'
import { useNotification } from '@/components/ApiStatus'
import { ThreatFileCard, deriveReportState } from '@/components/ThreatFileCard'

export function ReportsPage() {
  const navigate = useNavigate()
  const { showError, showSuccess } = useNotification()
  const [investigations, setInvestigations] = useState<any[]>([])
  const [investigationId, setInvestigationId] = useState('')
  const [reports, setReports] = useState<any[]>([])
  const [error, setError] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)

  useEffect(() => {
    investigationsAPI.list().then((res) => setInvestigations(res.data || [])).catch(() => setError('Investigations could not be loaded.'))
  }, [])

  useEffect(() => {
    if (!investigationId) { setReports([]); return }
    ;(async () => { const res = await reportsAPI.list(investigationId); setReports(res.data || []) })()
  }, [investigationId])

  const refreshReports = async () => {
    if (!investigationId) return
    const res = await reportsAPI.list(investigationId)
    setReports(res.data || [])
  }

  const handleGenerate = async () => {
    if (!investigationId) return
    setGenerating(true); setError(null)
    try {
      await reportsAPI.generate(investigationId)
      await refreshReports()
      showSuccess('Report generation initiated')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Report generation failed')
      showError('Report generation failed')
    } finally { setGenerating(false) }
  }

  const selectedInvestigation = investigations.find((inv: any) => inv.id === investigationId)
  const reportTitle = reports.length > 0 ? reports[0].title : selectedInvestigation?.title || 'Untitled Report'

  const handleDownload = async (report: any) => {
    try {
      const res = await reportsAPI.download(report.id)
      const url = URL.createObjectURL(res.data as Blob)
      const link = document.createElement('a')
      link.href = url
      link.download = (report.title || 'cybersleuth-report').replace(/[^a-z0-9-_]+/gi, '_') + '.pdf'
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      showSuccess('Report downloaded successfully')
    } catch {
      showError('Download failed')
    }
  }

  const summaryRows = selectedInvestigation ? (
    <div className="grid grid-cols-2 gap-4 mb-4">
      <div><p className="text-[10px] font-bold uppercase tracking-widest text-secondary/70">Summary</p><p className="mt-1 text-main">{selectedInvestigation.title || ''}{' '}{selectedInvestigation.description || '' || 'No summary available'}</p></div>
      <div><p className="text-[10px] font-bold uppercase tracking-widest text-secondary/70">Reference</p><p className="mt-1 text-secondary">{selectedInvestigation.case_id || '—'}</p></div>
    </div>
  ) : null

  const tagPills = selectedInvestigation ? (
    <div className="flex gap-2 mb-4">
      {['critical','high','medium','low','info'].filter((tag) => selectedInvestigation.priority?.toLowerCase() === tag || selectedInvestigation.status?.toLowerCase() === tag).map((tag) => {
        const bg = tag === 'critical'||tag === 'high' ? 'rgba(239,68,68,0.15)' : tag === 'medium' ? 'rgba(245,158,11,0.15)' : tag === 'low' ? 'rgba(34,197,94,0.15)' : 'rgba(56,217,255,0.15)'
        const c = tag === 'critical'||tag === 'high' ? 'text-error' : tag === 'medium' ? 'text-warning' : tag === 'low' ? 'text-success' : 'text-primary-cyan'
        return <span key={tag} className="rounded-full px-2.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider" style={{background: bg, color: c}}>{tag}</span>
      })}
    </div>
  ) : null

  const fieldLabels = ['adversary','industry','targeted','malware']
  const fieldRowElements: any[] = []
  fieldLabels.forEach((f) => {
    if (selectedInvestigation[f]) {
      fieldRowElements.push(
        <div key={f} className="space-y-1"><p className="text-[10px] font-bold uppercase tracking-widest text-secondary/70">{f}</p><p className="mt-1 text-secondary">{selectedInvestigation[f]}</p></div>
      )
    }
  })

  const fieldRows = fieldRowElements.length > 0 ? (
    <div className="grid grid-cols-2 gap-4 mb-4">{fieldRowElements}</div>
  ) : null

  const barMetrics = [
    {label:'EVIDENCE FILES', value: investigations.length, bg: 'linear-gradient(135deg,#477BFF,#38BFFF)'},
    {label:'SHA-256 VERIFIED', value: investigations.filter((inv: any)=>inv.evidence?.some((e: any)=>e.sha256_hash)).length, bg: 'linear-gradient(135deg,#F59E0B,#FBBF24)'},
    {label:'REPORTS GENERATED', value: reports.length, bg: 'linear-gradient(135deg,#8957FF,#A78BFA)'},
    {label:'MODULE FINDINGS', value: 0, bg: 'linear-gradient(135deg,#EC4899,#F472B6)'},
    {label:'CHAIN EVENTS', value: 0, bg: 'linear-gradient(135deg,#38D9FF,#67E8F9)'},
  ]
  const maxV = barMetrics.reduce((a,c)=>Math.max(a,c.value),0)
  const barW = barMetrics.map((m)=>maxV===0?0:Math.round((m.value/maxV)*10))

  return (
    <div className="bg-[color:var(--bg)] min-h-screen">
      <div className="flex items-center gap-2">
        <Button variant="ghost" onClick={()=>navigate(-1)} className="text-secondary/60 hover:text-main lg:hidden" aria-label="Back"><FileText size={20}/></Button>
        <div><h2 className="text-2xl font-bold text-main">Forensic Reports</h2><p className="text-secondary">Generate professional PDF forensic reports with chain-of-custody and integrity information.</p></div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-6">
          <Card><CardHeader title="Generate Report"/><div className="p-4"><div className="space-y-2"><label className="label" htmlFor="report-investigation">Investigation</label><select id="report-investigation" className="input" value={investigationId} onChange={(e)=>setInvestigationId(e.target.value)}><option value="">Select an investigation…</option>{investigations.map((inv)=><option key={inv.id} value={inv.id}>{inv.case_id} — {inv.title}</option>)}</select></div><div className="p-3 rounded-lg bg-secondary/50 border border-border/50"><p className="text-xs text-secondary/60 mb-2">Report includes</p><ul className="text-xs text-secondary space-y-1 list-disc list-inside"><li>Investigation & investigator details</li><li>Evidence inventory with SHA-256 hashes</li><li>Chain-of-custody events with the hash chain</li><li>All four module findings (DeepTrace, SpyTrace, VoiceProof, CyberSleuth)</li><li>Correlation connections</li><li>Investigator review and limitations section</li></ul></div>{error && <p className="text-xs text-error flex items-center gap-1"><i className="alert-circle size-12"/>{error}</p>}<Button variant="primary" onClick={handleGenerate} disabled={!investigationId||generating} className="w-full">{generating?<span className="flex items-center gap-2"><span className="animate-spin rounded-full border-2 border-current text-current h-4 w-4"/><span>Generating PDF…</span></span>:<span className="flex items-center gap-2"><FileText size={16}/> Generate Report</span>}</Button></div></Card>
          {investigationId ? (
            <Card><CardHeader title="Report Details"/><div className="p-4"><h3 className="text-2xl font-bold text-primary-blue">{reportTitle}</h3>{summaryRows}{tagPills}{fieldRows}<div className="mt-4"><p className="text-[10px] font-bold uppercase tracking-widest text-secondary/70">Attack Patterns</p><div className="space-y-3">{barMetrics.map((m,i)=>(
              <div key={i} className="flex items-baseline gap-2"><span className="text-[9px] font-semibold uppercase text-secondary/70">{m.label}</span><div className="flex-1 h-2.5 rounded-full bg-secondary" style={{width: barW[i]+'0%'}}><div className="h-full rounded-full" style={{width: barW[i]+'0%', background: m.bg}}/></div><span className="text-[9px] text-secondary/50">{barW[i]}</span></div>
            ))}</div></div></div></Card>
          ) : null}
        </div>
        <div className="lg:col-span-7">
          {!investigationId ? (
            <div className="flex h-full items-center justify-center">
              <EmptyState icon={FileText} title="Select an investigation" description="Choose an investigation to see its generated reports, or generate a new one." action={null} />
            </div>
          ) : reports.length === 0 ? (
            <div className="flex h-full items-center justify-center">
              <EmptyState icon={FileText} title="No reports yet" description="Generate the first forensic report for this investigation." action={null} />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {reports.map((report: any) => (
                <ThreatFileCard
                  key={report.id}
                  fileName={report.title || 'Forensic report'}
                  fileType="PDF report"
                  fileSize={report.file_size ? formatBytes(report.file_size) : undefined}
                  caseId={selectedInvestigation?.case_id}
                  uploadedAt={formatDateTime(report.generated_at)}
                  hash={report.sha256_hash || null}
                  status={report.status || 'ready'}
                  state={deriveReportState(report)}
                  icon={<FileText size={20} />}
                  actions={
                    <>
                      <button
                        onClick={() => handleDownload(report)}
                        disabled={report.status !== 'ready'}
                        className="rounded-md border border-border/60 px-2 py-1 text-[10px] text-text-secondary transition hover:border-primary-purple/40 hover:text-primary-purple disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Download size={11} className="mr-1 inline" /> Download PDF
                      </button>
                      <span className="ml-auto truncate font-mono text-[9px] text-text-secondary/40" title={report.id}>{report.id}</span>
                    </>
                  }
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}