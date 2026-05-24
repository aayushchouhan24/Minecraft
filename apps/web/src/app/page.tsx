import type { Metadata } from 'next';
import Navbar from './_components/Navbar';
import HeroButtons from './_components/HeroButtons';

export const metadata: Metadata = {
  title: 'SheryCraft — Premium Minecraft Network',
  description: 'Premium Minecraft servers with custom modpacks, proximity voice chat, and a thriving community. Build together. Play forever.',
};

export default function HomePage() {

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

          <HeroButtons />
        </div>



        {/* LAUNCHER DOWNLOAD SECTION */}
        <div id="download" className="pixel-panel" style={{ marginBottom: 60 }}>
          <div className="pixel-panel-header">
            <img src="https://minecraft.wiki/images/Conditional_Impulse_Command_Block.gif?3c6d3" alt="Chest" width={24} style={{ imageRendering: 'pixelated' }} />
            <h2 className="pixel-subtitle" style={{ fontSize: 16, margin: 0 }}>Download Launcher</h2>
          </div>

          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 300px' }}>
              <p style={{ fontWeight: 600, marginBottom: 20, color: 'var(--c-text-muted)', lineHeight: 1.6 }}>
                The <span style={{ color: 'var(--c-blue)', fontWeight: 700 }}>SheryCraft Launcher</span> handles mod downloads, client updates, and secure authentication automatically.
              </p>
              <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 24, padding: 0 }}>
                <li style={{ display: 'flex', alignItems: 'center', gap: 12, fontWeight: 700, color: 'var(--c-text)' }}>
                  <img src="https://minecraft.wiki/images/Experience_Orb.gif" width={16} alt="*" style={{ imageRendering: 'pixelated' }} />
                  Auto-updates mods & configs
                </li>
                <li style={{ display: 'flex', alignItems: 'center', gap: 12, fontWeight: 700, color: 'var(--c-text)' }}>
                  <img src="https://minecraft.wiki/images/Experience_Orb.gif" width={16} alt="*" style={{ imageRendering: 'pixelated' }} />
                  Secure Google Sign-In built-in
                </li>
                <li style={{ display: 'flex', alignItems: 'center', gap: 12, fontWeight: 700, color: 'var(--c-text)' }}>
                  <img src="https://minecraft.wiki/images/Experience_Orb.gif" width={16} alt="*" style={{ imageRendering: 'pixelated' }} />
                  Performance optimized & lightweight
                </li>
              </ul>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 12, flex: '1 1 200px' }}>
              <a href="#" className="pixel-btn pixel-btn-white" style={{ justifyContent: 'flex-start', display: 'flex', alignItems: 'center', gap: 8 }}>
                <img src="https://minecraft.wiki/images/Nether_Portal_%28EW%29_BE.gif?1ac06" alt="Windows" width={20} style={{ imageRendering: 'pixelated' }} />
                Windows (.exe)
              </a>
              <a href="#" className="pixel-btn pixel-btn-white" style={{ justifyContent: 'flex-start', display: 'flex', alignItems: 'center', gap: 8 }}>
                <img src="https://minecraft.wiki/images/Enchanted_Golden_Apple_JE2_BE2.gif?f4719" alt="macOS" width={20} style={{ imageRendering: 'pixelated' }} />
                macOS (.dmg)
              </a>
              <a href="#" className="pixel-btn pixel-btn-white" style={{ justifyContent: 'flex-start', display: 'flex', alignItems: 'center', gap: 8 }}>
                <img src="https://minecraft.wiki/images/Repeating_Command_Block_JE4_BE2.png" alt="Linux" width={20} style={{ imageRendering: 'pixelated' }} />
                Linux (.AppImage)
              </a>
            </div>
          </div>
        </div>

      </div>
    </>
  );
}
