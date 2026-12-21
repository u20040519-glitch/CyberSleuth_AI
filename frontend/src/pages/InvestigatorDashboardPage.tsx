import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  AlertTriangle,
  ChevronRight,
  Clock,
  FileScan,
  FileText,
  Info,
  Network,
  Plus,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import { useAuth } from '@/context/AuthContext'
import { dashboardAPI, investigationsAPI, evidenceAPI, DEMO_MODE } from '@/services/api'

const BAR_COLORS = ['#EF4444', '#F59E0B', '#EAB308', '#8957FF', '#38D9FF', '#E11D48']
const STATUS_COLORS = ['#22C55E', '#F59E0B', '#6B7280']
const DAY_MS = 24 * 60 * 60 * 1000

const MODULE_ROUTES: Record<string, string> = {
  deeptrace: '/deeptrace',
  spytrace: '/spytrace',
  voiceproof: '/voiceproof',
  cybersleuth: '/cybersleuth',
  correlation: '/correlation',
  reports: '/reports',
}

const tooltipStyle = {
  background: '#101d22',
  border: '1px solid #1d333a',
  borderRadius: 8,
  color: '#e2f0f3',
  fontSize: 11,
}

function hoursBetween(start?: string, end?: string): number {
  if (!start || !end) return 0
  const ms = new Date(end).getTime() - new Date(start).getTime()
  return ms > 0 ? ms / 3_600_000 : 0
}

function shortTime(value?: string): string {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function statusChip(inv: any): { label: string; cls: string } {
  if (inv.priority === 'critical') return { label: 'critical', cls: 'border-error/50 text-error' }
  if (inv.status === 'review') return { label: 'review', cls: 'border-warning/50 text-warning' }
  if (inv.status === 'closed') return { label: 'closed', cls: 'border-border text-text-secondary' }
  return { label: 'active', cls: 'border-success/50 text-success' }
}

function LegendDot({ color, label, value }: { color: string; label: string; value?: number | string }) {
  return (
    <span className="flex items-center gap-1.5 text-[9px] text-text-secondary">
      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color }} />
      {label}
      {value !== undefined && <span className="font-semibold text-text-main">{value}</span>}
    </span>
  )
}

export function InvestigatorDashboardPage() {
  const { user, isLoading } = useAuth()
  const navigate = useNavigate()
  const [stats, setStats] = useState<any | null>(null)
  const [investigations, setInvestigations] = useState<any[]>([])
  const [files, setFiles] = useState<any[]>([])
  const [, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [analyticsTab, setAnalyticsTab] = useState<'modules' | 'priorities'>('modules')

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    Promise.all([dashboardAPI.stats(), investigationsAPI.list(), evidenceAPI.list()])
      .then(([s, c, f]) => {
        setStats(s.data)
        setInvestigations(Array.isArray(c.data) ? c.data : [])
        setFiles(Array.isArray(f.data) ? f.data : [])
        setLoading(false)
      })
      .catch(() => {
        setError('The dashboard could not reach the backend. Start the API and sign in, then refresh.')
        setLoading(false)
      })
  }, [])

  useEffect(() => { load() }, [load])

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8">
        <div className="text-text-secondary">Loading investigator dashboard…</div>
      </div>
    )
  }

  if (!user || user.role !== 'investigator') {
    return (
      <div className="min-h-screen flex items-center justify-center p-8">
        <div className="text-text-secondary text-center">
          <h3 className="text-xl font-bold text-error">Access Denied</h3>
          <p className="mt-4 text-text-secondary/60">You must be signed in as an investigator to view this dashboard.</p>
          <button onClick={() => navigate('/')} className="mt-3 btn-primary">Go to Login</button>
        </div>
      </div>
    )
  }

  const totalCases = investigations.length || Number(stats?.total_investigations || 0)
  const activeCases = investigations.filter((c) => c.status === 'active').length || Number(stats?.active_investigations || 0)
  const criticalCases = investigations.filter((c) => c.priority === 'critical' || c.priority === 'high').length
  const reviewCases = investigations.filter((c) => c.status === 'review').length || Number(stats?.pending_reviews || 0)
  const closedCases = investigations.filter((c) => c.status === 'closed').length
  const integrity = files.length > 0
    ? Math.round((files.filter((f) => Boolean(f.sha256_hash)).length / files.length) * 100)
    : 0
  const avgResponse = useMemo(() => {
    const durations = investigations
      .filter((c) => c.status === 'closed' || c.status === 'review')
      .map((c) => hoursBetween(c.created_at, c.updated_at))
      .filter((h) => h > 0)
    if (durations.length === 0) return 0
    return Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
  }, [investigations])

  const feed = useMemo(
    () => [...investigations]
      .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
      .slice(0, 5),
    [investigations],
  )

  // Real per-module analysis counts from the dashboard API ({ module: runs }).
  const moduleEntries = useMemo(
    () => Object.entries((stats?.module_runs || {}) as Record<string, number>)
      .sort((a, b) => b[1] - a[1]),
    [stats],
  )
  const maxModuleRuns = moduleEntries.length > 0 ? moduleEntries[0][1] : 1
  const totalModuleRuns = moduleEntries.reduce((sum, [, runs]) => sum + runs, 0)

  // Real case counts per priority (rows shown even when the count is 0).
  const priorityRows = [
    { label: 'Critical', color: '#EF4444', count: investigations.filter((c) => c.priority === 'critical').length },
    { label: 'High', color: '#F59E0B', count: investigations.filter((c) => c.priority === 'high').length },
    { label: 'Medium', color: '#EAB308', count: investigations.filter((c) => c.priority === 'medium').length },
    { label: 'Low', color: '#38D9FF', count: investigations.filter((c) => c.priority === 'low').length },
  ].map((row) => ({
    ...row,
    fresh: investigations.filter(
      (c) => c.priority === row.label.toLowerCase() && Date.now() - new Date(c.updated_at).getTime() < DAY_MS,
    ).length,
  }))

  const barData = analyticsTab === 'modules'
    ? moduleEntries.map(([name, runs]) => ({ name, runs }))
    : priorityRows.map((row) => ({ name: row.label, count: row.count }))
  const barDataKey = analyticsTab === 'modules' ? 'runs' : 'count'

  const statusData = [
    { name: 'Active', value: activeCases },
    { name: 'Review', value: reviewCases },
    { name: 'Closed', value: closedCases },
  ]
  const statusTotal = activeCases + reviewCases + closedCases

  const verifiedFiles = files.filter((f) => Boolean(f.sha256_hash)).length
  const integrityData = [
    { name: 'Verified', value: verifiedFiles },
    { name: 'Unverified', value: files.length - verifiedFiles },
  ]

  const statPills = [
    { label: 'Total Cases', value: String(totalCases) },
    { label: 'Active Cases', value: String(activeCases) },
    { label: 'Evidence Files', value: String(files.length) },
    { label: 'Integrity', value: `${integrity}%` },
    { label: 'Avg Resolution', value: `${avgResponse}h` },
  ]

  // Risk level from real case data: weighted priorities + review load.
  const riskScore = Math.min(
    100,
    investigations.filter((c) => c.priority === 'critical').length * 40 +
      investigations.filter((c) => c.priority === 'high').length * 20 +
      investigations.filter((c) => c.priority === 'medium').length * 10 +
      reviewCases * 10,
  )
  const riskBand = riskScore >= 70 ? 'HIGH RISK' : riskScore >= 40 ? 'MEDIUM RISK' : 'LOW RISK'
  const riskColor = riskScore >= 70 ? '#EF4444' : riskScore >= 40 ? '#F59E0B' : '#22C55E'

  return (
    <div className="space-y-4">
      {/* Header with user info and role switch */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight text-text-main">Investigator Dashboard</h2>
            {DEMO_MODE && (
              <span className="rounded-full border border-primary-purple/40 bg-primary-purple/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-primary-purple">
                Sample data
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-text-secondary">Your case management and forensic analysis</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-medium text-primary-cyan uppercase tracking-wider">
            {user?.full_name || 'Investigator'}
          </span>
          <button
            onClick={() => navigate('/login')}
            className="rounded-lg border border-border p-2 text-text-secondary hover:text-text-main" title="Switch role or logout"
          >
            {(user.role as string) === 'supervisor' ? 'Switch to Investigator' : 'Supervisor Login'}
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-error/30 bg-error/10 px-4 py-3 text-xs text-error">
          <AlertTriangle size={15} /> {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* LEFT COLUMN - Violations Summary + Incident Timeline */}
        <div className="xl:col-span-3 space-y-4">
          {/* Violations Summary - real case counts per priority */}
          <section className="panel transition hover:border-primary-purple/40">
            <div className="panel-head">
              <span className="panel-title">Violations Summary</span>
              <ShieldAlert size={14} className="text-text-secondary" />
            </div>
            <div className="panel-body">
              {priorityRows.map((row) => (
                <div
                  key={row.label}
                  className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${
                    row.label === 'Critical' || row.label === 'High'
                      ? 'border-error/40 bg-gradient-to-r from-error/25 via-[#3A0A14]/80 to-transparent shadow-[0_0_18px_rgba(239,68,68,0.25)]'
                      : row.label === 'Medium'
                      ? 'border-warning/40 bg-gradient-to-r from-warning/20 via-[#2A1E05]/80 to-transparent shadow-[0_0_18px_rgba(245,158,11,0.20)]'
                      : 'border-primary-cyan/40 bg-gradient-to-r from-primary-cyan/20 via-[#1A0709]/80 to-transparent shadow-[0_0_18px_rgba(255,61,85,0.18)]'
                  }`}
                >
                  <span className="flex items-center gap-2 text-xs font-medium text-text-main">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: row.color }} />
                    {row.label}
                  </span>
                  <span className="flex items-center gap-2">
                    {row.fresh > 0 && (
                      <span className="text-[9px] font-semibold text-success">+{row.fresh} new</span>
                    )}
                    <span className="text-2xl font-bold leading-none text-text-main">{row.count}</span>
                    <Link
                      to="/investigations"
                      className="rounded-full border border-border/60 px-2 py-1 text-[9px] font-semibold uppercase tracking-wider text-text-secondary transition hover:border-primary-purple/40 hover:text-primary-purple"
                    >
                      View
                    </Link>
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Incident Timeline - recent investigations as a compact table */}
          <section className="panel rounded-xl border border-border/60 bg-secondary/80 transition hover:border-primary-purple/40">
            <div className="panel-head">
              <span className="panel-title">Incident Timeline</span>
              <Link to="/investigations" className="flex items-center gap-1 text-[10px] text-primary-cyan hover:underline">
                View all cases <ChevronRight size={12} />
              </Link>
            </div>
            <div className="panel-body">
              {feed.length === 0 ? (
                <p className="text-[11px] text-text-secondary/60">No cases in timeline.</p>
              ) : (
                <table className="w-full">
                  <thead>
                    <tr className="text-[9px] uppercase tracking-wider text-text-secondary/70">
                      <th className="pb-2 text-left font-semibold">Event</th>
                      <th className="pb-2 text-left font-semibold">Time</th>
                      <th className="pb-2 text-right font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {feed.map((c) => {
                      const chip = statusChip(c)
                      return (
                        <tr key={c.id} className="border-t border-border/20 hover:bg-secondary/60">
                          <td className="max-w-[150px] truncate py-2 pr-2 text-[11px] text-text-main" title={c.title}>
                            {c.title}
                          </td>
                          <td className="whitespace-nowrap py-2 pr-2 text-[9px] text-text-secondary">
                            {shortTime(c.updated_at)}
                          </td>
                          <td className="py-2 text-right">
                            <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${chip.cls}`}>
                              {chip.label}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          {/* Threat Indicators */}
          <section className="panel transition hover:border-primary-purple/40">
            <div className="panel-head">
              <span className="panel-title">Threat Indicators</span>
              <AlertTriangle size={14} className="text-warning" />
            </div>
            <div className="panel-body space-y-2">
              <p className="text-[9px] uppercase tracking-wider text-text-secondary/70">Priority cases needing attention</p>
              {criticalCases > 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-error/20 bg-error/5 p-2 text-[10px] text-error">
                  <AlertTriangle size={12} className="shrink-0" /> {criticalCases} critical case(s) - immediate attention required
                </div>
              )}
              {reviewCases > 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-warning/20 bg-warning/5 p-2 text-[10px] text-warning">
                  <Clock size={12} className="shrink-0" /> {reviewCases} case(s) under review
                </div>
              )}
              {activeCases === 0 && (
                <p className="text-[9px] text-text-secondary/60">No active cases currently</p>
              )}
            </div>
          </section>
        </div>

        {/* CENTRE COLUMN - Live analytics card */}
        <div className="xl:col-span-6 space-y-4">
          {/* Big analytics card with pill tabs and two sub-charts */}
          <section className="panel transition hover:border-primary-purple/40">
            <div className="panel-head">
              <span className="panel-title">Live Threat Analytics</span>
              <div className="flex items-center gap-1 rounded-full border border-border/60 bg-secondary/60 p-1">
                {(['modules', 'priorities'] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setAnalyticsTab(tab)}
                    className={`rounded-full px-3 py-1 text-[9px] font-semibold uppercase tracking-wider transition ${
                      analyticsTab === tab
                        ? 'border border-primary-purple/40 bg-primary-purple/15 text-primary-purple'
                        : 'border border-transparent text-text-secondary hover:text-text-main'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>
            <div className="panel-body">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Sub-card: bar chart */}
                <div className="rounded-xl border border-border/60 bg-secondary/40 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[9px] uppercase tracking-wider text-text-secondary/70">
                      {analyticsTab === 'modules' ? 'Module runs' : 'Case priorities'}
                    </p>
                    <p className="text-[9px] text-text-secondary/60">
                      {analyticsTab === 'modules' ? `${moduleEntries.length} modules` : `${totalCases} cases`}
                    </p>
                  </div>
                  <div className="mt-3 h-[220px]">
                    {barData.length === 0 ? (
                      <div className="flex h-full items-center justify-center text-[11px] text-text-secondary/60">
                        {analyticsTab === 'modules' ? 'No analyses recorded.' : 'No cases yet.'}
                      </div>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={barData} margin={{ top: 4, right: 4, left: -22, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1d333a" vertical={false} />
                          <XAxis
                            dataKey="name"
                            stroke="#8aa4ac"
                            tick={{ fontSize: 9 }}
                            tickLine={false}
                            axisLine={false}
                            interval={0}
                          />
                          <YAxis
                            allowDecimals={false}
                            stroke="#8aa4ac"
                            tick={{ fontSize: 9 }}
                            tickLine={false}
                            axisLine={false}
                            domain={[0, analyticsTab === 'modules' ? Math.max(maxModuleRuns, 1) : 'dataMax']}
                          />
                          <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(34,211,238,0.06)' }} />
                          <Bar dataKey={barDataKey} radius={[4, 4, 0, 0]}>
                            {barData.map((d, i) => (
                              <Cell key={d.name} fill={BAR_COLORS[i % BAR_COLORS.length]} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1">
                    {barData.map((d, i) => (
                      <LegendDot key={d.name} color={BAR_COLORS[i % BAR_COLORS.length]} label={d.name} />
                    ))}
                  </div>
                </div>

                {/* Sub-card: case status donut */}
                <div className="rounded-xl border border-border/60 bg-secondary/40 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[9px] uppercase tracking-wider text-text-secondary/70">Case status</p>
                    <p className="text-[9px] text-text-secondary/60">active · review · closed</p>
                  </div>
                  <div className="relative mt-3 h-[220px]">
                    {statusTotal === 0 ? (
                      <div className="flex h-full items-center justify-center text-[11px] text-text-secondary/60">
                        No cases yet.
                      </div>
                    ) : (
                      <>
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={statusData}
                              dataKey="value"
                              nameKey="name"
                              innerRadius={52}
                              outerRadius={80}
                              paddingAngle={3}
                              stroke="none"
                            >
                              {statusData.map((entry, i) => (
                                <Cell key={entry.name} fill={STATUS_COLORS[i % STATUS_COLORS.length]} />
                              ))}
                            </Pie>
                            <Tooltip contentStyle={tooltipStyle} />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                          <span className="text-2xl font-bold leading-none text-text-main">{statusTotal}</span>
                          <span className="mt-1 text-[9px] uppercase tracking-wider text-text-secondary/70">cases</span>
                        </div>
                      </>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1">
                    {statusData.map((entry, i) => (
                      <LegendDot
                        key={entry.name}
                        color={STATUS_COLORS[i % STATUS_COLORS.length]}
                        label={entry.name}
                        value={entry.value}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* + New Investigation (outlined action button) */}
          <Link
            to="/investigations/create"
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-primary-purple/40 bg-primary-purple/5 px-4 py-3 text-xs font-semibold text-primary-purple transition hover:border-primary-purple/70 hover:bg-primary-purple/10"
          >
            <Plus size={14} /> New Investigation
          </Link>

          {/* Quick Access - Investigator Tools (one card per tool) */}
          <section className="panel transition hover:border-primary-purple/40">
            <div className="panel-head">
              <span className="panel-title">Quick Actions</span>
              <ScanLine size={14} className="text-primary-cyan" />
            </div>
            <div className="panel-body space-y-3">
              {[
                { to: '/deeptrace', icon: ScanLine, title: 'Forensic Analysis', sub: 'DeepTrace image/video analysis' },
                { to: '/evidence/upload', icon: FileScan, title: 'Upload Evidence', sub: 'Add new evidence files' },
                { to: '/reports', icon: FileText, title: 'View Reports', sub: 'My generated PDFs' },
                { to: '/correlation', icon: Network, title: 'Correlation Map', sub: 'Link findings across modules' },
              ].map((action) => (
                <div key={action.to} className="flex items-center gap-3 rounded-lg border border-border/30 bg-secondary/30 p-3 transition hover:bg-secondary/50">
                  <div className="w-10 h-10 rounded-lg bg-primary-cyan/20 flex items-center justify-center flex-shrink-0">
                    <Link to={action.to} className="text-primary-cyan text-xs" aria-label={action.title}>
                      <action.icon size={18} />
                    </Link>
                  </div>
                  <div>
                    <Link to={action.to} className="font-medium text-text-main hover:text-primary-cyan">{action.title}</Link>
                    <div className="text-[9px] text-text-secondary/60">{action.sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* API Status */}
          <section className="panel transition hover:border-primary-purple/40">
            <div className="panel-head">
              <span className="panel-title">API Status</span>
              <AlertCircle size={14} className="text-text-secondary" />
            </div>
            <div className="panel-body">
              <p className="text-[9px] uppercase tracking-wider text-text-secondary/70">Connection to backend API</p>
              <div className="mt-2 space-y-2">
                {stats?.database === 'ok' && (
                  <div className="flex items-center gap-2 rounded-lg border border-success/20 bg-success/5 p-2 text-[10px] text-success">
                    <ShieldCheck size={11} className="shrink-0" /> Database connected
                  </div>
                )}
                {stats?.database !== 'ok' && (
                  <div className="flex items-center gap-2 rounded-lg border border-error/20 bg-error/5 p-2 text-[10px] text-error">
                    <AlertCircle size={11} className="shrink-0" /> Database issue - check connection
                  </div>
                )}
                {stats?.forensic_modules === true && (
                  <div className="flex items-center gap-2 rounded-lg border border-primary-cyan/20 bg-primary-cyan/5 p-2 text-[10px] text-primary-cyan">
                    <ScanLine size={11} className="shrink-0" /> Forensic modules enabled
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN - Evidence integrity + Module activity */}
        <div className="xl:col-span-3 space-y-4">
          {/* Evidence Integrity donut */}
          <section className="panel transition hover:border-primary-purple/40">
            <div className="panel-head">
              <span className="panel-title">Evidence Integrity</span>
              <ShieldCheck size={14} className="text-success" />
            </div>
            <div className="panel-body">
              <p className="text-[9px] uppercase tracking-wider text-text-secondary/70">SHA-256 verified at intake</p>
              {files.length === 0 ? (
                <p className="mt-3 text-[11px] text-text-secondary/60">No evidence files yet.</p>
              ) : (
                <>
                  <div className="relative mt-2 h-[170px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={integrityData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={55}
                          outerRadius={82}
                          paddingAngle={3}
                          stroke="none"
                        >
                          <Cell fill="#22C55E" />
                          <Cell fill="#6B7280" />
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-2xl font-bold leading-none text-text-main">{integrity}%</span>
                      <span className="mt-1 text-[9px] uppercase tracking-wider text-text-secondary/70">integrity</span>
                    </div>
                  </div>
                  <div className="mt-2 space-y-1.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="flex items-center gap-1.5 text-text-secondary">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" /> Verified
                      </span>
                      <span className="font-semibold text-text-main">{verifiedFiles} files</span>
                    </div>
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="flex items-center gap-1.5 text-text-secondary">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#6B7280]" /> Unverified
                      </span>
                      <span className="font-semibold text-text-main">{files.length - verifiedFiles} files</span>
                    </div>
                  </div>
                </>
              )}
              <Link
                to="/evidence"
                className="mt-3 flex items-center justify-center gap-1 rounded-lg border border-border/60 px-3 py-1.5 text-[10px] font-semibold text-primary-cyan transition hover:border-primary-purple/40 hover:text-primary-purple"
              >
                View all <ChevronRight size={11} />
              </Link>
            </div>
          </section>

          {/* Risk Level gauge - computed from real case priorities */}
          <section className="panel transition hover:border-primary-purple/40">
            <div className="panel-head">
              <span className="panel-title">Risk Level</span>
              <ShieldAlert size={14} style={{ color: riskColor }} />
            </div>
            <div className="panel-body">
              <div className="relative mx-auto h-32 w-56">
                <svg viewBox="0 0 200 110" className="h-full w-full overflow-visible">
                  <defs>
                    <linearGradient id="risk-grad" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#22C55E" />
                      <stop offset="55%" stopColor="#F59E0B" />
                      <stop offset="100%" stopColor="#EF4444" />
                    </linearGradient>
                  </defs>
                  <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="#241540" strokeWidth="14" strokeLinecap="round" />
                  <path
                    d="M 20 100 A 80 80 0 0 1 180 100"
                    fill="none"
                    stroke="url(#risk-grad)"
                    strokeWidth="14"
                    strokeLinecap="round"
                    strokeDasharray={`${(riskScore / 100) * 251} 251`}
                  />
                </svg>
                <div className="absolute inset-x-0 bottom-1 text-center">
                  <span className="text-3xl font-bold text-text-main">{riskScore}</span>
                  <span className="ml-1 text-xs text-text-secondary">/100</span>
                  <p className="mt-0.5 text-[10px] font-bold uppercase tracking-widest" style={{ color: riskColor }}>
                    {riskBand}
                  </p>
                </div>
              </div>
              <div className="mt-2 space-y-1.5 text-[10px]">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-text-secondary"><span className="h-1.5 w-1.5 rounded-full bg-error" /> Critical + High</span>
                  <span className="font-semibold text-text-main">{criticalCases}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-text-secondary"><span className="h-1.5 w-1.5 rounded-full bg-warning" /> In review</span>
                  <span className="font-semibold text-text-main">{reviewCases}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-text-secondary"><span className="h-1.5 w-1.5 rounded-full bg-success" /> Evidence integrity</span>
                  <span className="font-semibold text-text-main">{integrity}%</span>
                </div>
              </div>
              <p className="mt-2 text-[9px] text-text-secondary/50">Score = weighted priorities + review load (max 100).</p>
            </div>
          </section>

          {/* Module Activity - real run counts with share badge */}
          <section className="panel transition hover:border-primary-purple/40">
            <div className="panel-head">
              <span className="panel-title">Module Activity</span>
              <Info size={14} className="text-text-secondary" />
            </div>
            <div className="panel-body">
              {moduleEntries.length === 0 ? (
                <p className="text-[11px] text-text-secondary/60">No analyses recorded.</p>
              ) : (
                moduleEntries.map(([name, runs]) => {
                  const share = totalModuleRuns > 0 ? Math.round((runs / totalModuleRuns) * 100) : 0
                  const route = MODULE_ROUTES[name.toLowerCase()] || '/investigations'
                  return (
                    <div
                      key={name}
                      className="flex items-center justify-between gap-2 border-b border-border/20 py-2.5 last:border-0"
                    >
                      <div className="min-w-0">
                        <p className="flex items-center gap-1 text-[9px] uppercase tracking-wider text-text-secondary/70">
                          <span className="truncate">{name}</span>
                          <Info size={10} className="shrink-0 text-text-secondary/50" />
                        </p>
                        <p className="text-2xl font-bold leading-tight text-text-main">{runs}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <Link
                          to={route}
                          className="text-[10px] font-semibold text-primary-cyan hover:underline"
                        >
                          View
                        </Link>
                        <span
                          className={`rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${
                            share >= 50
                              ? 'border-error/40 bg-error/10 text-error'
                              : 'border-primary-purple/40 bg-primary-purple/10 text-primary-purple'
                          }`}
                        >
                          {share}%
                        </span>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </section>

          {/* Investigation Details Summary */}
          <section className="panel transition hover:border-primary-purple/40">
            <div className="panel-head">
              <span className="panel-title">Case Details</span>
              <FileText size={14} className="text-text-secondary" />
            </div>
            <div className="panel-body">
              {investigations.length === 0 ? (
                <p className="text-[11px] text-text-secondary/60">No case details to display. Create or investigate a case.</p>
              ) : investigations.slice(0, 3).map((c) => (
                <div key={c.id} className="mb-2 rounded-lg border border-border/30 bg-secondary p-3 last:mb-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="w-7 h-7 rounded-lg bg-primary-cyan/20 flex items-center justify-center flex-shrink-0">
                      <FileText size={11} className="text-primary-cyan" />
                    </span>
                    <div className="min-w-0">
                      <span className="block truncate text-xs font-medium text-text-main">{c.case_id}</span>
                      <span className="block truncate text-[9px] text-text-secondary/60">{c.title}</span>
                    </div>
                  </div>
                  <p className="text-[9px] text-text-secondary/60">Priority: {c.priority} | Status: {c.status}</p>
                  <button
                    onClick={() => navigate(`/investigations/${c.id}`)}
                    className="mt-1 block text-[10px] text-primary-cyan hover:underline"
                    title="View full investigation"
                  >
                    View Details
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* BOTTOM - stat pills + violet gradient action */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border/60 bg-card/80 px-5 py-4">
        {statPills.map((pill) => (
          <div
            key={pill.label}
            className="flex min-w-[110px] flex-1 flex-col rounded-lg border border-primary-purple/30 bg-gradient-to-br from-secondary/60 to-[#150A0C]/80 px-4 py-2 shadow-[0_0_16px_rgba(255,61,85,0.10)]"
          >
            <span className="text-2xl font-bold leading-none text-text-main">{pill.value}</span>
            <span className="mt-1.5 text-[9px] uppercase tracking-wider text-text-secondary/70">{pill.label}</span>
          </div>
        ))}
        <Link
          to="/investigations/create"
          className="ml-auto inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-primary-purple to-[#FF3D55] px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-primary-purple/30 transition hover:opacity-90"
        >
          <Plus size={14} /> New Investigation
        </Link>
      </div>
    </div>
  )
}
