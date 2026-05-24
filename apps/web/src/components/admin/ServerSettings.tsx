import React from 'react';
import type { ServerInstance } from '@sherycraft/shared-types';

export default function ServerSettings({
  server,
}: {
  server: ServerInstance;
}) {
  return (
    <div className="pixel-panel">
      <h3 className="pixel-subtitle" style={{ fontSize: 16, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
        <img src="https://minecraft.wiki/images/Invicon_Gear.gif?87d57" alt="" style={{ width: 20, height: 20, objectFit: 'contain', imageRendering: 'pixelated' }} />
        Server Settings
      </h3>
      
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 24 }}>
        <div>
          <label className="pixel-label">Java Version</label>
          <select className="pixel-input" disabled value="21">
            <option value="21">Java 21 (Default)</option>
            <option value="17">Java 17</option>
            <option value="8">Java 8</option>
          </select>
        </div>
        <div>
          <label className="pixel-label">Server Port</label>
          <input type="text" className="pixel-input" disabled value="25565" />
        </div>
      </div>

      <div style={{ marginTop: 24 }}>
        <label className="pixel-label">Startup Flags (JVM)</label>
        <textarea className="pixel-input" disabled rows={3} value="-Xms4G -Xmx4G -XX:+UseG1GC" />
        <div style={{ fontSize: 11, color: 'var(--c-text-muted)', marginTop: 4 }}>
          Flags are automatically optimized based on Tier ({server.manifest.tier}) by the agent.
        </div>
      </div>

      <div style={{ marginTop: 24, padding: 16, border: '4px solid var(--c-red)', background: '#fef2f2', boxShadow: 'inset -4px -4px 0 rgba(239,68,68,0.2)' }}>
        <h4 style={{ color: 'var(--c-red)', marginTop: 0 }}>Danger Zone</h4>
        <p style={{ fontSize: 12, marginBottom: 16 }}>Destructive actions that cannot be undone.</p>
        <button className="pixel-btn pixel-btn-red" disabled>Reset World Data</button>
      </div>
    </div>
  );
}
