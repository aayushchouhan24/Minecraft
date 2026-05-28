import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { fetchClientPacks } from '../../store/slices/clientPacksSlice';

export default function AdminClientPacksPage() {
  const { packs, loading } = useAppSelector((state) => state.clientPacks);
  const dispatch = useAppDispatch();
  const [showCreate, setShowCreate] = useState(false);
  const [newPack, setNewPack] = useState({ name: '', description: '', runtime: 'fabric' });
  const navigate = useNavigate();

  useEffect(() => {
    dispatch(fetchClientPacks());
  }, [dispatch]);

  const createPack = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res: any = await api.post('/api/clientpacks', newPack);
      setShowCreate(false);
      setNewPack({ name: '', description: '', runtime: 'fabric' });
      if (res.data?.data?._id) {
        navigate(`/admin/client-packs/${res.data.data._id}`);
      } else {
        dispatch(fetchClientPacks());
      }
    } catch (e: any) {
      alert(e.response?.data?.error || e.message);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, minWidth: 0, overflow: 'hidden', width: '100%' }}>
      <div style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
          <div style={{ flex: '1 1 min-content' }}>
            <h2 className="pixel-title" style={{ fontSize: 32, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 12, textShadow: '2px 2px 0px rgba(0,0,0,0.2)' }}>
              CLIENT PACKS
            </h2>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 12, color: 'var(--c-text-muted)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', wordBreak: 'break-all' }}>
                Manage client-side modpacks that players can sync.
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
          { label: 'Total', value: packs.length, icon: '📦' },
          { label: 'Fabric', value: packs.filter(p => p.runtime === 'fabric').length, icon: '⚙️' },
          { label: 'Forge', value: packs.filter(p => ['forge', 'neoforge'].includes(p.runtime)).length, icon: '🔨' },
          { label: 'Vanilla', value: packs.filter(p => p.runtime === 'vanilla').length, icon: '🌱' },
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
                <th>Pack Name</th>
                <th>Runtime</th>
                <th>Content</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && packs.length === 0 ? (
                <tr><td colSpan={4} style={{ height: 120 }}></td></tr>
              ) : !loading && packs.length === 0 ? (
                <tr><td colSpan={4} style={{ textAlign: 'center', padding: 40 }}>
                  <div style={{ fontSize: 40, marginBottom: 16 }}>📦</div>
                  <h3 className="pixel-subtitle">No Client Packs</h3>
                  <p style={{ color: 'var(--c-text-muted)', marginTop: 8 }}>Click &quot;+ New Pack&quot; to create your first modpack.</p>
                </td></tr>
              ) : packs.map(p => (
                <tr key={p._id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{p.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--c-text-muted)', fontFamily: 'var(--font-mono)' }}>{p.description || 'No description'}</div>
                  </td>
                  <td>
                    <span className="pixel-badge blue" style={{ textTransform: 'capitalize' }}>{p.runtime}</span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 12, fontSize: 11, color: 'var(--c-text)' }}>
                      <span>Mods: <b>{p.mods?.length || 0}</b></span>
                      <span>RPs: <b>{p.resourcePacks?.length || 0}</b></span>
                      <span>Shaders: <b>{p.shaders?.length || 0}</b></span>
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <button className="pixel-btn pixel-btn-blue" style={{ padding: '6px 12px', fontSize: 10 }} onClick={() => navigate(`/admin/client-packs/${p._id}`)}>
                        ⚙ Edit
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
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div className="pixel-panel" style={{ width: 400 }}>
            <h3 className="pixel-title" style={{ fontSize: 18, marginBottom: 16 }}>Create Client Pack</h3>
            <form onSubmit={createPack} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, marginBottom: 4, fontWeight: 700 }}>Name</label>
                <input required className="pixel-input" value={newPack.name} onChange={e => setNewPack({ ...newPack, name: e.target.value })} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, marginBottom: 4, fontWeight: 700 }}>Description</label>
                <input className="pixel-input" value={newPack.description} onChange={e => setNewPack({ ...newPack, description: e.target.value })} />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, marginBottom: 4, fontWeight: 700 }}>Runtime</label>
                <select className="pixel-input" value={newPack.runtime} onChange={e => setNewPack({ ...newPack, runtime: e.target.value })}>
                  <option value="fabric">Fabric</option>
                  <option value="forge">Forge</option>
                  <option value="neoforge">NeoForge</option>
                  <option value="vanilla">Vanilla</option>
                </select>
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <button type="submit" className="pixel-btn pixel-btn-green" style={{ flex: 1 }}>Create</button>
                <button type="button" className="pixel-btn pixel-btn-white" style={{ flex: 1 }} onClick={() => setShowCreate(false)}>Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
