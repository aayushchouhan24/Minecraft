import React from 'react';
import { useLauncherStore } from '../store/launcherStore';

export default function SettingsScreen() {
  const { ramGb, setRamGb, javaPath, setJavaPath, user } = useLauncherStore();

  const RAM_OPTIONS = [2, 4, 6, 8, 12, 16];

  return (
    <div className="launcher-main">
      <div className="section-title">Settings</div>

      {/* RAM Allocation */}
      <div className="settings-row">
        <div>
          <div className="settings-label">Allocated RAM</div>
          <div className="settings-sub">Memory given to Minecraft. Recommended: 6–8GB</div>
        </div>
        <select
          className="settings-input"
          value={ramGb}
          onChange={e => setRamGb(parseInt(e.target.value, 10))}
          style={{ cursor: 'pointer' }}
        >
          {RAM_OPTIONS.map(gb => (
            <option key={gb} value={gb}>{gb}GB</option>
          ))}
        </select>
      </div>

      {/* Java Path */}
      <div className="settings-row">
        <div>
          <div className="settings-label">Java Path Override</div>
          <div className="settings-sub">Leave blank to use the bundled JDK 21</div>
        </div>
        <input
          type="text"
          className="settings-input"
          value={javaPath}
          onChange={e => setJavaPath(e.target.value)}
          placeholder="Auto"
        />
      </div>

      {/* Account Info */}
      <div className="settings-row">
        <div>
          <div className="settings-label">Logged In As</div>
          <div className="settings-sub">{user?.username ?? '—'}</div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {user?.permissions.map(p => (
            <span key={p} style={{ fontSize: 11, fontWeight: 600, background: 'var(--accent-glow)', color: 'var(--accent-2)', padding: '3px 10px', borderRadius: 100, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              {p}
            </span>
          ))}
        </div>
      </div>

      {/* Version Info */}
      <div className="settings-row">
        <div>
          <div className="settings-label">Launcher Version</div>
          <div className="settings-sub">SheryCraft Launcher</div>
        </div>
        <div style={{ color: 'var(--text-3)', fontFamily: 'monospace', fontSize: 13 }}>v1.0.0</div>
      </div>
    </div>
  );
}
