import { useEffect, useState, Suspense } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { setCredentials } from '../../store/slices/authSlice';
import { useAppDispatch } from '../../store/hooks';

function CallbackHandler() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [params] = useSearchParams();
  const [desktopSuccess, setDesktopSuccess] = useState(false);

  useEffect(() => {
    const token = params.get('token');
    const userB64 = params.get('user');
    const error = params.get('error');

    if (error === 'banned') {
      navigate('/login?error=Your+account+has+been+banned', { replace: true });
      return;
    }

    if (token && userB64) {
      try {
        const user = JSON.parse(atob(userB64)) as {
          _id: string; username: string; email: string;
          role: string; avatarUrl?: string;
        };
        
        dispatch(setCredentials({ user, token }));

        // Check if this was a desktop login flow
        if (localStorage.getItem('sc_desktop_login') === 'true') {
          localStorage.removeItem('sc_desktop_login');
          // Send to the local desktop app server
          fetch('http://127.0.0.1:13337/callback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token, user: userB64 })
          }).then(() => {
            setDesktopSuccess(true);
            setTimeout(() => { window.close(); }, 1500);
          }).catch(() => {
            navigate('/dashboard', { replace: true });
          });
          return;
        }

        if (user.role === 'admin') {
          navigate('/admin', { replace: true });
        } else {
          navigate('/dashboard', { replace: true });
        }
      } catch {
        navigate('/login?error=Auth+failed', { replace: true });
      }
    } else {
      navigate('/login?error=Auth+failed', { replace: true });
    }
  }, [params, navigate, dispatch]);

  if (desktopSuccess) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'var(--c-sky)', fontFamily: 'var(--font-body)', textAlign: 'center', padding: 20 }}>
        <div className="pixel-panel" style={{ maxWidth: 460 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: '#4ade80', border: '4px solid var(--c-border)', width: 64, height: 64, marginBottom: 24 }}>
            <img src="https://minecraft.wiki/images/Grass_Block_JE4.png" alt="Dirt block" width={48} style={{ imageRendering: 'pixelated' }} />
          </div>
          <h1 className="pixel-title" style={{ fontSize: 20, marginBottom: 15, color: 'var(--c-text)', textShadow: 'none' }}>Login Successful!</h1>
          <p style={{ color: 'var(--c-text-muted)', fontWeight: 600, fontSize: 16 }}>You can safely close this tab and return to the launcher.</p>
        </div>
      </div>
    );
  }

  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', height: '100vh', background: '#050a0f',
      gap: 20, color: '#7be07b',
    }}>
      <div style={{
        width: 48, height: 48,
        border: '3px solid #55c94a', borderTopColor: 'transparent',
        borderRadius: '50%', animation: 'spin 0.8s linear infinite',
      }} />
      <div style={{ fontSize: 15, color: '#8ab4c8', letterSpacing: 1 }}>Signing you in…</div>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#050a0f' }}>
        <div style={{ color: '#8ab4c8' }}>Loading…</div>
      </div>
    }>
      <CallbackHandler />
    </Suspense>
  );
}
