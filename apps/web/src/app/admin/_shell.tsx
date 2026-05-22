'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<{ _id: string; username: string; role: string; avatarUrl?: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('sc_access_token');
    const rawUser = localStorage.getItem('sc_user');

    if (!token || !rawUser) {
      router.replace('/login');
      return;
    }

    try {
      const parsedUser = JSON.parse(rawUser);
      if (parsedUser.role !== 'admin') {
        router.replace('/dashboard');
        return;
      }
      setUser(parsedUser);
    } catch {
      router.replace('/login');
    } finally {
      setLoading(false);
    }
  }, [router]);

  function logout() {
    localStorage.removeItem('sc_access_token');
    localStorage.removeItem('sc_user');
    router.push('/');
  }

  if (loading || !user) {
    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--c-sky)' }}>
        <h1 className="pixel-title">Loading...</h1>
      </div>
    );
  }

  const NAV = [
    { href: '/admin', label: 'Overview' },
    { href: '/admin/servers', label: 'Servers' },
    { href: '/admin/modpacks', label: 'Modpacks' },
  ];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--c-sky)' }}>
      {/* Top Navbar */}
      <nav className="pixel-navbar" style={{ background: 'var(--c-white)', borderBottom: '4px solid var(--c-border)', marginBottom: 20, padding: '16px 32px' }}>
        <Link href="/" className="pixel-nav-logo">
          <span style={{ fontSize: 24 }}>🌍</span>
          <span className="pixel-title" style={{ fontSize: 16, textShadow: '2px 2px 0px rgba(0,0,0,0.2)', color: 'var(--c-text)' }}>SheryCraft</span>
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="pixel-user-chip" style={{ border: 'none', boxShadow: 'none', padding: 0 }}>
            {user.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.avatarUrl} alt={user.username} className="pixel-user-avatar" />
            ) : (
              <div className="pixel-user-avatar">{user.username[0]?.toUpperCase()}</div>
            )}
            <span className="pixel-user-name">{user.username}</span>
          </div>
          <button onClick={logout} className="pixel-btn pixel-btn-red" style={{ padding: '8px 16px', fontSize: 10 }}>
            Logout
          </button>
        </div>
      </nav>

      <main className="pixel-container">
        {/* Main Title */}
        <div style={{ textAlign: 'center', marginBottom: 24, marginTop: 40 }}>
          <h1 className="pixel-title" style={{ fontSize: 32, marginBottom: 12 }}>
            Minecraft<br />
            <span style={{ color: 'var(--c-yellow)' }}>Admin Dashboard</span>
          </h1>
        </div>

        {/* Tab Navigation */}
        <div className="pixel-tabs" style={{ justifyContent: 'center', marginBottom: 32 }}>
          {NAV.map(({ href, label }) => {
            const active = pathname === href;
            return (
              <Link key={href} href={href} className={`pixel-tab ${active ? 'active' : ''}`}>
                {label}
              </Link>
            );
          })}
        </div>

        {/* Page Content */}
        {children}
      </main>
    </div>
  );
}
