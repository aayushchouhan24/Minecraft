import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const [user, setUser] = useState<{ _id: string; username: string; role: string; avatarUrl?: string } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('sc_access_token');
    const rawUser = localStorage.getItem('sc_user');

    if (!token || !rawUser) {
      navigate('/login', { replace: true });
      return;
    }

    try {
      const parsedUser = JSON.parse(rawUser);
      if (parsedUser.role !== 'admin') {
        navigate('/dashboard', { replace: true });
        return;
      }
      setUser(parsedUser);
    } catch {
      navigate('/login', { replace: true });
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  function logout() {
    localStorage.removeItem('sc_access_token');
    localStorage.removeItem('sc_user');
    navigate('/');
  }

  if (loading || !user) {
    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--c-sky)' }}>
        <h1 className="pixel-title">Loading...</h1>
      </div>
    );
  }

  return (
    // Full viewport flex column — navbar fixed, main fills rest
    <div style={{ height: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--c-sky)', overflow: 'hidden' }}>
      {/* Top Navbar — fixed height */}
      <nav className="pixel-navbar" style={{ background: 'var(--c-white)', borderBottom: '4px solid var(--c-border)', padding: '12px 24px', flexWrap: 'wrap', gap: 12, flexShrink: 0 }}>
        <Link to="/" className="pixel-nav-logo">
          <span style={{ fontSize: 24 }}>🌍</span>
          <span className="pixel-title" style={{ fontSize: 16, textShadow: '2px 2px 0px rgba(0,0,0,0.2)', color: 'var(--c-text)' }}>SheryCraft</span>
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="pixel-user-chip" style={{ border: 'none', boxShadow: 'none', padding: 0 }}>
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt={user.username} className="pixel-user-avatar" />
            ) : (
              <div className="pixel-user-avatar">{user.username[0]?.toUpperCase()}</div>
            )}
            <span className="pixel-user-name">{user.username}</span>
          </div>
          <button onClick={logout} className="pixel-btn pixel-btn-red" title="Logout" style={{ padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <img src="https://minecraft.wiki/images/Pale_Oak_Wall_Hanging_Sign_%28S%29_JE3.png?a7550" alt="Sign" width={18} style={{ imageRendering: 'pixelated' }} />
            Logout
          </button>
        </div>
      </nav>

      {/* Main content — flex: 1 fills remaining height, overflow-y for scroll on non-console pages */}
      <main className="pixel-container" style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', paddingTop: 24, paddingBottom: 40, display: 'flex', flexDirection: 'column' }}>
        {children}
      </main>
    </div>
  );
}
