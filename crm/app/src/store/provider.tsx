// Provider (email/contacts sync) connection state + the Connect modal host.
//
// Open behavior (product spec):
//   • Returning syncer (provider stored, not deliberately disconnected) →
//     silently reconnect on load, NO modal (best experience for daily users).
//   • First run (never connected, intro not yet shown) → open modal ONCE.
//   • Deliberately disconnected → no auto-prompt; the avatar pill + a
//     Sync-Contacts click are the re-entry points.
// In this build "connect" is a MOCK (sets local state + flags) — real OAuth
// is a backend task. Swap connect()/disconnect() for the real flow later.

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import ConnectProviderModal, { type ProviderKey } from '../components/modals/ConnectProviderModal';
import { useAuth } from './auth';

export interface EmailUser { provider: ProviderKey; username?: string; warning?: string; }

interface ProviderCtx {
  emailUser: EmailUser | null;
  connecting: boolean;
  // Brief "syncing" spin on the avatar — fires on a fresh connect and on
  // login/app-entry while connected (when we also pull contacts), then settles
  // to the steady dot. NOT on every reload.
  justConnected: boolean;
  connect: (p: ProviderKey) => void;
  disconnect: () => void;
  openConnect: () => void;
}

const Ctx = createContext<ProviderCtx | null>(null);

export function useProvider(): ProviderCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useProvider must be used within <ProviderProvider>');
  return v;
}

const LS_PROVIDER = 'velocity:syncProvider';
const LS_INTRO = 'velocity:syncIntroShown';
const LS_DISCONNECTED = 'velocity:syncDisconnected';

// window.emailProvider is the real OAuth facade loaded by index.html
// (public/oauth/*.js, ported from port 8000). Absent only if those scripts
// fail to load — connect() then falls back to a local mock so the UI still works.
interface ProviderAccount { name?: string; username?: string; provider?: string; warning?: string }
interface EmailProviderApi {
  connect: (name: string) => Promise<ProviderAccount | null | undefined>;
  disconnect: () => void | Promise<unknown>;
  isConnected?: () => boolean;
  getProviderName?: () => string | null;
  init?: () => Promise<ProviderAccount | null | undefined> | void;
}
const getEP = (): EmailProviderApi | undefined =>
  (window as unknown as { emailProvider?: EmailProviderApi }).emailProvider;

export function ProviderProvider({ children }: { children: ReactNode }) {
  const token = useAuth((s) => s.token);
  // Silent reconnect happens SYNCHRONOUSLY here (not in an effect) so a
  // returning syncer is already "connected" on the first render — otherwise
  // a sync-view auto-open could fire in the gap before the effect runs.
  const [emailUser, setEmailUser] = useState<EmailUser | null>(() => {
    try {
      const prov = localStorage.getItem(LS_PROVIDER);
      const disc = localStorage.getItem(LS_DISCONNECTED);
      if (prov && !disc) return { provider: prov as ProviderKey };
    } catch { /* noop */ }
    return null;
  });
  const [open, setOpen] = useState(false);
  const [connecting, setConnecting] = useState(false);
  // Avatar "syncing" spin. Trigger it on a real connect and on login (token
  // absent→present) while a provider is connected — both moments where we also
  // fetch contacts. It auto-clears after the orbit's ~3.3s run, leaving the dot.
  const [justConnected, setJustConnected] = useState(false);
  const spinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggerSpin = () => {
    setJustConnected(true);
    if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    spinTimerRef.current = setTimeout(() => setJustConnected(false), 3300);
  };
  // Previous auth-token value, to detect the login transition (absent→present)
  // vs a plain reload (already present on mount → no spin).
  const prevTokenRef = useRef(token);

  // First-run only: open the modal once if they've never connected, never
  // dismissed the intro, and didn't deliberately disconnect. Also restore the
  // real provider token session for a returning syncer. Gated on auth so it
  // never pops over the login screen.
  useEffect(() => {
    // Login spin: token went absent→present AND a provider is connected → a
    // brief orbit as we (re)enter and pull. Tracked before the !token guard so
    // a logout (present→absent) still updates the baseline. A reload mounts with
    // the token already present (prevToken === token) → no spin.
    const prevToken = prevTokenRef.current;
    prevTokenRef.current = token;
    if (!prevToken && token && localStorage.getItem(LS_PROVIDER) && !localStorage.getItem(LS_DISCONNECTED)) {
      triggerSpin();
    }
    if (!token) return;
    let cancelled = false;
    // Restore the real provider session. When it resolves with an account,
    // hydrate emailUser with the live username/warning so the avatar menu can
    // show the email tooltip + amber warning state for a returning syncer
    // (the synchronous init above only knew the provider name).
    (async () => {
      try {
        const ep = getEP();
        const acct = await ep?.init?.();
        if (cancelled) return;
        if (acct && acct.provider && !localStorage.getItem(LS_DISCONNECTED)) {
          setEmailUser({ provider: acct.provider as ProviderKey, username: acct.username, warning: acct.warning });
        } else if (ep && !localStorage.getItem(LS_DISCONNECTED) && localStorage.getItem(LS_PROVIDER)) {
          // We optimistically showed "connected" from the stored flag, but the
          // provider session could NOT be restored (token expired overnight and
          // the Google session has lapsed). There's no half-connected state —
          // clear it so the avatar dot disappears and the UI reads "Connect to
          // sync". Reconnecting via the modal re-establishes it; the stale flag
          // is removed so a false dot doesn't reappear on the next load.
          setEmailUser(null);
          try { localStorage.removeItem(LS_PROVIDER); } catch { /* noop */ }
        }
      } catch { /* libs may still be loading — leave the optimistic state */ }
    })();
    try {
      const prov = localStorage.getItem(LS_PROVIDER);
      const disc = localStorage.getItem(LS_DISCONNECTED);
      const intro = localStorage.getItem(LS_INTRO);
      if (!prov && !disc && !intro) {
        setOpen(true);
        localStorage.setItem(LS_INTRO, '1');
      }
    } catch { /* noop */ }
    return () => { cancelled = true; };
  }, [token]);

  // Real OAuth login (Google Identity / MSAL popup) via window.emailProvider.
  // Falls back to a local mock only if the provider scripts didn't load.
  const connect = async (p: ProviderKey) => {
    const ep = getEP();
    setConnecting(true);
    try {
      const acct = ep?.connect ? await ep.connect(p) : null;   // opens the real Google/MS login
      const name = (ep?.getProviderName?.() as ProviderKey) || p;
      setEmailUser({ provider: name, username: acct?.username, warning: acct?.warning });
      localStorage.setItem(LS_PROVIDER, name);
      localStorage.setItem(LS_INTRO, '1');
      localStorage.removeItem(LS_DISCONNECTED);
      triggerSpin();   // celebratory "just connected" orbit
    } catch (e) {
      // Login cancelled / failed (e.g. origin not yet authorized). Stay
      // disconnected; the user can retry from the avatar menu or Sync view.
      console.error('[Provider] connect failed', e);
    } finally {
      setConnecting(false);
    }
  };

  const disconnect = () => {
    try { getEP()?.disconnect?.(); } catch { /* noop */ }
    setEmailUser(null);
    try {
      localStorage.removeItem(LS_PROVIDER);
      localStorage.setItem(LS_DISCONNECTED, '1');           // respect the choice
    } catch { /* noop */ }
  };

  const openConnect = () => setOpen(true);

  return (
    <Ctx.Provider value={{ emailUser, connecting, justConnected, connect, disconnect, openConnect }}>
      {children}
      {open && <ConnectProviderModal onClose={() => setOpen(false)} onConnect={connect} />}
    </Ctx.Provider>
  );
}
