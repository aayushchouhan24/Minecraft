import React, { useEffect, useState } from 'react';
import { useLauncherStore } from '../store/launcherStore';
import { apiFetch } from '../lib/api';

interface Pack {
  _id: string;
  manifest: {
    id: string;
    name: string;
    description: string;
    version: string;
    minecraft: string;
    ramRecommendedGb: number;
    server: { ip: string; port: number };
  };
  downloadUrl: string;
  featured: boolean;
}

interface DeltaResponse {
  toDownload: string[];
  toDelete: string[];
  upToDate: boolean;
  downloadUrl: string;
}

type LaunchState = 'idle' | 'syncing' | 'launching' | 'running';

export default function PacksScreen() {
  const { token, ramGb } = useLauncherStore();
  const [packs, setPacks] = useState<Pack[]>([]);
  const [loading, setLoading] = useState(true);
  const [launchState, setLaunchState] = useState<Record<string, LaunchState>>({});
  const [syncProgress, setSyncProgress] = useState<Record<string, number>>({});
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<Pack[]>('/api/packs', {}, token ?? undefined)
      .then(setPacks)
      .catch(() => setError('Failed to load packs. Check your connection.'))
      .finally(() => setLoading(false));
  }, [token]);

  async function handleLaunch(pack: Pack) {
    setError('');
    setLaunchState(prev => ({ ...prev, [pack.manifest.id]: 'syncing' }));
    setSyncProgress(prev => ({ ...prev, [pack.manifest.id]: 0 }));

    try {
      // Step 1: Delta sync check
      const delta = await apiFetch<DeltaResponse>(
        `/api/packs/${pack.manifest.id}/delta`,
        { method: 'POST', body: JSON.stringify({ clientHashes: {} }) },
        token ?? undefined
      );

      if (!delta.upToDate) {
        // Simulate sync progress (real implementation uses Tauri download commands)
        for (let i = 0; i <= 100; i += 10) {
          await new Promise(r => setTimeout(r, 100));
          setSyncProgress(prev => ({ ...prev, [pack.manifest.id]: i }));
        }
      }

      // Step 2: Launch Minecraft via Tauri
      setLaunchState(prev => ({ ...prev, [pack.manifest.id]: 'launching' }));

      try {
        // Dynamic import so web build doesn't break if Tauri isn't available
        const { invoke } = await import('@tauri-apps/api/core');
        await invoke('launch_minecraft', {
          token: token,
          packId: pack.manifest.id,
          serverIp: pack.manifest.server.ip,
          serverPort: pack.manifest.server.port,
          ramGb,
        });
        setLaunchState(prev => ({ ...prev, [pack.manifest.id]: 'running' }));
      } catch {
        // Not in Tauri context (dev mode)
        console.log('[Dev] Would launch:', pack.manifest.id, 'with token:', token?.slice(0, 20) + '…');
        setLaunchState(prev => ({ ...prev, [pack.manifest.id]: 'idle' }));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Launch failed');
      setLaunchState(prev => ({ ...prev, [pack.manifest.id]: 'idle' }));
    }
  }

  const getStateLabel = (packId: string): string => {
    const state = launchState[packId] ?? 'idle';
    const labels = { idle: 'Play', syncing: 'Syncing…', launching: 'Launching…', running: 'Running' };
    return labels[state];
  };

  return (
    <div className="launcher-main">
      <div className="section-title">Available Packs</div>

      {error && <div className="error-box" style={{ marginBottom: 16 }}>{error}</div>}

      {loading ? (
        <div className="empty">
          <div className="empty-icon">⏳</div>
          <div className="empty-title">Loading packs…</div>
        </div>
      ) : packs.length === 0 ? (
        <div className="empty">
          <div className="empty-icon">📦</div>
          <div className="empty-title">No packs available yet</div>
          <p>Check back soon or contact your admin.</p>
        </div>
      ) : (
        packs.map(pack => {
          const state = launchState[pack.manifest.id] ?? 'idle';
          const progress = syncProgress[pack.manifest.id] ?? 0;
          const isBusy = state !== 'idle' && state !== 'running';

          return (
            <div key={pack._id} className="pack-card">
              <div className="pack-card-inner">
                <div className="pack-icon">🎮</div>

                <div className="pack-info">
                  <div className="pack-name">
                    {pack.manifest.name}
                    {pack.featured && (
                      <span style={{ marginLeft: 8, fontSize: 11, color: 'var(--yellow)', fontWeight: 600 }}>
                        ⭐ Featured
                      </span>
                    )}
                  </div>
                  <div className="pack-meta">
                    MC {pack.manifest.minecraft} · {pack.manifest.ramRecommendedGb}GB rec. · v{pack.manifest.version}
                  </div>
                  {isBusy && (
                    <>
                      <div className="progress-bar-wrap">
                        <div className="progress-bar-fill" style={{ width: `${progress}%` }} />
                      </div>
                      <div className="progress-text">{progress}% synced</div>
                    </>
                  )}
                </div>

                <div className="pack-actions">
                  <button
                    className="btn-play"
                    onClick={() => void handleLaunch(pack)}
                    disabled={isBusy || state === 'running'}
                  >
                    {state === 'running' ? '✓ Running' : getStateLabel(pack.manifest.id)}
                  </button>
                  <div className={`status-dot ${state === 'running' ? 'status-online' : state === 'idle' ? 'status-offline' : 'status-syncing'}`}>
                    {state === 'running' ? 'LIVE' : state === 'idle' ? 'READY' : 'BUSY'}
                  </div>
                </div>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}
