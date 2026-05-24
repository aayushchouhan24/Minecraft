'use client';

import React, { useState } from 'react';
import type { ServerInstance, TelemetryMetrics } from '@sherycraft/shared-types';
import { api } from '../../../lib/api';

export default function ServerOverview({
  server,
  currentMetrics
}: {
  server: ServerInstance;
  currentMetrics: TelemetryMetrics;
}) {
  const [claimSlug, setClaimSlug] = useState(server.manifest.name.toLowerCase().replace(/[^a-z0-9-]/g, ''));
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState('');

  const handleClaim = async () => {
    if (!claimSlug) {return;}
    setClaiming(true);
    setError('');
    try {
      await api.post(`/api/servers/${server.manifest.id}/domain`, { domainSlug: claimSlug });
      // Reload the page to reflect the new domain
      window.location.reload();
    } catch (err: any) {
      setError(err.message || 'Failed to claim domain');
    } finally {
      setClaiming(false);
    }
  };

  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 24, marginBottom: 24 }}>
        {[
          { label: 'Status', value: (server.status === 'running') ? server.status.replace(/_/g, ' ') : (server.statusMessage || (server.status === 'starting_docker' ? 'starting server' : server.status.replace(/_/g, ' '))), icon: server.status === 'running' ? '🟢' : '⚪', cls: server.status === 'running' ? 'var(--c-green)' : 'var(--c-text)' },
          { label: 'TPS', value: currentMetrics.tps.toFixed(1), icon: '⚡', cls: currentMetrics.tps >= 18 ? 'var(--c-green)' : 'var(--c-yellow)' },
          { label: 'CPU Load', value: `${currentMetrics.cpuPercent.toFixed(1)}%`, icon: '🔥', cls: currentMetrics.cpuPercent > 80 ? 'var(--c-red)' : 'var(--c-text)' },
          { label: 'Players', value: currentMetrics.playerCount, icon: '👥', cls: 'var(--c-blue)' },
        ].map(({ label, value, icon, cls }) => (
          <div key={label} className="pixel-panel" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 12, overflow: 'hidden' }}>
            <div style={{ fontSize: 24, flexShrink: 0 }}>{icon}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ 
                fontSize: value?.toString().length > 15 ? 14 : 20, 
                fontWeight: 900, 
                fontFamily: 'var(--font-pixel)', 
                color: cls, 
                textTransform: 'uppercase',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                lineHeight: 1.2
              }} title={value?.toString()}>{value}</div>
              <div style={{ fontSize: 10, fontWeight: 700, fontFamily: 'var(--font-pixel)', textTransform: 'uppercase', color: 'var(--c-text-muted)', marginTop: 4 }}>{label}</div>
            </div>
          </div>
        ))}
      </div>
      
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 24, marginBottom: 24 }}>
        <div className="pixel-panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h3 className="pixel-subtitle" style={{ fontSize: 16 }}>Server Info</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <div style={{ fontSize: 10, color: 'var(--c-text-muted)', fontFamily: 'var(--font-pixel)', textTransform: 'uppercase', marginBottom: 4 }}>Engine</div>
              <div style={{ fontWeight: 600, textTransform: 'capitalize' }}>{server.manifest.runtime || 'Vanilla'}</div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: 'var(--c-text-muted)', fontFamily: 'var(--font-pixel)', textTransform: 'uppercase', marginBottom: 4 }}>MC Version</div>
              <div style={{ fontWeight: 600 }}>{server.manifest.minecraftVersion}</div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: 'var(--c-text-muted)', fontFamily: 'var(--font-pixel)', textTransform: 'uppercase', marginBottom: 4 }}>Runtime</div>
              <div style={{ fontWeight: 600 }}>Java {server.manifest.java || 21}</div>
            </div>
          </div>
        </div>

        <div className="pixel-panel">
        <h3 className="pixel-subtitle" style={{ fontSize: 16, marginBottom: 16 }}>RAM Usage</h3>
        <div style={{ width: '100%', height: 32, background: 'var(--c-border)', position: 'relative', border: '4px solid var(--c-border)' }}>
          <div style={{ 
            position: 'absolute', top: 0, left: 0, height: '100%', 
            background: 'var(--c-green)', 
            width: `${Math.min(100, (currentMetrics.ramUsedGb / (currentMetrics.ramTotalGb || 1)) * 100)}%`,
            transition: 'width 0.5s ease-in-out'
          }}></div>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--c-white)', fontFamily: 'var(--font-pixel)', fontSize: 12, textShadow: '2px 2px 0px rgba(0,0,0,0.6)' }}>
            {currentMetrics.ramUsedGb.toFixed(1)}GB / {currentMetrics.ramTotalGb || server.manifest.ram}GB
          </div>
        </div>
      </div>
      </div>

      {!server.manifest.domain && (
        <div className="pixel-panel" style={{ marginTop: 24, padding: 16 }}>
          <h3 className="pixel-subtitle" style={{ fontSize: 16, marginBottom: 16 }}>Claim Domain</h3>
          <p style={{ color: 'var(--c-text-muted)', fontSize: 12, marginBottom: 16 }}>
            Your server is currently accessible via raw IP. Claim a free subdomain to make it easier for players to join!
          </p>
          {error && <div style={{ color: 'var(--c-red)', fontSize: 12, marginBottom: 12 }}>{error}</div>}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <input
              type="text"
              placeholder="my-cool-server"
              value={claimSlug}
              onChange={e => setClaimSlug(e.target.value)}
              className="pixel-input"
              style={{ flex: 1, minWidth: 150 }}
              disabled={claiming}
            />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 14 }}>.aayushchouhan.in</span>
            <button 
              className="pixel-btn pixel-btn-green" 
              onClick={handleClaim} 
              disabled={claiming || !claimSlug}
            >
              {claiming ? 'CLAIMING...' : 'CLAIM'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
