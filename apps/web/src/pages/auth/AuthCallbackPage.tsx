import { useEffect, Suspense } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

function CallbackHandler() {
  const navigate = useNavigate();
  const [params] = useSearchParams();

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
        localStorage.setItem('sc_access_token', token);
        localStorage.setItem('sc_user', JSON.stringify(user));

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
  }, [params, navigate]);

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
