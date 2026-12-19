import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ChevronRight,
  Clock,
  Database,
  FileScan,
  FileText,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { dashboardAPI, investigationsAPI, evidenceAPI } from '@/services/api'

const CHART_CYAN = '#00d9ff'
const CHART_AMBER = '#f59e0b'

function hoursBetween(start?: string, end?: string): number {
  if (!start || !end) return 0
  const ms = new Date(end).getTime() - new Date(start).getTime()
  return ms > 0 ? ms / 3_600_000 : 0
}

export function InvestigatorDashboardPage() {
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

  return (
    <div className="space-y-4">
      {/* Header with user info and role switch */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-text-main">Investigator Dashboard</h2>
          <p className="mt-1 text-xs text-text-secondary">Your case management and forensic analysis</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-medium text-primary-cyan uppercase tracking-wider">
            {user?.full_name || 'Investigator'}
          </span>
          <button
            onClick={() => navigate('/auth/login')}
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
        {/* LEFT COLUMN - Case Overview */}
        <div className="xl:col-span-4 space-y-4">
          {/* Health Score */}
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Case Health</span>
              <Activity size={14} className="text-primary-cyan" />
            </div>
            <div className="panel-body">
              <div className="relative mx-auto h-32 w-56">
                <svg viewBox="0 0 200 110" className="h-full w-full overflow-visible">
                  <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="#1d333a" strokeWidth="12" strokeLinecap="round" />
                  <path
                    d="M 20 100 A 80 80 0 0 1 180 100"
                    fill="none"
                    stroke={avgResponse > 0 ? CHART_CYAN : CHART_AMBER}
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={`${(integrity / 100) * 251} 251`}
                  />
                </svg>
                <div className="absolute inset-x-0 bottom-1 text-center">
                  <span className="text-3xl font-bold text-text-main">{integrity}</span>
                  <span className="ml-1 text-xs text-text-secondary">% integrity</span>
                </div>
              </div>
              <div className="mt-2 space-y-2.5">
                <div className="flex items-center gap-2 text-xs">
                  <ShieldCheck size={12} className="text-success" /> Active cases: {activeCases}
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <ShieldAlert size={12} className="text-error" /> Critical/High: {criticalCases}
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <Clock size={12} className="text-text-secondary" /> Avg resolution: {avgResponse}h
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <Database size={12} className="text-text-secondary" /> Total cases: {totalCases}
                </div>
              </div>
            </div>
          </section>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: 'Active Cases', value: activeCases, tone: 'text-primary-cyan' },
              { label: 'Critical Cases', value: criticalCases, tone: 'text-error' },
              { label: 'Closed Cases', value: closedCases, tone: 'text-success' },
              { label: 'Avg Resolution', value: `${avgResponse}h`, tone: 'text-text-main' },
            ].map((k) => (
              <div key={k.label} className="panel px-3 py-3">
                <p className={`text-xl font-bold ${k.tone}`}>{k.value}</p>
                <p className="mt-1 text-[9px] uppercase tracking-wide text-text-secondary/70">{k.label}</p>
              </div>
            ))}
          </div>

          {/* Evidence Integrity */}
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Evidence Integrity</span>
              <ShieldCheck size={14} className="text-text-secondary" />
            </div>
            <div className="panel-body">
              <p className="text-[10px] text-text-secondary/60">SHA-256 verified at intake</p>
              <div className="mt-3">
                <div className="flex items-center gap-2 text-xs">
                  <ShieldCheck size={12} className="text-success" /> {integrity}% of {files.length} files
                </div>
              </div>
            </div>
          </section>

          {/* Recent Investigations */}
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Your Recent Cases</span>
              <Link to="/investigations" className="flex items-center gap-1 text-[10px] text-primary-cyan hover:underline">
                View all cases <ChevronRight size={12} />
              </Link>
            </div>
            <div className="panel-body space-y-2">
              {investigations.length === 0 ? (
                <p className="text-[11px] text-text-secondary/60">No cases assigned yet. Create your first investigation.</p>
              ) : investigations.slice(0, 5).map((c) => (
                <div key={c.id} className="flex items-center gap-2.5 rounded-lg px-1 py-1.5" title={`${c.case_id} · ${c.updated_at}`}>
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
        </div>

        {/* CENTRE COLUMN - Analysis & Tools */}
        <div className="xl:col-span-5 space-y-4">
          {/* Module Runs */}
          <section className="panel">
            <div className="panel-head"><span className="panel-title">My Analyses</span></div>
            <div className="panel-body space-y-2">
              {investigations.length === 0 ? (
                <p className="text-[11px] text-text-secondary/60">No analyses recorded.</p>
              ) : investigations.slice(0, 4).map((m, i) => (
                <div key={i} className="flex items-center gap-2 text-[10px]">
                  <span className="w-14 truncate text-text-secondary">{m.module || 'Forensic'}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-primary-cyan"
                      style={{ width: `${Math.min(100, (i + 1) * 25)}%` }}/>
                  </div>
                  <span className="w-4 text-right text-text-main">{m.runs || 0}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Quick Access - Investigator Tools */}
          <section className="panel">
            <div className="panel-head"><span className="panel-title">Quick Actions</span></div>
            <div className="panel-body space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center gap-3 p-3 bg-secondary/30 rounded-lg border border-border/30 hover:bg-secondary/50 hover:transition-all hover:duration-200">
                  <div className="w-10 h-10 rounded-lg bg-primary-cyan/20 flex items-center justify-center flex-shrink-0">
                    <Link to={`/deeptrace`} className="text-primary-cyan text-xs">
                      <ScanLine size={18} />
                    </Link>
                  </div>
                  <div>
                    <div className="font-medium text-text-main">Forensic Analysis</div>
                    <div className="text-[9px] text-text-secondary/60">DeepTrace image/video analysis</div>
                  </div>
                </div>
              ))}
              {[1, 2, 3].map((i) => (
                <div key={i + 4} className="flex items-center gap-3 p-3 bg-secondary/30 rounded-lg border border-border/30 hover:bg-secondary/50 hover:transition-all hover:duration-200">
                  <div className="w-10 h-10 rounded-lg bg-primary-cyan/20 flex items-center justify-center flex-shrink-0">
                    <Link to={`/evidence/upload`} className="text-primary-cyan text-xs">
                      <FileScan size={18} />
                    </Link>
                  </div>
                  <div>
                    <div className="font-medium text-text-main">Upload Evidence</div>
                    <div className="text-[9px] text-text-secondary/60">Add new evidence files</div>
                  </div>
                </div>
              ))}
              {[1, 2].map((i) => (
                <div key={i + 5} className="flex items-center gap-3 p-3 bg-secondary/30 rounded-lg border border-border/30 hover:bg-secondary/50 hover:transition-all hover:duration-200">
                  <div className="w-10 h-10 rounded-lg bg-primary-cyan/20 flex items-center justify-center flex-shrink-0">
                    <Link to={`/reports`} className="text-primary-cyan text-xs">
                      <FileText size={18} />
                    </Link>
                  </div>
                  <div>
                    <div className="font-medium text-text-main">View Reports</div>
                    <div className="text-[9px] text-text-secondary/60">My generated PDFs</div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Threat Indicators */}
          <section className="panel">
            <div className="panel-head"><span className="panel-title">Threat Indicators</span></div>
            <div className="panel-body space-y-3">
              <p className="text-[9px] text-text-secondary/60">Priority cases needing attention</p>
              {criticalCases > 0 && (
                <div className="p-2 rounded-lg bg-error/5 border border-error/20 mb-2">
                  <AlertTriangle size={12} className="text-error mr-2" /> {criticalCases} critical case(s) - immediate attention required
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

        {/* RIGHT COLUMN - Investigator Focus */}
        <div className="xl:col-span-3 space-y-4">
          {/* Case Timeline */}
          <section className="panel">
            <div className="panel-head">
              <span className="panel-title">Case Timeline</span>
              <span className="text-[9px] text-text-secondary/60">Live timeline of your cases</span>
            </div>
            <div className="panel-body space-y-1">
              {feed.length === 0 ? (
                <p className="text-[10px] text-text-secondary/60">No cases in timeline.</p>
              ) : feed.map((step, i) => (
                <div key={step.id} className="flex items-center gap-2.5 rounded-lg px-1 py-1.5" title={`${step.id} · ${step.time ? new Date(step.time).toLocaleString() : ''}`}>
                  <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[9px] ${i === 0 ? 'border-primary-cyan/40 bg-primary-cyan/10 text-primary-cyan' : 'border-border text-text-secondary'}`}>
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[9px] text-text-main">{step.case_id}</span>
                  <span className={`text-[8px] font-semibold uppercase ${step.state === 'Resolve' ? 'text-success' : step.state === 'Monitoring' ? 'text-warning' : 'text-error'}`}>
                    {step.state}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Investigation Details Summary */}
          <section className="panel">
            <div className="panel-head"><span className="panel-title">Case Details</span></div>
            <div className="panel-body text-sm">
              {investigations.length === 0 ? (
                <p className="text-[10px] text-text-secondary/60">No case details to display. Create or investigate a case.</p>
              ) : investigations.slice(0, 3).map((c) => (
                <div key={c.id} className="p-3 rounded-lg bg-secondary border border-border/30 mb-2">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="w-7 h-7 rounded-lg bg-primary-cyan/20 flex items-center justify-center flex-shrink-0">
                      <FileText size={11} className="text-primary-cyan" />
                    </span>
                    <div>
                      <span className="font-medium text-text-main truncate">{c.case_id}</span>
                      <span className="text-[8px] text-text-secondary/60">· {c.title}</span>
                    </div>
                  </div>
                  <p className="text-[8px] text-text-secondary/60">Priority: {c.priority} | Status: {c.status}</p>
                  <button
                    onClick={() => navigate(`/investigations/${c.id}`)}
                    className="text-[8px] text-primary-cyan hover:underline mt-1 block"
                    title="View full investigation"
                  >
                    View Details
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* API Status */}
          <section className="panel">
            <div className="panel-head"><span className="panel-title">API Status</span></div>
            <div className="panel-body text-sm">
              <p className="text-[9px] text-text-secondary/60">Connection to backend API</p>
              {stats?.database === 'ok' && (
                <div className="p-2 rounded-lg bg-success/5 border border-success/20">
                  <ShieldCheck size={11} className="text-success" /> Database connected
                </div>
              )}
              {stats?.database !== 'ok' && (
                <div className="p-2 rounded-lg bg-error/5 border border-error/20">
                  <AlertCircle size={11} className="text-error" /> Database issue - check connection
                </div>
              )}
              {stats?.forensic_modules === true && (
                <div className="p-2 rounded-lg bg-primary-cyan/5 border border-primary-cyan/20 mt-1">
                  <ScanLine size={11} className="text-primary-cyan" /> Forensic modules enabled
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}