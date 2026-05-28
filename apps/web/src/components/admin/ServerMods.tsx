import React, { useState, useRef, useCallback } from 'react';
import type { ServerInstance } from '@sherycraft/shared-types';
import { api } from '../../lib/api';

type FilterType = 'all' | 'mod' | 'plugin' | 'resourcepack';

interface ResourcePack {
  id: string;
  name: string;
  description: string;
  packFormat: number;
  sha1: string;
  url: string;
  required: boolean;
  size: number;
  hasIcon: boolean;
  uploadedAt: string;
  source?: string;
  projectId?: string;
  provider?: string;
}

export default function ServerMods({
  server,
  setServer
}: {
  server: ServerInstance;
  setServer: React.Dispatch<React.SetStateAction<ServerInstance | null>>;
}) {
  // Modal
  const [showModal, setShowModal] = useState(false);
  const [filter, setFilter] = useState<FilterType>('all');
  const [searchVersion, setSearchVersion] = useState<string>('any');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);

  // Actions
  const [installing, setInstalling] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [rpUploading, setRpUploading] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [urlName, setUrlName] = useState('');
  const [importing, setImporting] = useState(false);
  const [deletingRpId, setDeletingRpId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const rpFileInputRef = useRef<HTMLInputElement>(null);

  const loader = ['paper', 'spigot'].includes((server.config as any).loader) ? 'paper'
    : ['arclight', 'neoforge'].includes((server.config as any).loader) ? 'neoforge'
      : ['forge'].includes((server.config as any).loader) ? 'forge' : '';
  const defaultVersion = (server.config as any).mincraftversion || '1.21.1';

  // Set default search version when modal opens
  React.useEffect(() => {
    if (showModal && searchVersion === 'any' && results.length === 0) {
      setSearchVersion(defaultVersion);
    }
  }, [showModal, defaultVersion, searchVersion, results.length]);

  // Physical files from agent
  const [physicalFiles, setPhysicalFiles] = useState<{
    mods: string[];
    plugins: string[];
    resourcePacks: string[];
  }>({ mods: [], plugins: [], resourcePacks: [] });
  const [deletingPhysical, setDeletingPhysical] = useState<string | null>(null);

  const configId = (server.config as any)?._id;
  const fetchPhysicalFiles = useCallback(async () => {
    if (!configId) return;
    try {
      const res: any = await api.get(`/api/servers/${configId}/files/physical-files`);
      if (res.data?.success && res.data.data) {
        setPhysicalFiles(res.data.data);
      }
    } catch (err) {
      console.error('Failed to fetch physical files:', err);
    }
  }, [configId]);

  React.useEffect(() => {
    fetchPhysicalFiles();
    const interval = setInterval(fetchPhysicalFiles, 5000);
    return () => clearInterval(interval);
  }, [fetchPhysicalFiles]);

  async function deletePhysicalFile(type: 'mod' | 'plugin' | 'resourcepack', filename: string) {
    if (!confirm(`Delete untracked file "${filename}" from the server?`)) { return; }
    setDeletingPhysical(filename);
    try {
      await api.delete(`/api/servers/${(server.config as any)._id}/files/physical-files?type=${type}&filename=${encodeURIComponent(filename)}`);
      // Optimistically update local state
      setPhysicalFiles(prev => ({
        ...prev,
        [type === 'mod' ? 'mods' : type === 'plugin' ? 'plugins' : 'resourcePacks']: prev[
          type === 'mod' ? 'mods' : type === 'plugin' ? 'plugins' : 'resourcePacks'
        ].filter((f: string) => f !== filename)
      }));
    } catch (err: any) {
      alert(err.message || 'Failed to delete file');
    } finally {
      setDeletingPhysical(null);
    }
  }

  const installedModules: any[] = (server.config as any).modules || [];
  const resourcePacks: ResourcePack[] = (server.config as any).resourcePacks || [];

  // Split installed modules
  const installedPlugins = installedModules.filter(m =>
    ['plugin', 'paper', 'spigot', 'bukkit', 'hangar'].includes((m.type || '').toLowerCase())
  );
  const installedMods = installedModules.filter(m =>
    (m.type || '').toLowerCase() === 'mod'
  );
  const installedPresets = installedModules.filter(m => {
    const t = (m.type || '').toLowerCase();
    return !t || (t !== 'mod' && !['plugin', 'paper', 'spigot', 'bukkit', 'hangar'].includes(t) && t !== 'direct');
  });
  const installedDirect = installedModules.filter(m =>
    (m.type || '').toLowerCase() === 'direct'
  );

  // -- Search -------------------------------------------------------------------
  async function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) { return; }
    setSearching(true);
    try {
      if (filter === 'resourcepack') {
        // Search Modrinth resource packs
        const versionParam = searchVersion !== 'any' ? `&minecraftVersions=${searchVersion}` : '';
        const res: any = await api.get(
          `/api/search/minecraft?query=${encodeURIComponent(query)}&types=resourcepack${versionParam}`
        );
        setResults(res.data?.results || res.data || []);
      } else {
        const typeParam = filter !== 'all' ? `&types=${filter}` : '';
        const versionParam = searchVersion !== 'any' ? `&minecraftVersions=${searchVersion}` : '';
        const res: any = await api.get(
          `/api/search/minecraft?query=${encodeURIComponent(query)}${loader ? `&loaders=${loader}` : ''}${versionParam}${typeParam}`
        );
        setResults(res.data?.results || res.data || []);
      }
    } catch (err: any) {
      alert(err.message || 'Search failed');
    } finally {
      setSearching(false);
    }
  }

  async function installModule(mod: any) {
    setInstalling(mod.id);
    const isRp = (mod.type || '').toLowerCase().includes('resource');
    try {
      const updatedConfig = JSON.parse(JSON.stringify(server.config || {}));

      if (isRp) {
        if (!updatedConfig.resourcePacks) updatedConfig.resourcePacks = [];
        updatedConfig.resourcePacks.push({
          id: mod.id,
          name: mod.name,
          projectId: mod.id,
          provider: mod.provider,
          url: mod.url,
          required: false,
          size: 0,
          hasIcon: !!mod.icon
        });
      } else {
        if (!updatedConfig.modules) updatedConfig.modules = [];
        updatedConfig.modules.push({
          type: mod.type || mod.provider,
          projectId: mod.id,
          name: mod.name,
          filename: `${mod.slug || mod.name}.jar`,
          url: mod.url || ''
        });
      }

      // Save to DB
      await api.patch(`/api/servers/${server._id}`, { config: updatedConfig });

      // Tell agent to install live
      if (server.status === 'running' && mod.url) {
        await api.post(`/api/servers/${server._id}/install-mod`, {
          url: mod.url,
          type: isRp ? 'resource' : (mod.type === 'plugin' ? 'plugin' : 'mod'),
          fileName: `${mod.slug || mod.name}.jar`
        }).catch(err => console.error('Agent install failed:', err));
      }

      setServer((prev: any) => ({ ...prev, config: updatedConfig }));
    } catch (err: any) {
      alert('Failed to save mod: ' + err.message);
    } finally {
      setInstalling(null);
    }
  }

  async function uninstallModule(projectId: string) {
    if (!confirm('Uninstall this module?')) return;
    setInstalling(projectId);
    try {
      const updatedConfig = JSON.parse(JSON.stringify(server.config || {}));
      if (updatedConfig.modules) {
        updatedConfig.modules = updatedConfig.modules.filter((m: any) => m.projectId !== projectId && m.name !== projectId);
      }

      await api.patch(`/api/servers/${server._id}`, { config: updatedConfig });

      // We don't delete live from the agent yet to be safe, they can delete it via File Manager or Untracked Files.

      setServer((prev: any) => ({ ...prev, config: updatedConfig }));
    } catch (err: any) {
      alert('Failed to uninstall mod: ' + err.message);
    } finally {
      setInstalling(null);
    }
  }

  // -- Upload JAR / ZIP ---------------------------------------------------------
  async function handleJarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) { return; }

    if (file.name.endsWith('.zip')) {
      await uploadResourcePack(file);
    } else {
      setUploading(true);
      setTimeout(() => {
        setServer((prev: any) => {
          if (!prev) return prev;
          const newServer = JSON.parse(JSON.stringify(prev));
          if (!newServer.config.modules) newServer.config.modules = [];
          newServer.config.modules.push({
            type: 'direct',
            projectId: `upload-${Date.now()}`,
            name: file.name,
            filename: file.name,
            url: ''
          });
          return newServer;
        });
        setUploading(false);
        if (fileInputRef.current) { fileInputRef.current.value = ''; }
      }, 500);
    }
  }

  // -- Upload Resource Pack -----------------------------------------------------
  async function uploadResourcePack(file: File) {
    if (!file.name.endsWith('.zip')) { alert('Resource packs must be .zip files'); return; }
    setRpUploading(true);
    setTimeout(() => {
      setServer((prev: any) => {
        if (!prev) return prev;
        const newServer = JSON.parse(JSON.stringify(prev));
        if (!newServer.config.resourcePacks) newServer.config.resourcePacks = [];
        newServer.config.resourcePacks.push({
          id: `rp-upload-${Date.now()}`,
          name: file.name,
          url: '',
          required: false,
          size: file.size,
          hasIcon: false
        });
        return newServer;
      });
      setTimeout(() => { setRpUploading(false); }, 600);
      if (rpFileInputRef.current) { rpFileInputRef.current.value = ''; }
    }, 1000);
  }

  async function importRpFromUrl() {
    if (!urlInput.trim()) { return; }
    setImporting(true);
    setTimeout(() => {
      setServer((prev: any) => {
        if (!prev) return prev;
        const newServer = JSON.parse(JSON.stringify(prev));
        if (!newServer.config.resourcePacks) newServer.config.resourcePacks = [];
        newServer.config.resourcePacks.push({
          id: `custom-${Date.now()}`,
          name: urlName.trim() || 'Custom Pack',
          url: urlInput.trim(),
          required: false,
          size: 0,
          hasIcon: false
        });
        return newServer;
      });
      setUrlInput(''); setUrlName('');
      setImporting(false);
    }, 500);
  }

  async function toggleRpRequired(pack: ResourcePack) {
    const originalRequired = pack.required;

    // Optimistically update the UI state
    setServer((prev: any) => {
      if (!prev) { return prev; }
      const updatedPacks = (prev.config.resourcePacks || []).map((rp: any) => {
        if (rp.id === pack.id) {
          return { ...rp, required: !originalRequired };
        }
        return rp;
      });
      return {
        ...prev,
        manifest: {
          ...prev.manifest,
          resourcePacks: updatedPacks
        }
      };
    });
  }

  async function deleteRp(pack: ResourcePack) {
    if (!confirm(`Remove "${pack.name}"?`)) { return; }
    setDeletingRpId(pack.id);
    setTimeout(() => {
      setServer((prev: any) => {
        if (!prev) return prev;
        const newServer = JSON.parse(JSON.stringify(prev));
        if (newServer.config.resourcePacks) {
          newServer.config.resourcePacks = newServer.config.resourcePacks.filter((rp: any) => rp.id !== pack.id);
        }
        return newServer;
      });
      setDeletingRpId(null);
    }, 500);
  }



  function closeModal() {
    setShowModal(false); setQuery(''); setResults([]); setFilter('all');
    setUrlInput(''); setUrlName('');
  }

  // Filter results
  const filteredResults = results.filter(r => {
    if (filter === 'all') { return true; }
    if (filter === 'resourcepack') { return (r.type || '').toLowerCase().includes('resource'); }
    if (filter === 'mod') { return (r.type || '').toLowerCase() === 'mod'; }
    if (filter === 'plugin') { return ['plugin', 'paper', 'spigot', 'bukkit', 'hangar'].includes((r.type || '').toLowerCase()); }
    return true;
  });

  function formatBytes(b: number) {
    if (!b) { return ''; }
    if (b < 1024 * 1024) { return `${(b / 1024).toFixed(0)} KB`; }
    return `${(b / 1024 / 1024).toFixed(1)} MB`;
  }



  // -- Module Card --------------------------------------------------------------
  // -- Module Card --------------------------------------------------------------
  function renderModuleCard({ m, i, isRp = false }: { m: any; i: number; isRp?: boolean }) {
    if (isRp) {
      const displayId = m.id;
      return (
        <div key={`${displayId}-${i}`} style={{ border: '2px solid var(--c-border)', padding: '10px 12px', background: 'var(--c-white)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 600, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={m.name}>{m.name}</div>
            <div style={{ fontSize: 9, color: 'var(--c-text-muted)', display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap', marginTop: 2 }}>
              <span><img src="https://minecraft.wiki/images/Painting_JE2_BE2.png" alt="RP" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> RESOURCE PACK</span>
              {m.size > 0 && <span>· {formatBytes(m.size)}</span>}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
            <button className={`pixel-btn ${m.required ? 'pixel-btn-green' : 'pixel-btn-white'}`} style={{ padding: '3px 6px', fontSize: 8 }}
              onClick={() => toggleRpRequired(m)}>
              {m.required ? <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}> <img src="https://minecraft.wiki/images/Lime_Dye_JE2_BE2.png" alt="V" width={12} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> REQ </span> : <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}> <img src="https://minecraft.wiki/images/Light_Gray_Dye_JE2_BE2.png" alt="O" width={12} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> OPT </span>}
            </button>
            <button className="pixel-btn pixel-btn-red" style={{ padding: '3px 8px', fontSize: 10 }}
              onClick={() => deleteRp(m)} disabled={deletingRpId === m.id}>
              {deletingRpId === m.id ? '...' : 'Remove'}
            </button>
          </div>
        </div>
      );
    }

    const displayId = m.projectId || m.name;
    const isPreset = !m.projectId || m.type === 'unresolved';
    const typeBadge = m.type === 'direct'
      ? (m.isPlugin ? <img src="https://minecraft.wiki/images/Repeating_Command_Block_JE4_BE2.png" alt="Plugin" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> : <img src="https://minecraft.wiki/images/Conditional_Impulse_Command_Block.gif?3c6d3" alt="Mod" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} />)
      : isPreset ? <img src="https://minecraft.wiki/images/Chain_Command_Block_JE4_BE2.png" alt="Preset" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> : (m.isPlugin ? <img src="https://minecraft.wiki/images/Repeating_Command_Block_JE4_BE2.png" alt="Plugin" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> : <img src="https://minecraft.wiki/images/Conditional_Impulse_Command_Block.gif?3c6d3" alt="Mod" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} />);
    return (
      <div key={`${displayId}-${i}`} style={{ border: '2px solid var(--c-border)', padding: '10px 12px', background: 'var(--c-white)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontWeight: 600, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={m.filename || m.name}>{m.filename || m.name}</div>
          <div style={{ fontSize: 10, color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>{typeBadge} {isPreset ? 'PRESET' : m.type || 'module'}</div>
        </div>
        <button className="pixel-btn pixel-btn-red" style={{ padding: '3px 8px', fontSize: 10, flexShrink: 0 }}
          onClick={() => uninstallModule(displayId)} disabled={installing === displayId}>
          {installing === displayId ? '...' : 'Remove'}
        </button>
      </div>
    );
  }

  function renderSectionGroup({ title, icon, items, isRp = false }: { title: string; icon: React.ReactNode; items: any[]; isRp?: boolean }) {
    if (items.length === 0) { return null; }
    return (
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 9, color: 'var(--c-text-muted)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
          {icon} {title} <span style={{ background: 'var(--c-border)', color: 'var(--c-white)', padding: '1px 5px', fontSize: 8 }}>{items.length}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 6 }}>
          {items.map((m, i) => renderModuleCard({ m, i, isRp }))}
        </div>
      </div>
    );
  }

  // Untracked files (files on disk but not in DB)
  const normalizeString = (str: string) => {
    return str.toLowerCase().replace(/[^a-z0-9]/g, '');
  };

  const isModuleTracked = (m: any, file: string) => {
    const filename = file.toLowerCase();
    const dbFilename = (m.filename || '').toLowerCase();
    const dbName = (m.name || '').toLowerCase();
    const normPhysical = normalizeString(filename);

    // 1. Direct match on filename
    if (dbFilename && (dbFilename === filename || normalizeString(dbFilename) === normPhysical)) {
      return true;
    }

    // 2. Direct match on normalized name (handles modernfix -> modernfix-neoforge-...)
    const normDbName = normalizeString(dbName);
    if (normPhysical.includes(normDbName) || normDbName.includes(normPhysical)) {
      return true;
    }

    // 3. Match on first word of the name (handles "AuthMe Reloaded" -> AuthMe-...)
    const firstWord = dbName.split(/[\s-_]+/)[0];
    if (firstWord && firstWord.length >= 3) {
      const normFirstWord = normalizeString(firstWord);
      if (normPhysical.includes(normFirstWord)) {
        return true;
      }
      // Handle "EssentialsX" matching "EssentialsC"
      const cleanFirstWord = normFirstWord.replace(/x$/, '');
      if (cleanFirstWord.length >= 5 && normPhysical.includes(cleanFirstWord)) {
        return true;
      }
    }

    return false;
  };

  const untrackedMods = physicalFiles.mods.filter(file => {
    return !installedModules.some(m => isModuleTracked(m, file));
  });

  const untrackedPlugins = physicalFiles.plugins.filter(file => {
    return !installedModules.some(m => isModuleTracked(m, file));
  });

  const untrackedResourcePacks = physicalFiles.resourcePacks.filter(file => {
    return !resourcePacks.some(rp => {
      const rpFilename = `${rp.name.replace(/[^a-zA-Z0-9.-]/g, "_")}.zip`;
      return rpFilename.toLowerCase() === file.toLowerCase() ||
        rp.name?.toLowerCase() === file.toLowerCase() ||
        `${rp.name?.toLowerCase()}.zip` === file.toLowerCase();
    });
  });

  const hasUntracked = untrackedMods.length > 0 || untrackedPlugins.length > 0 || untrackedResourcePacks.length > 0;

  function renderUntrackedSectionGroup({ title, icon, files, type }: { title: string; icon: React.ReactNode; files: string[]; type: 'mod' | 'plugin' | 'resourcepack' }) {
    if (files.length === 0) { return null; }
    return (
      <div style={{ marginBottom: 14 }}>
        <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 9, color: 'var(--c-text-muted)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
          {icon} {title} <span style={{ background: '#f59e0b', color: 'var(--c-white)', padding: '1px 5px', fontSize: 8 }}>{files.length}</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 6 }}>
          {files.map((filename, i) => (
            <div key={`${filename}-${i}`} style={{ border: '2px dashed #f59e0b', padding: '10px 12px', background: '#fffbeb', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: '#b45309' }} title={filename}>{filename}</div>
                <div style={{ fontSize: 9, color: '#d97706', textTransform: 'uppercase', marginTop: 2 }}><img src="https://minecraft.wiki/images/Structure_Void_JE2_BE1.png" alt="Warn" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> UNTRACKED FILE</div>
              </div>
              <button className="pixel-btn pixel-btn-red" style={{ padding: '3px 8px', fontSize: 10, flexShrink: 0 }}
                onClick={() => deletePhysicalFile(type, filename)} disabled={deletingPhysical === filename}>
                {deletingPhysical === filename ? '...' : 'Delete'}
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

      {/* -- INSTALLED MODS & PLUGINS -- */}
      <div className="pixel-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
          <h3 className="pixel-subtitle" style={{ fontSize: 14, margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <img src="https://minecraft.wiki/images/Enchanting_Table.gif?904a7" alt="" style={{ width: 20, height: 20, objectFit: 'contain', imageRendering: 'pixelated' }} />
            Mods, Plugins &amp; Resource Packs
          </h3>
          <button className="pixel-btn pixel-btn-blue" style={{ padding: '7px 14px', fontSize: 10 }} onClick={() => setShowModal(true)}>
            + Add Mod / Plugin / Resource Pack
          </button>
        </div>

        {installedModules.length === 0 && resourcePacks.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--c-text-muted)' }}>
            <div style={{ fontSize: 28, marginBottom: 6 }}><img src="https://minecraft.wiki/images/Chest.gif" alt="Empty" width={32} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /></div>
            <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 9 }}>NONE INSTALLED</div>
          </div>
        ) : (
          <div className="scroll-y-hidden" style={{ maxHeight: 400 }}>
            {renderSectionGroup({ title: "PLUGINS", icon: <img src="https://minecraft.wiki/images/Repeating_Command_Block_JE4_BE2.png" alt="Plugin" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} />, items: installedPlugins })}
            {renderSectionGroup({ title: "MODS", icon: <img src="https://minecraft.wiki/images/Conditional_Impulse_Command_Block.gif?3c6d3" alt="Mod" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} />, items: installedMods })}
            {renderSectionGroup({ title: "RESOURCE PACKS", icon: <img src="https://minecraft.wiki/images/Painting_JE2_BE2.png" alt="RP" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} />, items: resourcePacks, isRp: true })}
            {renderSectionGroup({ title: "UPLOADED", icon: <img src="https://minecraft.wiki/images/Hopper_%28D%29_JE5.png" alt="Upload" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} />, items: installedDirect })}
            {renderSectionGroup({ title: "PRESETS", icon: <img src="https://minecraft.wiki/images/Chain_Command_Block_JE4_BE2.png" alt="Preset" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} />, items: installedPresets })}
          </div>
        )}
      </div>

      {/* -- UNTRACKED SERVER FILES -- */}
      {hasUntracked && (
        <div className="pixel-panel" style={{ border: '4px solid #f59e0b', background: '#fffbeb' }}>
          <div style={{ marginBottom: 14 }}>
            <h3 className="pixel-subtitle" style={{ fontSize: 14, margin: 0, color: '#b45309', display: 'flex', alignItems: 'center', gap: 8 }}>
              <img src="https://minecraft.wiki/images/Structure_Void_JE2_BE1.png" alt="Warn" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> Untracked Server Files
            </h3>
            <p style={{ fontSize: 11, color: '#d97706', margin: '4px 0 0 0', lineHeight: 1.4 }}>
              These files are physically present on the server but are <strong>not registered in the database manifest</strong>.
              They will be wiped when the server is restarted/recreated. Delete them or add them via the database to keep them permanent.
            </p>
          </div>

          <div className="scroll-y-hidden" style={{ maxHeight: 300 }}>
            {renderUntrackedSectionGroup({ title: "UNTRACKED PLUGINS", icon: <img src="https://minecraft.wiki/images/Repeating_Command_Block_JE4_BE2.png" alt="Plugin" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} />, files: untrackedPlugins, type: "plugin" })}
            {renderUntrackedSectionGroup({ title: "UNTRACKED MODS", icon: <img src="https://minecraft.wiki/images/Conditional_Impulse_Command_Block.gif?3c6d3" alt="Mod" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} />, files: untrackedMods, type: "mod" })}
            {renderUntrackedSectionGroup({ title: "UNTRACKED RESOURCE PACKS", icon: <img src="https://minecraft.wiki/images/Painting_JE2_BE2.png" alt="RP" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} />, files: untrackedResourcePacks, type: "resourcepack" })}
          </div>
        </div>
      )}

      {/* -- ADD MODULE MODAL -- */}
      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}
          onClick={e => { if (e.target === e.currentTarget) { closeModal(); } }}>
          <div className="pixel-panel" style={{ width: '100%', maxWidth: 700, maxHeight: '88vh', display: 'flex', flexDirection: 'column', padding: 0, overflow: 'hidden' }}>

            {/* Modal header */}
            <div style={{ padding: '14px 18px', borderBottom: '4px solid var(--c-border)', background: 'var(--c-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
              <span style={{ fontFamily: 'var(--font-pixel)', fontSize: 11, color: 'var(--c-white)', display: 'flex', alignItems: 'center', gap: 6 }}><img src="https://minecraft.wiki/images/Experience_Orb.gif" alt="+" width={14} style={{ imageRendering: 'pixelated' }} /> ADD MOD / PLUGIN / RESOURCE PACK</span>
              <button onClick={closeModal} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-white)', fontSize: 22, lineHeight: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><img src="https://minecraft.wiki/images/Barrier_%28held%29_JE2_BE2.png?c4806" alt="x" width={16} style={{ imageRendering: 'pixelated' }} /></button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>

              {/* Upload jar */}
              <div style={{ border: '3px dashed var(--c-border)', padding: 14, display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', background: '#f8fafc' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 9, marginBottom: 2 }}><img src="https://minecraft.wiki/images/Hopper_%28D%29_JE5.png" alt="Upload" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> UPLOAD .JAR / .ZIP / RESOURCE PACK</div>
                  <div style={{ fontSize: 11, color: 'var(--c-text-muted)' }}>Auto-detected as mod, plugin, or resource pack.</div>
                </div>
                <input ref={fileInputRef} type="file" accept=".jar,.zip" style={{ display: 'none' }} onChange={handleJarUpload} />
                <button className="pixel-btn pixel-btn-green" style={{ padding: '7px 14px', fontSize: 10, flexShrink: 0 }}
                  onClick={() => fileInputRef.current?.click()} disabled={uploading || rpUploading}>
                  {uploading || rpUploading ? <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}> <img src="https://minecraft.wiki/images/Clock_JE3_BE3.gif" alt="Time" width={14} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> Uploading... </span> : <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}> <img src="https://minecraft.wiki/images/Arrow_JE2_BE1.png" alt="Up" width={14} style={{ imageRendering: 'pixelated', verticalAlign: 'middle', transform: 'rotate(-90deg)' }} /> Upload File </span>}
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
                  { id: 'all', label: <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}> <img src="https://minecraft.wiki/images/Grass_Block_JE7_BE6.png" alt="All" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> All </span> },
                  { id: 'plugin', label: <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}> <img src="https://minecraft.wiki/images/Repeating_Command_Block_JE4_BE2.png" alt="Plugin" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> Plugins </span> },
                  { id: 'mod', label: <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}> <img src="https://minecraft.wiki/images/Conditional_Impulse_Command_Block.gif?3c6d3" alt="Mod" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> Mods </span> },
                  { id: 'resourcepack', label: <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}> <img src="https://minecraft.wiki/images/Painting_JE2_BE2.png" alt="RP" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> Resource Packs </span> },
                ] as { id: FilterType; label: React.ReactNode }[]).map(f => (
                  <button key={f.id} onClick={() => { setFilter(f.id); setResults([]); }}
                    className={`pixel-btn ${filter === f.id ? 'pixel-btn-blue' : 'pixel-btn-white'}`}
                    style={{ padding: '6px 12px', fontSize: 9 }}>
                    {f.label}
                  </button>
                ))}
                <div style={{ flex: 1 }} />
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span style={{ fontSize: 10, color: 'var(--c-text-muted)', textTransform: 'uppercase' }}>{loader || 'any'}</span>
                  <select
                    className="pixel-input"
                    style={{ padding: '4px 8px', fontSize: 9, minWidth: 80, height: 26 }}
                    value={searchVersion}
                    onChange={e => { setSearchVersion(e.target.value); setResults([]); }}
                  >
                    <option value="any">Any Version</option>
                    <option value={defaultVersion}>{defaultVersion}</option>
                    <option value="1.21.1">1.21.1</option>
                    <option value="1.21">1.21</option>
                    <option value="1.20.4">1.20.4</option>
                    <option value="1.20.2">1.20.2</option>
                    <option value="1.20.1">1.20.1</option>
                    <option value="1.19.4">1.19.4</option>
                    <option value="1.19.2">1.19.2</option>
                    <option value="1.18.2">1.18.2</option>
                    <option value="1.16.5">1.16.5</option>
                  </select>
                </div>
              </div>

              {/* Search */}
              <form onSubmit={handleSearch} style={{ display: 'flex', gap: 8 }}>
                <input type="text" className="pixel-input" autoFocus
                  placeholder={filter === 'resourcepack' ? 'Search Modrinth resource packs...' : 'Search Modrinth, CurseForge, Hangar, Spigot...'}
                  value={query} onChange={e => setQuery(e.target.value)} style={{ flex: 1 }} />
                <button type="submit" className="pixel-btn pixel-btn-blue" disabled={searching} style={{ flexShrink: 0 }}>
                  {searching ? '...' : 'Search'}
                </button>
              </form>

              {/* URL import inside modal for resource packs */}
              {filter === 'resourcepack' && (
                <div style={{ border: '2px solid var(--c-border)', padding: 12, background: '#f8fafc', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 9, color: 'var(--c-text)' }}><img src="https://minecraft.wiki/images/Lead_JE2_BE2.png" alt="Link" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> IMPORT REMOTE RESOURCE PACK</div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <input type="text" className="pixel-input" placeholder="Pack name" value={urlName} onChange={e => setUrlName(e.target.value)} style={{ width: 140, flexShrink: 0 }} />
                    <input type="url" className="pixel-input" placeholder="https://example.com/pack.zip" value={urlInput} onChange={e => setUrlInput(e.target.value)} style={{ flex: 1, minWidth: 180 }} onKeyDown={e => { if (e.key === 'Enter') { importRpFromUrl(); } }} />
                    <button className="pixel-btn pixel-btn-blue" style={{ padding: '7px 14px', fontSize: 10, flexShrink: 0 }} onClick={importRpFromUrl} disabled={importing || !urlInput.trim()}>
                      {importing ? '...' : 'Import'}
                    </button>
                  </div>
                </div>
              )}

              {/* Results */}
              {filteredResults.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {filteredResults.map((r: any) => {
                    const isRp = (r.type || '').toLowerCase().includes('resource');
                    const isInstalled = isRp
                      ? resourcePacks.some(rp => rp.projectId === r.id || rp.name === r.name)
                      : installedModules.some(m => m.projectId === r.id);
                    return (
                      <div key={`${r.provider}-${r.id}`} style={{ border: '2px solid var(--c-border)', padding: 12, background: 'var(--c-white)', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                        {r.icon
                          ? <img src={r.icon} alt="" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 4, flexShrink: 0 }} />
                          : <div style={{ width: 40, height: 40, background: '#e2e8f0', border: '2px solid var(--c-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 }}>{isRp ? <img src="https://minecraft.wiki/images/Painting_JE2_BE2.png" alt="RP" width={16} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> : <img src="https://minecraft.wiki/images/Book_JE2_BE2.png" alt="Mod" width={24} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} />}</div>
                        }
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
                            <div>
                              <a href={r.url} target="_blank" rel="noreferrer" style={{ fontWeight: 700, color: 'var(--c-blue)', textDecoration: 'none', fontSize: 13 }}>{r.name}</a>
                              <div style={{ fontSize: 10, color: 'var(--c-text-muted)', marginTop: 1, textTransform: 'capitalize' }}>
                                {r.provider} · {r.type} · {(r.downloads || 0).toLocaleString()} dl
                              </div>
                            </div>
                            <button
                              className={`pixel-btn ${isInstalled ? 'pixel-btn-white' : 'pixel-btn-green'}`}
                              style={{ padding: '5px 10px', fontSize: 10, flexShrink: 0 }}
                              onClick={() => installModule(r)}
                              disabled={isInstalled || installing === r.id}
                            >
                              {installing === r.id ? '...' : isInstalled ? <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}> <img src="https://minecraft.wiki/images/Lime_Dye_JE2_BE2.png" alt="V" width={12} style={{ imageRendering: 'pixelated', verticalAlign: 'middle' }} /> Done </span> : 'Install'}
                            </button>
                          </div>
                          {r.description && <div style={{ fontSize: 11, color: 'var(--c-text)', marginTop: 5, wordBreak: 'break-word' }}>{r.description}</div>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {results.length > 0 && filteredResults.length === 0 && (
                <div style={{ textAlign: 'center', padding: 20, color: 'var(--c-text-muted)', fontSize: 12 }}>
                  No {filter === 'resourcepack' ? 'resource packs' : filter + 's'} found. Try switching the filter.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
