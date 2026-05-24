"use client";

import React, { useState } from 'react';
import type { ServerInstance } from '@sherycraft/shared-types';
import { api } from '../../lib/api';

export default function ServerBackups({
  server,
}: {
  server: ServerInstance;
}) {
  const [loadingAction, setLoadingAction] = useState<string | null>(null);

  const handleManualBackup = async () => {
    if (!confirm('Are you sure you want to trigger a manual backup? This will temporarily suspend world saving while zipping.')) return;
    setLoadingAction('backup');
    try {
      const res: any = await api.post(`/api/servers/${server.manifest.id}/backup/manual`);
      alert(res.data.message);
    } catch (e: any) {
      alert('Error: ' + e.message);
    } finally {
      setLoadingAction(null);
    }
  };

  const handleRestore = async () => {
    if (!confirm('Are you sure you want to restore? If the server is running, all current progress since the last backup will be LOST.')) return;
    setLoadingAction('restore');
    try {
      const res: any = await api.post(`/api/servers/${server.manifest.id}/restore/manual`);
      alert(res.data.message);
    } catch (e: any) {
      alert('Error: ' + e.message);
    } finally {
      setLoadingAction(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div className="pixel-panel">
        <h3 className="pixel-subtitle" style={{ fontSize: 16, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <img src="https://minecraft.wiki/images/Ender_Chest_JE2_BE2.gif?90e80" alt="" style={{ width: 20, height: 20, objectFit: 'contain', imageRendering: 'pixelated' }} />
          Backups &amp; Snapshots
        </h3>

        {server.backupId ? (
          <div style={{ padding: 16, border: '4px solid var(--c-green)', background: '#f0fdf4', marginBottom: 16, boxShadow: 'inset -4px -4px 0 rgba(94,167,54,0.15)' }}>
            <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 10, color: 'var(--c-green)', marginBottom: 4 }}>✅ LATEST BACKUP</div>
            <div style={{ fontWeight: 700, color: 'var(--c-text)', wordBreak: 'break-all' }}>{server.backupId}</div>
            <div style={{ fontSize: 12, color: 'var(--c-text-muted)', marginTop: 4 }}>Created automatically upon server stop.</div>
          </div>
        ) : (
          <div style={{ padding: 32, border: '4px dashed var(--c-border)', marginBottom: 16, textAlign: 'center' }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>💾</div>
            <div style={{ fontFamily: 'var(--font-pixel)', fontSize: 10, color: 'var(--c-text-muted)', marginBottom: 8 }}>NO BACKUPS YET</div>
            <div style={{ fontSize: 12, color: 'var(--c-text-muted)' }}>Backups are created automatically when the server stops.</div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button 
            className="pixel-btn pixel-btn-blue" 
            onClick={handleManualBackup}
            disabled={loadingAction === 'backup' || server.status !== 'running'}
          >
            {loadingAction === 'backup' ? 'TRIGGERING...' : 'TRIGGER MANUAL BACKUP'}
          </button>
          <button 
            className="pixel-btn pixel-btn-white" 
            onClick={handleRestore}
            disabled={loadingAction === 'restore' || !server.backupId}
          >
            {loadingAction === 'restore' ? 'RESTORING...' : 'RESTORE FROM BACKUP'}
          </button>
        </div>
        <div style={{ fontSize: 11, color: 'var(--c-text-muted)', marginTop: 8 }}>
          Manual backups are saved without stopping the server. Restoring while the server is running will reboot it to the latest backup state.
        </div>
      </div>
    </div>
  );
}
