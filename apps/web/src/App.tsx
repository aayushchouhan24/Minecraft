import { BrowserRouter, Routes, Route } from 'react-router-dom';

// We will import these pages as we migrate them
import HomePage from './pages/public/HomePage';
import LoginPage from './pages/public/LoginPage';
import DashboardPage from './pages/user/DashboardPage';
import AuthCallbackPage from './pages/auth/AuthCallbackPage';

import AdminLayout from './pages/admin/AdminLayout';
import AdminServersPage from './pages/admin/AdminServersPage';
import AdminServerDetailPage from './pages/admin/AdminServerDetailPage';
export default function App() {
  return (
    <BrowserRouter future={{
      v7_startTransition: true,
      v7_relativeSplatPath: true,
    }}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />

        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminServersPage />} />
          <Route path="servers" element={<AdminServersPage />} />
          <Route path="servers/:id" element={<AdminServerDetailPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
