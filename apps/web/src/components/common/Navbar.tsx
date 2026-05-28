import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { logout } from '../../store/slices/authSlice';

export default function Navbar() {
  const user = useAppSelector((state) => state.auth.user);
  const dispatch = useAppDispatch();
  const [mounted, setMounted] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  function handleLogout() {
    dispatch(logout());
    navigate('/');
  }

  const isAdmin = user?.role === 'admin';

  return (
    <nav className="pixel-navbar">
      {/* Logo */}
      <Link to="/" className="pixel-nav-logo">
        <span style={{ fontSize: 24 }}>🌍</span>
        <span className="pixel-title" style={{ fontSize: 16, textShadow: '2px 2px 0px rgba(0,0,0,0.2)' }}>SheryCraft</span>
      </Link>

      {/* Center links */}
      <div className="pixel-nav-links">
        <Link to="/" className="pixel-nav-link">Home</Link>
        <Link to="/admin/servers" className="pixel-nav-link">Servers</Link>
        <Link to="/admin/client-packs" className="pixel-nav-link">Clientpack</Link>
        {mounted && isAdmin && (
          <Link to="/dashboard" className="pixel-nav-link" style={{ color: 'var(--c-blue-dark)', fontWeight: 'bold' }}>
            Dashboard
          </Link>
        )}
      </div>

      {/* Right actions */}
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        {mounted && user ? (
          <>
            <Link to="/dashboard" className="pixel-user-chip">
              {user.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.username}
                  className="pixel-user-avatar"
                />
              ) : (
                <div className="pixel-user-avatar">
                  {user.username[0]?.toUpperCase()}
                </div>
              )}
              <span className="pixel-user-name">{user.username}</span>
            </Link>
            <button onClick={handleLogout} className="pixel-btn pixel-btn-red" title="Logout" style={{ padding: '8px 16px', display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
              <img src="https://minecraft.wiki/images/Pale_Oak_Wall_Hanging_Sign_%28S%29_JE3.png?a7550" alt="Sign" width={18} style={{ imageRendering: 'pixelated' }} />
              Logout
            </button>
          </>
        ) : mounted ? (
          <>
            <Link to="/login" className="pixel-btn pixel-btn-white" style={{ padding: '8px 16px', fontSize: 10 }}>Sign In</Link>
            <Link to="/login" className="pixel-btn pixel-btn-green" style={{ padding: '8px 16px', fontSize: 10 }}>Play Now</Link>
          </>
        ) : null}
      </div>
    </nav>
  );
}
