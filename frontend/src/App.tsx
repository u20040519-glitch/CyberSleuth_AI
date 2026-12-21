// =============================================================================
// CYBERSLEUTH AI - App Router
// =============================================================================

import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from '@/context/AuthContext'
import { Layout } from '@/components/layout/Layout'
import { ProtectedRoute, GuestRoute } from '@/components/RouteGuard'

// Public landing page (hero homepage)
import { LandingPage } from '@/pages/LandingPage'

// Auth pages (guest)
import { LoginPage } from '@/pages/LoginPage'
import { RegisterPage } from '@/pages/RegisterPage'

// Protected pages (layout) - role-based dashboards
import { DashboardRouter } from '@/pages/DashboardRouter'
import { InvestigationsPage } from '@/pages/InvestigationsPage'
import { CreateInvestigationPage } from '@/pages/CreateInvestigationPage'
import { InvestigationDetailPage } from '@/pages/InvestigationDetailPage'
import { EvidenceVaultPage } from '@/pages/EvidenceVaultPage'
import { UploadEvidencePage } from '@/pages/UploadEvidencePage'
import { DeepTracePage } from '@/pages/DeepTracePage'
import { SpyTracePage } from '@/pages/SpyTracePage'
import { VoiceProofPage } from '@/pages/VoiceProofPage'
import { CyberSleuthPage } from '@/pages/CyberSleuthPage'
import { CorrelationEnginePage } from '@/pages/CorrelationEnginePage'
import { ReportsPage } from '@/pages/ReportsPage'
import { CaseArchivePage } from '@/pages/CaseArchivePage'
import { AuditLogsPage } from '@/pages/AuditLogsPage'
import { SettingsPage } from '@/pages/SettingsPage'

export default function App() {
  // The basename follows the public base path of the build (the root on
  // Netlify, /<repo>/ on GitHub Pages), so the client-side routes keep
  // working on every host.
  const basename = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/'

  return (
    <AuthProvider>
      <BrowserRouter basename={basename}>
        <Routes>
          {/* Public landing page - signed-in visitors are redirected inside */}
          <Route path="/" element={<LandingPage />} />

          {/* Guest routes */}
          <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
          <Route path="/register" element={<GuestRoute><RegisterPage /></GuestRoute>} />

          {/* Protected routes (with layout) - role-based dashboard routing */}
          <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
            <Route path="supervisor" element={<DashboardRouter />} />
            <Route path="investigator" element={<DashboardRouter />} />
            <Route path="investigations" element={<InvestigationsPage />} />
            <Route path="investigations/create" element={<CreateInvestigationPage />} />
            <Route path="investigations/:id" element={<InvestigationDetailPage />} />
            <Route path="evidence" element={<EvidenceVaultPage />} />
            <Route path="evidence/upload" element={<UploadEvidencePage />} />
            <Route path="deeptrace" element={<DeepTracePage />} />
            <Route path="spytrace" element={<SpyTracePage />} />
            <Route path="voiceproof" element={<VoiceProofPage />} />
            <Route path="cybersleuth" element={<CyberSleuthPage />} />
            <Route path="correlation" element={<CorrelationEnginePage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="archive" element={<CaseArchivePage />} />
            <Route path="audit-logs" element={<AuditLogsPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          {/* Fallback - redirect to investigator dashboard default */}
          <Route path="*" element={<Navigate to="/investigator" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
