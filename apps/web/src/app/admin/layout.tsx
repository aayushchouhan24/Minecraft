import type { Metadata } from 'next';
import AdminShell from './_shell';

export const metadata: Metadata = {
  title: 'Admin — SheryCraft',
  description: 'SheryCraft platform administration',
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
