'use client';

import React from 'react';
import { TIER_SPECS, type ServerInstance, type TelemetryMetrics, type ServerTier } from '@sherycraft/shared-types';

export default function ServerOverview({
  server,
  currentMetrics
}: {
  server: ServerInstance;
  currentMetrics: TelemetryMetrics;
}) {

  const formatUptime = (seconds?: number) => {
    if (!seconds) return '0s';
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
  };

  const uptimeStr = formatUptime(currentMetrics.uptimeSeconds);
  const idleStr = formatUptime(currentMetrics.idleTimeSeconds);

  const formatBytes = (kbps: number) => {
    if (kbps > 1024) return `${(kbps / 1024).toFixed(1)} MB/s`;
    return `${Math.round(kbps)} KB/s`;
  };

  // Safe checks for RAM/Disk
  const ramPercent = currentMetrics.ramTotalGb > 0 ? (currentMetrics.ramUsedGb / currentMetrics.ramTotalGb) * 100 : 0;
  const diskPercent = currentMetrics.diskTotalGb > 0 ? (currentMetrics.diskUsedGb / currentMetrics.diskTotalGb) * 100 : 0;

  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 24, marginBottom: 24 }}>
        {[
          { label: 'Status', value: (server.status === 'running') ? server.status.replace(/_/g, ' ') : (server.statusMessage || (server.status === 'starting_docker' ? 'starting server' : server.status.replace(/_/g, ' '))), icon: server.status === 'running' ? '🟢' : '⚪', cls: server.status === 'running' ? 'var(--c-green)' : 'var(--c-text)' },
          { label: 'Uptime', value: server.status === 'server_online' ? uptimeStr : 'Offline', icon: '⏱️', cls: 'var(--c-blue)' },
          { label: 'Idle Time', value: idleStr, icon: '💤', cls: 'var(--c-yellow)' },
          { label: 'Players', value: currentMetrics.playerCount, icon: '👥', cls: 'var(--c-blue)' },
          { label: 'TPS', value: currentMetrics.tps.toFixed(1), icon: '⚡', cls: currentMetrics.tps >= 18 ? 'var(--c-green)' : 'var(--c-yellow)' },
          { label: 'CPU Load', value: `${currentMetrics.cpuPercent.toFixed(1)}%`, icon: '🔥', cls: currentMetrics.cpuPercent > 80 ? 'var(--c-red)' : 'var(--c-text)' },
          { label: 'Network In', value: formatBytes(currentMetrics.networkRxKbps), icon: '⬇️', cls: 'var(--c-text)' },
          { label: 'Network Out', value: formatBytes(currentMetrics.networkTxKbps), icon: '⬆️', cls: 'var(--c-text)' },
        ].map(({ label, value, icon, cls }) => (
          <div key={label} className="pixel-panel" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 12, overflow: 'hidden' }}>
            <div style={{ fontSize: 28, flexShrink: 0 }}>{icon}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ 
                fontSize: value?.toString().length > 12 ? 16 : 24, 
                fontWeight: 900, 
                fontFamily: 'var(--font-pixel)', 
                color: cls, 
                textTransform: 'uppercase',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                lineHeight: 1.2
              }} title={value?.toString()}>{value}</div>
              <div style={{ fontSize: 12, fontWeight: 700, fontFamily: 'var(--font-pixel)', textTransform: 'uppercase', color: 'var(--c-text-muted)', marginTop: 4 }}>{label}</div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, marginBottom: 24 }}>
        <div className="pixel-panel" style={{ padding: 24 }}>
          <h3 className="pixel-title" style={{ fontSize: 16, marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
            <span>RAM Usage</span>
            <span style={{ color: ramPercent > 85 ? 'var(--c-red-hover)' : 'var(--c-blue-hover)' }}>{currentMetrics.ramUsedGb.toFixed(1)}GB / {currentMetrics.ramTotalGb.toFixed(1)}GB</span>
          </h3>   
          <div style={{ width: '100%', height: 24, background: 'rgba(0,0,0,0.2)', border: '4px solid var(--c-border)', position: 'relative' }}>
            <div style={{
              height: '100%',
              width: `${Math.min(100, Math.max(0, ramPercent))}%`,
              background: ramPercent > 85 ? 'var(--c-red)' : 'var(--c-blue)',
              transition: 'width 0.5s ease-out'
            }} />
          </div>
        </div>

        <div className="pixel-panel" style={{ padding: 24 }}>
          <h3 className="pixel-title" style={{ fontSize: 16, marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
            <span>Disk Usage</span>
            <span style={{ color: diskPercent > 90 ? 'var(--c-red-hover)' : 'var(--c-yellow-hover)' }}>{currentMetrics.diskUsedGb.toFixed(1)}GB / {currentMetrics.diskTotalGb.toFixed(1)}GB</span>
          </h3>
          <div style={{ width: '100%', height: 24, background: 'rgba(0,0,0,0.2)', border: '4px solid var(--c-border)', position: 'relative' }}>
            <div style={{
              height: '100%',
              width: `${Math.min(100, Math.max(0, diskPercent))}%`,
              background: diskPercent > 90 ? 'var(--c-red)' : 'var(--c-yellow)',
              transition: 'width 0.5s ease-out'
            }} />
          </div>
        </div>
      </div>

      <div className="pixel-panel" style={{ padding: 24 }}>
        <h3 className="pixel-title" style={{ fontSize: 18, marginBottom: 16 }}>Server Info</h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, fontFamily: 'var(--font-pixel)', color: 'var(--c-text-muted)', marginBottom: 8, textTransform: 'uppercase' }}>Engine</div>
            <div style={{ fontSize: 14, fontFamily: 'var(--font-mono)' }}>{((server.config as any)?.loader || 'Custom').toUpperCase()}</div>
          </div>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, fontFamily: 'var(--font-pixel)', color: 'var(--c-text-muted)', marginBottom: 8, textTransform: 'uppercase' }}>MC Version</div>
            <div style={{ fontSize: 14, fontFamily: 'var(--font-mono)' }}>{typeof server.config === 'string' ? 'Unknown' : (server.config as any)?.mincraftversion || 'Unknown'}</div>
          </div>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, fontFamily: 'var(--font-pixel)', color: 'var(--c-text-muted)', marginBottom: 8, textTransform: 'uppercase' }}>Runtime</div>
            <div style={{ fontSize: 14, fontFamily: 'var(--font-mono)' }}>{(server.config as any)?.runtime || 'Java 21'}</div>
          </div>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, fontFamily: 'var(--font-pixel)', color: 'var(--c-text-muted)', marginBottom: 8, textTransform: 'uppercase' }}>Server Specs</div>
            <div style={{ fontSize: 14, fontFamily: 'var(--font-mono)' }}>{TIER_SPECS[(server.config as any)?.tier as ServerTier]?.instanceType || 'Custom'}</div>
          </div>
        </div>
      </div>
    </>
  );
}
