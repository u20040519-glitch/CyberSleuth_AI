// =============================================================================
// CYBERSLEUTH AI - Main Layout
// =============================================================================

import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { TopNav } from './TopNav'
import { RouteErrorBoundary } from '@/components/RouteErrorBoundary'

export function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const location = useLocation()
  const narrow = typeof window !== 'undefined' && window.innerWidth < 768

  return (
    <div className="h-screen overflow-hidden bg-background text-text-main">
      <Sidebar collapsed={!sidebarOpen} />
      <div
        className="flex h-screen flex-col overflow-hidden transition-[padding] duration-300"
        style={{ paddingLeft: narrow ? 0 : sidebarOpen ? 256 : 64 }}
      >
        <TopNav sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
        <main className="flex-1 overflow-y-auto bg-background p-4 md:p-6">
          {/* Keyed by path so a recovered route remounts cleanly. */}
          <RouteErrorBoundary key={location.pathname}>
            <Outlet />
          </RouteErrorBoundary>
        </main>
      </div>
    </div>
  )
}
