'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface StoredUser {
  _id: string; username: string; role: string; avatarUrl?: string;
}

export default function Navbar() {
  const [user, setUser] = useState<StoredUser | null>(null);
  const [mounted, setMounted] = useState(false);
  const router = useRouter();

  useEffect(() => {
    setMounted(true);
    try {
      const raw = localStorage.getItem('sc_user');
      if (raw) setUser(JSON.parse(raw) as StoredUser);
    } catch { /* ignore */ }
  }, []);

  function logout() {
    localStorage.removeItem('sc_access_token');
    localStorage.removeItem('sc_user');
    setUser(null);
    router.push('/');
    router.refresh();
  }

  const isAdmin = user?.role === 'admin';

  return (
    <nav className="pixel-navbar">
      {/* Logo */}
      <Link href="/" className="pixel-nav-logo">
        <span style={{ fontSize: 24 }}>🌍</span>
        <span className="pixel-title" style={{ fontSize: 16, textShadow: '2px 2px 0px rgba(0,0,0,0.2)' }}>SheryCraft</span>
      </Link>

      {/* Center links */}
      <div className="pixel-nav-links">
        <Link href="/"          className="pixel-nav-link">Home</Link>
        <Link href="/#servers"  className="pixel-nav-link">Servers</Link>
        <Link href="/#download" className="pixel-nav-link">Download</Link>
        {mounted && isAdmin && (
          <Link href="/admin" className="pixel-nav-link" style={{ color: 'var(--c-blue-dark)', fontWeight: 'bold' }}>
            Admin Panel
          </Link>
        )}
      </div>

      {/* Right actions */}
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        {mounted && user ? (
          <>
            <Link href="/dashboard" className="pixel-user-chip">
              {user.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={user.avatarUrl}
                  alt={user.username}
                  className="pixel-user-avatar"
                />
              ) : (
                <div className="pixel-user-avatar">
                  {user.username[0]?.toUpperCase()}
                </div>
              )}
              <span className="pixel-user-name">{user.username}</span>
            </Link>
            <button onClick={logout} className="pixel-btn pixel-btn-red" title="Logout" style={{ padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
              <img src="https://minecraft.wiki/images/Pale_Oak_Wall_Hanging_Sign_%28S%29_JE3.png?a7550" alt="Sign" width={18} style={{ imageRendering: 'pixelated' }} />
              Logout
            </button>
          </>
        ) : mounted ? (
          <>
            <Link href="/login" className="pixel-btn pixel-btn-white" style={{ padding: '8px 16px', fontSize: 10 }}>Sign In</Link>
            <Link href="/login" className="pixel-btn pixel-btn-green" style={{ padding: '8px 16px', fontSize: 10 }}>Play Now</Link>
          </>
        ) : null}
      </div>
    </nav>
  );
}
