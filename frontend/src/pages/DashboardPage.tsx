import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ChevronRight,
  Clock,
  Database,
  Download,
  FileScan,
  FileText,
  Network,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { useAuth } from '@/context/AuthContext'
import { dashboardAPI, investigationsAPI, evidenceAPI } from '@/services/api'

const CHART_GRID = '#1d333a'
const CHART_TEXT = '#8aa4ac'
const CHART_CYAN = '#00d9ff'
const CHART_BLUE = '#3867ff'
const CHART_AMBER = '#f59e0b'

function hoursBetween(start?: string, end?: string): number {
  if (!start || !end) return 0
  const ms = new Date(end).getTime() - new Date(start).getTime()
  return ms > 0 ? ms / 3_600_000 : 0
}

function dayKey(value?: string): string {
  if (!value) return 'unknown'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? 'unknown' : d.toISOString().slice(5, 10)
}

export function DashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [stats, setStats] = useState<any | null>(null)
  const [cases, setCases] = useState<any[]>([])
  const [files, setFiles] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    Promise.all([dashboardAPI.stats(), investigationsAPI.list(), evidenceAPI.list()])
      .then(([s, c, f]) => {
        setStats(s.data)
        setCases(Array.isArray(c.data) ? c.data : [])
        setFiles(Array.isArray(f.data) ? f.data : [])
        setLoading(false)
      })
      .catch(() => {
        setError('The dashboard could not reach the backend. Start the API and sign in, then refresh.')
        setLoading(false)
      })
  }, [])

  useEffect(() => { load() }, [load])

  const totalCases = cases.length || Number(stats?.total_investigations || 0)
  const activeCases = cases.filter((c) => c.status === 'active').length || Number(stats?.active_investigations || 0)
  const criticalCases = cases.filter((c) => c.priority === 'critical' || c.priority === 'high').length
  const reviewCases = cases.filter((c) => c.status === 'review').length || Number(stats?.pending_reviews || 0)
  const closedCases = cases.filter((c) => c.status === 'closed').length
  const avgResponse = useMemo(() => {
    const durations = cases
      .filter((c) => c.status === 'closed' || c.status === 'review')
      .map((c) => hoursBetween(c.created_at, c.updated_at))
      .filter((h) => h > 0)
    if (durations.length === 0) return 0
    return Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
  }, [cases])
  const integrity = useMemo(() => {
    if (files.length === 0) return 0
    return Math.round((files.filter((f) => Boolean(f.sha256_hash)).length / files.length) * 100)
  }, [files])
  const health = useMemo(() => {
    const runs = Number(stats?.analysis_runs || 0)
    const denom = Math.max(1, runs + reviewCases)
    return Math.min(100, Math.round((runs / denom) * 100))
  }, [stats, reviewCases])

  const priorityData = useMemo(() => {
    const order = ['critical', 'high', 'medium', 'low']
    return order.map((p) => ({
      name: p.charAt(0).toUpperCase() + p.slice(1),
      count: cases.filter((c) => String(c.priority).toLowerCase() === p).length,
    }))
  }, [cases])

  const volumeData = useMemo(
    () => {
      const byDay = new Map<string, { day: string; recorded: number; escalated: number }>()
      cases.forEach((c) => {
        const key = dayKey(c.created_at)
        const entry = byDay.get(key) || { day: key, recorded: 0, escalated: 0 }
        entry.recorded += 1
        if (c.priority === 'high' || c.priority === 'critical') entry.escalated += 1
        byDay.set(key, entry)
      })
      return Array.from(byDay.values()).sort((a, b) => a.day.localeCompare(b.day)).slice(-7)
    },
    [cases],
  )

  const moduleRuns = useMemo(
    () => Object.entries(stats?.module_runs ?? {}).map(([module, runs]) => ({
      module: module.charAt(0).toUpperCase() + module.slice(1),
      runs: Number(runs),
    })),
    [stats],
  )

  const feed = useMemo(
    () => [...cases].sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at))).slice(0, 5),
    [cases],
  )

  const timeline = useMemo(() => feed.map((c) => ({
    label: c.title,
    id: c.case_id,
    state: c.status === 'review' ? 'Monitoring' : c.priority === 'high' || c.priority === 'critical' ? 'Resolve' : 'Resolved',
    time: c.updated_at,
  })), [feed])

  // Topology nodes come only from real cases and evidence records.
  const topology = useMemo(() => {
    const nodes: Array<{ id: string; label: string; x: number; y: number; kind: 'case' | 'evidence' | 'root'; risk: boolean }> = [
      { id: 'root', label: 'Investigations', x: 130, y: 180, kind: 'root', risk: false },
    ]
    cases.slice(0, 4).forEach((c, i) => nodes.push({
      id: `c-${c.id}`,
      label: String(c.case_id || `Case ${i + 1}`).replace('CASE-', ''),
      x: 380,
      y: 60 + i * 80,
      kind: 'case',
      risk: c.priority === 'high' || c.priority === 'critical',
    }))
    files.slice(0, 5).forEach((f, i) => nodes.push({
      id: `e-${f.id}`,
      label: String(f.original_filename || 'evidence').slice(0, 14),
      x: 650,
      y: 45 + i * 68,
      kind: 'evidence',
      risk: f.status === 'error',
    }))
    const links: Array<[string, string]> = []
    const caseNodes = nodes.filter((n) => n.kind === 'case')
    const evidenceNodes = nodes.filter((n) => n.kind === 'evidence')
    caseNodes.forEach((c) => links.push(['root', c.id]))
    evidenceNodes.forEach((e, i) => {
      const target = caseNodes[i % Math.max(1, caseNodes.length)]
      links.push([target ? target.id : 'root', e.id])
    })
    return { nodes, links }
  }, [cases, files])

  const nodeById = useMemo(() => new Map(topology.nodes.map((n) => [n.id, n])), [topology])

  const tooltipStyle = {
    background: '#101d22',
    border: '1px solid #1d333a',
    borderRadius: 8,
    color: '#e2f0f3',
    fontSize: 11,
  }

  return (
    <div className="space-y-4">
      {/* Page header */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-text-main">Incidents Management</h2>
          <p className="mt-1 text-xs text-text-secondary">Monitor, triage, prioritise and resolve investigations and evidence.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={load}
            className="flex items-center gap-2 rounded-lg border border-primary-cyan/30 bg-primary-cyan/10 px-3 py-2 text-xs font-medium text-primary-cyan hover:bg-primary-cyan/20"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh Data
          </button>
          <button className="rounded-lg border border-border p-2 text-text-secondary hover:text-text-main" title="Export">
            <Download size={15} />
          </button>
          <button onClick={() => navigate('/investigations/create')} className="rounded-lg border border-border p-2 text-text-secondary hover:text-text-main" title="New investigation">
            <ArrowRight size={15} />
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-error/30 bg-error/10 px-4 py-3 text-xs text-error">
          <AlertTriangle size={15} /> {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* LEFT COLUMN */}
        <div className="xl:col-span-3 space-y-4">
          {/* Health score */}
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Incident Health Score</span>
              <Activity size={14} className="text-primary-cyan" />
            </div>
            <div className="panel-body">
              <div className="relative mx-auto h-32 w-56">
                <svg viewBox="0 0 200 110" className="h-full w-full overflow-visible">
                  <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="#1d333a" strokeWidth="12" strokeLinecap="round" />
                  <path
                    d="M 20 100 A 80 80 0 0 1 180 100"
                    fill="none"
                    stroke={health >= 80 ? CHART_CYAN : CHART_AMBER}
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={`${(health / 100) * 251} 251`}
                  />
                </svg>
                <div className="absolute inset-x-0 bottom-1 text-center">
                  <span className="text-3xl font-bold text-text-main">{health}</span>
                  <span className="ml-1 text-xs text-text-secondary">/100</span>
                </div>
              </div>
              <div className="mt-2 space-y-2.5">
                {[
                  { label: 'Active cases', value: activeCases, icon: FileText },
                  { label: 'Critical cases', value: criticalCases, icon: ShieldAlert },
                  { label: 'Avg resolution time', value: `${avgResponse}h`, icon: Clock },
                  { label: 'Integrity (SHA-256)', value: `${integrity}%`, icon: ShieldCheck },
                ].map((row) => {
                  const Icon = row.icon
                  return (
                    <div key={row.label} className="flex items-center gap-2 text-xs">
                      <Icon size={14} className="text-text-secondary" />
                      <span className="text-text-secondary">{row.label}</span>
                      <span className="ml-auto font-semibold text-text-main">{row.value}</span>
                    </div>
                  )
                })}
              </div>
            </div>
          </section>

          {/* AI investigation */}
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">AI Investigation</span>
              <ShieldAlert size={13} className="text-text-secondary" /> Insight
            </div>
            <div className="panel-body">
              <p className="text-[11px] leading-relaxed text-text-secondary">
                {criticalCases > 0 || reviewCases > 0
                  ? `${criticalCases} high-priority case${criticalCases === 1 ? '' : 's'} and ${reviewCases} case${reviewCases === 1 ? '' : 's'} awaiting review need attention. Cross-reference their evidence before sign-off.`
                  : 'No high-priority cases or reviews are pending. The current case load is within normal thresholds.'}
              </p>
              <button onClick={() => navigate('/investigations')} className="mt-3 flex items-center gap-1 text-[11px] font-semibold text-primary-cyan hover:underline">
                Open case queue <ChevronRight size={13} />
              </button>
            </div>
          </section>

          {/* Threat attribution */}
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Threat Attribution</span>
              <TrendingUp size={14} className="text-text-secondary" />
            </div>
            <div className="panel-body">
              <div className="flex items-end gap-2">
                <span className="text-3xl font-bold text-text-main">{totalCases}</span>
                <span className="mb-1 text-[10px] text-success">+{reviewCases} pending</span>
              </div>
              <p className="mb-3 text-[10px] uppercase tracking-wider text-text-secondary/60">Cases by priority</p>
              <div className="h-24">
                {priorityData.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-[11px] text-text-secondary/60">No activity yet.</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={priorityData} margin={{ top: 2, right: 4, left: -28, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} vertical={false} />
                      <XAxis dataKey="name" stroke={CHART_TEXT} tick={{ fontSize: 9 }} tickLine={false} axisLine={false} />
                      <YAxis allowDecimals={false} stroke={CHART_TEXT} tick={{ fontSize: 9 }} tickLine={false} axisLine={false} />
                      <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(34,211,238,0.06)' }} />
                      <Bar dataKey="count" fill={CHART_CYAN} radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </section>

          {/* Integrity */}
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Evidence Integrity</span>
              <ShieldCheck size={14} className="text-text-secondary" />
            </div>
            <div className="panel-body">
              <p className="text-[10px] text-text-secondary/60">SHA-256 verified at intake</p>
              <div className="mt-3">
                <div className="flex items-center gap-2 text-xs">
                  <ShieldCheck size={12} className="text-success" /> {integrity}% of files have valid SHA-256 hashes
                </div>
              </div>
            </div>
          </section>

          {/* Health gauge */}
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">System Health</span>
              <Database size={14} className="text-text-secondary" />
            </div>
            <div className="panel-body">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <div className="text-primary-cyan text-bold">API Status</div>
                  <div className="mt-1">{stats?.database === 'ok' ? '✓ Database OK' : '✗ Database issue'}</div>
                </div>
                <div>
                  <div className="text-primary-cyan text-bold">Storage</div>
                  <div className="mt-1">{stats?.storage === 'ok' ? '✓ Storage OK' : '✗ Storage issue'}</div>
                </div>
                <div>
                  <div className="text-primary-cyan text-bold">Forensic Modules</div>
                  <div className="mt-1">{stats?.forensic_modules === true ? '✓ Enabled' : '✗ Disabled'}</div>
                </div>
                <div>
                  <div className="text-primary-cyan text-bold">AI Explanation</div>
                  <div className="mt-1">{stats?.ai_explanation === true ? '✓ Available' : '✗ Unavailable'}</div>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* CENTRE COLUMN */}
        <div className="xl:col-span-6 space-y-4">
          {/* Network topology */}
          <section className="panel">
            <div className="panel-head">
              <div>
                <span className="panel-title">Network Topology</span>
                <p className="mt-0.5 text-[10px] text-text-secondary/70">Investigator → case → evidence relationships</p>
              </div>
              <Network size={14} className="text-primary-cyan" />
            </div>
            <div className="grid-canvas relative h-[300px] overflow-hidden rounded-b-xl">
              <svg viewBox="0 0 800 360" className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid meet">
                {topology.links.map(([from, to], i) => {
                  const a = nodeById.get(from)
                  const b = nodeById.get(to)
                  if (!a || !b) return null
                  return (
                    <line
                      key={i}
                      x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                      stroke={b.risk ? '#ef4444' : '#3867ff'}
                      strokeWidth="1.5"
                      strokeOpacity={b.risk ? 0.8 : 0.6}
                      strokeDasharray={b.kind === 'evidence' ? '4 3' : undefined}
                    />
                  )
                })}
                {topology.nodes.map((n) => {
                  const fill = n.kind === 'root' ? '#3867ff' : n.kind === 'case' ? (n.risk ? '#ef4444' : '#3b82f6') : '#34d399'
                  return (
                    <g key={n.id}>
                      {n.risk && <circle cx={n.x} cy={n.y} r="19" fill="none" stroke="#ef4444" strokeOpacity="0.45" strokeWidth="2" />}
                      <circle cx={n.x} cy={n.y} r="12" fill="#0b1a1f" stroke={fill} strokeWidth="2" />
                      <circle cx={n.x} cy={n.y} r="4" fill={fill} />
                      <text x={n.x} y={n.y + 28} textAnchor="middle" fontSize="10" fill="#8aa4ac">{n.label}</text>
                    </g>
                  )
                })}
              </svg>
              <div className="absolute left-3 top-3 flex flex-wrap gap-3 rounded-lg border border-border/70 bg-background/70 px-2.5 py-1.5 backdrop-blur">
                {[
                  { c: 'bg-primary-cyan', t: 'Active' },
                  { c: 'bg-error', t: 'Critical' },
                  { c: 'bg-success', t: 'Evidence' },
                  { c: 'bg-warning', t: 'At risk' },
                ].map((l) => (
                  <span key={l.t} className="flex items-center gap-1.5 text-[9px] text-text-secondary">
                    <span className={`h-1.5 w-1.5 rounded-full ${l.c}`} /> {l.t}
                  </span>
                ))}
              </div>
              {topology.nodes.length === 1 && (
                <div className="absolute inset-0 flex items-center justify-center text-xs text-text-secondary/60">
                  Create an investigation and add evidence to build the topology.
                </div>
              )}
            </div>
          </section>

          {/* KPI strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: 'Current Active Cases', value: activeCases, tone: 'text-primary-cyan' },
              { label: 'Action Required', value: reviewCases, tone: 'text-warning' },
              { label: 'Successfully Closed', value: closedCases, tone: 'text-success' },
              { label: 'Mean Time To Respond', value: `${avgResponse}h`, tone: 'text-text-main' },
            ].map((k) => (
              <div key={k.label} className="panel px-3 py-3">
                <p className={`text-xl font-bold ${k.tone}`}>{k.value}</p>
                <p className="mt-1 text-[10px] uppercase tracking-wide text-text-secondary/70">{k.label}</p>
              </div>
            ))}
          </div>

          {/* Global threat feed */}
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Global Threat Feed</span>
              <Link to="/investigations" className="flex items-center gap-1 text-[10px] text-primary-cyan hover:underline">
                View all <ChevronRight size={12} />
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="data-table w-full">
                <thead>
                  <tr>
                    <th>Time</th><th>Incident ID</th><th>Type</th><th>Severity</th><th>View</th>
                  </tr>
                </thead>
                <tbody>
                  {feed.length === 0 ? (
                    <tr><td colSpan={5} className="text-center text-xs text-text-secondary/60">No investigations recorded yet.</td></tr>
                  ) : feed.map((c) => (
                    <tr key={c.id}>
                      <td className="whitespace-nowrap text-xs text-text-secondary">{new Date(c.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                      <td className="whitespace-nowrap font-mono text-xs text-primary-cyan">{c.case_id}</td>
                      <td className="max-w-[180px] truncate text-xs">{c.title}</td>
                      <td>
                        <span className={`badge ${c.priority === 'critical' || c.priority === 'high' ? 'badge-error' : c.priority === 'medium' ? 'badge-warning' : 'badge-info'}`}>
                          {c.priority}
                        </span>
                      </td>
                      <td>
                        <button onClick={() => navigate(`/investigations/${c.id}`)} className="text-primary-cyan hover:underline" title="View incident">
                          <ChevronRight size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Incident volume trend (timeline) */}
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Incident Volume Trend</span>
              <span className="text-[10px] text-text-secondary/60">Live</span>
            </div>
            <div className="panel-body space-y-1">
              {timeline.map((step, i) => (
                <div key={step.id} className="flex items-center gap-2.5 rounded-lg px-1 py-1.5" title={`${step.id} · ${step.time ? new Date(step.time).toLocaleString() : ''}`}>
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] ${
                    i === 0 ? 'border-primary-cyan/40 bg-primary-cyan/10 text-primary-cyan' : 'border-border text-text-secondary'
                  }`}>
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[11px] text-text-main">{step.label}</span>
                  <span className={`text-[9px] font-semibold uppercase ${
                    step.state === 'Resolve' ? 'text-error' : step.state === 'Monitoring' ? 'text-warning' : 'text-success'
                  }`}>{step.state}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Volume chart */}
          <section className="panel">
            <div className="panel-head">
              <div>
                <span className="panel-title">Incident Volume Trend</span>
                <p className="mt-0.5 text-[10px] text-text-secondary/60">Recorded vs escalated by day</p>
              </div>
              <span className="text-[10px] text-text-secondary/60">24 hours</span>
            </div>
            <div className="panel-body">
              <div className="mb-2 flex items-center gap-3 text-[9px] text-text-secondary">
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-primary-blue" /> New Recorded</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-error" /> Escalated</span>
              </div>
              <div className="h-36">
                {volumeData.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-[11px] text-text-secondary/60">No activity yet.</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={volumeData} margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} vertical={false} />
                      <XAxis dataKey="day" stroke={CHART_TEXT} tick={{ fontSize: 9 }} tickLine={false} axisLine={false} />
                      <YAxis allowDecimals={false} stroke={CHART_TEXT} tick={{ fontSize: 9 }} tickLine={false} axisLine={false} />
                      <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(34,211,238,0.06)' }} />
                      <Bar dataKey="recorded" name="New Recorded" fill={CHART_BLUE} radius={[3, 3, 0, 0]} />
                      <Bar dataKey="escalated" name="Escalated" fill="#ef4444" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </section>

          {/* Module activity */}
          <section className="panel">
            <div className="panel-head"><span className="panel-title">Analyses by Module</span></div>
            <div className="panel-body space-y-2">
              {moduleRuns.length === 0 ? (
                <p className="text-[11px] text-text-secondary/60">No module runs recorded.</p>
              ) : moduleRuns.map((m) => (
                <div key={m.module} className="flex items-center gap-2 text-[11px]">
                  <span className="w-20 truncate text-text-secondary">{m.module}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-primary-cyan"
                      style={{ width: `${Math.min(100, (m.runs / Math.max(1, ...moduleRuns.map((x) => x.runs))) * 100)}%` }}
                    />
                  </div>
                  <span className="w-5 text-right text-text-main">{m.runs}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Welcome note */}
          <section className="panel">
            <div className="panel-body flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full border border-primary-cyan/30 bg-secondary text-xs font-bold text-primary-cyan">
                {user?.full_name?.charAt(0) || 'U'}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-text-main">Welcome, {user?.full_name || 'Investigator'}</p>
                <Link to="/evidence/upload" className="flex items-center gap-1 text-[10px] text-primary-cyan hover:underline">
                  <FileScan size={11} /> Upload new evidence
                </Link>
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN */}
        <div className="xl:col-span-3 space-y-4">
          {/* Module activity */}
          <section className="panel">
            <div className="panel-head"><span className="panel-title">Module Activity</span></div>
            <div className="panel-body space-y-2">
              {moduleRuns.length === 0 ? (
                <p className="text-[11px] text-text-secondary/60">No module runs recorded.</p>
              ) : moduleRuns.map((m) => (
                <div key={m.module} className="flex items-center gap-2 text-[11px]">
                  <span className="w-20 truncate text-text-secondary">{m.module}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-primary-cyan"
                      style={{ width: `${Math.min(100, (m.runs / Math.max(1, ...moduleRuns.map((x) => x.runs))) * 100)}%` }}
                    />
                  </div>
                  <span className="w-5 text-right text-text-main">{m.runs}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Timeline */}
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Investigation Timeline</span>
              <span className="text-[10px] text-text-secondary/60">Live</span>
            </div>
            <div className="panel-body space-y-1">
              {timeline.map((step, i) => (
                <div key={step.id} className="flex items-center gap-2.5 rounded-lg px-1 py-1.5" title={`${step.id} · ${step.time ? new Date(step.time).toLocaleString() : ''}`}>
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] ${
                    i === 0 ? 'border-primary-cyan/40 bg-primary-cyan/10 text-primary-cyan' : 'border-border text-text-secondary'
                  }`}>
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[11px] text-text-main">{step.label}</span>
                  <span className={`text-[9px] font-semibold uppercase ${
                    step.state === 'Resolve' ? 'text-error' : step.state === 'Monitoring' ? 'text-warning' : 'text-success'
                  }`}>{step.state}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Quick-access module cards */}
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Quick-Access Modules</span>
            </div>
            <div className="panel-body space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center gap-3 p-3 bg-secondary/30 rounded-lg border border-border/30 hover:bg-secondary/50 hover:transition-all hover:duration-200">
                  <div className="w-12 h-12 rounded-lg bg-primary-cyan/15 flex items-center justify-center flex-shrink-0">
                    <ArrowRight size={20} className="text-primary-cyan" />
                  </div>
                  <div>
                    <div className="font-medium text-text-main">Module {i}</div>
                    <div className="text-[10px] text-text-secondary">Forensic analysis</div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Recent reports */}
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Recent Reports</span>
            </div>
            <div className="panel-body text-sm">
              {cases.length === 0 ? (
                <p className="text-[10px] text-text-secondary/60">No reports yet. Generate a report from an investigation.</p>
              ) : cases.slice(0, 3).map((c) => (
                <div key={c.id} className="flex items-center gap-2 py-2 border-b border-border/30 last:border-0">
                  <div className="w-8 h-8 rounded-lg bg-primary-cyan/15 flex items-center justify-center flex-shrink-0">
                    <FileText size={12} className="text-primary-cyan" />
                  </div>
                  <div className="flex-1 truncate text-text-main">
                    <span>{c.case_id}</span>
                    <span className="text-[10px] text-text-secondary/60">· {c.title}</span>
                  </div>
                  <button
                    onClick={() => window.alert(`Report generation for ${c.case_id} - PDF would be generated here`)}
                    className="text-primary-cyan text-[10px] hover:underline"
                  >
                    View
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}