import React from 'react';
import { api } from '../../../lib/api';

export default function ServerClientPack({
  pack,
  setPack
}: {
  pack: any;
  setPack: React.Dispatch<React.SetStateAction<any>>;
}) {
  const [uploadingAsset, setUploadingAsset] = React.useState(false);
  const [assetType, setAssetType] = React.useState<'mod'|'plugin'|'resourcepack'|'shader'>('mod');

  if (!pack) return null;

  return (
    <div className="pixel-panel" style={{ marginTop: 24, opacity: uploadingAsset ? 0.5 : 1 }}>
      <h3 className="pixel-subtitle" style={{ fontSize: 16, marginBottom: 16, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <span>📦 Client Pack Settings</span>
        <span style={{ fontSize: 12, color: 'var(--c-text-muted)' }}>ID: {pack.manifest.id}</span>
      </h3>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 24 }}>
        <div>
          <p style={{ fontSize: 12, color: 'var(--c-text-muted)', marginBottom: 16 }}>
            Upload client-side mods, resource packs, or shaders here. These will be automatically synced to players when they join the server.
          </p>
          
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <select className="pixel-input" value={assetType} onChange={e => setAssetType(e.target.value as any)}>
              <option value="mod">Client Mod</option>
              <option value="resourcepack">Resource Pack</option>
              <option value="shader">Shader Pack</option>
            </select>
            
            <input 
              type="file" 
              id="asset-upload" 
              style={{ display: 'none' }}
              accept=".jar,.zip"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                
                setUploadingAsset(true);
                try {
                  const formData = new FormData();
                  formData.append('file', file);
                  formData.append('type', assetType);
                  
                  const res: any = await api.post(`/api/packs/${pack.manifest.id}/assets`, formData);
                  
                  if (res.data) {
                    setPack((prev: any) => ({
                      ...prev,
                      manifest: { ...prev.manifest, assets: res.data }
                    }));
                  }
                } catch (err: any) {
                  alert(err.message || 'Failed to upload asset');
                } finally {
                  setUploadingAsset(false);
                  e.target.value = '';
                }
              }}
            />
            <button 
              className="pixel-btn pixel-btn-blue" 
              onClick={() => document.getElementById('asset-upload')?.click()}
              disabled={uploadingAsset}
              style={{ flex: 1 }}
            >
              {uploadingAsset ? 'Uploading...' : `Upload ${assetType}`}
            </button>
          </div>
        </div>

        <div style={{ borderLeft: '4px solid var(--c-border)', paddingLeft: 24 }}>
          <h4 className="pixel-subtitle" style={{ fontSize: 14 }}>Pack Assets</h4>
          {pack.manifest.assets?.length === 0 && <div style={{ fontSize: 12, color: 'var(--c-text-muted)' }}>No custom assets uploaded.</div>}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {pack.manifest.assets?.map((asset: any) => (
              <div key={asset.filename} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', background: 'var(--c-bg)' }}>
                <span style={{ fontSize: 12 }}>{asset.filename} <span style={{ color: 'var(--c-text-muted)', fontSize: 10 }}>({asset.type})</span></span>
                <button 
                  onClick={async () => {
                    if (!confirm(`Delete ${asset.filename}?`)) return;
                    try {
                      const res: any = await api.delete(`/api/packs/${pack.manifest.id}/assets/${asset.filename}`);
                      if (res.data) {
                        setPack((prev: any) => ({
                          ...prev,
                          manifest: { ...prev.manifest, assets: res.data }
                        }));
                      }
                    } catch (e: any) { alert(e.message); }
                  }} 
                  style={{ background: 'none', border: 'none', color: 'var(--c-red)', cursor: 'pointer', fontWeight: 'bold' }}
                >X</button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
