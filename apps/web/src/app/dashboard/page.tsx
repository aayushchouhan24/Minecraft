'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Navbar from '../_components/Navbar';

interface StoredUser {
  _id: string; username: string; email: string;
  role: string; avatarUrl?: string;
}

interface ServerInstance {
  _id: string; status: string;
  manifest: { name: string; description?: string; tier: string; domain: string | null; ip?: string; };
}

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<StoredUser | null>(null);
  const [servers, setServers] = useState<ServerInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem('sc_user');
    if (!raw) { router.replace('/login'); return; }
    setUser(JSON.parse(raw) as StoredUser);

    fetch(`${API}/api/servers`)
      .then(r => r.json() as Promise<{ data: ServerInstance[] }>)
      .then(s => setServers(s.data ?? []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [router]);

  function copyIP(host: string) {
    if (!host) return;
    void navigator.clipboard.writeText(host);
    setCopied(host);
    setTimeout(() => setCopied(null), 2000);
  }

  if (!user) return null;

  return (
    <>
      <Navbar />

      <div className="pixel-container">
        {/* User Profile Header */}
        <div className="pixel-panel" style={{ marginBottom: 32, display: 'flex', alignItems: 'center', gap: 24 }}>
          {user.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.avatarUrl} alt={user.username} style={{ width: 80, height: 80, border: '4px solid var(--c-border)', background: 'var(--c-sky)' }} />
          ) : (
            <div style={{ width: 80, height: 80, border: '4px solid var(--c-border)', background: 'var(--c-sky)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-pixel)', fontSize: 32 }}>
              {user.username[0]?.toUpperCase()}
            </div>
          )}
          <div>
            <h1 className="pixel-title" style={{ fontSize: 24, marginBottom: 8, color: 'var(--c-text)', textShadow: 'none' }}>
              Welcome, {user.username}!
            </h1>
            <div style={{ fontWeight: 600, color: 'var(--c-text-muted)' }}>
              {user.email} <span className={`pixel-badge ${user.role === 'admin' ? 'red' : 'green'}`} style={{ marginLeft: 8 }}>{user.role}</span>
            </div>
          </div>
        </div>

        <h2 className="pixel-subtitle" style={{ marginBottom: 16 }}>Available Game Servers</h2>

        {loading ? (
          <div className="pixel-panel" style={{ textAlign: 'center', padding: '40px' }}>Loading worlds...</div>
        ) : servers.length === 0 ? (
          <div className="pixel-panel" style={{ textAlign: 'center', padding: '40px' }}>
            <div style={{ fontSize: 40, marginBottom: 16 }}>🌍</div>
            <div className="pixel-subtitle">No servers available</div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 24 }}>
            {servers.map(s => (
              <div key={s._id} className="pixel-panel" style={{ display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
                  <div>
                    <h3 className="pixel-subtitle" style={{ fontSize: 16, marginBottom: 8 }}>{s.manifest.name}</h3>
                    <div style={{ fontSize: 12, color: 'var(--c-text-muted)', fontWeight: 600, textTransform: 'capitalize' }}>
                      {s.manifest.tier} Tier
                    </div>
                  </div>
                  {s.status === 'running' ? (
                    <span className="pixel-badge green">Online</span>
                  ) : (
                    <span className="pixel-badge red">Offline</span>
                  )}
                </div>

                <div style={{ background: '#f1f5f9', border: '2px solid var(--c-border)', padding: '12px', fontFamily: 'var(--font-mono)', fontSize: 12, marginBottom: 16, textAlign: 'center' }}>
                  {s.manifest.domain || s.manifest.ip || 'Waiting for IP...'}
                </div>

                <button
                  onClick={() => copyIP(s.manifest.domain || s.manifest.ip || '')}
                  className="pixel-btn pixel-btn-green"
                  style={{ width: '100%', opacity: s.status === 'running' ? 1 : 0.5 }}
                  disabled={s.status !== 'running'}
                >
                  {copied === (s.manifest.domain || s.manifest.ip) ? 'Copied!' : 'Copy IP'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
