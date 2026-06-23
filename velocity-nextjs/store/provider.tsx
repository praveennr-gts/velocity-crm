"use client";
// Provider (email/contacts sync) connection state + the Connect modal host.
//
// Open behavior (product spec):
//   • Returning syncer (provider stored, not deliberately disconnected) →
//     silently reconnect on load, NO modal (best experience for daily users).
//   • First run (never connected, intro not yet shown) → open modal ONCE.
//   • Deliberately disconnected → no auto-prompt; the avatar pill + a
//     Sync-Contacts click are the re-entry points.
//
// Ported verbatim from crm/app/src/store/provider.tsx (Mike, PR #29).
// Only import paths changed for the Next.js app.

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import ConnectProviderModal, { type ProviderKey } from '@/components/crm/ConnectProviderModal';
import SyncStatusToast from '@/components/crm/SyncStatusToast';
import { useAuth } from '@/store/crm-auth';
import { vApi } from '@/lib/crm/client';
import { useQueryClient } from '@tanstack/react-query';
import { runAllProviderSync, runCalendarSync, runEmailSync } from '@/lib/crm/providerSync';
import { runContactSync, getContactPushOptIn, setContactPushOptIn } from '@/lib/crm/contactSync';
import ContactPushOptInModal from '@/components/crm/ContactPushOptInModal';

// Bridge consumed by public/oauth/google-serverflow.js (a plain script outside
// the Next module graph). It needs authenticated access to the CRM API; vApi
// already encapsulates the base URL + dev-header / JWT auth, so we expose just
// the three Google OAuth calls on window. Only active when the server flow is
// enabled (VELOCITY_CONFIG.google.serverFlow); inert otherwise.
declare global {
  interface Window {
    __velocityGoogleOAuth?: {
      exchange: (code: string, redirectUri?: string) => Promise<{ connected: boolean; email: string | null }>;
      getToken: () => Promise<{ accessToken: string; expiresAt: string | null } | null>;
      disconnect: () => Promise<void>;
    };
  }
}

export interface EmailUser { provider: ProviderKey; username?: string; warning?: string; }

interface ProviderCtx {
  emailUser: EmailUser | null;
  // False until the post-mount localStorage restore has run. Consumers that
  // act on "not connected" (e.g. auto-opening the Connect modal) must wait for
  // this — emailUser starts null for SSR safety, so checking it before `ready`
  // would wrongly read a connected user as disconnected.
  ready: boolean;
  // True once the async provider-restore has settled. Consumers that auto-open
  // the Connect modal on "not connected" must wait for this, not just `ready`.
  restoreSettled: boolean;
  connecting: boolean;
  justConnected: boolean;
  connect: (p: ProviderKey) => void;
  disconnect: () => void;
  openConnect: () => void;
  // Manual, immediate (loud) sync of all sources — used by the avatar menu's
  // "Sync Now". No-op when no provider is connected.
  syncNow: () => void;
  // Whether CRM contacts push TO the provider (the user's one-time consent).
  // Surfaced as the avatar-menu + Sync-view toggle; the single source of truth
  // that gates every push (instant save + bulk reconcile).
  contactSyncOn: boolean;
  setContactSyncOn: (on: boolean) => void;
  // Show the first-time consent modal (used when a connected, undecided user
  // adds a contact, so they're asked at the moment there's something to push).
  promptContactSync: (count: number) => void;
}

const Ctx = createContext<ProviderCtx | null>(null);

export function useProvider(): ProviderCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useProvider must be used within <ProviderProvider>');
  return v;
}

const LS_PROVIDER    = 'velocity:syncProvider';
const LS_INTRO       = 'velocity:syncIntroShown';
const LS_DISCONNECTED = 'velocity:syncDisconnected';
// Avatar "connecting" orbit duration. The on-connect sync waits this long so the
// spin finishes (and the connected dot settles) before the sync toast appears —
// the two don't display at the same time.
export const SPIN_MS = 3300;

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
  const queryClient = useQueryClient();
  // Live mirror of emailUser, read at kick FIRE time (the on-connect sync is
  // scheduled ~SPIN_MS in the future against the optimistic provider; by the
  // time it fires the real restore may have failed and disconnected us).
  const emailUserRef = useRef<EmailUser | null>(null);
  // One-shot latch for the auth-failure recovery (silent reconnect → retry).
  // Set when we attempt a recovery; reset by a healthy sync. Caps recovery at a
  // single retry so a persistently-dead token can't loop on connect/sync.
  const authRetriedRef = useRef(false);
  // Kick the app-wide background contact sync when a provider connection is
  // confirmed live (on connect OR on restore) — so CRM contacts reconcile to
  // the provider regardless of which page the agent is on (Outlook-style),
  // instead of only when they open the Sync view. The lib coalesces with any
  // Sync-view run (so no double-create) and is Gmail-only today; refresh the
  // contacts cache if anything changed.
  const kickContactSync = (provider?: string) => {
    // Never sync (or toast) when there's no live connection — guards the
    // optimistically-scheduled on-connect kick against a restore that failed
    // between scheduling and firing.
    if (!emailUserRef.current?.provider) return;
    const key = provider === 'microsoft365' ? 'microsoft365' : 'gmail';
    runAllProviderSync({ providerKey: key })
      .then(async ({ contacts, calendar }) => {
        if (contacts && (contacts.pulledEdits || contacts.linked || contacts.pushed)) {
          queryClient.invalidateQueries({ queryKey: ['contacts'] });
        }
        if (calendar && (calendar.imported || calendar.updated)) {
          queryClient.invalidateQueries({ queryKey: ['activities'] });
          queryClient.invalidateQueries({ queryKey: ['calendar'] });
        }
        // First-time consent prompt: only when the user has NEVER decided
        // (optIn null) and there's something to push. A prior "No" is respected
        // here (no nag) — re-enabling is done deliberately via the Sync Contacts
        // toggle, which always re-opens this modal.
        if (contacts && contacts.pendingPush > 0 && getContactPushOptIn() === null) {
          setPushPrompt({ count: contacts.pendingPush });
        }
        // Auth-failure recovery. The CRM→provider push couldn't authenticate
        // (token likely expired). Best practice: try ONE silent reconnect before
        // making the user act — an expired access token can often be re-minted
        // silently. The status toast already showed the failure (SyncStatusToast
        // surfaces pushAuthFailed). If the silent reconnect recovers, re-run the
        // sync — its success toast supersedes the warning and the user never had
        // to do anything. If it genuinely fails, reflect DISCONNECTED (the dot
        // never lies) and open the Connect modal so they can re-auth. The latch
        // caps this at one retry so a dead token can't loop.
        if (contacts?.pushAuthFailed) {
          if (authRetriedRef.current) { authRetriedRef.current = false; setEmailUser(null); openConnect(); return; }
          authRetriedRef.current = true;
          let recovered = false;
          try { const ep = getEP(); const acct = ep?.init ? await ep.init() : null; recovered = !!(acct && (acct as ProviderAccount).provider); } catch { recovered = false; }
          if (recovered) kickContactSync(provider); // retry once; healthy run resets the latch
          else { authRetriedRef.current = false; setEmailUser(null); openConnect(); }
        } else {
          authRetriedRef.current = false; // healthy sync → clear the retry latch
        }
      })
      .catch((e) => console.error('[provider] on-connect provider sync failed', e));
  };

  // SSR-safe: start null so server and first client render agree. The
  // optimistic "already connected" value is read from localStorage AFTER mount
  // (below) — reading it in the initializer made the server (null → not
  // connected) differ from the client (connected), hydration-mismatching the
  // provider chrome (the connected pill's <svg>) and forcing a full client
  // re-render of the whole app.
  const [emailUser, setEmailUser] = useState<EmailUser | null>(null);
  const [ready, setReady] = useState(false);
  // True once the async provider-restore has actually finished (succeeded or
  // failed). `ready` only marks the synchronous mount read; the real connection
  // is resolved later by the token effect's ep.init(). The Connect modal must
  // wait for THIS — otherwise on refresh it pops open at mount while a valid
  // server session is still silently reconnecting (spin + toast behind it).
  const [restoreSettled, setRestoreSettled] = useState(false);
  // First-time "push my CRM contacts to the provider?" prompt (count to push).
  const [pushPrompt, setPushPrompt] = useState<{ count: number } | null>(null);
  // Mirror of the persisted contact-push consent ('yes'|'no'|null) so the
  // toggles re-render. Initialised from localStorage after mount.
  const [pushOptIn, setPushOptInState] = useState<'yes' | 'no' | null>(null);
  useEffect(() => {
    // Install the Google OAuth bridge for the public server-flow script.
    window.__velocityGoogleOAuth = {
      exchange: (code, redirectUri) => vApi.googleExchange(code, redirectUri),
      getToken: () => vApi.googleGetToken(),
      disconnect: () => vApi.googleDisconnect(),
    };
    try {
      const prov = localStorage.getItem(LS_PROVIDER);
      const disc = localStorage.getItem(LS_DISCONNECTED);
      if (prov && !disc) setEmailUser((cur) => cur ?? { provider: prov as ProviderKey });
    } catch { /* noop */ }
    // Seed from localStorage immediately (no flash), then reconcile with the
    // server value so the preference survives device changes.
    setPushOptInState(getContactPushOptIn());
    vApi.getSyncPrefs().then((prefs) => {
      if (prefs.contactPushOptIn !== null && prefs.contactPushOptIn !== undefined) {
        const v: 'yes' | 'no' = prefs.contactPushOptIn ? 'yes' : 'no';
        setContactPushOptIn(v);
        setPushOptInState(v);
      }
    }).catch(() => { /* backend unreachable — localStorage value stays */ });
    setReady(true);
  }, []);
  const [open, setOpen] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [justConnected, setJustConnected] = useState(false);
  const spinTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggerSpin = () => {
    setJustConnected(true);
    if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    spinTimerRef.current = setTimeout(() => setJustConnected(false), SPIN_MS);
  };
  // Abort an in-flight spin — used when an optimistic restore fails, so the
  // avatar doesn't keep spinning (and no result toast follows) for a connection
  // that isn't there.
  const stopSpin = () => { if (spinTimerRef.current) { clearTimeout(spinTimerRef.current); spinTimerRef.current = null; } setJustConnected(false); };
  emailUserRef.current = emailUser;
  const prevTokenRef = useRef(token);

  useEffect(() => {
    const prevToken = prevTokenRef.current;
    prevTokenRef.current = token;
    if (!prevToken && token && localStorage.getItem(LS_PROVIDER) && !localStorage.getItem(LS_DISCONNECTED)) {
      triggerSpin();
    }
    if (!token) {
      // Login session genuinely lost (was logged in, now not — e.g. logout or
      // an unauthenticated session). Disconnect the provider IN MEMORY so the
      // UI and pushes match reality: no login → no dot → no push (the dot never
      // lies). LS_PROVIDER is kept so the connection silently restores on the
      // next login (ep.init re-reads the still-valid provider session); we do
      // NOT set LS_DISCONNECTED — that's reserved for an explicit user disconnect.
      if (prevToken) setEmailUser(null);
      // No session → no restore has settled for it. Re-arm so the next login
      // awaits its own ep.init() before the Connect modal can decide.
      setRestoreSettled(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        // SERVER is the source of truth for the Google connection (multi-device):
        // GET /api/oauth/me/providers reads the encrypted-token table, so any
        // device logged in as this agent reflects the real connection — not a
        // per-device localStorage flag. Shape: {} = none; { google: { connected,
        // email } } = connected. Microsoft isn't in this endpoint (separate
        // table) → its connection is resolved by ep.init() below.
        let serverGoogle: { connected: boolean; email: string | null } | null = null;
        try { const provs = await vApi.getProviders(); serverGoogle = provs?.google ?? null; } catch { /* endpoint/offline → fall back to ep.init */ }
        if (cancelled) return;

        // window.emailProvider is injected by an afterInteractive <Script>, so
        // on a fresh load getEP() can still be undefined when this effect first
        // runs. Poll for it (up to ~6s) so the session actually restores —
        // otherwise the avatar is stuck on the optimistic "Connected" with no
        // account (no email on hover, and a stale pill when truly disconnected).
        let ep = getEP();
        for (let i = 0; !ep && i < 40; i++) {
          await new Promise((r) => setTimeout(r, 150));
          if (cancelled) return;
          ep = getEP();
        }
        if (serverGoogle?.connected) {
          // Server says Google is connected → reflect it regardless of any stale
          // local disconnect flag (so a connection made on another device shows
          // here), and let ep.init() load the access token into gmail.js so sync
          // works. The localStorage values are now just an optimistic flash.
          setEmailUser({ provider: 'gmail', username: serverGoogle.email ?? undefined });
          try { localStorage.setItem(LS_PROVIDER, 'gmail'); localStorage.removeItem(LS_DISCONNECTED); } catch { /* noop */ }
          try { await ep?.init?.(); } catch { /* token applied lazily on first sync */ }
        } else {
          // No server Google connection. Let ep.init() resolve (covers Microsoft,
          // which isn't in /me/providers); clear the stale flag if it finds nothing.
          const acct = await ep?.init?.();
          if (cancelled) return;
          if (acct && acct.provider && !localStorage.getItem(LS_DISCONNECTED)) {
            setEmailUser({ provider: acct.provider as ProviderKey, username: acct.username, warning: acct.warning });
          } else if (ep && !localStorage.getItem(LS_DISCONNECTED) && localStorage.getItem(LS_PROVIDER)) {
            // Provider session couldn't be restored — clear the stale flag.
            setEmailUser(null);
            try { localStorage.removeItem(LS_PROVIDER); } catch { /* noop */ }
          }
        }
      } catch { /* libs may still be loading — leave the optimistic state */ }
      finally { if (!cancelled) setRestoreSettled(true); }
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

  // On-connect trigger: kick the app-wide background sync whenever a provider
  // is connected (fresh connect OR optimistic restore) AND we have an auth
  // session. Keyed on `token` as well as the provider string so a fresh LOGIN
  // re-fires even when the provider is unchanged from the persisted/optimistic
  // value — without the token dep the sync only ran on a full page load, never
  // on a client-side login (the pill wouldn't reappear after re-login). The ref
  // dedupes per connected provider so a periodic access-token refresh doesn't
  // re-trigger; logout (token cleared) resets it so the next login fires again.
  const kickedProviderRef = useRef<string>('');
  useEffect(() => {
    if (!token) { kickedProviderRef.current = ''; return; }
    const provider = emailUser?.provider;
    // Disconnected → reset the dedupe so a RECONNECT (within the same login)
    // re-kicks the sync. Without this, disconnect→reconnect was blocked by the
    // stale "gmail" guard, so the on-connect sync (and the consent modal) never
    // fired again. ALSO covers the restore-FAILED case: ep.init() came back
    // empty and nulled emailUser → stop the connecting spin so we don't leave it
    // spinning for a connection that isn't there (the Connect modal opens).
    if (!provider) { kickedProviderRef.current = ''; stopSpin(); return; }
    if (kickedProviderRef.current === provider) return;
    // Spin immediately to signal "connecting" — but do NOT kick the sync until
    // the restore is CONFIRMED settled. Firing on an optimistic timer (the old
    // behavior) meant a SLOW restore-fail (network timeout) could fire a stray
    // spin + result/error toast a beat before the failure registered. By gating
    // on restoreSettled, a failed restore nulls `provider` above (→ no kick),
    // and only a confirmed-live connection ever syncs. The avatar spins through
    // the wait; the toast is suppressed while spinning, so there's no overlap.
    triggerSpin();
    if (!restoreSettled) return; // still resolving — re-runs when it settles
    kickedProviderRef.current = provider;
    kickContactSync(provider);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emailUser?.provider, token, restoreSettled]);

  // Background refresh scheduler — keeps data current while connected, with a
  // per-source cadence tuned to cost: email is cheap + time-sensitive (90s),
  // calendar moderate (5 min), contacts heaviest/full-pull (10 min). Ticks are
  // skipped while the tab is hidden (no wasted polling / quota in the
  // background) and coalesced (the runners no-op if one is already in flight).
  // These runs are QUIET in the pill — a toast only appears if something
  // actually changed or errored. Returning to the tab refreshes email at once.
  useEffect(() => {
    if (!token || !emailUser?.provider) return;
    const key = emailUser.provider === 'microsoft365' ? 'microsoft365' : 'gmail';
    const tickEmail = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      // Refresh the open Inbox (and any view reading ['inbox']) when the poll
      // actually pulls new mail — otherwise the 90s tick warmed the cache but no
      // mounted view re-rendered, so new email never appeared until a manual
      // reload. (The contact-detail Activity timeline self-refreshes via
      // useSyncedEmails, so it's already covered.)
      runEmailSync(true).then((r) => { if (r && r.newCount) queryClient.invalidateQueries({ queryKey: ['inbox'] }); }).catch(() => {});
    };
    const tickCalendar = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      runCalendarSync(true).then((r) => { if (r && (r.imported || r.updated)) { queryClient.invalidateQueries({ queryKey: ['activities'] }); queryClient.invalidateQueries({ queryKey: ['calendar'] }); } }).catch(() => {});
    };
    const tickContacts = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      runContactSync({ providerKey: key, background: true }).then((r) => { if (r && (r.pulledEdits || r.linked || r.pushed || r.providerRemoved || r.providerRemovedCleared)) queryClient.invalidateQueries({ queryKey: ['contacts'] }); }).catch(() => {});
    };
    const eId = setInterval(tickEmail, 90 * 1000);
    const cId = setInterval(tickCalendar, 5 * 60 * 1000);
    const kId = setInterval(tickContacts, 10 * 60 * 1000);
    const onVis = () => { if (!document.hidden) tickEmail(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(eId); clearInterval(cId); clearInterval(kId); document.removeEventListener('visibilitychange', onVis); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emailUser?.provider, token]);

  const connect = async (p: ProviderKey) => {
    const ep = getEP();
    setConnecting(true);
    try {
      const acct = ep?.connect ? await ep.connect(p) : null;
      const name = (ep?.getProviderName?.() as ProviderKey) || p;
      setEmailUser({ provider: name, username: acct?.username, warning: acct?.warning });
      localStorage.setItem(LS_PROVIDER, name);
      localStorage.setItem(LS_INTRO, '1');
      localStorage.removeItem(LS_DISCONNECTED);
      triggerSpin();
    } catch (e) {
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
      localStorage.setItem(LS_DISCONNECTED, '1');
    } catch { /* noop */ }
  };

  const openConnect = () => setOpen(true);

  // Manual "Sync Now" (avatar menu) — runs a loud, immediate full sync so the
  // toast always shows the outcome (unlike the quiet background polls). When no
  // provider is connected, there's nothing to sync — open the Connect modal so
  // the click has an obvious result instead of silently doing nothing.
  const syncNow = () => { if (emailUser?.provider) kickContactSync(emailUser.provider); else openConnect(); };

  // The single source of truth for contact-push consent. Turning it ON pushes
  // any pending contacts immediately; OFF stops all pushing (instant + bulk).
  const contactSyncOn = pushOptIn === 'yes';
  const setContactSyncOn = (on: boolean) => {
    setContactPushOptIn(on ? 'yes' : 'no');
    setPushOptInState(on ? 'yes' : 'no');
    setPushPrompt(null);
    // Persist to backend so the preference survives device changes. Fire-and-
    // forget — localStorage is already updated above so the UI is immediate.
    vApi.setSyncPrefs({ contactPushOptIn: on }).catch(() => {});
    if (on && emailUser?.provider) kickContactSync(emailUser.provider);
  };
  // Open the consent modal. Used to (re)turn-on pushing — the toggle routes
  // through here so enabling ALWAYS asks for consent (count may be 0 = enabling
  // for future adds). Only the modal's Yes actually flips consent on + pushes.
  const promptContactSync = (count: number) => setPushPrompt({ count: Math.max(0, count) });

  return (
    <Ctx.Provider value={{ emailUser, ready, restoreSettled, connecting, justConnected, connect, disconnect, openConnect, syncNow, contactSyncOn, setContactSyncOn, promptContactSync }}>
      {children}
      {open && <ConnectProviderModal onClose={() => setOpen(false)} onConnect={connect} />}
      {pushPrompt && (
        // Shown even when DISCONNECTED — the Sync Contacts toggle is always
        // clickable so the user can set the auto-create preference ahead of
        // connecting (it's applied on the next connect). Label defaults to
        // Google when no provider is connected, matching Contacts.tsx.
        <ContactPushOptInModal
          count={pushPrompt.count}
          providerLabel={emailUser?.provider === 'microsoft365' ? 'Microsoft 365' : 'Google'}
          onYes={() => setContactSyncOn(true)}
          onNo={() => setContactSyncOn(false)}
          onClose={() => setPushPrompt(null)}
        />
      )}
      <SyncStatusToast justConnected={justConnected} />
    </Ctx.Provider>
  );
}
