import type { Metadata } from 'next';
import Link from 'next/link';
import Navbar from '../_components/Navbar';

export const metadata: Metadata = {
  title: 'Sign In — SheryCraft',
  description: 'Sign in to your SheryCraft account with Google. No password needed.',
};

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export default function LoginPage() {
  return (
    <>
      {/* Pixel Clouds Background */}
      <div className="cloud" style={{ top: '10%', left: '5%', width: 120, height: 40 }} />
      <div className="cloud" style={{ top: '15%', left: '8%', width: 80, height: 30, marginTop: -20, marginLeft: 20 }} />
      
      <div className="cloud" style={{ top: '25%', right: '10%', width: 150, height: 50 }} />
      <div className="cloud" style={{ top: '30%', right: '15%', width: 100, height: 40, marginTop: -20, marginLeft: 20 }} />

      <Navbar />

      <div className="pixel-container" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <div className="pixel-panel" style={{ maxWidth: 460, width: '100%', textAlign: 'center' }}>
          
          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: '#e2e8f0', border: '4px solid var(--c-border)', width: 64, height: 64, marginBottom: 24 }}>
            <img src="https://minecraft.wiki/images/Grass_Block_JE4.png" alt="Dirt block" width={48} style={{ imageRendering: 'pixelated' }} />
          </div>

          <h1 className="pixel-title" style={{ fontSize: 24, marginBottom: 12, color: 'var(--c-text)', textShadow: 'none' }}>
            Account Login
          </h1>
          <p style={{ color: 'var(--c-text-muted)', marginBottom: 32, fontWeight: 600 }}>
            Sign in to manage your Minecraft servers and modpacks.
          </p>

          <a href={`${API_URL}/api/auth/google`} className="pixel-btn pixel-btn-white" style={{ width: '100%', padding: '16px', fontSize: 14 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" style={{ marginRight: 8 }}>
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Sign in with Google
          </a>

          <div style={{ marginTop: 24, fontSize: 12, color: 'var(--c-text-muted)' }}>
            No password required. We use secure Google OAuth.
          </div>
        </div>
      </div>
    </>
  );
}
