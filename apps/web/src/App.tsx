import { BrowserRouter, Routes, Route } from 'react-router-dom';

// We will import these pages as we migrate them
import HomePage from './pages/public/HomePage';
import LoginPage from './pages/public/LoginPage';
import DashboardPage from './pages/user/DashboardPage';
import AuthCallbackPage from './pages/auth/AuthCallbackPage';

import AdminLayout from './pages/admin/AdminLayout';
import AdminServersPage from './pages/admin/AdminServersPage';
import AdminServerDetailPage from './pages/admin/AdminServerDetailPage';
import AdminClientPacksPage from './pages/admin/AdminClientPacksPage';
import AdminClientPackDetailPage from './pages/admin/AdminClientPackDetailPage';

import BaseLayout from './components/common/BaseLayout';

export default function App() {
  return (
    <BrowserRouter future={{
      v7_startTransition: true,
      v7_relativeSplatPath: true,
    }}>
      <Routes>
        <Route element={<BaseLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />

          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminServersPage />} />
            <Route path="servers" element={<AdminServersPage />} />
            <Route path="servers/:id" element={<AdminServerDetailPage />} />
            <Route path="client-packs" element={<AdminClientPacksPage />} />
            <Route path="client-packs/:id" element={<AdminClientPackDetailPage />} />
          </Route>
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
