import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { vApi } from '../api/client';

// Minimal login screen — POSTs /api/auth/login, stores {token, user}
// in the Zustand auth store (which persists to localStorage), then
// redirects to /. Per Jeya's backend brief: the response is
// `{ token: string, user: AuthUser }`. 401 anywhere clears + returns
// here automatically (see api/client.ts).

export default function Login() {
  const nav = useNavigate();
  const login = useAuth((s) => s.login);
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [err,      setErr]      = useState<string | null>(null);
  const [busy,     setBusy]     = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null); setBusy(true);
    try {
      const res = await vApi.login(email, password);
      login(res.token, res.user);
      nav('/', { replace: true });
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : 'Login failed');
    } finally {
      setBusy(false);
    }
  };

  // Dev-mode quick login. The backend currently runs WITHOUT a JWT
  // issuer configured — it expects X-Dev-Org-Id / X-Dev-Agent-Id
  // headers from crm/js/data.js. This button mints a synthetic auth
  // entry so the rest of the app boots without needing /api/auth/login
  // to exist yet. The api-client always sends those dev headers; the
  // synthetic token is harmless in dev (backend ignores Bearer).
  // Production path (real /api/auth/login) stays untouched.
  const devLogin = () => {
    login('dev-token', {
      id: '00000000-0000-0000-0000-000000000002',
      orgId: '00000000-0000-0000-0000-000000000001',
      name: 'Michael Gabriel',
      email: 'mike@velocity.dev',
      role: 'agent',
    });
    nav('/', { replace: true });
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#0f1720' }}>
      <form onSubmit={submit} style={{
        background: '#fff', padding: '32px 36px', borderRadius: 12, width: 360,
        boxShadow: '0 20px 60px rgba(0,0,0,.35)', display: 'flex', flexDirection: 'column', gap: 14,
      }}>
        <div style={{ marginBottom: 6 }}>
          <div style={{ fontSize: 20, fontWeight: 300, letterSpacing: 3, textTransform: 'uppercase', color: '#0f1720' }}>Velocity</div>
          <div style={{ fontSize: 9, fontWeight: 600, letterSpacing: 1.8, textTransform: 'uppercase', color: '#8899aa', marginTop: 2 }}>Real Estate CRM</div>
        </div>
        <label style={{ fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.4px' }}>Email</label>
        <input
          type="email" required autoComplete="email"
          value={email} onChange={(e) => setEmail(e.target.value)}
          style={{ padding: '10px 12px', border: '1px solid #d4d4e8', borderRadius: 6, fontSize: 13, outline: 'none' }}
        />
        <label style={{ fontSize: 11, fontWeight: 600, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.4px' }}>Password</label>
        <input
          type="password" required autoComplete="current-password"
          value={password} onChange={(e) => setPassword(e.target.value)}
          style={{ padding: '10px 12px', border: '1px solid #d4d4e8', borderRadius: 6, fontSize: 13, outline: 'none' }}
        />
        {err && <div style={{ fontSize: 12, color: 'var(--danger)' }}>{err}</div>}
        <button type="submit" className="modal-save-btn" disabled={busy} style={{ marginTop: 8 }}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>

        {/* Dev-mode quick login — gated to dev builds via Vite's
            import.meta.env.DEV. In production builds this whole
            block is dead code and gets tree-shaken out by the bundler. */}
        {import.meta.env.DEV && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '4px 0 0' }}>
              <div style={{ flex: 1, height: 1, background: '#e2e8f0' }} />
              <span style={{ fontSize: 10, color: '#94a3b8', letterSpacing: '.5px', textTransform: 'uppercase' }}>or</span>
              <div style={{ flex: 1, height: 1, background: '#e2e8f0' }} />
            </div>
            <button
              type="button" onClick={devLogin}
              style={{
                height: 36, borderRadius: 6, border: '1px solid #d4d4e8',
                background: '#fff', fontSize: 13, fontWeight: 600, color: 'var(--primary)',
                cursor: 'pointer', fontFamily: "'Open Sans',sans-serif",
                transition: 'all .15s',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; e.currentTarget.style.borderColor = '#a5b4fc'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.borderColor = '#d4d4e8'; }}
            >Continue in Dev Mode</button>
          </>
        )}
      </form>
    </div>
  );
}
