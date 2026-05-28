import React from 'react';
import type { ServerInstance } from '@sherycraft/shared-types';

export default function ServerPlayers({
  server,
  updateSecurity
}: {
  server: ServerInstance;
  updateSecurity: (patch: any) => Promise<void>;
}) {
  const [newEmail, setNewEmail] = React.useState('');
  const [emailListType, setEmailListType] = React.useState<'whitelist' | 'banlist'>('whitelist');
  const [updating, setUpdating] = React.useState(false);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newEmail) return;
    setUpdating(true);
    const isWhite = emailListType === 'whitelist';
    const currentList = isWhite ? ((server.config as any).security?.whitelistedEmails || []) : ((server.config as any).security?.bannedEmails || []);
    if (!currentList.includes(newEmail)) {
      const payload = isWhite ? { whitelistedEmails: [...currentList, newEmail] } : { bannedEmails: [...currentList, newEmail] };
      await updateSecurity(payload);
    }
    setNewEmail('');
    setUpdating(false);
  }

  async function handleRemove(email: string, isWhite: boolean) {
    setUpdating(true);
    const currentList = isWhite ? ((server.config as any).security?.whitelistedEmails || []) : ((server.config as any).security?.bannedEmails || []);
    const filtered = currentList.filter((e: string) => e !== email);
    const payload = isWhite ? { whitelistedEmails: filtered } : { bannedEmails: filtered };
    await updateSecurity(payload);
    setUpdating(false);
  }

  return (
    <div style={{ opacity: updating ? 0.5 : 1 }}>
      <div className="pixel-panel" style={{ marginBottom: 24 }}>
        <h3 className="pixel-subtitle" style={{ fontSize: 16, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <img src="https://minecraft.wiki/images/Jack_o%27Lantern_%28S%29_BE2.png?e1981" alt="" style={{ width: 20, height: 20, objectFit: 'contain', imageRendering: 'pixelated' }} />
          Access Control
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 24 }}>
          <div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}>
                <div style={{ width: 40, height: 24, background: (server.config as any).security?.enabled ? 'var(--c-green)' : 'var(--c-border)', position: 'relative', border: '2px solid var(--c-border)', transition: '0.2s' }}>
                  <div style={{ position: 'absolute', top: 2, left: (server.config as any).security?.enabled ? 18 : 2, width: 16, height: 16, background: 'var(--c-white)' }}></div>
                </div>
                <div>
                  <div style={{ fontWeight: 600 }}>Security Mode</div>
                  <div style={{ fontSize: 11, color: 'var(--c-text-muted)' }}>Require Pixxo Login</div>
                </div>
                <input type="checkbox" style={{ display: 'none' }} checked={(server.config as any).security?.enabled || false} onChange={(e) => updateSecurity({ enabled: e.target.checked })} />
              </label>
            </div>
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}>
                <div style={{ width: 40, height: 24, background: (server.config as any).security?.whitelistEnabled ? 'var(--c-blue)' : 'var(--c-border)', position: 'relative', border: '2px solid var(--c-border)', transition: '0.2s' }}>
                  <div style={{ position: 'absolute', top: 2, left: (server.config as any).security?.whitelistEnabled ? 18 : 2, width: 16, height: 16, background: 'var(--c-white)' }}></div>
                </div>
                <div>
                  <div style={{ fontWeight: 600 }}>Whitelist Mode</div>
                  <div style={{ fontSize: 11, color: 'var(--c-text-muted)' }}>Only whitelisted players can join</div>
                </div>
                <input type="checkbox" style={{ display: 'none' }} checked={(server.config as any).security?.whitelistEnabled || false} onChange={(e) => updateSecurity({ whitelistEnabled: e.target.checked })} />
              </label>
            </div>

            <form onSubmit={handleAdd} style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
              <select className="pixel-input" value={emailListType} onChange={e => setEmailListType(e.target.value as 'whitelist' | 'banlist')} style={{ width: 120 }}>
                <option value="whitelist">Whitelist</option>
                <option value="banlist">Ban</option>
              </select>
              <input type="email" required placeholder="player@email.com" className="pixel-input" style={{ flex: '1 1 200px' }} value={newEmail} onChange={e => setNewEmail(e.target.value)} />
              <button type="submit" className="pixel-btn pixel-btn-green" disabled={updating}>Add</button>
            </form>
          </div>
          <div>
            <div style={{ marginBottom: 16 }}>
              <div style={{ fontWeight: 600, fontFamily: 'var(--font-pixel)', fontSize: 10 }}>WHITELISTED EMAILS</div>
              {((server.config as any).security?.whitelistedEmails || []).length === 0 ? (
                <div style={{ fontSize: 11, color: 'var(--c-text-muted)' }}>No emails whitelisted.</div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                  {((server.config as any).security?.whitelistedEmails || []).map((email: string) => (
                    <div key={email} style={{ padding: '4px 8px', background: 'var(--c-white)', border: '2px solid var(--c-border)', fontSize: 11, display: 'flex', alignItems: 'center', gap: 8 }}>
                      {email} <button onClick={() => handleRemove(email, true)} style={{ background: 'none', border: 'none', color: 'var(--c-red)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <img src="https://minecraft.wiki/images/Barrier_%28held%29_JE2_BE2.png?c4806" alt="x" width={12} style={{ imageRendering: 'pixelated' }} /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <div style={{ fontWeight: 600, fontFamily: 'var(--font-pixel)', fontSize: 10, color: 'var(--c-red)' }}>BANNED EMAILS</div>
              {((server.config as any).security?.bannedEmails || []).length === 0 ? (
                <div style={{ fontSize: 11, color: 'var(--c-text-muted)' }}>No emails banned.</div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                  {((server.config as any).security?.bannedEmails || []).map((email: string) => (
                    <div key={email} style={{ padding: '4px 8px', background: 'var(--c-white)', border: '2px solid var(--c-red)', fontSize: 11, display: 'flex', alignItems: 'center', gap: 8 }}>
                      {email} <button onClick={() => handleRemove(email, false)} style={{ background: 'none', border: 'none', color: 'var(--c-red)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <img src="https://minecraft.wiki/images/Barrier_%28held%29_JE2_BE2.png?c4806" alt="x" width={12} style={{ imageRendering: 'pixelated' }} /></button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="pixel-panel">
        <h3 className="pixel-subtitle" style={{ fontSize: 16, marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
          <img src="https://minecraft.wiki/images/Jack_o%27Lantern_%28S%29_BE2.png?e1981" alt="" style={{ width: 20, height: 20, objectFit: 'contain', imageRendering: 'pixelated' }} />
          Online Players
        </h3>
        <p style={{ color: 'var(--c-text-muted)' }}>Player management (Kick/Ban in-game players) is coming soon.</p>
      </div>
    </div>
  );
}
