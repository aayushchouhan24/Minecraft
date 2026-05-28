import React, { useState } from 'react';
import type { ServerInstance } from '@sherycraft/shared-types';
import { api } from '../../lib/api';

export default function ServerSettings({
  server,
}: {
  server: ServerInstance;
}) {
  const [flags, setFlags] = useState(((server.config as any)?.flags || []).join(' '));
  const [domainSlug, setDomainSlug] = useState(server.subdomain || '');
  const [saving, setSaving] = useState(false);
  const [savingDomain, setSavingDomain] = useState(false);
  const [resetting, setResetting] = useState(false);

  const handleSaveDomain = async () => {
    if (!domainSlug) return;
    setSavingDomain(true);
    try {
      await api.put(`/api/servers/${server._id}/domain`, { subdomain: domainSlug });
      alert('Domain updated successfully! It may take a minute for DNS to propagate.');
    } catch (err: any) {
      alert('Failed to update domain: ' + err.message);
    } finally {
      setSavingDomain(false);
    }
  };

  const handleSaveFlags = async () => {
    setSaving(true);
    try {
      const updatedConfig = { ...((server.config as any) || {}) };
      updatedConfig.flags = flags.split(' ').filter((f: string) => f.trim().length > 0);
      
      await api.patch(`/api/servers/${server._id}`, { config: updatedConfig });
      alert('Flags saved! They will apply on the next server restart.');
    } catch (err: any) {
      alert('Failed to save flags: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleResetWorld = async () => {
    if (!confirm('Are you absolutely sure you want to reset the world? This will delete all player builds, inventories, and progress permanently.')) return;
    
    setResetting(true);
    try {
      await api.post(`/api/servers/${server._id}/reset-world`);
      alert('World reset command sent. The server is restarting and generating a fresh world.');
    } catch (err: any) {
      alert('Failed to reset world: ' + err.message);
    } finally {
      setResetting(false);
    }
  };

  const handleDeleteServer = async () => {
    if (!confirm('Are you absolutely sure you want to permanently delete this server? This will destroy the instance, world, domain, and database record. THIS CANNOT BE UNDONE.')) return;
    
    // In a real app we might want to set a 'deleting' state or redirect immediately.
    // For now we'll just alert and redirect back to dashboard.
    try {
      await api.delete(`/api/servers/${server._id}`);
      alert('Server deleted successfully.');
      window.location.href = '/admin'; // Redirect to dashboard
    } catch (err: any) {
      alert('Failed to delete server: ' + err.message);
    }
  };

  return (
    <div className="pixel-panel">
      <h3 className="pixel-subtitle" style={{ fontSize: 16, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
        <img src="https://minecraft.wiki/images/Invicon_Gear.gif?87d57" alt="" style={{ width: 20, height: 20, objectFit: 'contain', imageRendering: 'pixelated' }} />
        Server Settings
      </h3>
      
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 24 }}>
        <div>
          <label className="pixel-label">Server Domain</label>
          <input type="text" className="pixel-input" disabled value={server.subdomain ? `${server.subdomain}.mk.aayushchouhan.in` : 'Provisioning...'} />
        </div>
        <div>
          <label className="pixel-label">Java Version</label>
          <select className="pixel-input" disabled value="21">
            <option value="21">Java 21 (Default)</option>
            <option value="17">Java 17</option>
            <option value="8">Java 8</option>
          </select>
        </div>
      </div>

        <div style={{ marginBottom: 24, paddingBottom: 24, borderBottom: '2px dashed var(--c-border)' }}>
          <label style={{ display: 'block', fontSize: 10, fontWeight: 700, fontFamily: 'var(--font-pixel)', textTransform: 'uppercase', color: 'var(--c-text-muted)', marginBottom: 8 }}>
            Custom Subdomain
          </label>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input 
              type="text" 
              className="pixel-input" 
              value={domainSlug}
              onChange={(e) => setDomainSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
              placeholder="e.g. my-server"
              style={{ flex: 1, fontFamily: 'var(--font-mono)' }}
            />
            <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--c-text-muted)' }}>.mk.aayushchouhan.in</span>
            <button 
              className="pixel-btn pixel-btn-green"
              onClick={handleSaveDomain}
              disabled={savingDomain || !domainSlug || domainSlug === server.subdomain}
            >
              {savingDomain ? 'Saving...' : 'Update Domain'}
            </button>
          </div>
          <p style={{ fontSize: 12, color: 'var(--c-text-muted)', marginTop: 8, fontFamily: 'var(--font-mono)' }}>
            This will automatically update the Route 53 DNS record for your server.
          </p>
        </div>

        <div style={{ marginBottom: 24 }}>
        <label className="pixel-label">Startup Flags (JVM)</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <textarea 
            className="pixel-input" 
            rows={3} 
            value={flags}
            onChange={e => setFlags(e.target.value)}
            style={{ flexGrow: 1 }}
          />
          <button 
            className="pixel-btn pixel-btn-green" 
            onClick={handleSaveFlags}
            disabled={saving}
          >
            {saving ? 'Saving...' : 'Save Flags'}
          </button>
        </div>
        <div style={{ fontSize: 11, color: 'var(--c-text-muted)', marginTop: 4 }}>
          Flags are injected before the -jar argument. Leave empty to use defaults.
        </div>
      </div>

      <div style={{ marginTop: 24, padding: 16, border: '4px solid var(--c-red)', background: '#fef2f2', boxShadow: 'inset -4px -4px 0 rgba(239,68,68,0.2)' }}>
        <h4 style={{ color: 'var(--c-red)', marginTop: 0 }}>Danger Zone</h4>
        <p style={{ fontSize: 12, marginBottom: 16 }}>Destructive actions that cannot be undone.</p>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <button 
            className="pixel-btn pixel-btn-red" 
            onClick={handleResetWorld}
            disabled={resetting || server.status !== 'running'}
          >
            {resetting ? 'Resetting...' : 'Reset World Data'}
          </button>
          
          <button 
            className="pixel-btn" 
            style={{ background: '#7f1d1d', color: 'white', borderColor: '#450a0a', borderBottomColor: '#250606', borderRightColor: '#250606' }}
            onClick={handleDeleteServer}
          >
            Permanently Delete Server
          </button>
        </div>
        {server.status !== 'running' && <p style={{ fontSize: 11, color: 'var(--c-red)', marginTop: 8 }}>Server must be online to reset the world.</p>}
      </div>
    </div>
  );
}
