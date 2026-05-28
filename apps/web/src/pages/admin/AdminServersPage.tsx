import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchServers, deleteServer } from '../../store/slices/serversSlice';
import CreateServerModal from '../../components/admin/CreateServerModal';

export default function ServersPage() {
  const { servers, loading, actionLoading } = useAppSelector((state) => state.servers);
  const dispatch = useAppDispatch();
  const [showCreate, setShowCreate] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    dispatch(fetchServers());
    const iv = setInterval(() => {
      dispatch(fetchServers());
    }, 10000);
    return () => clearInterval(iv);
  }, [dispatch]);



  async function handleDeleteServer(id: string) {
    if (!confirm('Permanently terminate this server? This cannot be undone.')) { return; }
    dispatch(deleteServer(id));
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, minWidth: 0, overflow: 'hidden', width: '100%' }}>
      <div style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
          <div style={{ flex: '1 1 min-content' }}>
            <h2 className="pixel-title" style={{ fontSize: 32, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 12, textShadow: '2px 2px 0px rgba(0,0,0,0.2)' }}>
              GAME SERVERS
            </h2>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 12, color: 'var(--c-text-muted)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', wordBreak: 'break-all' }}>
                Manage and monitor all Minecraft instances
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flexDirection: 'column', alignItems: 'flex-end' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="pixel-btn pixel-btn-blue" onClick={() => setShowCreate(true)}>
                + Create New
              </button>
            </div>
          </div>
        </div>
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
              <div style={{ fontSize: 24, fontWeight: 900, fontFamily: 'var(--font-pixel)' }}>{value}</div>
              <div style={{ fontSize: 10, fontWeight: 700, fontFamily: 'var(--font-pixel)', textTransform: 'uppercase', color: 'var(--c-text-muted)' }}>{label}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="pixel-panel" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto', width: '100%' }}>
          <table className="pixel-table" style={{ minWidth: 640, width: '100%' }}>
            <thead>
              <tr>
                <th>Server</th>
                <th>Status</th>
                <th>Tier</th>
                <th style={{ maxWidth: 180 }}>Domain</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && servers.length === 0 ? (
                <tr><td colSpan={5} style={{ height: 120 }}></td></tr>
              ) : !loading && servers.length === 0 ? (
                <tr><td colSpan={5} style={{ textAlign: 'center', padding: 40 }}>
                  <div style={{ fontSize: 40, marginBottom: 16 }}>🌱</div>
                  <h3 className="pixel-subtitle">No servers provisioned</h3>
                  <p style={{ color: 'var(--c-text-muted)', marginTop: 8 }}>Click &quot;+ New Server&quot; to deploy your first container.</p>
                </td></tr>
              ) : servers.map(s => (
                <tr key={s._id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{s.name || 'Unnamed Server'}</div>
                    <div style={{ fontSize: 11, color: 'var(--c-text-muted)', fontFamily: 'var(--font-mono)' }}>{s._id}</div>
                  </td>
                  <td>
                    <span className={`pixel-badge ${(s.status === 'running') ? 'green' : (s.status === 'error' || s.status === 'stopped') ? 'red' : 'blue'}`}>
                      {s.status.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td style={{ textTransform: 'capitalize', fontWeight: 600 }}>{(s.config as any)?.tier || 'mini'}</td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: 12, maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.ip || 'Waiting...'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <Link to={`/admin/servers/${s._id}`} className="pixel-btn pixel-btn-blue" style={{ padding: '6px 12px', fontSize: 10 }}>
                        📊 Metrics
                      </Link>
                      <button className="pixel-btn pixel-btn-red" style={{ padding: '6px 12px', fontSize: 10 }}
                        onClick={() => void handleDeleteServer(s._id)}
                        disabled={actionLoading === `${s._id}-delete`}>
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
              navigate('/admin/servers/' + id);
            } else {
              dispatch(fetchServers());
            }
          }}
        />
      )}
    </div>
  );
}
