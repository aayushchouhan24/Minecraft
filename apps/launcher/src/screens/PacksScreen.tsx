import { useEffect, useState } from 'react';
import { useLauncherStore } from '../store/launcherStore';
import { apiFetch } from '../lib/api';

interface Server {
  _id: string;
  name: string;
  config: any;
  subdomain?: string;
  status: string;
  playerCount?: number;
}

type LaunchState = 'idle' | 'syncing' | 'launching' | 'running';

export default function PacksScreen() {
  const { token, user, logout } = useLauncherStore();
  const [servers, setServers] = useState<Server[]>([]);
  const [loading, setLoading] = useState(true);
  const [launchState, setLaunchState] = useState<Record<string, LaunchState>>({});
  const [progress, setProgress] = useState<{ type: string; phase: string; task: number; total: number } | null>(null);
  const [error, setError] = useState('');

  const loadServers = () => {
    setLoading(true);
    apiFetch<Server[]>('/api/servers', {}, token ?? undefined)
      .then(setServers)
      .catch(() => setError('Failed to load servers. Check your connection.'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadServers();
    if ((window as any).electronAPI) {
      (window as any).electronAPI.onMinecraftClosed(() => {
        setLaunchState({});
        setProgress(null);
      });
      (window as any).electronAPI.onMcProgress((data: any) => {
        setProgress(data);
      });
    }
  }, [token]);

  useEffect(() => {
    if (servers.length === 0 || !token) return;
    
    const eventSources: EventSource[] = [];
    const API_URL = import.meta.env.VITE_API_URL ?? 'https://minecraft.aayushchouhan.in';

    servers.forEach(server => {
      const es = new EventSource(`${API_URL}/api/servers/${server._id}/stream?token=${token}`);
      
      es.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data.type === 'status' || data.type === 'live_status') {
            const status = data.type === 'status' ? data.status : data.payload?.status;
            if (status) {
              setServers(prev => prev.map(s => s._id === server._id ? { ...s, status } : s));
            }
            if (data.payload?.telemetry) {
              setServers(prev => prev.map(s => s._id === server._id ? { ...s, playerCount: data.payload.telemetry.players } : s));
            }
          }
          if (data.type === 'telemetry') {
            setServers(prev => prev.map(s => s._id === server._id ? { ...s, playerCount: data.telemetry.players } : s));
          }
        } catch (err) {}
      };

      eventSources.push(es);
    });

    return () => {
      eventSources.forEach(es => es.close());
    };
  }, [servers.length, token]);

  async function handleLaunch(server: Server) {
    setError('');
    setLaunchState(prev => ({ ...prev, [server._id]: 'launching' }));

    try {
      if ((window as any).electronAPI) {
        (window as any).electronAPI.launchMinecraft({
          username: user?.username || 'Player',
          token,
          server
        });
        setLaunchState(prev => ({ ...prev, [server._id]: 'running' }));
      } else {
        console.log('[Dev] Would launch:', server.name);
        setLaunchState(prev => ({ ...prev, [server._id]: 'idle' }));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Launch failed');
      setLaunchState(prev => ({ ...prev, [server._id]: 'idle' }));
    }
  }

  const getStateLabel = (server: Server): string => {
    const state = launchState[server._id] ?? 'idle';
    const isOnline = ['online', 'server_online', 'running'].includes(server.status);
    if (state === 'idle') return isOnline ? 'PLAY' : 'OFFLINE';
    const labels: Record<string, string> = { syncing: 'SYNCING...', launching: 'LAUNCHING...', running: 'RUNNING' };
    return labels[state];
  };

  return (
    <div style={{ padding: '32px 40px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--c-dark)' }}>Available Servers</h2>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="modern-btn" onClick={loadServers} disabled={loading} style={{ width: 140, justifyContent: 'center' }}>
            &#8635; REFRESH
          </button>
          {/* Logout button moved to bottom bar or here, but reference image doesn't show it here.
              We can keep it small or remove it, but user needs a way to logout. Let's make it a small text link */}
          <button onClick={logout} style={{ background: 'none', border: 'none', color: 'var(--c-gray)', cursor: 'pointer', textDecoration: 'underline', fontSize: '0.85rem', marginLeft: 8 }}>Logout</button>
        </div>
      </div>

      {error && <div className="card" style={{ borderLeft: '4px solid #ef4444', color: '#b91c1c', marginBottom: 16 }}>{error}</div>}

      {loading ? (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--c-gray)' }}>Loading servers...</div>
      ) : servers.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 40, color: 'var(--c-gray)' }}>No servers found</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
          {servers.map(server => {
            const state = launchState[server._id] ?? 'idle';
            const isBusy = state !== 'idle' && state !== 'running';
            const isRunning = state === 'running';

            return (
              <div key={server._id} className="card" style={{ display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', gap: 16, marginBottom: 16 }}>
                  {/* Server Icon Box */}
                  <div style={{ width: 64, height: 64, background: 'var(--c-green-light)', borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <span style={{ fontSize: '24px' }}>&#128452;</span>
                  </div>
                  
                  {/* Server Info */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--c-green)' }}>{server.name}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--c-gray)', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>&#9671;</span> Version: {server.config?.mincraftversion || 'Unknown'}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--c-gray)', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>&#128100;</span> Loader: {server.config?.loader || 'vanilla'}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--c-green)', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span>&#128246;</span> Players: {server.playerCount ?? 0} online
                    </div>
                  </div>
                </div>

                <div style={{ marginTop: 'auto', display: 'flex', gap: 8 }}>
                  <button
                    onClick={() => {
                      if ((window as any).electronAPI) {
                        (window as any).electronAPI.openInstanceFolder(server.name);
                      }
                    }}
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 8,
                      border: 'none',
                      background: 'var(--c-bg-dark)',
                      color: 'var(--c-dark)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.2rem',
                      flexShrink: 0
                    }}
                    title="Open Instance Folder"
                  >
                    &#128193;
                  </button>
                  <button
                    className="modern-btn"
                    onClick={() => void handleLaunch(server)}
                    disabled={isBusy || isRunning}
                    style={{ 
                      flex: 1, 
                      justifyContent: 'center', 
                      background: isRunning ? '#ef4444' : ['online', 'server_online', 'running'].includes(server.status) ? '#22c55e' : '#9ca3af',
                      textTransform: 'uppercase',
                      letterSpacing: '0.5px'
                    }}
                  >
                    <span style={{ marginRight: 8, opacity: 0.5 }}>&#9654;</span> {getStateLabel(server)}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Progress Modal */}
      {progress && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, backdropFilter: 'blur(4px)' }}>
          <div className="card" style={{ width: 420, display: 'flex', flexDirection: 'column', gap: 16, background: 'var(--c-bg)', padding: '24px 32px' }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--c-dark)' }}>{progress.type || 'Loading...'}</h3>
            <div style={{ fontSize: '0.9rem', color: 'var(--c-gray)' }}>{progress.phase}</div>
            <div style={{ width: '100%', height: 10, background: 'var(--c-bg-dark)', borderRadius: 5, overflow: 'hidden' }}>
              <div 
                style={{ 
                  height: '100%', 
                  background: 'var(--c-blue)', 
                  width: `${Math.max(0, Math.min(100, (progress.task / Math.max(1, progress.total)) * 100))}%`, 
                  transition: 'width 0.2s ease-out' 
                }} 
              />
            </div>
            <div style={{ fontSize: '0.85rem', color: 'var(--c-gray)', textAlign: 'right', fontWeight: 600 }}>
              {Math.round((progress.task / Math.max(1, progress.total)) * 100)}%
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
