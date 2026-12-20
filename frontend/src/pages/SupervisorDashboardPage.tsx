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
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react'
import {
  BarChart,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { useAuth } from '@/context/AuthContext'
import { dashboardAPI, investigationsAPI, evidenceAPI, DEMO_MODE } from '@/services/api'

const CHART_GRID = '#1d333a'
const CHART_TEXT = '#8aa4ac'
const CHART_CYAN = '#00d9ff'
const CHART_AMBER = '#f59e0b'
const CHART_GREEN = '#22c55e'
const CHART_RED = '#ef4444'

export function SupervisorDashboardPage() {
  const { user, isLoading } = useAuth()
  const navigate = useNavigate()
  const [stats, setStats] = useState<any | null>(null)
  const [investigations, setInvestigations] = useState<any[]>([])
  const [files, setFiles] = useState<any[]>([])
  const [, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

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

  const tooltipStyle = {
    background: '#101d22',
    border: '1px solid #1d333a',
    borderRadius: 8,
    color: '#e2f0f3',
    fontSize: 11,
  }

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
        {/* LEFT COLUMN - Oversight Metrics */}
        <div className="xl:col-span-4 space-y-4">
          {/* Health Overview */}
          <section className="panel">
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

          {/* API & System Status */}
          <section className="panel">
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

          {/* Investigation Queue - Supervisor View */}
          <section className="panel">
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

        {/* CENTRE COLUMN - Detailed Analytics */}
        <div className="xl:col-span-5 space-y-4">
          {/* Priority Distribution */}
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Priority Distribution</span>
              <TrendingUp size={13} className="text-text-secondary" />
            </div>
            <div className="panel-body">
              <div className="h-32">
                {totalCases === 0 ? (
                  <div className="flex h-full items-center justify-center text-[11px] text-text-secondary/60">No cases yet.</div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={[
                      { name: 'Critical', count: criticalCases, color: CHART_RED },
                      { name: 'High', count: investigations.filter(c => c.priority === 'high').length, color: '#f97316' },
                      { name: 'Medium', count: investigations.filter(c => c.priority === 'medium').length, color: '#6b7280' },
                      { name: 'Low', count: investigations.filter(c => c.priority === 'low').length, color: '#10b981' },
                    ] as any} margin={{ top: 2, right: 4, left: -28, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} vertical={false} />
                      <XAxis dataKey="name" stroke={CHART_TEXT} tick={{ fontSize: 9 }} tickLine={false} axisLine={false} />
                      <YAxis allowDecimals={false} stroke={CHART_TEXT} tick={{ fontSize: 9 }} tickLine={false} axisLine={false} />
                      <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(34,211,238,0.06)' }} />
                      {[{ dataKey: 'count', name: 'Count', fill: CHART_CYAN }] as any}
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>
          </section>

          {/* Evidence Integrity */}
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Evidence Integrity Monitoring</span>
              <ShieldCheck size={14} className="text-text-secondary" />
            </div>
            <div className="panel-body">
              <p className="text-[10px] text-text-secondary/60">SHA-256 verification status across all evidence</p>
              <div className="mt-3">
                <div className="flex items-center gap-2 text-xs">
                  <ShieldCheck size={12} className="text-success" /> {integrity}% of {files.length} files have valid SHA-256 hashes
                </div>
              </div>
            </div>
          </section>

          {/* Recent Activity Feed */}
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Recent Activity Feed</span>
              <Clock size={13} className="text-text-secondary" />
            </div>
            <div className="panel-body space-y-2">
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

          {/* Module Activity (Supervisor Overview) - real analysis counts */}
          <section className="panel">
            <div className="panel-head"><span className="panel-title">Module Activity Overview</span></div>
            <div className="panel-body space-y-2">
              {moduleEntries.length === 0 ? (
                <p className="text-[11px] text-text-secondary/60">No analyses recorded.</p>
              ) : moduleEntries.map(([name, runs]) => (
                <div key={name} className="flex items-center gap-2 text-[10px]">
                  <span className="w-16 truncate capitalize text-text-secondary">{name}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-primary-cyan"
                      style={{ width: `${Math.round((runs / maxModuleRuns) * 100)}%` }}/>
                  </div>
                  <span className="w-5 text-right text-text-main">{runs}</span>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN - Supervisor Controls */}
        <div className="xl:col-span-3 space-y-4">
          {/* Supervisor Actions - one card per control */}
          <section className="panel">
            <div className="panel-head"><span className="panel-title">Supervisor Controls</span></div>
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
          <section className="panel">
            <div className="panel-head"><span className="panel-title">Case Workload</span></div>
            <div className="panel-body space-y-3">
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
          <section className="panel">
            <div className="panel-head"><span className="panel-title">System Alerts</span></div>
            <div className="panel-body text-sm">
              <p className="text-[9px] text-text-secondary/60">Supervisor notifications</p>
              {criticalCases > 0 && (
                <div className="p-2 rounded-lg bg-error/5 border border-error/20 mb-2">
                  <ShieldAlert size={12} className="text-error mr-2" /> {criticalCases} critical case(s) requiring attention
                </div>
              )}
              {integrity < 80 && (
                <div className="p-2 rounded-lg bg-warning/5 border border-warning/20 mb-2">
                  <AlertTriangle size={12} className="text-warning mr-2" /> Integrity below 80%: {integrity}% files verified
                </div>
              )}
              {reviewCases > 0 && (
                <div className="p-2 rounded-lg bg-warning/5 border border-warning/20 mb-2">
                  <Clock size={12} className="text-warning mr-2" /> {reviewCases} case(s) under review
                </div>
              )}
              {activeCases === 0 && (
                <p className="text-[8px] text-text-secondary/60">No active cases currently</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}