import { useEffect, useState, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import { useAppSelector } from '../../store/hooks';
import React from 'react';

type FilterType = 'all' | 'mod' | 'resourcepack' | 'shader';

export default function AdminClientPackDetailPage() {
  const params = useParams<{ id: string }>();
  const navigate = useNavigate();
  
  const packs = useAppSelector(state => state.clientPacks.packs);
  const cachedPack = packs.find(p => p._id === params.id);

  const [pack, setPack] = useState<any>(cachedPack || null);
  const [loading, setLoading] = useState(!cachedPack);
  
  // Modal
  const [showModal, setShowModal] = useState(false);
  const [filter, setFilter] = useState<FilterType>('all');
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleJarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !pack) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const token = localStorage.getItem('sc_access_token');
      const res = await fetch(import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api/clientpacks/upload-direct` : '/api/clientpacks/upload-direct', {
        method: 'POST',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: formData
      });
      const data = await res.json();

      if (data?.success) {
        const url = data.url;
        const isZip = file.name.endsWith('.zip');
        const isShader = file.name.toLowerCase().includes('shader');
        const targetArray = isShader ? 'shaders' : isZip ? 'resourcePacks' : 'mods';

        const item = {
          name: file.name,
          provider: 'custom',
          source: url,
          enabled: true
        };

        const updated = { ...pack };
        if (!updated[targetArray]) updated[targetArray] = [];
        updated[targetArray].push(item);
        
        await api.put(`/api/clientpacks/${pack._id}`, updated);
        setPack(updated);
      } else {
        alert('Upload failed: ' + (data?.error || 'Unknown error'));
      }
    } catch (err: any) {
      alert('Upload failed: ' + err.message);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  const fetchPack = React.useCallback(async () => {
    try {
      const res: any = await api.get(`/api/clientpacks/${params.id}`);
      if (res.data) {
        setPack(res.data);
      }
    } catch (e: any) {
      console.error(e);
      alert('Failed to load pack: ' + e.message);
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => {
    if (params.id) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      fetchPack();
    }
  }, [params.id, fetchPack]);

  const deletePack = async () => {
    if (!pack) return;
    if (!confirm('Are you sure you want to delete this pack?')) return;
    try {
      await api.delete(`/api/clientpacks/${pack._id}`);
      navigate('/admin/client-packs');
    } catch (e: any) {
      alert('Failed to delete pack: ' + e.message);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || !pack) return;
    setSearching(true);
    try {
      let endpoint = `/api/search/minecraft?query=${encodeURIComponent(query)}`;
      if (filter !== 'all') {
        endpoint += `&types=${filter}`;
      }
      
      if ((filter === 'all' || filter === 'mod') && pack.runtime !== 'vanilla') {
        const loader = pack.runtime === 'neoforge' ? 'neoforge,forge' : pack.runtime === 'fabric' ? 'fabric' : 'forge';
        endpoint += `&loaders=${loader}`;
      }
      
      const res: any = await api.get(endpoint);
      setSearchResults(res.data?.results || res.data || []);
    } catch (err: any) {
      alert(err.message || 'Search failed');
    } finally {
      setSearching(false);
    }
  };

  const addItemToPack = async (result: any) => {
    if (!pack) return;
    const item = {
      name: result.name,
      provider: result.provider || 'modrinth',
      source: result.id || result.slug,
      enabled: true
    };

    let targetArray = filter === 'shader' ? 'shaders' : filter === 'resourcepack' ? 'resourcePacks' : 'mods';
    // If 'all' was selected and we found a resourcepack/shader from modrinth, handle it (Modrinth search usually returns types)
    if (filter === 'all') {
      const t = (result.type || '').toLowerCase();
      if (t.includes('resource')) targetArray = 'resourcePacks';
      else if (t.includes('shader')) targetArray = 'shaders';
    }
    
    const updated = { ...pack };
    if (!updated[targetArray]) updated[targetArray] = [];
    if (updated[targetArray].some((x: any) => x.source === item.source)) return;
    updated[targetArray].push(item);

    try {
      await api.put(`/api/clientpacks/${pack._id}`, updated);
      setPack(updated);
    } catch (e: any) {
      alert('Failed to add item: ' + e.message);
    }
  };

  const removeItem = async (arrayName: string, source: string) => {
    if (!pack) return;
    if (!confirm('Remove this item?')) return;
    const updated = { ...pack };
    updated[arrayName] = updated[arrayName].filter((x: any) => x.source !== source);
    try {
      await api.put(`/api/clientpacks/${pack._id}`, updated);
      setPack(updated);
    } catch (e: any) {
      alert('Failed to remove item: ' + e.message);
    }
  };

  function closeModal() {
    setShowModal(false); setQuery(''); setSearchResults([]); setFilter('all');
  }

  if (loading) return <div style={{ padding: 40, textAlign: 'center' }}>Loading Client Pack...</div>;
  if (!pack) return <div style={{ padding: 40, color: 'var(--c-red)' }}>Pack not found.</div>;



  const filteredResults = searchResults;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, minWidth: 0, overflow: 'hidden' }}>
      <div style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
          <div style={{ flex: '1 1 min-content' }}>
            <h2 className="pixel-title" style={{ fontSize: 32, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 12, textShadow: '2px 2px 0px rgba(0,0,0,0.2)' }}>
              {pack.name}
            </h2>
            <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="pixel-badge blue" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                RUNTIME: {pack.runtime.toUpperCase()}
              </span>
              <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 12, color: 'var(--c-text-muted)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', wordBreak: 'break-all' }}>
                {pack.description || 'No description provided.'}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flexDirection: 'column', alignItems: 'flex-end' }}>
            <Link to="/admin/client-packs" className="pixel-btn pixel-btn-white">
              ← BACK TO CLIENT PACKS
            </Link>
          </div>
        </div>
      </div>

      <div className="scroll-y-hidden" style={{ display: 'flex', flexDirection: 'column', flex: 1, width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
          <h3 className="pixel-subtitle" style={{ fontSize: 18, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            📦 Pack Contents
          </h3>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button className="pixel-btn pixel-btn-red" style={{ padding: '8px 16px', fontSize: 10 }} onClick={deletePack}>
              Delete Pack
            </button>
            <button className="pixel-btn pixel-btn-blue" style={{ padding: '8px 16px', fontSize: 10 }} onClick={() => setShowModal(true)}>
              + Add Mod / RP / Shader
            </button>
          </div>
        </div>

        {(!pack.mods?.length && !pack.resourcePacks?.length && !pack.shaders?.length) ? (
          <div className="pixel-panel" style={{ textAlign: 'center', padding: '40px 0', color: 'var(--c-text-muted)' }}>
            <div style={{ fontSize: 28, marginBottom: 6 }}>📭</div>
            <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 9 }}>PACK IS EMPTY</div>
          </div>
        ) : (
          <div className="scroll-y-hidden" style={{ flex: 1, paddingRight: 4 }}>
            <SectionGroup title="MODS" icon="⚙️" arrayName="mods" pack={pack} onRemove={removeItem} />
            <SectionGroup title="RESOURCE PACKS" icon="🎨" arrayName="resourcePacks" pack={pack} onRemove={removeItem} />
            <SectionGroup title="SHADERS" icon="✨" arrayName="shaders" pack={pack} onRemove={removeItem} />
          </div>
        )}
      </div>

      {/* -- ADD MODULE MODAL (Copied from ServerMods) -- */}
      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
          onClick={e => { if (e.target === e.currentTarget) closeModal(); }}>
          <div className="pixel-panel" style={{ width: '100%', maxWidth: 700, maxHeight: '88vh', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>

            <div style={{ padding: '14px 18px', borderBottom: '4px solid var(--c-border)', background: 'var(--c-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
              <span style={{ fontFamily: 'var(--font-pixel)', fontSize: 11, color: 'var(--c-white)' }}>🔍 ADD MOD / RESOURCE PACK / SHADER</span>
              <button onClick={closeModal} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-white)', fontSize: 22, lineHeight: 1 }}>×</button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
              
              {/* Upload jar */}
              <div style={{ border: '3px dashed var(--c-border)', padding: 14, display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', background: '#f8fafc' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 9, marginBottom: 2 }}><img src="https://minecraft.wiki/images/Hopper_%28D%29_JE5.png" alt="Upload" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> UPLOAD .JAR / .ZIP / RESOURCE PACK / SHADER</div>
                  <div style={{ fontSize: 11, color: 'var(--c-text-muted)' }}>Auto-detected as mod, shader, or resource pack.</div>
                </div>
                <input ref={fileInputRef} type="file" accept=".jar,.zip" style={{ display: 'none' }} onChange={handleJarUpload} />
                <button className="pixel-btn pixel-btn-green" style={{ padding: '7px 14px', fontSize: 10, flexShrink: 0 }}
                  onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                  {uploading ? <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}> <img src="https://minecraft.wiki/images/Clock_JE3_BE3.gif" alt="Time" width={14} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> Uploading... </span> : <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}> <img src="https://minecraft.wiki/images/Arrow_JE2_BE1.png" alt="Up" width={14} style={{ imageRendering: 'pixelated', verticalAlign: 'middle', transform: 'rotate(-90deg)' }} /> Upload File </span>}
                </button>
              </div>

              {/* Divider */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ flex: 1, height: 2, background: 'var(--c-border)' }} />
                <span style={{ fontFamily: 'var(--font-pixel)', fontSize: 8, color: 'var(--c-text-muted)' }}>OR SEARCH ONLINE</span>
                <div style={{ flex: 1, height: 2, background: 'var(--c-border)' }} />
              </div>

              {/* Filter tabs */}
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                {([
                  { id: 'all', label: '🌐 All' },
                  { id: 'mod', label: '⚙️ Mods' },
                  { id: 'resourcepack', label: '🎨 Resource Packs' },
                  { id: 'shader', label: '✨ Shaders' },
                ] as { id: FilterType; label: string }[]).map(f => (
                  <button key={f.id} onClick={() => { setFilter(f.id); setSearchResults([]); }}
                    className={`pixel-btn ${filter === f.id ? 'pixel-btn-blue' : 'pixel-btn-white'}`}
                    style={{ padding: '6px 12px', fontSize: 9 }}>
                    {f.label}
                  </button>
                ))}
                <div style={{ flex: 1 }} />

              </div>

              {/* Search */}
              <form onSubmit={handleSearch} style={{ display: 'flex', gap: 8 }}>
                <input type="text" className="pixel-input" autoFocus
                  placeholder="Search Modrinth..."
                  value={query} onChange={e => setQuery(e.target.value)} style={{ flex: 1 }} />
                <button type="submit" className="pixel-btn pixel-btn-blue" disabled={searching} style={{ flexShrink: 0 }}>
                  {searching ? '...' : 'Search'}
                </button>
              </form>

              {/* Results */}
              {filteredResults.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {filteredResults.map((r: any) => {
                    const t = (r.type || '').toLowerCase();
                    const isRp = t.includes('resource') || filter === 'resourcepack';
                    const isShader = t.includes('shader') || filter === 'shader';
                    const targetArray = isShader ? 'shaders' : isRp ? 'resourcePacks' : 'mods';
                    
                    const isInstalled = (pack[targetArray] || []).some((x: any) => x.source === (r.id || r.slug));
                    return (
                      <div key={`${r.provider}-${r.id}`} style={{ border: '2px solid var(--c-border)', padding: 12, background: 'var(--c-white)', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                        {r.icon
                          ? <img src={r.icon} alt="" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 4, flexShrink: 0 }} />
                          : <div style={{ width: 40, height: 40, background: '#e2e8f0', border: '2px solid var(--c-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 }}>{isRp ? '🎨' : isShader ? '✨' : '⚙️'}</div>
                        }
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
                            <div>
                              <a href={r.url} target="_blank" rel="noreferrer" style={{ fontWeight: 700, color: 'var(--c-blue)', textDecoration: 'none', fontSize: 13 }}>{r.name}</a>
                              <div style={{ fontSize: 10, color: 'var(--c-text-muted)', marginTop: 1, textTransform: 'capitalize' }}>
                                {r.provider} • {r.type || filter} • {(r.downloads || 0).toLocaleString()} dl
                              </div>
                            </div>
                            <button
                              className={`pixel-btn ${isInstalled ? 'pixel-btn-white' : 'pixel-btn-green'}`}
                              style={{ padding: '5px 10px', fontSize: 10, flexShrink: 0 }}
                              onClick={() => addItemToPack(r)}
                              disabled={isInstalled}
                            >
                              {isInstalled ? '✔ Done' : 'Add to Pack'}
                            </button>
                          </div>
                          {r.description && <div style={{ fontSize: 11, color: 'var(--c-text)', marginTop: 5, wordBreak: 'break-word' }}>{r.description}</div>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {searchResults.length > 0 && filteredResults.length === 0 && (
                <div style={{ textAlign: 'center', padding: 20, color: 'var(--c-text-muted)', fontSize: 12 }}>
                  No results found. Try switching the filter.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// -- UI Components --
function ModuleCard({ m, arrayName, onRemove }: { m: any; arrayName: string; onRemove: (a: string, s: string) => void }) {
  const isRp = arrayName === 'resourcePacks';
  const isShader = arrayName === 'shaders';
  const typeBadge = isRp ? '🎨 RESOURCE PACK' : isShader ? '✨ SHADER' : '⚙️ MOD';
  
  return (
    <div style={{ border: '2px solid var(--c-border)', padding: '10px 12px', background: 'var(--c-white)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontWeight: 600, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={m.name}>{m.name}</div>
        <div style={{ fontSize: 10, color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>{typeBadge}</div>
      </div>
      <button className="pixel-btn pixel-btn-red" style={{ padding: '3px 8px', fontSize: 10, flexShrink: 0 }} onClick={() => onRemove(arrayName, m.source)}>
        Remove
      </button>
    </div>
  );
}

function SectionGroup({ title, icon, arrayName, pack, onRemove }: { title: string; icon: string; arrayName: string; pack: any; onRemove: (a: string, s: string) => void }) {
  const items = pack[arrayName] || [];
  if (items.length === 0) return null;
  return (
    <div className="pixel-panel" style={{ marginBottom: 16, padding: 16 }}>
      <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 9, color: 'var(--c-text-muted)', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
        {icon} {title} <span style={{ background: 'var(--c-border)', color: 'var(--c-white)', padding: '1px 5px', fontSize: 8 }}>{items.length}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
        {items.map((m: any, i: number) => <ModuleCard key={m.source + i} m={m} arrayName={arrayName} onRemove={onRemove} />)}
      </div>
    </div>
  );
}
