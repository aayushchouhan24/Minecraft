'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from './lib/api';
import type { ServerInstance } from '@sherycraft/shared-types';
import CreateServerModal from './_components/CreateServerModal';

export default function ServersPage() {
  const [servers, setServers] = useState<ServerInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const router = useRouter();

  async function fetchServers() {
    try {
      const res = await api.get<ServerInstance[]>('/api/servers');
      setServers(res.data);
    } catch (err) { console.error(err); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    void fetchServers();
    const iv = setInterval(() => void fetchServers(), 10000);
    return () => clearInterval(iv);
  }, []);

  async function serverAction(id: string, action: 'start' | 'stop' | 'restart') {
    setActionLoading(`${id}-${action}`);
    try { await api.post(`/api/servers/${id}/${action}`); await fetchServers(); }
    catch (e) { console.error(e); }
    finally { setActionLoading(null); }
  }

  async function deleteServer(id: string) {
    if (!confirm('Permanently terminate this server? This cannot be undone.')) {return;}
    setActionLoading(`${id}-delete`);
    try { await api.delete(`/api/servers/${id}`); await fetchServers(); }
    catch (e) { console.error(e); }
    finally { setActionLoading(null); }
  }

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h2 className="pixel-title" style={{ fontSize: 24, marginBottom: 8, textShadow: '2px 2px 0px rgba(0,0,0,0.2)' }}>Game Servers</h2>
          <div style={{ color: 'var(--c-text-muted)', fontWeight: 600 }}>Manage and monitor all Minecraft instances</div>
        </div>
        <button className="pixel-btn pixel-btn-blue" onClick={() => setShowCreate(true)}>
          + New Server
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 16, marginBottom: 24 }}>
        {[
          { label: 'Total', value: servers.length, icon: '🌍' },
          { label: 'Running', value: servers.filter(s => s.status === 'running').length, icon: '🟢' },
          { label: 'Stopped', value: servers.filter(s => s.status === 'stopped').length, icon: '⚪' },
          { label: 'Starting', value: servers.filter(s => !['running', 'stopped', 'error'].includes(s.status)).length, icon: '🚀' },
        ].map(({ label, value, icon }) => (
          <div key={label} className="pixel-panel" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ fontSize: 24 }}>{icon}</div>
            <div>
              <div style={{ fontSize: 24, fontWeight: 900, fontFamily: 'var(--font-pixel)' }}>{loading ? '—' : value}</div>
              <div style={{ fontSize: 10, fontWeight: 700, fontFamily: 'var(--font-pixel)', textTransform: 'uppercase', color: 'var(--c-text-muted)' }}>{label}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="pixel-panel" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto', width: '100%' }}>
        <table className="pixel-table" style={{ minWidth: 640 }}>
          <thead>
            <tr>
              <th>Server</th>
              <th>Status</th>
              <th>Tier</th>
              <th style={{ maxWidth: 180 }}>Domain</th>
              <th>RAM</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40, color: 'var(--c-text-muted)' }}>Loading network topology…</td></tr>
            ) : servers.length === 0 ? (
              <tr><td colSpan={6} style={{ textAlign: 'center', padding: 40 }}>
                <div style={{ fontSize: 40, marginBottom: 16 }}>🌱</div>
                <h3 className="pixel-subtitle">No servers provisioned</h3>
                <p style={{ color: 'var(--c-text-muted)', marginTop: 8 }}>Click &quot;+ New Server&quot; to deploy your first container.</p>
              </td></tr>
            ) : servers.map(s => (
              <tr key={s._id}>
                <td>
                  <div style={{ fontWeight: 700 }}>{s.manifest.name}</div>
                  <div style={{ fontSize: 11, color: 'var(--c-text-muted)', fontFamily: 'var(--font-mono)' }}>{s.manifest.id}</div>
                </td>
                <td>
                  <span className={`pixel-badge ${(s.status === 'running') ? 'green' : (s.status === 'error' || s.status === 'stopped') ? 'red' : 'blue'}`}>
                    {s.status.replace(/_/g, ' ')}
                  </span>
                </td>
                <td style={{ textTransform: 'capitalize', fontWeight: 600 }}>{s.manifest.tier}</td>
                <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.manifest.domain || s.manifest.ip || 'Waiting...'}</td>
                <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{s.manifest.ram}</td>
                <td>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {['stopped', 'error'].includes(s.status) && (
                      <button className="pixel-btn pixel-btn-green" style={{ padding: '6px 12px', fontSize: 10 }}
                        onClick={() => void serverAction(s.manifest.id, 'start')}
                        disabled={actionLoading === `${s.manifest.id}-start`}>
                        ▶ Start
                      </button>
                    )}
                    {(s.status === 'running') && (
                      <button className="pixel-btn pixel-btn-white" style={{ padding: '6px 12px', fontSize: 10 }}
                        onClick={() => void serverAction(s.manifest.id, 'stop')}
                        disabled={actionLoading === `${s.manifest.id}-stop`}>
                        ⏹ Stop
                      </button>
                    )}
                    <Link href={`/admin/servers/${s.manifest.id}`} className="pixel-btn pixel-btn-blue" style={{ padding: '6px 12px', fontSize: 10 }}>
                      📊 Metrics
                    </Link>
                    <button className="pixel-btn pixel-btn-red" style={{ padding: '6px 12px', fontSize: 10 }}
                      onClick={() => void deleteServer(s.manifest.id)}
                      disabled={actionLoading === `${s.manifest.id}-delete`}>
                      🗑 Del
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>

      {showCreate && (
        <CreateServerModal
          onClose={() => setShowCreate(false)}
          onCreated={(id) => { 
            setShowCreate(false); 
            if (id) {
              router.push('/admin/servers/' + id);
            } else {
              void fetchServers();
            }
          }}
        />
      )}
    </>
  );
}
