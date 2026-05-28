// @ts-nocheck
import React, { useState } from 'react';

export default function LoginPage({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Login failed');
      localStorage.setItem('vel_token', data.token);
      if (data.user) localStorage.setItem('vel_user', JSON.stringify(data.user));
      onLogin(data.token);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{
      display: 'flex', minHeight: '100vh', fontFamily: "'Open Sans', sans-serif",
      background: '#0f0f0f',
    }}>
      {/* Left panel */}
      <div style={{
        flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center',
        alignItems: 'center', padding: '48px 40px', background: '#141414',
        borderRight: '1px solid #2a2a2a',
      }}>
        <div style={{ marginBottom: 40, textAlign: 'center' }}>
          <img src="/gabriels_logowhite.png" alt="Gabriels" style={{ height: 48, marginBottom: 16 }} />
          <div style={{ color: '#94a3b8', fontSize: 13 }}>Real Estate CRM</div>
        </div>
        <div style={{ width: '100%', maxWidth: 360 }}>
          <h1 style={{ color: '#fff', fontSize: 22, fontWeight: 700, marginBottom: 8 }}>Welcome back</h1>
          <p style={{ color: '#64748b', fontSize: 13, marginBottom: 32 }}>Sign in to your workspace</p>
          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#94a3b8', marginBottom: 6 }}>
                Email
              </label>
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
                autoFocus
                placeholder="you@gabriels.net"
                style={{
                  width: '100%', boxSizing: 'border-box', padding: '10px 12px',
                  background: '#1e1e1e', border: '1px solid #333', borderRadius: 8,
                  color: '#fff', fontSize: 14, outline: 'none',
                  transition: 'border-color .15s',
                }}
                onFocus={e => e.target.style.borderColor = '#5a52e0'}
                onBlur={e => e.target.style.borderColor = '#333'}
              />
            </div>
            <div style={{ marginBottom: 24 }}>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: '#94a3b8', marginBottom: 6 }}>
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                placeholder="••••••••"
                style={{
                  width: '100%', boxSizing: 'border-box', padding: '10px 12px',
                  background: '#1e1e1e', border: '1px solid #333', borderRadius: 8,
                  color: '#fff', fontSize: 14, outline: 'none',
                  transition: 'border-color .15s',
                }}
                onFocus={e => e.target.style.borderColor = '#5a52e0'}
                onBlur={e => e.target.style.borderColor = '#333'}
              />
            </div>
            {error && (
              <div style={{
                marginBottom: 16, padding: '10px 12px', background: 'rgba(239,68,68,.1)',
                border: '1px solid rgba(239,68,68,.3)', borderRadius: 8,
                color: '#f87171', fontSize: 13,
              }}>
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%', padding: '11px 0', background: loading ? '#3d3880' : '#5a52e0',
                color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 600,
                cursor: loading ? 'not-allowed' : 'pointer', transition: 'background .15s',
              }}
            >
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </div>
      </div>

      {/* Right panel */}
      <div style={{
        flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center',
        alignItems: 'center', padding: 48,
        background: 'linear-gradient(135deg, #1a1848 0%, #0f0f0f 100%)',
      }}>
        <div style={{ textAlign: 'center', maxWidth: 400 }}>
          <div style={{
            width: 64, height: 64, borderRadius: 16, background: 'rgba(90,82,224,.2)',
            border: '1px solid rgba(90,82,224,.4)', display: 'flex', alignItems: 'center',
            justifyContent: 'center', margin: '0 auto 24px',
          }}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#5a52e0" strokeWidth="2">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
              <circle cx="9" cy="7" r="4"/>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"/>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"/>
            </svg>
          </div>
          <h2 style={{ color: '#fff', fontSize: 20, fontWeight: 700, marginBottom: 12 }}>
            Velocity CRM
          </h2>
          <p style={{ color: '#64748b', fontSize: 14, lineHeight: 1.6 }}>
            Manage contacts, listings, and activities across your entire real estate portfolio.
          </p>
        </div>
      </div>
    </div>
  );
}
