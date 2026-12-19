import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProtectedRoute, ROLE_HOME } from './components/ProtectedRoute';
import DashboardLayout from './layouts/DashboardLayout';
import Login from './pages/Login';

// Shared pages
import SecurityEventsPage from './pages/shared/SecurityEventsPage';
import IncidentsListPage from './pages/shared/IncidentsListPage';
import IncidentDetailPage from './pages/shared/IncidentDetailPage';
import MemoryExplorerPage from './pages/shared/MemoryExplorerPage';
import ThreatIntelPage from './pages/shared/ThreatIntelPage';
import AgentsStatusPage from './pages/shared/AgentsStatusPage';
import AuditTrailPage from './pages/shared/AuditTrailPage';
import ReportsPage from './pages/shared/ReportsPage';
import RecommendationsPage from './pages/shared/RecommendationsPage';

// Admin pages
import AdminDashboard from './pages/admin/AdminDashboard';
import UserManagementPage from './pages/admin/UserManagementPage';
import SettingsPage from './pages/admin/SettingsPage';

// Analyst pages
import AnalystDashboard from './pages/analyst/AnalystDashboard';
import EventTimelinePage from './pages/analyst/EventTimelinePage';

// Manager pages
import ManagerDashboard from './pages/manager/ManagerDashboard';
import ApprovalCentrePage from './pages/manager/ApprovalCentrePage';
import RiskAssessmentPage from './pages/manager/RiskAssessmentPage';
import TeamPerformancePage from './pages/manager/TeamPerformancePage';

// Auditor pages
import AuditorDashboard from './pages/auditor/AuditorDashboard';
import ApprovalHistoryPage from './pages/auditor/ApprovalHistoryPage';
import InvestigationReportsPage from './pages/auditor/InvestigationReportsPage';

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={ROLE_HOME[user.role] || '/login'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<RootRedirect />} />

          {/* ADMIN ROUTES */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<AdminDashboard />} />
            <Route path="users" element={<UserManagementPage />} />
            <Route path="events" element={<SecurityEventsPage />} />
            <Route path="incidents" element={<IncidentsListPage />} />
            <Route path="incidents/:id" element={<IncidentDetailPage />} />
            <Route path="agents" element={<AgentsStatusPage />} />
            <Route path="hindsight" element={<MemoryExplorerPage />} />
            <Route path="audit" element={<AuditTrailPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          {/* SOC ANALYST ROUTES */}
          <Route
            path="/analyst"
            element={
              <ProtectedRoute allowedRoles={['analyst']}>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<AnalystDashboard />} />
            <Route path="monitoring" element={<SecurityEventsPage liveMode />} />
            <Route path="events" element={<SecurityEventsPage />} />
            <Route path="incidents" element={<IncidentsListPage title="Incident Investigation Queue" />} />
            <Route path="incidents/:id" element={<IncidentDetailPage />} />
            <Route path="timeline" element={<EventTimelinePage />} />
            <Route path="threat-intel" element={<ThreatIntelPage />} />
            <Route path="memory" element={<MemoryExplorerPage />} />
            <Route path="recommendations" element={<RecommendationsPage />} />
            <Route path="reports" element={<ReportsPage />} />
          </Route>

          {/* SECURITY MANAGER ROUTES */}
          <Route
            path="/manager"
            element={
              <ProtectedRoute allowedRoles={['manager']}>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<ManagerDashboard />} />
            <Route path="incidents" element={<IncidentsListPage title="Incident Review" />} />
            <Route path="incidents/:id" element={<IncidentDetailPage />} />
            <Route path="approvals" element={<ApprovalCentrePage />} />
            <Route path="risk" element={<RiskAssessmentPage />} />
            <Route path="recommendations" element={<RecommendationsPage />} />
            <Route path="history" element={<IncidentsListPage title="Investigation History" />} />
            <Route path="performance" element={<TeamPerformancePage />} />
            <Route path="reports" element={<ReportsPage />} />
          </Route>

          {/* SECURITY AUDITOR ROUTES (STRICTLY READ-ONLY) */}
          <Route
            path="/auditor"
            element={
              <ProtectedRoute allowedRoles={['auditor']}>
                <DashboardLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<AuditorDashboard />} />
            <Route path="incidents" element={<IncidentsListPage title="Historical Incidents (Read-Only)" readOnly />} />
            <Route path="incidents/:id" element={<IncidentDetailPage readOnly />} />
            <Route path="audit" element={<AuditTrailPage />} />
            <Route path="approvals" element={<ApprovalHistoryPage />} />
            <Route path="investigations" element={<InvestigationReportsPage />} />
            <Route path="memory" element={<MemoryExplorerPage readOnly />} />
            <Route path="compliance" element={<ReportsPage mode="compliance" />} />
          </Route>

          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
