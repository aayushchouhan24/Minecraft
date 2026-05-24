import { Outlet } from 'react-router-dom';
import '../../styles/admin.css';
import AdminShell from '../../components/common/AdminShell';

export default function AdminLayout() {
  return (
    <AdminShell>
      <Outlet />
    </AdminShell>
  );
}
