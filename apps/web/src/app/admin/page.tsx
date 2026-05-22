'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function AdminOverview() {
  const router = useRouter();

  useEffect(() => {
    // Basic verification in case shell hasn't mounted yet
    const rawUser = localStorage.getItem('sc_user');
    if (!rawUser) { router.replace('/login'); return; }
    try {
      if (JSON.parse(rawUser).role !== 'admin') router.replace('/dashboard');
    } catch { router.replace('/login'); }
  }, [router]);

  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 24, marginBottom: 40 }}>
        {/* Stat Card 1 */}
        <div className="pixel-panel" style={{ background: '#bfdbfe', borderColor: '#1e3a8a', display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ fontSize: 32 }}>👥</div>
          <div>
            <div style={{ fontSize: 32, fontWeight: 900, fontFamily: 'var(--font-pixel)', color: '#1e3a8a' }}>24</div>
            <div style={{ fontSize: 10, fontWeight: 700, fontFamily: 'var(--font-pixel)', color: '#1e3a8a', textTransform: 'uppercase' }}>Total Users</div>
          </div>
        </div>

        {/* Stat Card 2 */}
        <div className="pixel-panel" style={{ background: '#e9d5ff', borderColor: '#581c87', display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ fontSize: 32 }}>🌍</div>
          <div>
            <div style={{ fontSize: 32, fontWeight: 900, fontFamily: 'var(--font-pixel)', color: '#581c87' }}>8</div>
            <div style={{ fontSize: 10, fontWeight: 700, fontFamily: 'var(--font-pixel)', color: '#581c87', textTransform: 'uppercase' }}>Total Servers</div>
          </div>
        </div>

        {/* Stat Card 3 */}
        <div className="pixel-panel" style={{ background: '#fecaca', borderColor: '#7f1d1d', display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ fontSize: 32 }}>⚡</div>
          <div>
            <div style={{ fontSize: 32, fontWeight: 900, fontFamily: 'var(--font-pixel)', color: '#7f1d1d' }}>49%</div>
            <div style={{ fontSize: 10, fontWeight: 700, fontFamily: 'var(--font-pixel)', color: '#7f1d1d', textTransform: 'uppercase' }}>Avg Load</div>
          </div>
        </div>

        {/* Stat Card 4 */}
        <div className="pixel-panel" style={{ background: '#fef08a', borderColor: '#854d0e', display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={{ fontSize: 32 }}>🔥</div>
          <div>
            <div style={{ fontSize: 24, fontWeight: 900, fontFamily: 'var(--font-pixel)', color: '#854d0e' }}>Active</div>
            <div style={{ fontSize: 10, fontWeight: 700, fontFamily: 'var(--font-pixel)', color: '#854d0e', textTransform: 'uppercase' }}>Engagement</div>
          </div>
        </div>
      </div>

      <div className="pixel-panel">
        <div className="pixel-panel-header">
          <div style={{ fontSize: 20 }}>🧰</div>
          <h2 className="pixel-subtitle" style={{ fontSize: 16, margin: 0 }}>Recent Servers</h2>
        </div>
        <p style={{ color: 'var(--c-text-muted)', fontWeight: 600 }}>Navigate to the "Servers" tab to manage the network orchestration.</p>
      </div>
    </>
  );
}
