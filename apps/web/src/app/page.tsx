import type { Metadata } from 'next';
import Link from 'next/link';
import Navbar from './_components/Navbar';

export const metadata: Metadata = {
  title: 'SheryCraft — Premium Minecraft Network',
  description: 'Premium Minecraft servers with custom modpacks, proximity voice chat, and a thriving community. Build together. Play forever.',
};

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

interface ServerInstance {
  _id: string; status: string;
  manifest: { name: string; description?: string; tier: string; domain: string; };
}

async function fetchData() {
  try {
    const res = await fetch(`${API_URL}/api/servers`, { next: { revalidate: 60 } });
    if (!res.ok) return [];
    const json = await res.json();
    return json.data as ServerInstance[];
  } catch { return []; }
}

export default async function HomePage() {
  const servers = await fetchData();
  const runningCount = servers.filter(s => s.status === 'running').length;

  return (
    <>
      {/* Pixel Clouds Background */}
      <div className="cloud" style={{ top: '10%', left: '5%', width: 120, height: 40 }} />
      <div className="cloud" style={{ top: '15%', left: '8%', width: 80, height: 30, marginTop: -20, marginLeft: 20 }} />
      
      <div className="cloud" style={{ top: '25%', right: '10%', width: 150, height: 50 }} />
      <div className="cloud" style={{ top: '30%', right: '15%', width: 100, height: 40, marginTop: -20, marginLeft: 20 }} />

      <Navbar />

      <div className="pixel-container">
        {/* HERO SECTION */}
        <div style={{ textAlign: 'center', margin: '60px 0' }}>
          <h1 className="pixel-title" style={{ fontSize: 48, marginBottom: 20, lineHeight: 1.3 }}>
            Minecraft<br />
            <span style={{ color: 'var(--c-yellow)' }}>Resource Center</span>
          </h1>
          <p style={{ fontSize: 18, fontWeight: 600, color: 'var(--c-text-muted)', marginBottom: 40, maxWidth: 600, margin: '0 auto 40px' }}>
            Download the launcher, claim your username, and jump into the best custom servers!
          </p>

          <div style={{ display: 'flex', gap: 20, justifyContent: 'center' }}>
            <Link href="/login" className="pixel-btn pixel-btn-green" style={{ fontSize: 16, padding: '16px 32px' }}>
              Create Account
            </Link>
            <a href="#download" className="pixel-btn pixel-btn-blue" style={{ fontSize: 16, padding: '16px 32px' }}>
              Get Launcher
            </a>
          </div>
        </div>

        {/* ACTIVE SERVERS LIST */}
        <div id="servers" className="pixel-panel" style={{ marginBottom: 40 }}>
          <div className="pixel-panel-header">
            <img src="https://minecraft.wiki/images/Diamond_Sword_JE2_BE2.png" alt="Sword" width={24} style={{ imageRendering: 'pixelated' }} />
            <h2 className="pixel-subtitle" style={{ fontSize: 16, margin: 0 }}>Active Servers ({runningCount} Online)</h2>
          </div>

          {servers.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 0' }}>
              <div style={{ fontSize: 40, marginBottom: 16 }}>🌍</div>
              <div className="pixel-subtitle">No servers are currently online</div>
              <div style={{ marginTop: 8, color: 'var(--c-text-muted)' }}>Servers spin up on demand when players join.</div>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 16 }}>
              {servers.map((s) => (
                <div key={s._id} style={{
                  background: 'var(--c-white)',
                  border: '4px solid var(--c-border)',
                  padding: 16,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  boxShadow: '4px 4px 0px rgba(0,0,0,0.05)'
                }}>
                  <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
                    <div style={{ width: 48, height: 48, background: '#e2e8f0', border: '2px solid var(--c-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 24 }}>
                      {s.status === 'running' ? '🟢' : '🔴'}
                    </div>
                    <div>
                      <div className="pixel-subtitle" style={{ marginBottom: 4 }}>{s.manifest.name}</div>
                      <div style={{ fontSize: 14, color: 'var(--c-text-muted)' }}>{s.manifest.tier} tier · {s.manifest.domain}</div>
                    </div>
                  </div>
                  <Link href="/login" className="pixel-btn pixel-btn-green">Join Server</Link>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* LAUNCHER DOWNLOAD SECTION */}
        <div id="download" className="pixel-panel" style={{ marginBottom: 60 }}>
          <div className="pixel-panel-header">
            <img src="https://minecraft.wiki/images/Chest_JE3_BE2.png" alt="Chest" width={24} style={{ imageRendering: 'pixelated' }} />
            <h2 className="pixel-subtitle" style={{ fontSize: 16, margin: 0 }}>Download Launcher</h2>
          </div>

          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 300px' }}>
              <p style={{ fontWeight: 600, marginBottom: 16 }}>
                The SheryCraft Launcher handles mod downloads, updates, and secure login automatically.
              </p>
              <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 24 }}>
                <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>✅ Auto-updates mods</li>
                <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>✅ Google Sign-in built-in</li>
                <li style={{ display: 'flex', alignItems: 'center', gap: 8 }}>✅ Performance optimized</li>
              </ul>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 12, flex: '1 1 200px' }}>
              <a href="#" className="pixel-btn pixel-btn-white" style={{ justifyContent: 'flex-start' }}>🪟 Windows (.exe)</a>
              <a href="#" className="pixel-btn pixel-btn-white" style={{ justifyContent: 'flex-start' }}>🍎 macOS (.dmg)</a>
              <a href="#" className="pixel-btn pixel-btn-white" style={{ justifyContent: 'flex-start' }}>🐧 Linux (.AppImage)</a>
            </div>
          </div>
        </div>

      </div>
    </>
  );
}
