import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
// Read API URL from Vite's import.meta.env
const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

export default function LoginPage() {
  const [params] = useSearchParams();

  const [desktopLoginState, setDesktopLoginState] = useState<'idle' | 'authenticating' | 'success'>('idle');

  useEffect(() => {
    if (params.get('desktop') === 'true') {
      localStorage.setItem('sc_desktop_login', 'true');

      // If already logged in, immediately send token to desktop app
      const existingToken = localStorage.getItem('sc_access_token');
      const existingUserStr = localStorage.getItem('sc_user');
      if (existingToken && existingUserStr) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setDesktopLoginState('authenticating');
        const userB64 = btoa(existingUserStr);
        fetch('http://127.0.0.1:13337/callback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: existingToken, user: userB64 })
        }).then(() => {
          setDesktopLoginState('success');
          // Attempt to close the window automatically
          setTimeout(() => { window.close(); }, 1500);
        }).catch((err) => {
          console.error('Failed to notify launcher', err);
          setDesktopLoginState('idle'); // revert on fail
        });
      }
    }
  }, [params]);

  if (desktopLoginState === 'authenticating' || desktopLoginState === 'success') {
    return (
      <>
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
          <div className="pixel-panel" style={{ maxWidth: 460, width: '100%', textAlign: 'center' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: desktopLoginState === 'success' ? '#4ade80' : '#e2e8f0', border: '4px solid var(--c-border)', width: 64, height: 64, marginBottom: 24 }}>
              <img src="https://minecraft.wiki/images/Grass_Block_JE4.png" alt="Dirt block" width={48} style={{ imageRendering: 'pixelated', opacity: desktopLoginState === 'success' ? 1 : 0.7 }} />
            </div>
            <h1 className="pixel-title" style={{ fontSize: 24, marginBottom: 12, color: 'var(--c-text)', textShadow: 'none' }}>
              {desktopLoginState === 'success' ? 'Login Successful!' : 'Authenticating...'}
            </h1>
            <p style={{ color: 'var(--c-text-muted)', marginBottom: 32, fontWeight: 600 }}>
              {desktopLoginState === 'success' ? 'You can safely close this tab and return to the launcher.' : 'Sending your session to the desktop app...'}
            </p>
          </div>
        </div>
      </>
    );
  }

  return (
    <>

      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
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
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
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
