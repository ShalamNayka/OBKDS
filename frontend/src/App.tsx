// All routes in one place. Public website pages live under PublicLayout,
// the logged-in application lives under /app inside AppLayout.
import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { PublicLayout } from '@/layouts/PublicLayout';
import { AppLayout } from '@/layouts/AppLayout';

import HomePage from '@/pages/public/HomePage';
import FeaturesPage from '@/pages/public/FeaturesPage';
import HowItWorksPage from '@/pages/public/HowItWorksPage';
import SolutionsPage from '@/pages/public/SolutionsPage';
import IndustriesPage from '@/pages/public/IndustriesPage';
import SecurityPage from '@/pages/public/SecurityPage';
import AboutPage from '@/pages/public/AboutPage';
import DemoPage from '@/pages/public/DemoPage';
import LoginPage from '@/pages/auth/LoginPage';
import RegisterPage from '@/pages/auth/RegisterPage';

import DashboardPage from '@/pages/app/DashboardPage';
import DocumentsPage from '@/pages/app/DocumentsPage';
import DocumentDetailPage from '@/pages/app/DocumentDetailPage';
import IntegrationsPage from '@/pages/app/IntegrationsPage';
import KnowledgeExplorerPage from '@/pages/app/KnowledgeExplorerPage';
import AssistantPage from '@/pages/app/AssistantPage';
import OutdatedPage from '@/pages/app/OutdatedPage';
import ConflictsPage from '@/pages/app/ConflictsPage';
import DependenciesPage from '@/pages/app/DependenciesPage';
import RiskPage from '@/pages/app/RiskPage';
import ActionsPage from '@/pages/app/ActionsPage';
import NotificationsPage from '@/pages/app/NotificationsPage';
import AuditLogsPage from '@/pages/app/AuditLogsPage';
import UsersPage from '@/pages/app/UsersPage';
import DemoRequestsPage from '@/pages/app/DemoRequestsPage';
import SettingsPage from '@/pages/app/SettingsPage';
import NotFoundPage from '@/pages/NotFoundPage';

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<HomePage />} />
        <Route path="features" element={<FeaturesPage />} />
        <Route path="how-it-works" element={<HowItWorksPage />} />
        <Route path="solutions" element={<SolutionsPage />} />
        <Route path="industries" element={<IndustriesPage />} />
        <Route path="security" element={<SecurityPage />} />
        <Route path="about" element={<AboutPage />} />
        <Route path="demo" element={<DemoPage />} />
      </Route>
      <Route path="login" element={<LoginPage />} />
      <Route path="register" element={<RegisterPage />} />

      <Route
        path="app"
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="documents" element={<DocumentsPage />} />
        <Route path="documents/:id" element={<DocumentDetailPage />} />
        <Route path="integrations" element={<IntegrationsPage />} />
        <Route path="knowledge" element={<KnowledgeExplorerPage />} />
        <Route path="assistant" element={<AssistantPage />} />
        <Route path="outdated" element={<OutdatedPage />} />
        <Route path="conflicts" element={<ConflictsPage />} />
        <Route path="dependencies" element={<DependenciesPage />} />
        <Route path="risk" element={<RiskPage />} />
        <Route path="actions" element={<ActionsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route
          path="audit-logs"
          element={
            <ProtectedRoute minRole="manager">
              <AuditLogsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="users"
          element={
            <ProtectedRoute minRole="admin">
              <UsersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="demo-requests"
          element={
            <ProtectedRoute minRole="manager">
              <DemoRequestsPage />
            </ProtectedRoute>
          }
        />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
