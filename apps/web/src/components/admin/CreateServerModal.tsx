import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../../lib/api';
import { TIER_SPECS } from '@sherycraft/shared-types';
import type { ServerTier, ServerRuntime } from '@sherycraft/shared-types';

interface Props { onClose: () => void; onCreated: (serverId?: string) => void; }

export default function CreateServerModal({ onClose, onCreated }: Props) {
  const [name, setName] = useState('');
  const [tier, setTier] = useState<ServerTier>('small');
  const [runtime, setRuntime] = useState<ServerRuntime>('vanilla');
  const [minecraftVersion, setMinecraftVersion] = useState('1.21');
  const [securityMode, setSecurityMode] = useState(false);
  
  const tierRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [tierDropdownOpen, setTierDropdownOpen] = useState(false);
  const [dropdownCoords, setDropdownCoords] = useState({ top: 0, left: 0, width: 0 });
  const [vanillaVersions, setVanillaVersions] = useState<string[]>([]);
  const [arclightVersions, setArclightVersions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('https://launchermeta.mojang.com/mc/game/version_config.json')
      .then(res => res.json())
      .then(data => {
        const releases = data.versions
          .filter((v: any) => v.type === 'release')
          .map((v: any) => v.id);
        
        setVanillaVersions(releases.slice(0, 50));
        
      })
      .catch(err => console.error('Failed to load Mojang versions', err));

    fetch('https://files.hypoglycemia.icu/v1/files/arclight/minecraft')
      .then(res => res.json())
      .then(data => {
        if (data && Array.isArray(data.files)) {
          // The API returns an array of objects with a 'name' property that represents the minecraft version
          // Filter for valid versions (e.g. 1.20, 1.21.1) and reverse sort to show latest first
          const versions = data.files
            .map((f: any) => f.name)
            .filter((v: string) => v && v.match(/^1\.\d+(\.\d+)?$/))
            .sort((a: string, b: string) => b.localeCompare(a, undefined, { numeric: true }));
          
          setArclightVersions(versions);
        }
      })
      .catch(err => console.error('Failed to load Arclight versions', err));
  }, []);

  // Update version when runtime changes
  useEffect(() => {
    if (runtime === 'vanilla' || runtime === 'paper') {setMinecraftVersion(vanillaVersions[0] || '1.21.1');}
    else if (runtime.startsWith('arclight') || runtime === 'forge' || runtime === 'neoforge') {setMinecraftVersion(arclightVersions[0] || '1.21.1');}
  }, [runtime, vanillaVersions, arclightVersions]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const payload = { 
        name, 
        tier, 
        runtime,
        minecraftVersion,
        securityMode
      };
      const res: any = await api.post('/api/servers', payload);
      const serverData = res.data?.data;
      const m = serverData?.manifest;

      console.group(`✨ SERVER DEPLOYED — ${m?.name}`);
      console.log('📦 Runtime & Resources:', { id: m?.id, runtime: m?.loader, mc: m?.mincraftversion, tier: m?.tier, ram: m?.ram });
      console.log('🔧 JVM Flags:', m?.flags);
      console.log('⚙️  Server Configs:', m?.configs);
      console.log('🔌 Plugins:', m?.modules?.filter((x: any) => x.isPlugin));
      console.log('🧩 Mods:', m?.modules?.filter((x: any) => !x.isPlugin));
      console.groupEnd();

      const newServerId = m?.id;
      onCreated(newServerId);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to create server');
    } finally {
      setLoading(false);
    }
  }

  const versions = (runtime === 'vanilla' || runtime === 'paper') ? vanillaVersions : runtime.startsWith('arclight') ? arclightVersions : ['1.20.1'];

  // Handle scroll and click outside to close the dropdown if open
  useEffect(() => {
    function handleScroll(e: Event) {
      if (dropdownRef.current && dropdownRef.current.contains(e.target as Node)) {return;}
      if (tierDropdownOpen) {setTierDropdownOpen(false);}
    }
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && dropdownRef.current.contains(e.target as Node)) {return;}
      if (tierRef.current && tierRef.current.contains(e.target as Node)) {return;}
      if (tierDropdownOpen) {setTierDropdownOpen(false);}
    }
    if (tierDropdownOpen) {
      window.addEventListener('scroll', handleScroll, true);
      window.addEventListener('mousedown', handleClickOutside, true);
    }
    return () => {
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('mousedown', handleClickOutside, true);
    };
  }, [tierDropdownOpen]);

  function handleOpenTierDropdown() {
    if (!tierDropdownOpen && tierRef.current) {
      const rect = tierRef.current.getBoundingClientRect();
      setDropdownCoords({
        top: rect.bottom + window.scrollY,
        left: rect.left + window.scrollX,
        width: rect.width
      });
      setTierDropdownOpen(true);
    } else {
      setTierDropdownOpen(false);
    }
  }

  return (
    <div className="pixel-modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="pixel-modal" style={{ maxWidth: 650 }}>
        <div className="pixel-modal-header">
          <span className="pixel-subtitle" style={{ margin: 0, fontSize: 16 }}>Create New Server</span>
          <button className="pixel-btn pixel-btn-red" onClick={onClose} style={{ padding: '4px 8px', fontSize: 10 }}>X</button>
        </div>

        <div className="pixel-modal-body" style={{ maxHeight: '80vh', overflowY: 'auto' }}>
          <form onSubmit={e => { void handleCreate(e); }}>
            
            <div style={{ marginBottom: 16 }}>
              <label className="pixel-label">Server Type</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {[
                  { id: 'vanilla', name: 'Vanilla', desc: 'Raw Mojang server. Supports all versions. No mods.' },
                  { id: 'paper', name: 'Paper', desc: 'Plugin optimized server. High TPS.' },
                  { id: 'forge', name: 'Forge', desc: 'Classic modding API for Forge mods.' },
                  { id: 'neoforge', name: 'NeoForge', desc: 'Modern fork of Forge. Supports newer mods.' },
                  { id: 'arclight', name: 'Arclight NeoForge', desc: 'Supports Plugins + Mods. Stable versions only.' },
                  { id: 'arclight-optimized', name: 'Arclight Optimized', desc: 'Maximum performance. Pre-installed optimizations.' },
                ].map(r => {
                  const selected = runtime === r.id;
                  return (
                    <div key={r.id} onClick={() => setRuntime(r.id as ServerRuntime)}
                         style={{
                           border: `4px solid ${selected ? 'var(--c-blue)' : 'var(--c-border)'}`,
                           background: selected ? '#eff6ff' : 'var(--c-white)',
                           padding: 8, cursor: 'pointer',
                           boxShadow: selected ? 'inset 4px 4px 0px rgba(0,0,0,0.1)' : 'inset -4px -4px 0px rgba(0,0,0,0.1)'
                         }}>
                      <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 10, textTransform: 'uppercase', marginBottom: 4, color: selected ? 'var(--c-blue-dark)' : 'var(--c-text)' }}>{r.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--c-text-muted)', lineHeight: 1.2 }}>{r.desc}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <label className="pixel-label" htmlFor="srv-name">Server Name</label>
              <input id="srv-name" className="pixel-input" value={name} onChange={e => setName(e.target.value)}
                placeholder="survival, skyblock…" required maxLength={64} />
            </div>

            <div style={{ marginBottom: 16 }}>
              <label className="pixel-label">Minecraft Version</label>
              <select className="pixel-input" value={minecraftVersion} onChange={e => setMinecraftVersion(e.target.value)}>
                {versions.map(v => <option key={v} value={v}>{v}</option>)}
              </select>
            </div>

            <div style={{ marginBottom: 16 }}>
              <label className="pixel-label">Server Tier</label>
              <div style={{ position: 'relative' }}>
                <div 
                  ref={tierRef}
                  onClick={handleOpenTierDropdown}
                  style={{
                    border: '4px solid var(--c-border)',
                    background: 'var(--c-white)',
                    padding: '8px 12px', cursor: 'pointer',
                    boxShadow: 'inset -4px -4px 0px rgba(0,0,0,0.1)',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center'
                  }}>
                  <div>
                    <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 10, textTransform: 'uppercase', marginBottom: 4, color: 'var(--c-blue-dark)' }}>{tier}</div>
                    <div style={{ fontSize: 11, fontWeight: 600 }}>{TIER_SPECS[tier].vcpu} vCPU · {TIER_SPECS[tier].ram} RAM</div>
                    <div style={{ fontSize: 11, color: 'var(--c-text-muted)' }}>${TIER_SPECS[tier].pricePerHour}/hr</div>
                  </div>
                  <div style={{ fontSize: 16 }}>▼</div>
                </div>

                {tierDropdownOpen && typeof document !== 'undefined' && createPortal(
                  <div 
                    ref={dropdownRef}
                    style={{ 
                    position: 'absolute', top: dropdownCoords.top, left: dropdownCoords.left, width: dropdownCoords.width, zIndex: 99999,
                    background: 'var(--c-white)', border: '4px solid var(--c-border)', borderTop: 'none',
                    maxHeight: 250, overflowY: 'auto', boxShadow: '4px 4px 0px rgba(0,0,0,0.2)'
                  }}>
                    {(Object.keys(TIER_SPECS) as ServerTier[]).map(t => {
                      const spec = TIER_SPECS[t];
                      const selected = tier === t;
                      return (
                        <div key={t} 
                             onClick={() => { setTier(t); setTierDropdownOpen(false); }}
                             style={{
                               background: selected ? '#eff6ff' : 'transparent',
                               padding: '8px 12px', cursor: 'pointer',
                               borderBottom: '2px solid var(--c-border)',
                             }}>
                          <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 10, textTransform: 'uppercase', marginBottom: 4, color: selected ? 'var(--c-blue-dark)' : 'var(--c-text)' }}>{t}</div>
                          <div style={{ fontSize: 11, fontWeight: 600 }}>{spec.vcpu} vCPU · {spec.ram} RAM</div>
                          <div style={{ fontSize: 11, color: 'var(--c-text-muted)' }}>${spec.pricePerHour}/hr</div>
                        </div>
                      );
                    })}
                  </div>,
                  document.body
                )}
              </div>
            </div>

            <div style={{ marginBottom: 24 }}>
              <label className="pixel-label">Advanced Settings</label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16, opacity: runtime === 'vanilla' ? 0.5 : 1, pointerEvents: runtime === 'vanilla' ? 'none' : 'auto' }}>
                              
                
                <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}>
                      <div style={{ width: 40, height: 24, background: securityMode ? 'var(--c-green)' : 'var(--c-border)', position: 'relative', border: '2px solid var(--c-border)', transition: '0.2s', flexShrink: 0 }}>
                        <div style={{ position: 'absolute', top: 2, left: securityMode ? 18 : 2, width: 16, height: 16, background: 'var(--c-white)' }}></div>
                      </div>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13, color: securityMode ? 'var(--c-green)' : 'inherit' }}>Security Mode (Require Login)</div>
                        <div style={{ fontSize: 11, color: 'var(--c-text-muted)' }}>Users must authenticate via the SheryCraft Launcher to join. Adds Whitelist support.</div>
                      </div>
                      <input type="checkbox" style={{ display: 'none' }} checked={securityMode} onChange={(e) => setSecurityMode(e.target.checked)} />
                    </label>
                
              </div>
            </div>

            {error && <div style={{ background: '#fef2f2', color: '#b91c1c', padding: 8, border: '2px solid #b91c1c', marginBottom: 16, fontSize: 13, fontWeight: 600 }}>{error}</div>}

            <div style={{ display: 'flex', gap: 12 }}>
              <button type="button" className="pixel-btn pixel-btn-white" onClick={onClose} style={{ flex: 1 }}>Cancel</button>
              <button type="submit" className="pixel-btn pixel-btn-green" disabled={loading} style={{ flex: 2 }}>
                {loading ? 'Provisioning…' : 'Deploy Server'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
