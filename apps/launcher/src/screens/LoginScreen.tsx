import { useState, useEffect } from 'react';
import { useLauncherStore } from '../store/launcherStore';

export default function LoginScreen() {
  const { setAuth } = useLauncherStore();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if ((window as any).electronAPI) {
      (window as any).electronAPI.onLoginSuccess((data: any) => {
        setAuth(
          {
            _id: data.user._id,
            username: data.user.username,
            permissions: data.user.permissions,
            avatarUrl: data.user.avatarUrl,
          },
          data.token
        );
      });
    }
  }, [setAuth]);

  function handleLogin() {
    setLoading(true);
    if ((window as any).electronAPI) {
      (window as any).electronAPI.login();
    } else {
      console.log('[Dev] Would launch browser login');
      setTimeout(() => setLoading(false), 2000);
    }
  }

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 'calc(100vh - 40px)', padding: 20 }}>
      <div className="card" style={{ maxWidth: 400, width: '100%', textAlign: 'center', padding: '40px 32px' }}>
        
        {/* App Icon */}
        <div style={{ 
          width: 80, height: 80, 
          background: 'var(--c-bg-light)', 
          borderRadius: 20, 
          display: 'flex', alignItems: 'center', justifyContent: 'center', 
          margin: '0 auto 24px',
          boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.05)'
        }}>
          <span style={{ fontSize: '36px', color: 'var(--c-blue)' }}>&#9686;</span>
        </div>

        <h1 style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--c-dark)', marginBottom: 8 }}>SheryCraft</h1>
        <p style={{ color: 'var(--c-gray)', marginBottom: 32, fontSize: '0.95rem' }}>Sign in with your browser to access your launcher.</p>

        <button 
          className="modern-btn"
          onClick={handleLogin}
          style={{ width: '100%', padding: '14px', fontSize: '1rem', justifyContent: 'center' }}
          disabled={loading}
        >
          {loading ? 'WAITING FOR BROWSER...' : 'LOGIN WITH BROWSER'}
        </button>
      </div>
    </div>
  );
}
