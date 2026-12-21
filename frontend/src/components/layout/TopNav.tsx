// =============================================================================
// CYBERSLEUTH AI - Top Navigation Bar
// =============================================================================
// Reference-matched top bar: filter chips, global search (Ctrl/Cmd+K),
// notification centre and profile menu. Uses real records for alerts/search.
// =============================================================================

import { useEffect, useMemo, useState } from 'react'
import {
  Search,
  Bell,
  ChevronDown,
  RefreshCw,
  LayoutDashboard,
  FolderOpen,
  FileScan,
  Image,
  Mic,
  Smartphone,
  Code,
  Share2,
  FileBarChart,
  Settings,
  LogOut,
  X,
  BookOpen,
} from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { MobileSidebarToggle } from './Sidebar'
import { investigationsAPI, evidenceAPI } from '@/services/api'

const pageTitles: Record<string, string> = {
  '/dashboard': 'Incidents Management',
  '/investigations': 'Case Management',
  '/investigations/create': 'New Investigation',
  '/evidence': 'Evidence Items',
  '/evidence/upload': 'Upload Evidence',
  '/deeptrace': 'DeepTrace — Media Analysis',
  '/spytrace': 'SpyTrace — Media Analysis',
  '/voiceproof': 'VoiceProof — Media Analysis',
  '/cybersleuth': 'CyberSleuth — Media Analysis',
  '/correlation': 'Investigation Engine',
  '/reports': 'Forensic Reports',
  '/archive': 'Indian Case Archive',
  '/audit-logs': 'Audit Logs',
  '/settings': 'Settings',
  '/login': 'Sign In',
  '/register': 'Create Account',
}

function resolveTitle(pathname: string): string {
  if (pageTitles[pathname]) return pageTitles[pathname]
  if (pathname.startsWith('/investigations/')) return 'Investigation Details'
  return 'Synora AI'
}

const pages = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Cases', path: '/investigations', icon: FolderOpen },
  { label: 'Evidence Items', path: '/evidence', icon: FileScan },
  { label: 'DeepTrace', path: '/deeptrace', icon: Image },
  { label: 'VoiceProof', path: '/voiceproof', icon: Mic },
  { label: 'SpyTrace', path: '/spytrace', icon: Smartphone },
  { label: 'CyberSleuth', path: '/cybersleuth', icon: Code },
  { label: 'Correlation', path: '/correlation', icon: Share2 },
  { label: 'Reports', path: '/reports', icon: FileBarChart },
  { label: 'Case Archive', path: '/archive', icon: BookOpen },
  { label: 'Settings', path: '/settings', icon: Settings },
]

interface SearchResult {
  label: string
  sub: string
  path: string
  icon: React.ElementType
}

export function TopNav({ sidebarOpen, setSidebarOpen }: { sidebarOpen: boolean; setSidebarOpen: (v: boolean) => void }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, logout } = useAuth()
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [cases, setCases] = useState<any[]>([])
  const [files, setFiles] = useState<any[]>([])
  const [refreshing, setRefreshing] = useState(false)
  const [filters, setFilters] = useState({ team: 'Global SOC', region: 'All Regions', range: 'Last 24 hours', threat: 'All Threats' })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen(true)
      }
      if (e.key === 'Escape') {
        setPaletteOpen(false)
        setNotifOpen(false)
        setProfileOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    if (!paletteOpen) return
    investigationsAPI.list().then((res) => setCases(res.data || [])).catch(() => undefined)
    evidenceAPI.list().then((res) => setFiles(res.data || [])).catch(() => undefined)
  }, [paletteOpen])

  const results: SearchResult[] = useMemo(() => {
    const q = query.trim().toLowerCase()
    const pageResults: SearchResult[] = pages
      .filter((p) => !q || p.label.toLowerCase().includes(q))
      .map((p) => ({ label: p.label, sub: 'Page', path: p.path, icon: p.icon }))
    const caseResults: SearchResult[] = cases
      .filter((c) => q && `${c.case_id} ${c.title}`.toLowerCase().includes(q))
      .slice(0, 5)
      .map((c) => ({ label: c.title, sub: `Case · ${c.case_id}`, path: `/investigations/${c.id}`, icon: FolderOpen }))
    const evidenceResults: SearchResult[] = files
      .filter((f) => q && String(f.original_filename || '').toLowerCase().includes(q))
      .slice(0, 5)
      .map((f) => ({ label: f.original_filename, sub: 'Evidence', path: '/evidence', icon: FileScan }))
    return [...pageResults, ...caseResults, ...evidenceResults].slice(0, 12)
  }, [query, cases, files])

  const alerts = useMemo(() => {
    const list: Array<{ text: string; tone: 'error' | 'warning' | 'info'; time: string }> = []
    cases.forEach((c) => {
      if (c.priority === 'critical' || c.priority === 'high') {
        list.push({ text: `${c.case_id} — ${c.title} (${c.priority} priority)`, tone: 'error', time: c.updated_at })
      } else if (c.status === 'review') {
        list.push({ text: `${c.case_id} — awaiting review`, tone: 'warning', time: c.updated_at })
      }
    })
    files.forEach((f) => {
      if (f.status === 'error') list.push({ text: `${f.original_filename} — processing failed`, tone: 'error', time: f.uploaded_at })
      if (!f.sha256_hash) list.push({ text: `${f.original_filename} — missing SHA-256`, tone: 'warning', time: f.uploaded_at })
    })
    return list.slice(0, 8)
  }, [cases, files])

  const refresh = () => {
    setRefreshing(true)
    window.setTimeout(() => setRefreshing(false), 700)
  }

  const go = (path: string) => {
    navigate(path)
    setPaletteOpen(false)
    setNotifOpen(false)
    setProfileOpen(false)
  }

  const filterSelect = (key: keyof typeof filters, options: string[]) => (
    <label className="hidden xl:flex items-center gap-1.5 rounded-lg border border-border bg-secondary/60 px-2.5 py-1.5 text-[11px] text-text-secondary">
      <span className="uppercase tracking-wide text-text-secondary/60">{key}:</span>
      <select
        value={filters[key]}
        onChange={(e) => setFilters((prev) => ({ ...prev, [key]: e.target.value }))}
        className="max-w-[130px] bg-transparent text-text-main outline-none"
      >
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
      <ChevronDown size={12} className="opacity-60" />
    </label>
  )

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-background/90 px-3 backdrop-blur md:px-5">
      <div className="flex min-w-0 items-center gap-2">
        <MobileSidebarToggle onToggle={() => setSidebarOpen(!sidebarOpen)} />
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold tracking-tight text-text-main">{resolveTitle(location.pathname)}</h1>
          <p className="hidden text-[10px] uppercase tracking-[0.14em] text-text-secondary/60 md:block">Forensic operations console</p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {filterSelect('team', ['Global SOC', 'Forensics Unit', 'Mobile Unit'])}
        {filterSelect('region', ['All Regions', 'Asia Pacific', 'Europe', 'Americas'])}
        {filterSelect('range', ['Last 24 hours', 'Last 7 days', 'Last 30 days'])}
        {filterSelect('threat', ['All Threats', 'MITRE ATTACK'])}

        <button
          onClick={() => { setPaletteOpen(true); setQuery('') }}
          className="flex items-center gap-2 rounded-lg border border-border bg-secondary/60 px-2.5 py-1.5 text-xs text-text-secondary hover:border-primary-cyan/40 hover:text-text-main"
        >
          <Search size={14} />
          <span className="hidden md:inline">Search anything...</span>
          <kbd className="hidden rounded border border-border px-1 text-[9px] md:inline">⌘K</kbd>
        </button>

        <button
          onClick={refresh}
          title="Refresh"
          className="rounded-lg p-2 text-text-secondary hover:bg-secondary hover:text-text-main"
        >
          <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
        </button>

        {/* Notifications */}
        <div className="relative">
          <button
            onClick={() => { setNotifOpen(!notifOpen); setProfileOpen(false) }}
            className="relative rounded-lg p-2 text-text-secondary hover:bg-secondary hover:text-text-main"
            aria-label="Notifications"
          >
            <Bell size={16} />
            {alerts.length > 0 && (
              <span className="absolute right-1 top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-error px-0.5 text-[8px] font-bold text-white">
                {alerts.length}
              </span>
            )}
          </button>
          {notifOpen && (
            <div className="absolute right-0 top-11 w-80 overflow-hidden rounded-xl border border-border bg-card shadow-cyber">
              <div className="border-b border-border px-4 py-3 text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Notification centre
              </div>
              <div className="max-h-80 overflow-y-auto">
                {alerts.length === 0 ? (
                  <p className="px-4 py-6 text-center text-xs text-text-secondary">No active alerts.</p>
                ) : (
                  alerts.map((a, i) => (
                    <div key={i} className="flex gap-3 border-b border-border/50 px-4 py-3">
                      <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${a.tone === 'error' ? 'bg-error' : a.tone === 'warning' ? 'bg-warning' : 'bg-primary-cyan'}`} />
                      <div>
                        <p className="text-xs text-text-main">{a.text}</p>
                        <p className="mt-1 text-[10px] text-text-secondary/60">
                          {a.time ? new Date(a.time).toLocaleString() : 'Recent'}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile */}
        <div className="relative">
          <button
            onClick={() => { setProfileOpen(!profileOpen); setNotifOpen(false) }}
            className="flex items-center gap-2 rounded-lg px-1 py-1 hover:bg-secondary"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-primary-cyan/30 bg-secondary text-xs font-semibold text-primary-cyan">
              {user?.full_name?.charAt(0) || 'U'}
            </span>
            <ChevronDown size={13} className="hidden text-text-secondary md:block" />
          </button>
          {profileOpen && (
            <div className="absolute right-0 top-11 w-56 overflow-hidden rounded-xl border border-border bg-card shadow-cyber">
              <div className="border-b border-border px-4 py-3">
                <p className="truncate text-xs font-semibold text-text-main">{user?.full_name || 'Investigator'}</p>
                <p className="truncate text-[10px] text-text-secondary/70">{user?.email || '—'}</p>
              </div>
              <button onClick={() => go('/settings')} className="flex w-full items-center gap-2 px-4 py-2.5 text-xs text-text-secondary hover:bg-secondary hover:text-text-main">
                <Settings size={14} /> Profile & settings
              </button>
              <button
                onClick={async () => { await logout(); navigate('/login') }}
                className="flex w-full items-center gap-2 px-4 py-2.5 text-xs text-error hover:bg-error/10"
              >
                <LogOut size={14} /> Log out
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Command palette */}
      {paletteOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-[12vh]" onMouseDown={() => setPaletteOpen(false)}>
          <div className="w-full max-w-xl overflow-hidden rounded-xl border border-border bg-card shadow-cyber-cyan" onMouseDown={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 border-b border-border px-4">
              <Search size={18} className="text-primary-cyan" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search pages, cases and evidence..."
                className="w-full bg-transparent py-4 text-sm text-text-main placeholder-text-secondary/60 outline-none"
              />
              <button onClick={() => setPaletteOpen(false)} className="text-text-secondary hover:text-text-main" aria-label="Close">
                <X size={16} />
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2">
              {results.length === 0 ? (
                <p className="px-3 py-6 text-center text-xs text-text-secondary">No matches.</p>
              ) : (
                results.map((r, i) => {
                  const Icon = r.icon
                  return (
                    <button
                      key={`${r.path}-${i}`}
                      onClick={() => go(r.path)}
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-secondary"
                    >
                      <Icon size={15} className="text-primary-cyan" />
                      <span className="min-w-0 flex-1 truncate text-sm text-text-main">{r.label}</span>
                      <span className="text-[10px] text-text-secondary/60">{r.sub}</span>
                    </button>
                  )
                })
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  )
}
