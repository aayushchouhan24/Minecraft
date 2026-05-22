'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '../../lib/api';
import type { ServerInstance, TelemetryMetrics } from '@sherycraft/shared-types';

export default function ServerMetricsPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  
  const [server, setServer] = useState<ServerInstance | null>(null);
  const [metricsHistory, setMetricsHistory] = useState<TelemetryMetrics[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  
  const [securityUpdating, setSecurityUpdating] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailListType, setEmailListType] = useState<'whitelist'|'banlist'>('whitelist');

  async function updateSecurity(patch: any) {
    if (!server) return;
    setSecurityUpdating(true);
    try {
      const res = await api.put(`/api/servers/${server.manifest.id}/security`, {
        enabled: server.manifest.security?.enabled || false,
        whitelistEnabled: server.manifest.security?.whitelistEnabled || false,
        whitelistedEmails: server.manifest.security?.whitelistedEmails || [],
        bannedEmails: server.manifest.security?.bannedEmails || [],
        ...patch
      });
      setServer(res.data.data);
    } catch (err: any) {
      alert(err.message || 'Failed to update security settings');
    } finally {
      setSecurityUpdating(false);
    }
  }

  function handleAddEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!newEmail || !server) return;
    if (emailListType === 'whitelist') {
      const list = [...(server.manifest.security?.whitelistedEmails || [])];
      if (!list.includes(newEmail)) updateSecurity({ whitelistedEmails: [...list, newEmail] });
    } else {
      const list = [...(server.manifest.security?.bannedEmails || [])];
      if (!list.includes(newEmail)) updateSecurity({ bannedEmails: [...list, newEmail] });
    }
    setNewEmail('');
  }

  function handleRemoveEmail(email: string, type: 'whitelist'|'banlist') {
    if (!server) return;
    if (type === 'whitelist') {
      const list = (server.manifest.security?.whitelistedEmails || []).filter(e => e !== email);
      updateSecurity({ whitelistedEmails: list });
    } else {
      const list = (server.manifest.security?.bannedEmails || []).filter(e => e !== email);
      updateSecurity({ bannedEmails: list });
    }
  }

  useEffect(() => {
    async function loadData() {
      if (!params?.id) return;
      try {
        const [srvRes, metRes] = await Promise.all([
          api.get<ServerInstance>(`/api/servers/${params.id}`),
          api.get<TelemetryMetrics[]>(`/api/telemetry/${params.id}/history?count=10`)
        ]);
        setServer(srvRes.data);
        setMetricsHistory(metRes.data || []);
      } catch (err: any) {
        setError(err.message || 'Failed to load metrics');
      } finally {
        setLoading(false);
      }
    }
    
    void loadData();
    const interval = setInterval(() => void loadData(), 5000); // poll every 5s
    return () => clearInterval(interval);
  }, [params.id]);

  if (loading && !server) {
    return (
      <div style={{ textAlign: 'center', padding: 100 }}>
        <h2 className="pixel-title" style={{ color: 'var(--c-text-muted)' }}>LOADING...</h2>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ textAlign: 'center', padding: 100 }}>
        <div style={{ fontSize: 40, marginBottom: 16 }}>💥</div>
        <h2 className="pixel-subtitle" style={{ color: 'var(--c-red)' }}>Error loading server</h2>
        <p style={{ color: 'var(--c-text-muted)' }}>{error}</p>
        <Link href="/admin/servers" className="pixel-btn pixel-btn-white" style={{ display: 'inline-block', marginTop: 24 }}>
          ← Back to Servers
        </Link>
      </div>
    );
  }

  if (!server) return null;

  const currentMetrics = metricsHistory[0] || {
    tps: 0, ramUsedGb: 0, ramTotalGb: parseInt(server.manifest.ram) || 0, cpuPercent: 0, playerCount: 0
  };

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <div>
          <h2 className="pixel-title" style={{ fontSize: 24, marginBottom: 8, textShadow: '2px 2px 0px rgba(0,0,0,0.2)' }}>
            {server.manifest.name}
          </h2>
          <div style={{ color: 'var(--c-text-muted)', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>
            {server.manifest.id} · {server.manifest.domain}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          <Link href="/admin/servers" className="pixel-btn pixel-btn-white">
            ← Back
          </Link>
          <button className="pixel-btn pixel-btn-blue">
            💻 Console
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16, marginBottom: 24 }}>
        {[
          { label: 'Status', value: server.status, icon: server.status === 'running' ? '🟢' : '⚪', cls: server.status === 'running' ? 'var(--c-green)' : 'var(--c-text)' },
          { label: 'TPS', value: currentMetrics.tps.toFixed(1), icon: '⚡', cls: currentMetrics.tps >= 18 ? 'var(--c-green)' : 'var(--c-yellow)' },
          { label: 'CPU Load', value: `${currentMetrics.cpuPercent.toFixed(1)}%`, icon: '🔥', cls: currentMetrics.cpuPercent > 80 ? 'var(--c-red)' : 'var(--c-text)' },
          { label: 'Players', value: currentMetrics.playerCount, icon: '👥', cls: 'var(--c-blue)' },
        ].map(({ label, value, icon, cls }) => (
          <div key={label} className="pixel-panel" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ fontSize: 24 }}>{icon}</div>
            <div>
              <div style={{ fontSize: 20, fontWeight: 900, fontFamily: 'var(--font-pixel)', color: cls, textTransform: 'uppercase' }}>{value}</div>
              <div style={{ fontSize: 10, fontWeight: 700, fontFamily: 'var(--font-pixel)', textTransform: 'uppercase', color: 'var(--c-text-muted)' }}>{label}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="pixel-panel">
        <h3 className="pixel-subtitle" style={{ fontSize: 16, marginBottom: 16 }}>RAM Usage</h3>
        
        {/* Simple Progress Bar */}
        <div style={{ width: '100%', height: 32, background: 'var(--c-border)', position: 'relative', border: '4px solid var(--c-border)' }}>
          <div style={{ 
            position: 'absolute', top: 0, left: 0, height: '100%', 
            background: 'var(--c-green)', 
            width: `${Math.min(100, (currentMetrics.ramUsedGb / (currentMetrics.ramTotalGb || 1)) * 100)}%`,
            transition: 'width 0.5s ease-in-out'
          }}></div>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--c-white)', fontFamily: 'var(--font-pixel)', fontSize: 10, textShadow: '1px 1px 0px rgba(0,0,0,0.5)' }}>
            {currentMetrics.ramUsedGb.toFixed(1)}GB / {currentMetrics.ramTotalGb || server.manifest.ram}
          </div>
        </div>
      </div>

      {server.manifest.runtime !== 'vanilla' && (
        <div className="pixel-panel" style={{ marginTop: 24, opacity: securityUpdating ? 0.5 : 1 }}>
          <h3 className="pixel-subtitle" style={{ fontSize: 16, marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
            <span>🛡️ Security & Access Control</span>
          </h3>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
            <div>
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}>
                  <div style={{ width: 40, height: 24, background: server.manifest.security?.enabled ? 'var(--c-green)' : 'var(--c-border)', position: 'relative', border: '2px solid var(--c-border)', transition: '0.2s' }}>
                    <div style={{ position: 'absolute', top: 2, left: server.manifest.security?.enabled ? 18 : 2, width: 16, height: 16, background: 'var(--c-white)' }}></div>
                  </div>
                  <div>
                    <div style={{ fontWeight: 600 }}>Security Mode</div>
                    <div style={{ fontSize: 11, color: 'var(--c-text-muted)' }}>Require Pixxo Login</div>
                  </div>
                  <input type="checkbox" style={{ display: 'none' }} checked={server.manifest.security?.enabled} onChange={(e) => updateSecurity({ enabled: e.target.checked })} />
                </label>
              </div>

              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}>
                  <div style={{ width: 40, height: 24, background: server.manifest.security?.whitelistEnabled ? 'var(--c-blue)' : 'var(--c-border)', position: 'relative', border: '2px solid var(--c-border)', transition: '0.2s' }}>
                    <div style={{ position: 'absolute', top: 2, left: server.manifest.security?.whitelistEnabled ? 18 : 2, width: 16, height: 16, background: 'var(--c-white)' }}></div>
                  </div>
                  <div>
                    <div style={{ fontWeight: 600 }}>Whitelist Mode</div>
                    <div style={{ fontSize: 11, color: 'var(--c-text-muted)' }}>Only whitelisted players can join</div>
                  </div>
                  <input type="checkbox" style={{ display: 'none' }} checked={server.manifest.security?.whitelistEnabled} onChange={(e) => updateSecurity({ whitelistEnabled: e.target.checked })} />
                </label>
              </div>

              <form onSubmit={handleAddEmail} style={{ display: 'flex', gap: 8, marginTop: 24 }}>
                <select className="pixel-input" value={emailListType} onChange={e => setEmailListType(e.target.value as any)} style={{ width: 120 }}>
                  <option value="whitelist">Whitelist</option>
                  <option value="banlist">Banlist</option>
                </select>
                <input className="pixel-input" type="email" placeholder="player@email.com" required value={newEmail} onChange={e => setNewEmail(e.target.value)} style={{ flex: 1 }} />
                <button type="submit" className="pixel-btn pixel-btn-green" style={{ padding: '8px 12px' }}>Add</button>
              </form>
            </div>

            <div style={{ borderLeft: '4px solid var(--c-border)', paddingLeft: 24 }}>
              <h4 className="pixel-subtitle" style={{ fontSize: 14 }}>Whitelisted Emails</h4>
              {server.manifest.security?.whitelistedEmails?.length === 0 && <div style={{ fontSize: 12, color: 'var(--c-text-muted)' }}>No emails whitelisted.</div>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 16 }}>
                {server.manifest.security?.whitelistedEmails?.map(email => (
                  <div key={email} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', background: 'var(--c-bg)' }}>
                    <span style={{ fontSize: 12 }}>{email}</span>
                    <button onClick={() => handleRemoveEmail(email, 'whitelist')} style={{ background: 'none', border: 'none', color: 'var(--c-red)', cursor: 'pointer', fontWeight: 'bold' }}>X</button>
                  </div>
                ))}
              </div>

              <h4 className="pixel-subtitle" style={{ fontSize: 14, color: 'var(--c-red)' }}>Banned Emails</h4>
              {server.manifest.security?.bannedEmails?.length === 0 && <div style={{ fontSize: 12, color: 'var(--c-text-muted)' }}>No emails banned.</div>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {server.manifest.security?.bannedEmails?.map(email => (
                  <div key={email} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', background: '#fef2f2' }}>
                    <span style={{ fontSize: 12 }}>{email}</span>
                    <button onClick={() => handleRemoveEmail(email, 'banlist')} style={{ background: 'none', border: 'none', color: 'var(--c-red)', cursor: 'pointer', fontWeight: 'bold' }}>X</button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
