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
        {err && <div style={{ fontSize: 12, color: '#ef4444' }}>{err}</div>}
        <button type="submit" className="modal-save-btn" disabled={busy} style={{ marginTop: 8 }}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </div>
  );
}
