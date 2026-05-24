'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';

export default function HeroButtons() {
  const [mounted, setMounted] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const user = localStorage.getItem('sc_user');
      if (user) {
        setLoggedIn(true);
        const parsed = JSON.parse(user);
        if (parsed.role === 'admin') setIsAdmin(true);
      }
    } catch {}
  }, []);

  if (!mounted) return <div style={{ height: 56 }}></div>;

  return (
    <div style={{ display: 'flex', gap: 20, justifyContent: 'center' }}>
      {!loggedIn ? (
        <Link href="/login" className="pixel-btn pixel-btn-green" style={{ fontSize: 16, padding: '16px 32px' }}>
          Create Account
        </Link>
      ) : (
        <Link href={isAdmin ? "/admin" : "/dashboard"} className="pixel-btn pixel-btn-green" style={{ fontSize: 16, padding: '16px 32px' }}>
          Go to Dashboard
        </Link>
      )}
      <a href="#download" className="pixel-btn pixel-btn-blue" style={{ fontSize: 16, padding: '16px 32px' }}>
        Get Launcher
      </a>
    </div>
  );
}
