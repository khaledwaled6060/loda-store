import { useEffect } from 'react';
import { BrowserRouter, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AdminAppEditorPage } from './admin/AdminAppEditorPage';
import { AdminAnalyticsPage } from './admin/AdminAnalyticsPage';
import { AdminAppsPage } from './admin/AdminAppsPage';
import { AdminAuditPage } from './admin/AdminAuditPage';
import { AdminBackupsPage } from './admin/AdminBackupsPage';
import { AdminCategoriesPage } from './admin/AdminCategoriesPage';
import { AdminLayout } from './admin/AdminLayout';
import { AdminLoginPage } from './admin/AdminLoginPage';
import { AdminOverviewPage } from './admin/AdminOverviewPage';
import { AdminSettingsPage } from './admin/AdminSettingsPage';
import { AdminSystemPage } from './admin/AdminSystemPage';
import { AdminUsersPage } from './admin/AdminUsersPage';
import { StoreLayout } from './components/StoreLayout';
import { AppDetailPage } from './pages/AppDetailPage';
import { AppsPage } from './pages/AppsPage';
import { DownloadsPage } from './pages/DownloadsPage';
import { FeedsPage } from './pages/FeedsPage';
import { HomePage } from './pages/HomePage';
import { LegalPage } from './pages/LegalPage';
import { MyAppsPage } from './pages/MyAppsPage';
import { NotFoundPage } from './pages/NotFoundPage';

function ScrollManager() {
  const location = useLocation();
  const { pathname, search, hash } = location;

  useEffect(() => {
    if (hash) {
      const id = decodeURIComponent(hash.slice(1));
      const timer = window.setTimeout(() => {
        const target = document.getElementById(id);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
      return () => window.clearTimeout(timer);
    }
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname, search, hash]);

  return null;
}

function StoreShell() {
  return (
    <StoreLayout>
      <Outlet />
    </StoreLayout>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ScrollManager />
      <Routes>
        <Route element={<StoreShell />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/apps" element={<AppsPage />} />
          <Route path="/apps/:slug" element={<AppDetailPage />} />
          <Route path="/downloads" element={<DownloadsPage />} />
          <Route path="/my-apps" element={<MyAppsPage />} />
          <Route path="/feeds" element={<FeedsPage />} />
          <Route path="/legal" element={<LegalPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        <Route path="/admin/login" element={<AdminLoginPage />} />

        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminOverviewPage />} />
          <Route path="apps" element={<AdminAppsPage />} />
          <Route path="apps/new" element={<AdminAppEditorPage />} />
          <Route path="apps/:id" element={<AdminAppEditorPage />} />
          <Route path="categories" element={<AdminCategoriesPage />} />
          <Route path="analytics" element={<AdminAnalyticsPage />} />
          <Route path="backups" element={<AdminBackupsPage />} />
          <Route path="audit" element={<AdminAuditPage />} />
          <Route path="settings" element={<AdminSettingsPage />} />
          <Route path="system" element={<AdminSystemPage />} />
          <Route path="users" element={<AdminUsersPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
