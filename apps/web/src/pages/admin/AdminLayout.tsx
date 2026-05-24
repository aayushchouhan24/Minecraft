import { Outlet } from 'react-router-dom';
import AdminShell from './_shell';

export default function AdminLayout() {
  return (
    <AdminShell>
      <Outlet />
    </AdminShell>
  );
}
