import React, { useState, useRef, useCallback } from 'react';
import type { ServerInstance } from '@sherycraft/shared-types';
import { api } from '../../../lib/api';

interface ResourcePack {
  id: string;
  name: string;
  description: string;
  packFormat: number;
  sha1: string;
  url: string;
  s3Key?: string | null;
  required: boolean;
  size: number;
  hasIcon: boolean;
  uploadedAt: string;
  source?: string;
}

export default function ServerResourcePacks({
  server,
  setServer
}: {
  server: ServerInstance;
  setServer: React.Dispatch<React.SetStateAction<ServerInstance | null>>;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [urlName, setUrlName] = useState('');
  const [importing, setImporting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resourcePacks: ResourcePack[] = (server.manifest as any).resourcePacks || [];

  function formatBytes(bytes: number) {
    if (!bytes) return 'Unknown size';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }

  function getPackFormatLabel(format: number) {
    const labels: Record<number, string> = {
      1: '1.6–1.8', 2: '1.9–1.10', 3: '1.11–1.12', 4: '1.13–1.14',
      5: '1.15–1.16.1', 6: '1.16.2–1.16.5', 7: '1.17', 8: '1.18',
      9: '1.19–1.19.2', 10: '1.19.3', 11: '1.19.4', 12: '1.20', 13: '1.20.2',
      15: '1.20.3–1.20.4', 22: '1.20.5–1.21', 34: '1.21.1',
    };
    return labels[format] ? `v${format} (MC ${labels[format]})` : format ? `v${format}` : 'Unknown';
  }

  async function uploadPack(file: File) {
    if (!file.name.endsWith('.zip')) {
      setError('Resource packs must be .zip files');
      return;
    }
    if (file.size > 200 * 1024 * 1024) {
      setError('File too large (max 200 MB)');
      return;
    }

    setError('');
    setUploading(true);
    setUploadProgress(0);

    // Simulate progress while uploading
    const progressInterval = setInterval(() => {
      setUploadProgress(p => Math.min(p + 10, 85));
    }, 300);

    try {
      const formData = new FormData();
      formData.append('file', file);
      const res: any = await api.post(`/api/servers/${server.manifest.id}/resource-packs`, formData);
      if (res.data?.data) setServer(res.data.data);
      setUploadProgress(100);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Upload failed');
    } finally {
      clearInterval(progressInterval);
      setTimeout(() => { setUploading(false); setUploadProgress(0); }, 500);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function importFromUrl() {
    if (!urlInput.trim()) return;
    setImporting(true);
    setError('');
    try {
      const res: any = await api.post(`/api/servers/${server.manifest.id}/resource-packs/import-url`, {
        url: urlInput.trim(),
        name: urlName.trim() || undefined,
      });
      if (res.data?.data) setServer(res.data.data);
      setUrlInput('');
      setUrlName('');
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Import failed');
    } finally {
      setImporting(false);
    }
  }

  async function toggleRequired(pack: ResourcePack) {
    setTogglingId(pack.id);
    try {
      const res: any = await api.put(`/api/servers/${server.manifest.id}/resource-packs/${pack.id}`, {
        required: !pack.required,
      });
      if (res.data?.data) setServer(res.data.data);
    } catch (err: any) {
      setError(err.message || 'Failed to update');
    } finally {
      setTogglingId(null);
    }
  }

  async function deletePack(pack: ResourcePack) {
    if (!confirm(`Remove resource pack "${pack.name}"?`)) return;
    setDeletingId(pack.id);
    try {
      const res: any = await api.delete(`/api/servers/${server.manifest.id}/resource-packs/${pack.id}`);
      if (res.data?.data) setServer(res.data.data);
    } catch (err: any) {
      setError(err.message || 'Failed to delete');
    } finally {
      setDeletingId(null);
    }
  }

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) uploadPack(file);
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {error && (
        <div style={{ background: '#fee2e2', border: '2px solid var(--c-red)', padding: '10px 16px', color: 'var(--c-red)', fontSize: 12, display: 'flex', justifyContent: 'space-between' }}>
          <span>⚠ {error}</span>
          <button onClick={() => setError('')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--c-red)' }}>×</button>
        </div>
      )}

      {/* Upload Zone */}
      <div className="pixel-panel">
        <h3 className="pixel-subtitle" style={{ fontSize: 14, marginBottom: 16 }}>🎨 Resource Packs</h3>

        {/* Drag & Drop */}
        <div
          onDragOver={e => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={onDrop}
          onClick={() => !uploading && fileInputRef.current?.click()}
          style={{
            border: `3px dashed ${dragOver ? 'var(--c-blue)' : 'var(--c-border)'}`,
            padding: '32px 24px',
            textAlign: 'center',
            cursor: uploading ? 'not-allowed' : 'pointer',
            background: dragOver ? 'rgba(59,130,246,0.05)' : '#f8fafc',
            transition: 'all 0.15s',
            marginBottom: 16,
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".zip"
            style={{ display: 'none' }}
            onChange={e => { const f = e.target.files?.[0]; if (f) uploadPack(f); }}
          />

          {uploading ? (
            <div>
              <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 11, marginBottom: 12 }}>⬆ UPLOADING...</div>
              <div style={{ background: '#e2e8f0', height: 10, borderRadius: 0, overflow: 'hidden', border: '2px solid var(--c-border)' }}>
                <div style={{ height: '100%', background: 'var(--c-blue)', width: `${uploadProgress}%`, transition: 'width 0.3s' }} />
              </div>
              <div style={{ marginTop: 6, fontSize: 11, color: 'var(--c-text-muted)' }}>{uploadProgress}%</div>
            </div>
          ) : (
            <>
              <div style={{ fontSize: 36, marginBottom: 8 }}>🗂️</div>
              <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 11, marginBottom: 4 }}>
                {dragOver ? 'DROP TO UPLOAD' : 'DRAG & DROP .ZIP'}
              </div>
              <div style={{ fontSize: 11, color: 'var(--c-text-muted)' }}>
                or click to browse · must contain <code>pack.mcmeta</code> · max 200 MB
              </div>
            </>
          )}
        </div>

        {/* Remote URL Import */}
        <div style={{ borderTop: '2px solid var(--c-border)', paddingTop: 16 }}>
          <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 10, color: 'var(--c-text-muted)', marginBottom: 8 }}>🔗 IMPORT FROM URL</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              type="text"
              className="pixel-input"
              placeholder="Pack name (optional)"
              value={urlName}
              onChange={e => setUrlName(e.target.value)}
              style={{ width: 160, flexShrink: 0 }}
            />
            <input
              type="url"
              className="pixel-input"
              placeholder="https://example.com/mypack.zip"
              value={urlInput}
              onChange={e => setUrlInput(e.target.value)}
              style={{ flex: 1, minWidth: 200 }}
              onKeyDown={e => { if (e.key === 'Enter') importFromUrl(); }}
            />
            <button
              className="pixel-btn pixel-btn-blue"
              style={{ padding: '8px 16px', fontSize: 10, flexShrink: 0 }}
              onClick={importFromUrl}
              disabled={importing || !urlInput.trim()}
            >
              {importing ? '...' : 'Import'}
            </button>
          </div>
        </div>
      </div>

      {/* Installed Packs */}
      {resourcePacks.length === 0 ? (
        <div className="pixel-panel" style={{ textAlign: 'center', padding: '32px 0' }}>
          <div style={{ fontSize: 36, marginBottom: 8 }}>📦</div>
          <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 10, color: 'var(--c-text-muted)' }}>NO RESOURCE PACKS</div>
          <div style={{ fontSize: 12, marginTop: 4, color: 'var(--c-text-muted)' }}>Upload a .zip pack above to get started.</div>
        </div>
      ) : (
        <div className="pixel-panel">
          <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 11, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
            INSTALLED PACKS
            <span style={{ background: 'var(--c-border)', padding: '1px 6px', fontSize: 9 }}>{resourcePacks.length}</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {resourcePacks.map((pack) => (
              <div key={pack.id} style={{ border: '2px solid var(--c-border)', padding: '12px 14px', background: 'var(--c-white)', display: 'flex', gap: 12, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                {/* Icon placeholder */}
                <div style={{ width: 44, height: 44, background: pack.hasIcon ? '#e2e8f0' : '#f1f5f9', border: '2px solid var(--c-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>
                  {pack.hasIcon ? '🖼️' : '🎨'}
                </div>

                {/* Info */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 2 }}>{pack.name}</div>
                  {pack.description && (
                    <div style={{ fontSize: 12, color: 'var(--c-text-muted)', marginBottom: 4, wordBreak: 'break-word' }}>{pack.description}</div>
                  )}
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 10, color: 'var(--c-text-muted)', fontFamily: 'var(--font-pixel)' }}>
                    <span style={{ background: '#f1f5f9', padding: '2px 6px', border: '1px solid var(--c-border)' }}>
                      📋 FORMAT: {getPackFormatLabel(pack.packFormat)}
                    </span>
                    <span style={{ background: '#f1f5f9', padding: '2px 6px', border: '1px solid var(--c-border)' }}>
                      💾 {formatBytes(pack.size)}
                    </span>
                    {pack.sha1 && (
                      <span style={{ background: '#f1f5f9', padding: '2px 6px', border: '1px solid var(--c-border)', fontFamily: 'monospace' }}>
                        SHA1: {pack.sha1.slice(0, 12)}...
                      </span>
                    )}
                    {pack.source === 'url' && (
                      <span style={{ background: '#eff6ff', padding: '2px 6px', border: '1px solid #93c5fd', color: '#2563eb' }}>🔗 URL</span>
                    )}
                  </div>

                  {/* server.properties preview */}
                  {pack.url && (
                    <div style={{ marginTop: 8, background: '#111', color: '#6ee7b7', padding: '8px 10px', fontFamily: 'monospace', fontSize: 10, wordBreak: 'break-all', border: '2px solid #333' }}>
                      <div>resource-pack={pack.url}</div>
                      {pack.sha1 && <div>resource-pack-sha1={pack.sha1}</div>}
                      <div>require-resource-pack={pack.required ? 'true' : 'false'}</div>
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flexShrink: 0 }}>
                  <button
                    className={`pixel-btn ${pack.required ? 'pixel-btn-green' : 'pixel-btn-white'}`}
                    style={{ padding: '5px 10px', fontSize: 9 }}
                    onClick={() => toggleRequired(pack)}
                    disabled={togglingId === pack.id}
                    title={pack.required ? 'Click to make optional' : 'Click to make required'}
                  >
                    {togglingId === pack.id ? '...' : pack.required ? '✓ REQUIRED' : '○ OPTIONAL'}
                  </button>
                  {pack.url && (
                    <a
                      href={pack.url}
                      target="_blank"
                      rel="noreferrer"
                      className="pixel-btn pixel-btn-white"
                      style={{ padding: '5px 10px', fontSize: 9, textDecoration: 'none', textAlign: 'center' }}
                    >
                      ↗ CDN URL
                    </a>
                  )}
                  <button
                    className="pixel-btn pixel-btn-red"
                    style={{ padding: '5px 10px', fontSize: 9 }}
                    onClick={() => deletePack(pack)}
                    disabled={deletingId === pack.id}
                  >
                    {deletingId === pack.id ? '...' : '🗑 Remove'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Info box */}
      <div style={{ border: '2px solid var(--c-border)', padding: '12px 16px', background: '#f8fafc', fontSize: 11, color: 'var(--c-text-muted)', lineHeight: 1.6 }}>
        <strong style={{ color: 'var(--c-text)', fontFamily: 'var(--font-pixel)', fontSize: 10 }}>ℹ HOW IT WORKS</strong><br />
        Uploaded packs are hosted on S3 and the CDN URL + SHA1 are automatically injected into
        your server&apos;s <code>server.properties</code> as <code>resource-pack</code>, <code>resource-pack-sha1</code>,
        and <code>require-resource-pack</code>. Required packs force players to download before joining.
      </div>
    </div>
  );
}
