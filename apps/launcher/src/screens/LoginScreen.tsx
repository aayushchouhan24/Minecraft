import React, { useState } from 'react';
import { useLauncherStore } from '../store/launcherStore';
import { apiFetch } from '../lib/api';

interface LoginResponse {
  accessToken: string;
  user: {
    _id: string;
    username: string;
    permissions: string[];
    avatarUrl?: string;
  };
}

export default function LoginScreen() {
  const { setAuth } = useLauncherStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const data = await apiFetch<LoginResponse>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
        headers: { 'x-launcher-version': '1.0.0' },
      });

      setAuth(
        {
          _id: data.user._id,
          username: data.user.username,
          permissions: data.user.permissions,
          avatarUrl: data.user.avatarUrl,
        },
        data.accessToken
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login failed. Check your credentials.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-logo">
          <div className="login-logo-text">SheryCraft</div>
          <div className="login-logo-sub">Launcher v1.0.0</div>
        </div>

        <form onSubmit={handleLogin}>
          <div className="form-field">
            <label htmlFor="email" className="form-label">Email</label>
            <input
              id="email"
              type="email"
              className="form-input"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="your@email.com"
              required
              autoComplete="email"
            />
          </div>

          <div className="form-field">
            <label htmlFor="password" className="form-label">Password</label>
            <input
              id="password"
              type="password"
              className="form-input"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              autoComplete="current-password"
            />
          </div>

          {error && <div className="error-box">{error}</div>}

          <button
            type="submit"
            className="launch-btn"
            disabled={loading}
            style={{ marginTop: 16 }}
          >
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        <p style={{ textAlign: 'center', marginTop: 16, fontSize: 12, color: 'var(--text-3)' }}>
          Don't have an account?{' '}
          <a
            href="https://minecraft.aayushchouhan.in/register"
            style={{ color: 'var(--accent-2)', textDecoration: 'none' }}
          >
            Register on the website →
          </a>
        </p>
      </div>
    </div>
  );
}
