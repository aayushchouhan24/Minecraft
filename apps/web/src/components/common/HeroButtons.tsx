import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

export default function HeroButtons() {
  const [mounted, setMounted] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
    try {
      const user = localStorage.getItem('sc_user');
      if (user) {
        setLoggedIn(true);
        const parsed = JSON.parse(user);
        if (parsed.role === 'admin') setIsAdmin(true);
      }
    } catch {
      // ignore
    }
  }, []);

  if (!mounted) return <div style={{ height: 56 }}></div>;

  return (
    <div style={{ display: 'flex', gap: 20, justifyContent: 'center' }}>
      {!loggedIn ? (
        <Link to="/login" className="pixel-btn pixel-btn-green" style={{ fontSize: 16, padding: '16px 32px' }}>
          Create Account
        </Link>
      ) : (
        <Link to={isAdmin ? "/admin" : "/dashboard"} className="pixel-btn pixel-btn-green" style={{ fontSize: 16, padding: '16px 32px' }}>
          Go to Dashboard
        </Link>
      )}
      <a href="#download" className="pixel-btn pixel-btn-blue" style={{ fontSize: 16, padding: '16px 32px' }}>
        Get Launcher
      </a>
    </div>
  );
}
