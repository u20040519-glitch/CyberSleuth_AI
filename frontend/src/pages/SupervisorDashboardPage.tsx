import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  ChevronRight,
  Clock,
  Database,
  FileBarChart,
  FileText,
  FolderOpen,
  Info,
  Plus,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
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

const CHART_GRID = '#1d333a'
const CHART_TEXT = '#8aa4ac'
const CHART_AMBER = '#f59e0b'
const CHART_GREEN = '#22c55e'

const BAR_COLORS = ['#EF4444', '#F59E0B', '#EAB308', '#38D9FF', '#8957FF', '#477BFF']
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

export function SupervisorDashboardPage() {
  const { user, isLoading } = useAuth()
  const navigate = useNavigate()
  const [stats, setStats] = useState<any | null>(null)
  const [investigations, setInvestigations] = useState<any[]>([])
  const [files, setFiles] = useState<any[]>([])
  const [, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [analyticsTab, setAnalyticsTab] = useState<'priorities' | 'modules'>('priorities')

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
        <div className="text-text-secondary">Loading supervisor dashboard…</div>
      </div>
    )
  }

  if (!user || user.role !== 'supervisor') {
    return (
      <div className="min-h-screen flex items-center justify-center p-8">
        <div className="text-text-secondary text-center">
          <h3 className="text-xl font-bold text-error">Access Denied</h3>
          <p className="mt-4 text-text-secondary/60">You must be signed in as a supervisor to view this dashboard.</p>
          <button onClick={() => navigate('/')} className="mt-3 btn-primary">Go to Investigator Login</button>
        </div>
      </div>
    )
  }

  const totalCases = investigations.length
  const activeCases = investigations.filter((c) => c.status === 'active').length
  const reviewCases = investigations.filter((c) => c.status === 'review').length
  const closedCases = investigations.filter((c) => c.status === 'closed').length
  const criticalCases = investigations.filter((c) => c.priority === 'critical' || c.priority === 'high').length
  const integrity = files.length > 0
    ? Math.round((files.filter((f) => Boolean(f.sha256_hash)).length / files.length) * 100)
    : 0
  const health = Math.min(100, Math.round((investigations.length / Math.max(1, totalCases + 5)) * 100))

  // Supervisor-specific: view all investigations with detailed metrics
  const feed = useMemo(
    () => [...investigations]
      .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
      .slice(0, 10),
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
    { label: 'In Review', value: String(reviewCases) },
    { label: 'Evidence Files', value: String(files.length) },
    { label: 'Integrity', value: `${integrity}%` },
  ]

  return (
    <div className="space-y-4">
      {/* Header with user info and logout */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight text-text-main">Supervisor Dashboard</h2>
            {DEMO_MODE && (
              <span className="rounded-full border border-primary-purple/40 bg-primary-purple/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-primary-purple">
                Sample data
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-text-secondary">Investigation management and oversight</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-medium text-primary-cyan uppercase tracking-wider">
            {user?.full_name || 'Supervisor'}
          </span>
          <button
            onClick={() => navigate('/investigations/create')}
            className="rounded-lg border border-border p-2 text-text-secondary hover:text-text-main" title="New investigation"
          >
            <Link to="/investigations/create">
              <ArrowRight size={15} /> New Investigation
            </Link>
          </button>
          <button onClick={() => navigate('/login')} className="rounded-lg border border-border p-2 text-text-secondary hover:text-text-main" title="Switch role">
            <Link to="/login">
              {user.role === 'supervisor' ? 'Switch to Investigator' : 'Supervisor Login'}
            </Link>
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-error/30 bg-error/10 px-4 py-3 text-xs text-error">
          <AlertTriangle size={15} /> {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* LEFT COLUMN - Violations Summary + Incident Timeline + Oversight */}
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
                  className="flex items-center justify-between gap-2 border-b border-border/20 py-2.5 last:border-0"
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
                      className="rounded-full border border-border/60 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-text-secondary transition hover:border-primary-purple/40 hover:text-primary-purple"
                    >
                      View
                    </Link>
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Incident Timeline - recent investigations as a compact table */}
          <section className="panel transition hover:border-primary-purple/40">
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
                    {feed.slice(0, 6).map((c) => {
                      const chip = statusChip(c)
                      return (
                        <tr key={c.id} className="border-t border-border/20">
                          <td className="max-w-[130px] truncate py-2 pr-2 text-[11px] text-text-main" title={c.title}>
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

          {/* Health Overview */}
          <section className="panel transition hover:border-primary-purple/40">
            <div className="panel-head">
              <span className="panel-title">System Health Overview</span>
              <ShieldCheck size={14} className="text-text-secondary" />
            </div>
            <div className="panel-body">
              <div className="relative mx-auto h-32 w-56">
                <svg viewBox="0 0 200 110" className="h-full w-full overflow-visible">
                  <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="#1d333a" strokeWidth="12" strokeLinecap="round" />
                  <path
                    d="M 20 100 A 80 80 0 0 1 180 100"
                    fill="none"
                    stroke={health >= 80 ? CHART_GREEN : CHART_AMBER}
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
                <div key="active" className="flex items-center gap-2 text-xs">
                  <ShieldCheck size={12} className="text-success" /> Active cases: {activeCases}
                </div>
                <div key="critical" className="flex items-center gap-2 text-xs">
                  <ShieldAlert size={12} className="text-error" /> Critical/High: {criticalCases}
                </div>
                <div key="integrity" className="flex items-center gap-2 text-xs">
                  <ShieldCheck size={12} className="text-success" /> Integrity: {integrity}% SHA-256
                </div>
                <div key="total" className="flex items-center gap-2 text-xs">
                  <Database size={12} className="text-text-secondary" /> Total cases: {totalCases}
                </div>
              </div>
            </div>
          </section>

          {/* Investigation Queue - Supervisor View */}
          <section className="panel transition hover:border-primary-purple/40">
            <div className="panel-head">
              <span className="panel-title">Investigation Queue</span>
              <TrendingUp size={14} className="text-text-secondary" />
            </div>
            <div className="panel-body">
              <p className="text-[10px] text-text-secondary/60">Cases requiring supervisor attention</p>
              <div className="overflow-x-auto">
                <table className="data-table w-full">
                  <thead>
                    <tr>
                      <th>Case ID</th>
                      <th>Title</th>
                      <th>Priority</th>
                      <th>Status</th>
                      <th>Investigator</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {feed.length === 0 ? (
                      <tr><td colSpan={6} className="text-center text-xs text-text-secondary/60">No investigations found.</td></tr>
                    ) : feed.map((c) => (
                      <tr key={c.id} className="border-b border-border/30 last:border-0">
                        <td className="font-mono text-xs text-primary-cyan">{c.case_id}</td>
                        <td className="max-w-[200px] truncate text-xs text-text-main">{c.title}</td>
                        <td>
                          <span className={`badge ${c.priority === 'critical' ? 'badge-error' : c.priority === 'high' ? 'badge-warning' : 'badge-info'}`}>
                            {c.priority}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${c.status === 'review' ? 'badge-warning' : c.status === 'closed' ? 'badge-success' : 'badge-info'}`}>
                            {c.status}
                          </span>
                        </td>
                        <td className="text-xs text-text-secondary/60">{c.investigator_id || 'Unassigned'}</td>
                        <td>
                          <button
                            onClick={() => navigate(`/investigations/${c.id}`)}
                            className="text-[10px] text-primary-cyan hover:underline"
                            title="View investigation"
                          >
                            <ChevronRight size={12} /> View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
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
                {(['priorities', 'modules'] as const).map((tab) => (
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
                          <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} vertical={false} />
                          <XAxis
                            dataKey="name"
                            stroke={CHART_TEXT}
                            tick={{ fontSize: 9 }}
                            tickLine={false}
                            axisLine={false}
                            interval={0}
                          />
                          <YAxis
                            allowDecimals={false}
                            stroke={CHART_TEXT}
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

          {/* Recent Activity Feed */}
          <section className="panel transition hover:border-primary-purple/40">
            <div className="panel-head">
              <span className="panel-title">Recent Activity Feed</span>
              <Clock size={13} className="text-text-secondary" />
            </div>
            <div className="panel-body space-y-1">
              {feed.length === 0 ? (
                <p className="text-[11px] text-text-secondary/60">No recent activity.</p>
              ) : feed.slice(0, 5).map((c) => (
                <div key={c.id} className="flex items-center gap-2.5 rounded-lg px-1 py-1.5" title={`${c.id} · ${c.updated_at}`}>
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[9px] ${c.priority === 'critical' ? 'border-error/40 text-error' : c.priority === 'high' ? 'border-warning text-warning' : 'border-primary-cyan/40 text-primary-cyan'}`}>
                    {c.priority === 'critical' ? '!' : c.priority === 'high' ? '!!' : ''}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[10px] text-text-main">{c.title}</span>
                  <span className={`text-[8px] font-semibold uppercase ${c.status === 'review' ? 'text-warning' : c.status === 'closed' ? 'text-success' : 'text-text-secondary'}`}>
                    {c.status}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* API & System Status */}
          <section className="panel transition hover:border-primary-purple/40">
            <div className="panel-head">
              <span className="panel-title">API & System Status</span>
              <a
                className="text-primary-cyan"
                href="https://app.netlify.com/projects/nextraceai"
                target="_blank"
                rel="noreferrer"
                aria-label="Open Netlify project dashboard"
              />
            </div>
            <div className="panel-body">
              <p className="text-[10px] text-text-secondary/60">Netlify Project Dashboard</p>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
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
                  <div className="text-primary-cyan text-bold">Investigator Count</div>
                  <div className="mt-1">{investigations.length} active investigators</div>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN - Evidence integrity, module activity, supervisor controls */}
        <div className="xl:col-span-3 space-y-4">
          {/* Evidence Integrity donut (folds in the monitoring caption) */}
          <section className="panel transition hover:border-primary-purple/40">
            <div className="panel-head">
              <span className="panel-title">Evidence Integrity</span>
              <ShieldCheck size={14} className="text-success" />
            </div>
            <div className="panel-body">
              <p className="text-[9px] uppercase tracking-wider text-text-secondary/70">
                SHA-256 verification status across all evidence
              </p>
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
                  <p className="mt-2 text-[10px] text-text-secondary/60">
                    {integrity}% of {files.length} files have valid SHA-256 hashes
                  </p>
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

          {/* Supervisor Actions - one card per control */}
          <section className="panel transition hover:border-primary-purple/40">
            <div className="panel-head">
              <span className="panel-title">Supervisor Controls</span>
              <FolderOpen size={14} className="text-text-secondary" />
            </div>
            <div className="panel-body space-y-3">
              {[
                { to: '/investigations', icon: FolderOpen, title: 'Manage Cases', sub: 'View and assign investigations' },
                { to: '/investigations/create', icon: FileText, title: 'New Investigation', sub: 'Open a new case file' },
                { to: '/reports', icon: FileBarChart, title: 'Generate Reports', sub: 'Batch PDF generation' },
                { to: '/audit-logs', icon: ShieldCheck, title: 'Audit Log', sub: 'Review custody events' },
              ].map((action) => (
                <div key={action.to} className="flex items-center gap-3 p-3 bg-secondary/30 rounded-lg border border-border/30 hover:bg-secondary/50 hover:transition-all hover:duration-200">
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

          {/* Case Workload - real per-case metrics (owner, evidence, analyses) */}
          <section className="panel transition hover:border-primary-purple/40">
            <div className="panel-head">
              <span className="panel-title">Case Workload</span>
              <TrendingUp size={14} className="text-text-secondary" />
            </div>
            <div className="panel-body">
              {investigations.length === 0 ? (
                <p className="text-[10px] text-text-secondary/60">No investigator data available.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {investigations.slice(0, 6).map((inv) => (
                    <div key={inv.id} className="p-2 rounded-lg bg-secondary border border-border/30">
                      <div className="text-[9px] font-medium text-text-main truncate">{inv.case_id}</div>
                      <div className="text-[8px] text-text-secondary/60 truncate">{inv.owner_name || 'Unassigned'}</div>
                      <div className="text-[8px] text-text-secondary">
                        {inv.evidence_count || 0} files · {inv.analysis_count || 0} runs
                      </div>
                      <div className="text-[8px] text-text-secondary">Status: {inv.status}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* System Alerts */}
          <section className="panel transition hover:border-primary-purple/40">
            <div className="panel-head">
              <span className="panel-title">System Alerts</span>
              <AlertTriangle size={14} className="text-warning" />
            </div>
            <div className="panel-body space-y-2">
              <p className="text-[9px] uppercase tracking-wider text-text-secondary/70">Supervisor notifications</p>
              {criticalCases > 0 && (
                <div className="flex items-center gap-2 rounded-lg border border-error/20 bg-error/5 p-2 text-[10px] text-error">
                  <ShieldAlert size={12} className="shrink-0" /> {criticalCases} critical case(s) requiring attention
                </div>
              )}
              {integrity < 80 && (
                <div className="flex items-center gap-2 rounded-lg border border-warning/20 bg-warning/5 p-2 text-[10px] text-warning">
                  <AlertTriangle size={12} className="shrink-0" /> Integrity below 80%: {integrity}% files verified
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
      </div>

      {/* BOTTOM - stat pills + violet gradient action */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border/60 bg-card/80 px-5 py-4">
        {statPills.map((pill) => (
          <div
            key={pill.label}
            className="flex min-w-[110px] flex-1 flex-col rounded-lg border border-border/40 bg-secondary/40 px-4 py-2"
          >
            <span className="text-2xl font-bold leading-none text-text-main">{pill.value}</span>
            <span className="mt-1.5 text-[9px] uppercase tracking-wider text-text-secondary/70">{pill.label}</span>
          </div>
        ))}
        <Link
          to="/investigations/create"
          className="ml-auto inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-primary-purple to-[#6C4BE8] px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-primary-purple/30 transition hover:opacity-90"
        >
          <Plus size={14} /> New Investigation
        </Link>
      </div>
    </div>
  )
}
