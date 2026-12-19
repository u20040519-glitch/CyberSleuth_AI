import { useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { SupervisorDashboardPage } from './SupervisorDashboardPage'
import { InvestigatorDashboardPage } from './InvestigatorDashboardPage'

/**
 * DashboardRouter - Role-based dashboard routing
 *
 * Sends the signed-in user to the dashboard that matches their role:
 *   - 'supervisor'   -> SupervisorDashboardPage (oversight, system health)
 *   - 'investigator' -> InvestigatorDashboardPage (cases, forensic tools)
 * Unauthenticated users are sent to /login.
 */
export function DashboardRouter() {
  const { user, isLoading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    if (isLoading) return

    if (!user) {
      // Not signed in - go to the login page.
      navigate('/login', { replace: true })
      return
    }

    // Route by role, but do not loop when already on the right path.
    const rolePath = user.role === 'supervisor' ? '/supervisor' : '/investigator'
    if (location.pathname !== rolePath) {
      navigate(rolePath, { replace: true })
    }
  }, [user, isLoading, navigate, location.pathname])

  if (isLoading || !user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-sm text-text-secondary">
          {isLoading ? 'Loading…' : 'Redirecting to sign in…'}
        </div>
      </div>
    )
  }

  return user.role === 'supervisor' ? <SupervisorDashboardPage /> : <InvestigatorDashboardPage />
}
