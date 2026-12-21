// =============================================================================
// CYBERSLEUTH AI - Sidebar Navigation
// =============================================================================
// Reference-matched navigation: full sidebar on desktop, icon strip when
// collapsed, slide-in drawer on small screens. All existing routes are kept.
// =============================================================================

import { useState } from 'react'
import {
  LayoutDashboard,
  FolderOpen,
  ClipboardList,
  FileScan,
  Upload,
  Image,
  Mic,
  Smartphone,
  Code,
  Share2,
  FileBarChart,
  ScrollText,
  LogOut,
  ChevronDown,
  ChevronLeft,
  Menu,
  Moon,
  Sun,
  Network,
  BookOpen,
} from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { cn } from '@/utils/cn'

interface NavItem {
  name: string
  href: string
  icon: React.ElementType
}

interface NavGroup {
  label: string
  icon: React.ElementType
  items: NavItem[]
}

const groups: NavGroup[] = [
  {
    label: 'Case Management',
    icon: FolderOpen,
    items: [
      { name: 'Cases', href: '/investigations', icon: ClipboardList },
      { name: 'New Investigation', href: '/investigations/create', icon: ClipboardList },
    ],
  },
  {
    label: 'Evidence Management',
    icon: FileScan,
    items: [
      { name: 'Evidence Items', href: '/evidence', icon: FileScan },
      { name: 'Upload Evidence', href: '/evidence/upload', icon: Upload },
    ],
  },
  {
    label: 'Media Analysis',
    icon: Image,
    items: [
      { name: 'DeepTrace', href: '/deeptrace', icon: Image },
      { name: 'VoiceProof', href: '/voiceproof', icon: Mic },
      { name: 'SpyTrace', href: '/spytrace', icon: Smartphone },
      { name: 'CyberSleuth', href: '/cybersleuth', icon: Code },
    ],
  },
  {
    label: 'Investigation Engine',
    icon: Network,
    items: [
      { name: 'Correlation', href: '/correlation', icon: Share2 },
      { name: 'Reports', href: '/reports', icon: FileBarChart },
      { name: 'Case Archive', href: '/archive', icon: BookOpen },
      { name: 'Audit Logs', href: '/audit-logs', icon: ScrollText },
    ],
  },
]

export function Sidebar({ collapsed }: { collapsed: boolean }) {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(groups.map((g) => [g.label, true])),
  )
  const [isLight, setIsLight] = useState(
    () => typeof document !== 'undefined' && document.documentElement.classList.contains('light'),
  )

  const isNarrow = typeof window !== 'undefined' && window.innerWidth < 768
  const hidden = collapsed || (isNarrow && !sidebarOpen)
  const compact = collapsed && !isNarrow

  const toggleGroup = (label: string) =>
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }))

  const toggleTheme = () => {
    const next = !isLight
    document.documentElement.classList.toggle('light', next)
    document.documentElement.classList.toggle('dark', !next)
    setIsLight(next)
    try {
      localStorage.setItem('synora-theme', next ? 'light' : 'dark')
    } catch {
      /* private mode - theme still applies for this session */
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  const isActive = (href: string) =>
    location.pathname === href || (href === '/investigations' && location.pathname.startsWith('/investigations/'))

  const renderLink = (item: NavItem) => {
    const Icon = item.icon
    const active = isActive(item.href)
    return (
      <Link
        key={item.name}
        to={item.href}
        title={compact ? item.name : undefined}
        className={cn('nav-item text-[14px]', active ? 'nav-item-active' : 'nav-item-inactive')}
      >
        <Icon size={17} className="shrink-0" />
        {!compact && <span className="truncate">{item.name}</span>}
        {active && !compact && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#FF3D55] shadow-[0_0_8px_rgba(255,61,85,0.8)]" />}
      </Link>
    )
  }

  return (
    <>
      <aside
        className={cn(
          'fixed left-0 top-0 z-40 h-full transform border-r border-border sidebar-shell transition-all duration-300',
          hidden ? '-translate-x-full' : 'translate-x-0',
          compact ? 'w-16' : 'w-64',
        )}
      >
        {/* Brand */}
        <div className={cn('flex h-14 items-center border-b border-border/70', compact ? 'justify-center px-2' : 'justify-between px-4')}>
          <Link to="/investigator" className="flex items-center gap-2.5 min-w-0">
            <img
              src="/synora-logo.png"
              alt="Synora AI logo"
              className="h-9 w-9 shrink-0 rounded-lg object-cover shadow-[0_0_16px_rgba(255,45,85,0.55)]"
            />
            {!compact && (
              <span className="truncate text-[16px] font-bold tracking-tight text-text-main">
                Synora<span className="text-[#FF5A6E]"> AI</span>
              </span>
            )}
          </Link>
          {isNarrow && (
            <button
              onClick={() => setSidebarOpen(false)}
              className="text-text-secondary hover:text-text-main"
              aria-label="Close sidebar"
            >
              <ChevronLeft size={18} />
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav className="h-[calc(100%-14rem)] space-y-1 overflow-y-auto px-2.5 py-4">
          {renderLink({ name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard })}

          {groups.map((group) => {
            const GroupIcon = group.icon
            const expanded = compact || openGroups[group.label]
            return (
              <div key={group.label} className="pt-2">
                <button
                  onClick={() => !compact && toggleGroup(group.label)}
                  title={compact ? group.label : undefined}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FF7A8C]/80 transition-colors hover:text-[#FF9AA8]',
                    compact && 'justify-center',
                  )}
                >
                  <GroupIcon size={15} className="shrink-0" />
                  {!compact && (
                    <>
                      <span className="truncate">{group.label}</span>
                      <ChevronDown
                        size={13}
                        className={cn('ml-auto transition-transform', expanded ? '' : '-rotate-90')}
                      />
                    </>
                  )}
                </button>
                {expanded && <div className="mt-1 space-y-0.5 pl-1">{group.items.map(renderLink)}</div>}
              </div>
            )
          })}
        </nav>

        {/* Footer: theme + user */}
        <div className="absolute bottom-0 w-full border-t border-border/70 p-3">
          <div className={cn('flex items-center gap-2', compact ? 'flex-col' : 'justify-between')}>
            <button
              onClick={toggleTheme}
              title={isLight ? 'Switch to dark theme' : 'Switch to light theme'}
              className="flex items-center gap-2 rounded-lg px-2 py-2 text-text-secondary hover:bg-secondary hover:text-text-main"
            >
              {isLight ? <Sun size={16} /> : <Moon size={16} />}
              {!compact && <span className="text-[13px]">Theme</span>}
            </button>
            <button
              onClick={handleLogout}
              title="Log out"
              className="flex items-center gap-2 rounded-lg px-2 py-2 text-error/80 hover:bg-error/10 hover:text-error"
            >
              <LogOut size={16} />
              {!compact && <span className="text-[13px]">Log out</span>}
            </button>
          </div>
          {!compact && (
            <div className="mt-2 flex items-center gap-2 border-t border-border/60 pt-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#FF3D55]/40 bg-secondary text-xs font-semibold text-[#FF6B7E]">
                {user?.full_name?.charAt(0) || 'U'}
              </div>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold text-text-main">{user?.full_name || 'Investigator'}</p>
                <p className="truncate text-[11px] text-text-secondary/70">{user?.email || '—'}</p>
              </div>
              <Link to="/settings" className="ml-auto text-xs text-[#FF6B7E] hover:underline" title="Profile">
                Profile
              </Link>
            </div>
          )}
        </div>
      </aside>

      {isNarrow && sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}
    </>
  )
}

export function MobileSidebarToggle({ onToggle }: { onToggle: () => void }) {
  return (
    <button
      onClick={onToggle}
      className="rounded-lg p-2 text-text-secondary hover:bg-secondary hover:text-text-main lg:hidden"
      aria-label="Toggle sidebar"
    >
      <Menu size={20} />
    </button>
  )
}
