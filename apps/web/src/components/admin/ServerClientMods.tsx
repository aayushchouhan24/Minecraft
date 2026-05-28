import React, { useState, useEffect, useRef } from 'react';
import type { ServerInstance } from '@sherycraft/shared-types';
import { api } from '../../lib/api';

type FilterType = 'all' | 'mod' | 'resourcepack' | 'shader';

export default function ServerClientMods({
  server,
  setServer
}: {
  server: ServerInstance;
  setServer: React.Dispatch<React.SetStateAction<ServerInstance | null>>;
}) {
  const [packs, setPacks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [filter, setFilter] = useState<FilterType>('all');
  const [query, setQuery] = useState('');
  const [searchVersion] = useState('any');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function handleJarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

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
        const targetArray = isShader ? 'clientShaders' : isZip ? 'clientResourcePacks' : 'clientMods';

        const item = {
          name: file.name,
          provider: 'custom',
          source: url,
          enabled: true
        };

        const updatedArrays = {
          clientMods: [...(server.clientMods || [])],
          clientResourcePacks: [...(server.clientResourcePacks || [])],
          clientShaders: [...(server.clientShaders || [])]
        };

        (updatedArrays[targetArray] as any[]).push(item);
        
        await api.put(`/api/servers/${server._id}/client-overrides`, updatedArrays);
        setServer((prev: any) => ({ ...prev, ...updatedArrays }));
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

  useEffect(() => {
    async function fetchPacks() {
      try {
        const res: any = await api.get('/api/clientpacks');
        if (res.data) {
          setPacks(res.data);
        }
      } catch (err) {
        console.error('Failed to fetch client packs', err);
      } finally {
        setLoading(false);
      }
    }
    fetchPacks();
  }, []);

  const handleTogglePack = async (packId: string) => {
    setSaving(true);
    try {
      const currentIds = server.clientPackIds || [];
      const newIds = currentIds.includes(packId)
        ? currentIds.filter((id: string) => id !== packId)
        : [...currentIds, packId];
        
      const res: any = await api.put(`/api/servers/${server._id}/client-pack`, { clientPackIds: newIds });
      if (res.data) {
        setServer((prev: any) => ({ ...prev, clientPackIds: newIds }));
      }
    } catch (err: any) {
      alert(err.message || 'Failed to update client pack');
    } finally {
      setSaving(false);
    }
  };

  const serverRuntime = ['paper', 'spigot', 'purpur'].includes((server.config as any).loader) ? 'paper'
    : ['arclight', 'neoforge'].includes((server.config as any).loader) ? 'neoforge'
      : ['forge'].includes((server.config as any).loader) ? 'forge'
        : ['fabric'].includes((server.config as any).loader) ? 'fabric' : 'vanilla';

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    try {
      let endpoint = `/api/search/minecraft?query=${encodeURIComponent(query)}`;
      if (filter !== 'all') {
        endpoint += `&types=${filter}`;
      }
      
      const versionParam = searchVersion !== 'any' ? `&minecraftVersions=${searchVersion}` : '';
      endpoint += versionParam;
      
      if ((filter === 'all' || filter === 'mod') && serverRuntime !== 'vanilla') {
        const loader = serverRuntime === 'neoforge' ? 'neoforge,forge' : serverRuntime;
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

  const addCustomItem = async (result: any) => {
    const item = {
      name: result.name,
      provider: result.provider || 'modrinth',
      source: result.id || result.slug,
      enabled: true
    };

    let targetArray = filter === 'shader' ? 'clientShaders' : filter === 'resourcepack' ? 'clientResourcePacks' : 'clientMods';
    if (filter === 'all') {
      const t = (result.type || '').toLowerCase();
      if (t.includes('resource')) targetArray = 'clientResourcePacks';
      else if (t.includes('shader')) targetArray = 'clientShaders';
    }
    
    const updatedArrays = {
      clientMods: [...(server.clientMods || [])],
      clientResourcePacks: [...(server.clientResourcePacks || [])],
      clientShaders: [...(server.clientShaders || [])]
    };
    
    if (updatedArrays[targetArray as keyof typeof updatedArrays].some((x: any) => x.source === item.source)) return;
    (updatedArrays[targetArray as keyof typeof updatedArrays] as any[]).push(item);

    try {
      await api.put(`/api/servers/${server._id}/client-overrides`, updatedArrays);
      setServer((prev: any) => ({ ...prev, ...updatedArrays }));
    } catch (e: any) {
      alert('Failed to add custom item: ' + e.message);
    }
  };

  const removeCustomItem = async (arrayName: 'clientMods' | 'clientResourcePacks' | 'clientShaders', source: string) => {
    if (!confirm('Remove this custom item?')) return;
    const updatedArrays = {
      clientMods: [...(server.clientMods || [])],
      clientResourcePacks: [...(server.clientResourcePacks || [])],
      clientShaders: [...(server.clientShaders || [])]
    };
    
    updatedArrays[arrayName] = updatedArrays[arrayName].filter((x: any) => x.source !== source);
    
    try {
      await api.put(`/api/servers/${server._id}/client-overrides`, updatedArrays);
      setServer((prev: any) => ({ ...prev, ...updatedArrays }));
    } catch (e: any) {
      alert('Failed to remove custom item: ' + e.message);
    }
  };

  function closeModal() {
    setShowModal(false); setQuery(''); setSearchResults([]); setFilter('all');
  }

  const compatiblePacks = packs.filter(p => p.runtime === serverRuntime || p.runtime === 'vanilla');
  const linkedPacks = packs.filter(p => (server.clientPackIds || []).includes(p._id));

  // -- UI Components --
  function ModuleCard({ m, arrayName, readOnly }: { m: any; arrayName: string; readOnly?: boolean }) {
    const isRp = arrayName === 'clientResourcePacks' || arrayName === 'resourcePacks';
    const isShader = arrayName === 'clientShaders' || arrayName === 'shaders';
    const typeBadge = isRp ? '🎨 RESOURCE PACK' : isShader ? '✨ SHADER' : '⚙️ MOD';
    
    return (
      <div style={{ border: '2px solid var(--c-border)', padding: '10px 12px', background: 'var(--c-white)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontWeight: 600, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={m.name}>{m.name}</div>
          <div style={{ fontSize: 10, color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>{typeBadge}</div>
        </div>
        {!readOnly && (
          <button className="pixel-btn pixel-btn-red" style={{ padding: '3px 8px', fontSize: 10, flexShrink: 0 }} onClick={() => removeCustomItem(arrayName as any, m.source)}>
            Remove
          </button>
        )}
      </div>
    );
  }

  function SectionGroup({ title, icon, items, arrayName, readOnly }: { title: string; icon: string; items: any[]; arrayName: string; readOnly?: boolean }) {
    if (!items || items.length === 0) return null;
    return (
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 9, color: 'var(--c-text-muted)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
          {icon} {title} <span style={{ background: 'var(--c-border)', color: 'var(--c-white)', padding: '1px 5px', fontSize: 8 }}>{items.length}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 6 }}>
          {items.map((m: any, i: number) => <ModuleCard key={m.source + i} m={m} arrayName={arrayName} readOnly={readOnly} />)}
        </div>
      </div>
    );
  }

  const filteredResults = searchResults;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      
      {/* LINK PACK SECTION */}
      <div className="pixel-panel">
        <div style={{ marginBottom: 16 }}>
          <h3 className="pixel-title" style={{ fontSize: 18, marginBottom: 4 }}>Linked Client Pack</h3>
          <p style={{ fontSize: 12, color: 'var(--c-text-muted)', margin: 0 }}>
            Link a global Client Pack to this server. Players connecting via the SheryCraft Launcher will automatically download these base mods.
          </p>
        </div>

        {loading ? (
          <div>Loading packs...</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {compatiblePacks.map(p => {
                const isLinked = (server.clientPackIds || []).includes(p._id);
                return (
                  <label key={p._id} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', background: isLinked ? '#dcfce7' : '#f1f5f9', padding: '6px 12px', border: `2px solid ${isLinked ? '#22c55e' : 'var(--c-border)'}` }}>
                    <input type="checkbox" checked={isLinked} onChange={() => handleTogglePack(p._id)} disabled={saving} />
                    <span style={{ fontSize: 13, fontWeight: isLinked ? 600 : 400 }}>{p.name} ({p.runtime})</span>
                  </label>
                );
              })}
            </div>
            {saving && <span style={{ fontSize: 12, color: 'var(--c-text-muted)' }}>Saving...</span>}
          </div>
        )}

        {/* Display linked packs contents read-only */}
        {linkedPacks.length > 0 && (
          <div style={{ marginTop: 20 }}>
            {linkedPacks.map(pack => (
              <div key={pack._id} style={{ marginBottom: 20, padding: 16, background: '#f8fafc', border: '2px solid var(--c-border)' }}>
                <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12, color: 'var(--c-blue)' }}>Inherited from {pack.name}</h4>
                <SectionGroup title="MODS" icon="⚙️" items={pack.mods} arrayName="mods" readOnly />
                <SectionGroup title="RESOURCE PACKS" icon="🎨" items={pack.resourcePacks} arrayName="resourcePacks" readOnly />
                <SectionGroup title="SHADERS" icon="✨" items={pack.shaders} arrayName="shaders" readOnly />
                
                {(!pack.mods?.length && !pack.resourcePacks?.length && !pack.shaders?.length) && (
                  <div style={{ fontSize: 11, color: 'var(--c-text-muted)' }}>This pack is empty.</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* CUSTOM OVERRIDES SECTION */}
      <div className="pixel-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h3 className="pixel-title" style={{ fontSize: 18, marginBottom: 4 }}>Custom Server Overrides</h3>
            <p style={{ fontSize: 12, color: 'var(--c-text-muted)', margin: 0 }}>
              Add extra client mods, resource packs, or shaders specific to this server. These will be merged with the Client Pack above.
            </p>
          </div>
          <button className="pixel-btn pixel-btn-blue" onClick={() => setShowModal(true)}>
            + Add Custom Mod / RP
          </button>
        </div>

        <div style={{ maxHeight: 350, overflowY: 'auto' }}>
          <SectionGroup title="CUSTOM MODS" icon="⚙️" items={server.clientMods || []} arrayName="clientMods" />
          <SectionGroup title="CUSTOM RESOURCE PACKS" icon="🎨" items={server.clientResourcePacks || []} arrayName="clientResourcePacks" />
          <SectionGroup title="CUSTOM SHADERS" icon="✨" items={server.clientShaders || []} arrayName="clientShaders" />
          
          {(!(server.clientMods?.length) && !(server.clientResourcePacks?.length) && !(server.clientShaders?.length)) && (
            <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--c-text-muted)' }}>
              <div style={{ fontSize: 28, marginBottom: 6 }}>📭</div>
              <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 9 }}>NO CUSTOM OVERRIDES</div>
            </div>
          )}
        </div>
      </div>

      {/* -- ADD MODULE MODAL (Copied from ServerMods) -- */}
      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
          onClick={e => { if (e.target === e.currentTarget) closeModal(); }}>
          <div className="pixel-panel" style={{ width: '100%', maxWidth: 700, maxHeight: '88vh', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>

            <div style={{ padding: '14px 18px', borderBottom: '4px solid var(--c-border)', background: 'var(--c-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
              <span style={{ fontFamily: 'var(--font-pixel)', fontSize: 11, color: 'var(--c-white)' }}>🔍 ADD CUSTOM CLIENT MOD / RP</span>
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
                    const targetArray = isShader ? 'clientShaders' : isRp ? 'clientResourcePacks' : 'clientMods';
                    
                    const isInstalled = ((server as any)[targetArray] || []).some((x: any) => x.source === (r.id || r.slug));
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
                              onClick={() => addCustomItem(r)}
                              disabled={isInstalled}
                            >
                              {isInstalled ? '✔ Done' : 'Add'}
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
