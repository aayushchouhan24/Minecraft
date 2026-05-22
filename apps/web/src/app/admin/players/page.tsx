'use client';

import { useEffect, useState } from 'react';
import { Users, Ban, Shield, Search } from 'lucide-react';
import { api } from '../lib/api';

interface Player {
  _id: string;
  username: string;
  email: string;
  role: string;
  permissions: string[];
  banned: boolean;
  banReason?: string;
  createdAt: string;
  lastLogin?: string;
}

export default function PlayersPage() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => {
    api.get<Player[]>('/api/players')
      .then(res => setPlayers(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  async function banPlayer(id: string, reason: string) {
    setActionLoading(id);
    try {
      await api.post(`/api/players/${id}/ban`, { reason });
      const res = await api.get<Player[]>('/api/players');
      setPlayers(res.data);
    } catch (e) { console.error(e); }
    finally { setActionLoading(null); }
  }

  async function unbanPlayer(id: string) {
    setActionLoading(id);
    try {
      await api.post(`/api/players/${id}/unban`);
      const res = await api.get<Player[]>('/api/players');
      setPlayers(res.data);
    } catch (e) { console.error(e); }
    finally { setActionLoading(null); }
  }

  async function promotePlayer(id: string) {
    const role = prompt('New role: player / vip / moderator / admin');
    if (!role) return;
    setActionLoading(id);
    try {
      await api.post(`/api/players/${id}/role`, { role });
      const res = await api.get<Player[]>('/api/players');
      setPlayers(res.data);
    } catch (e) { console.error(e); }
    finally { setActionLoading(null); }
  }

  const filtered = players.filter(p =>
    p.username.toLowerCase().includes(search.toLowerCase()) ||
    p.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="sc-page">
      <div className="sc-page-header">
        <div>
          <div className="sc-page-title">Players</div>
          <div className="sc-page-sub">Manage accounts, roles, and bans</div>
        </div>
        <div style={{ position: 'relative' }}>
          <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--sc-text-3)' }} />
          <input
            className="sc-input"
            style={{ paddingLeft: 30, width: 220 }}
            placeholder="Search players…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="sc-stats-grid">
        <div className="sc-stat-card">
          <div className="sc-stat-label">Total Players</div>
          <div className="sc-stat-value accent">{players.length}</div>
        </div>
        <div className="sc-stat-card">
          <div className="sc-stat-label">Banned</div>
          <div className="sc-stat-value red">{players.filter(p => p.banned).length}</div>
        </div>
        <div className="sc-stat-card">
          <div className="sc-stat-label">Admins</div>
          <div className="sc-stat-value yellow">{players.filter(p => p.permissions.includes('admin')).length}</div>
        </div>
        <div className="sc-stat-card">
          <div className="sc-stat-label">VIPs</div>
          <div className="sc-stat-value green">{players.filter(p => p.permissions.includes('vip')).length}</div>
        </div>
      </div>

      <div className="sc-table-wrap">
        <table className="sc-table">
          <thead>
            <tr>
              <th>Player</th><th>Role</th><th>Status</th><th>Joined</th><th>Last Login</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--sc-text-3)', padding: 40 }}>Loading…</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={6}>
                <div className="sc-empty">
                  <Users size={40} style={{ margin: '0 auto 12px', opacity: 0.3 }} />
                  <h3>No players found</h3>
                </div>
              </td></tr>
            ) : filtered.map(p => (
              <tr key={p._id}>
                <td>
                  <div style={{ fontWeight: 600 }}>{p.username}</div>
                  <div className="sc-text-muted" style={{ fontSize: 11 }}>{p.email}</div>
                </td>
                <td>
                  <span className="sc-badge" style={{
                    background: p.role === 'admin' ? 'rgba(108,99,255,0.15)' : p.role === 'vip' ? 'var(--sc-yellow-bg)' : 'var(--sc-elevated)',
                    color: p.role === 'admin' ? 'var(--sc-accent)' : p.role === 'vip' ? 'var(--sc-yellow)' : 'var(--sc-text-3)',
                  }}>
                    {p.role}
                  </span>
                </td>
                <td>
                  {p.banned
                    ? <span className="sc-badge sc-badge-error">Banned</span>
                    : <span className="sc-badge sc-badge-running">Active</span>
                  }
                </td>
                <td className="sc-text-muted" style={{ fontSize: 12 }}>
                  {new Date(p.createdAt).toLocaleDateString()}
                </td>
                <td className="sc-text-muted" style={{ fontSize: 12 }}>
                  {p.lastLogin ? new Date(p.lastLogin).toLocaleDateString() : '—'}
                </td>
                <td>
                  <div className="sc-flex sc-gap-2">
                    <button
                      className="sc-btn sc-btn-secondary sc-btn-sm"
                      title="Change role"
                      onClick={() => void promotePlayer(p._id)}
                      disabled={actionLoading === p._id}
                    >
                      <Shield size={11} /> Role
                    </button>
                    {p.banned ? (
                      <button
                        className="sc-btn sc-btn-success sc-btn-sm"
                        onClick={() => void unbanPlayer(p._id)}
                        disabled={actionLoading === p._id}
                      >
                        Unban
                      </button>
                    ) : (
                      <button
                        className="sc-btn sc-btn-danger sc-btn-sm"
                        onClick={() => {
                          const reason = prompt('Ban reason:') ?? 'Violating server rules';
                          void banPlayer(p._id, reason);
                        }}
                        disabled={actionLoading === p._id}
                      >
                        <Ban size={11} /> Ban
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
