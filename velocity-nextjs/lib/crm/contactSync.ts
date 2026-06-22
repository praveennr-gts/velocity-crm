"use client";
// ─────────────────────────────────────────────────────────────────────
// Background contact sync — the provider⇄CRM data work, with NO UI.
//
// Runnable from anywhere so "connect → contacts sync, regardless of page"
// works like Outlook: it's called both by a global on-connect effect
// (store/provider.tsx) and by the Sync Contacts view (which additionally
// renders the review column from the returned `pulled`).
//
// Does, in order:
//   1. Full pull of provider contacts (review column needs ALL, not a delta).
//   2. §9 removed-at-provider flagging (only when a syncToken delta reports it).
//   3. Provider → CRM edit pull (most-recent-wins on linked contacts).
//   4. CRM → provider reconcile (parity): every UNLINKED CRM contact either
//      LINKS to an existing provider match (by email/phone — no duplicate) or
//      is CREATED in the provider + linked back. Idempotent + deduped.
//
// Gmail only today (the Outlook facade has no contact methods). An in-flight
// lock coalesces concurrent callers so the on-connect run and a Sync-view run
// can't both create the same unlinked contact (which would duplicate it in the
// agent's real Google).
// ─────────────────────────────────────────────────────────────────────
import { vApi } from './client';
import { markProviderDeleted } from './localTrash';

type AnyContact = Record<string, unknown>;

export interface ContactSyncResult {
  pulled: AnyContact[];   // full provider pull (Sync view builds its column from this)
  pulledEdits: number;    // provider → CRM edits applied
  pushedEdits: number;    // CRM → provider edits applied (two-way LWW reconcile)
  linked: number;         // unlinked CRM contacts linked to an existing provider contact
  pushed: number;         // unlinked CRM contacts created in the provider
  scopeBlocked: boolean;  // provider create blocked (403 — client lacks Contacts-write)
  pushAuthFailed: boolean; // provider create failed auth (401 / not authenticated) — pushes silently weren't reaching the provider
  truncated: boolean;     // provider pull hit the page cap — more contacts will sync on the next pass
  pendingPush: number;    // CRM contacts that WOULD be created but were skipped pending opt-in
  providerRemoved: number; // contacts NEWLY flagged providerRemovedAt this run (§9) — toast "Deleted" count
  providerRemovedCleared: number; // flags CLEARED this run (self-heal / false-positive retraction) — refresh only
}

// One-time opt-in to push CRM contacts INTO the user's provider account. Until
// they say yes, we never create contacts in their Google (the outbound CREATE
// is skipped); pulling provider → CRM stays one-way and unaffected.
const PUSH_OPTIN_KEY = 'velocity:contactPushOptIn';
export function getContactPushOptIn(): 'yes' | 'no' | null {
  try { const v = localStorage.getItem(PUSH_OPTIN_KEY); return v === 'yes' || v === 'no' ? v : null; }
  catch { return null; }
}
export function setContactPushOptIn(v: 'yes' | 'no'): void {
  try { localStorage.setItem(PUSH_OPTIN_KEY, v); } catch { /* noop */ }
}

interface ProviderApi {
  fetchContacts?: (o: { pageSize?: number; syncToken?: string; pageToken?: string }) => Promise<{ contacts?: AnyContact[]; deleted?: string[]; syncToken?: string; truncated?: boolean }>;
  createContact?: (o: Record<string, unknown>) => Promise<{ resourceName?: string; id?: string }>;
  updateContact?: (resourceName: string, o: Record<string, unknown>) => Promise<unknown>;
  isConnected?: () => boolean;
  init?: () => Promise<unknown> | unknown;
}

// Coalesce concurrent runs — the on-connect effect and the Sync-view pull must
// not race (double-create → duplicate Google contact). A second caller while a
// run is in flight receives the same result.
let inFlight: Promise<ContactSyncResult | null> | null = null;

// Emit sync lifecycle so a global status pill (SyncStatusToast) can show
// "Syncing contacts…" → result on ANY page, regardless of what triggered the
// sync. Fired only once an actual sync is committed (provider connected).
// One event for ALL provider syncs (contacts / calendar / email). Each emit
// carries a `source` so the pill can aggregate "Syncing Contacts, Calendar &
// Email…" → a combined result. (Name kept for back-compat with existing import.)
export const CONTACT_SYNC_EVENT = 'velocity:contact-sync';
export type SyncSource = 'contacts' | 'calendar' | 'email';
export function emitSync(detail: Record<string, unknown>): void {
  try { window.dispatchEvent(new CustomEvent(CONTACT_SYNC_EVENT, { detail })); } catch { /* SSR / no window */ }
}

// window.emailProvider is loaded by an afterInteractive <Script>, so on a fresh
// page load it may not exist yet when the on-connect sync fires. Poll for it
// (up to ~6s) instead of giving up immediately — this is why the status pill
// didn't appear on refresh.
export async function waitForProvider(timeoutMs = 6000): Promise<ProviderApi | null> {
  const start = Date.now();
  for (;;) {
    const ep = (window as unknown as { emailProvider?: ProviderApi }).emailProvider;
    if (ep?.fetchContacts) return ep;
    if (Date.now() - start > timeoutMs) return null;
    await new Promise((r) => setTimeout(r, 150));
  }
}

export async function fetchAllCrmContacts(): Promise<AnyContact[]> {
  const out: AnyContact[] = [];
  try {
    const LIMIT = 500, MAX = 40;
    const first = await vApi.getContacts({ from: 0, to: LIMIT });
    const total = (first as { total?: number }).total ?? 0;
    out.push(...(((first as { items?: AnyContact[] }).items) ?? []));
    for (let off = LIMIT, p = 1; out.length < total && p < MAX; off += LIMIT, p++) {
      const r = await vApi.getContacts({ from: off, to: off + LIMIT });
      const items = ((r as { items?: AnyContact[] }).items) ?? [];
      if (!items.length) break;
      out.push(...items);
    }
  } catch { /* best-effort */ }
  return out;
}

// Normalize a phone number for MATCHING ONLY — never stored or displayed. The
// CRM keeps the user's original formatting; this just produces a comparison key
// so "(415) 555-0172", "415-555-0172", and "+1 4155550172" all match the same
// Google contact instead of creating a duplicate. Strips to digits and uses the
// last 10 (drops a leading country code); ignores fragments too short to trust.
function normPhone(v: unknown): string | null {
  if (!v) return null;
  const digits = String(v).replace(/\D/g, '');
  if (digits.length < 7) return null;
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

// Provider sync-token persistence for incremental delete detection. Stored in
// localStorage so it survives reloads with NO backend dependency (contact sync
// runs browser → Google People API); also mirrored to the backend best-effort
// for future cross-device use. A null token means "re-baseline" (first sync, or
// after a clear / expiry) — never a false delete.
const SYNC_TOKEN_KEY = (providerKey: string) => 'velocity:contactSyncToken:' + providerKey;
function readSyncToken(providerKey: string): string | null {
  try { return typeof localStorage !== 'undefined' ? localStorage.getItem(SYNC_TOKEN_KEY(providerKey)) : null; } catch { return null; }
}
function writeSyncToken(providerKey: string, token: string): void {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(SYNC_TOKEN_KEY(providerKey), token); } catch { /* ignore quota */ }
  vApi.putSyncToken(providerKey, token).catch(() => {}); // best-effort backend mirror
}

// Are the SYNCED fields of a CRM contact and a provider contact effectively the
// same? Used to gate the two-way edit reconcile so we never push/pull when the
// data already matches — critically, phones are compared NORMALIZED (digits
// only), so "(415) 555-0172" vs "+1 415-555-0172" don't read as a diff and
// cause an endless push↔pull ping-pong. Text fields are trimmed; email is
// case-insensitive.
function syncedFieldsEqual(crm: AnyContact, prov: AnyContact): boolean {
  const s = (v: unknown) => (v == null ? '' : String(v).trim());
  const sl = (v: unknown) => s(v).toLowerCase();              // text, case-insensitive
  const url = (v: unknown) => sl(v).replace(/\/+$/, '');      // ignore trailing slash on URLs
  return (
    s(crm.name) === s(prov.name) &&
    sl(crm.email) === sl(prov.email) &&
    s(crm.company) === s(prov.company) &&
    s(crm.title) === s(prov.title) &&
    normPhone(crm.phone1) === normPhone(prov.phone1) &&
    normPhone(crm.phone2) === normPhone(prov.phone2) &&
    // Phone TYPE is part of the push/pull payload, so a type-only change
    // (mobile → work) must sync too (Jeya, PR #39). Compared only when a number
    // is actually present — a type label on a phone-less contact is meaningless
    // and could differ by stored default, which would ping-pong.
    (!normPhone(crm.phone1) || s(crm.phone1Type) === s(prov.phone1Type)) &&
    (!normPhone(crm.phone2) || s(crm.phone2Type) === s(prov.phone2Type)) &&
    // Address (structured), birthday (YYYY-MM-DD), and social URL + its type
    // round-trip through the provider, so they sync two-way too. Compared
    // case-insensitively (and URL trailing-slash-insensitively) so faithful
    // round-trips don't read as a change.
    sl(crm.address) === sl(prov.address) &&
    sl(crm.city) === sl(prov.city) &&
    sl(crm.state) === sl(prov.state) &&
    s(crm.zip) === s(prov.zip) &&
    sl(crm.country) === sl(prov.country) &&
    s(crm.birthday) === s(prov.birthday) &&
    url(crm.social) === url(prov.social) &&
    (!s(crm.social) || sl(crm.socialType) === sl(prov.socialType))
  );
}

// The full set of fields that sync two-way, read off any contact-shaped object
// (CRM contact, provider-pulled contact, or a Linkable). Both sides use the
// same field names, so one mapper serves pull, push, and create.
function syncFields(c: AnyContact): Record<string, unknown> {
  return {
    name: (c.name as string) ?? null,
    email: (c.email as string) ?? null,
    phone1: (c.phone1 as string) ?? null, phone1Type: c.phone1Type,
    phone2: (c.phone2 as string) ?? null, phone2Type: c.phone2Type,
    company: (c.company as string) ?? null, title: (c.title as string) ?? null,
    address: (c.address as string) ?? null, city: (c.city as string) ?? null,
    state: (c.state as string) ?? null, zip: (c.zip as string) ?? null, country: (c.country as string) ?? null,
    birthday: (c.birthday as string) ?? null,
    social: (c.social as string) ?? null, socialType: c.socialType,
  };
}

/**
 * Run the background sync. `providerKey` is 'gmail' | 'microsoft365' (only
 * 'gmail' does contact sync today; others resolve to null). Always fetches the
 * REAL CRM contacts itself (vApi.getContacts) — it deliberately does NOT accept
 * an in-memory list, because the page's list can be the SEED/demo fallback when
 * the CRM is empty, and pushing demo contacts into the agent's real Google would
 * be a serious bug. Returns null when the provider isn't available / connected
 * (caller may prompt connect).
 */
export function runContactSync(opts: { providerKey: string; background?: boolean }): Promise<ContactSyncResult | null> {
  if (inFlight) return inFlight;
  inFlight = doRun(opts).finally(() => { inFlight = null; });
  return inFlight;
}

async function doRun(opts: { providerKey: string; background?: boolean }): Promise<ContactSyncResult | null> {
  const { providerKey } = opts;
  const quiet = !!opts.background;
  // Contact sync is Gmail-only today.
  if (providerKey !== 'gmail') return null;

  const ep = await waitForProvider();
  if (!ep?.fetchContacts) return null;
  try {
    if (ep.isConnected && !ep.isConnected()) {
      const restored = ep.init ? await ep.init() : null;
      if (!restored) return null;
    }
  } catch { return null; }

  // Committed to an actual sync now → announce it to the global status pill.
  emitSync({ phase: 'start', source: 'contacts', quiet });

  // FULL pull — feeds the Synced rail (ALL un-imported contacts), the two-way edit
  // reconcile, and the create/link reconcile below. Incremental can't feed the
  // rail (it returns only changes), so the rail always needs the complete set.
  let res: { contacts?: AnyContact[]; deleted?: string[]; syncToken?: string; truncated?: boolean };
  try { res = await ep.fetchContacts({ pageSize: 100 }); }
  catch (e) { console.error('[contactSync] pull failed', e); emitSync({ phase: 'error', source: 'contacts', quiet }); return null; }
  const pulled = (res?.contacts || []) as AnyContact[];
  const truncated = !!res?.truncated; // pull hit the page cap — more will sync next pass

  // INCREMENTAL delete detection. The full pull can't detect provider-side deletes
  // (absence is unreliable — people/me/connections omits "Other contacts", which
  // once false-flagged contacts en masse). The reliable signal is Google's explicit
  // delta: a second, lightweight pull with the stored syncToken returns ONLY changes
  // since last sync, including deleted contacts (metadata.deleted → `deleted`
  // resourceNames). First sync has no token → baseline from the full pull's token;
  // an expired token re-baselines (gmailFetchContacts falls back to a full re-sync
  // returning deleted:[]), so we never emit a false delete.
  const deletedRns = new Set<string>();
  try {
    const prevToken = readSyncToken(providerKey);
    if (prevToken) {
      const delRes = await ep.fetchContacts({ syncToken: prevToken });
      for (const r of ((delRes?.deleted || []) as string[])) deletedRns.add(r);
      if (delRes?.syncToken) writeSyncToken(providerKey, delRes.syncToken as string);
    } else if (res?.syncToken) {
      writeSyncToken(providerKey, res.syncToken); // baseline; deltas start next sync
    }
  } catch (e) { console.error('[contactSync] delete-delta pull failed (non-fatal)', e); }

  // Always the REAL CRM set (vApi.getContacts returns [] — never seed — when
  // empty), so the reconcile can never push demo/seed contacts to the provider.
  const crmContacts = await fetchAllCrmContacts();

  // §9 provider-side delete → Recycle Bin (unified model, docs/RECYCLE_BIN.md).
  // A contact Google reports as deleted (explicit syncToken delta above) is
  // SOFT-DELETED in the CRM — it moves to the Recycle Bin (recoverable 30 days,
  // restoring re-joins sync) and is added to Dismissed so it can't immediately
  // re-import. Driven ONLY by the explicit delta (never absence), so it can't
  // false-positive. A deleted household member soft-deletes just that sub-person.
  // `providerRemoved` is the count surfaced to the user (the "Deleted in
  // {provider}" modal); `providerRemovedCleared` is a one-time cleanup of any
  // stale providerRemovedAt flags left by the retired non-destructive model.
  const explicitDeletes = deletedRns.size > 0;
  const completePull = !truncated;
  let providerRemoved = 0, providerRemovedCleared = 0;
  // Ids soft-deleted by provider-delete detection this run — tagged in localStorage
  // so the bin shows the provider glyph (backend doesn't record deleted_source yet).
  const providerDeletedIds: string[] = [];
  for (const c of crmContacts) {
    const ownRn = c.resourceName as string | undefined;
    const subPeople = (c.people as AnyContact[] | undefined) || [];
    if (explicitDeletes && ownRn && deletedRns.has(ownRn)) {
      try {
        await vApi.deleteContact(c.id as string);            // soft-delete → Recycle Bin
        vApi.addDismissed(providerKey, ownRn).catch(() => {}); // don't re-import to the rail
        providerDeletedIds.push(c.id as string);
        providerRemoved++;
      } catch (e) { console.error('[contactSync] provider-delete → bin failed', e); }
      continue; // whole contact handled; don't also process its sub-people
    }
    if (explicitDeletes) {
      for (const pp of subPeople) {
        const pr = pp.resourceName as string | undefined;
        if (pr && deletedRns.has(pr)) {
          try { await vApi.deletePerson(pp.id as string); vApi.addDismissed(providerKey, pr).catch(() => {}); providerDeletedIds.push(pp.id as string); providerRemoved++; }
          catch (e) { console.error('[contactSync] provider-delete sub-person → bin failed', e); }
        }
      }
    }
    // One-time cleanup of any lingering flag from the old (retired) flag model.
    if (completePull && c.providerRemovedAt) {
      try { await vApi.updateContact(c.id as string, { providerRemovedAt: null }); providerRemovedCleared++; } catch (e) { console.error('[contactSync] stale removed-flag clear failed', e); }
    }
  }
  // Tag the ids we just soft-deleted so the bin renders the provider glyph
  // (until the backend records deleted_source on trash rows).
  if (providerDeletedIds.length) { try { markProviderDeleted(providerDeletedIds, new Date().toISOString()); } catch { /* ignore */ } }

  // Two-way edit reconcile on LINKED contacts — last-write-wins by updatedAt,
  // in BOTH directions:
  //   • provider newer → pull the change into the CRM.
  //   • CRM newer      → push the change to the provider. This is what makes a
  //     CRM edit that didn't reach the provider (offline, or a push that
  //     auth-failed) self-heal on the next sync, instead of silently diverging.
  // Editing an already-linked contact is two-way by design and NOT gated by the
  // create opt-in. We only act when the synced fields actually DIFFER (phone-
  // normalized), so identical-but-reformatted data never ping-pongs.
  // Map provider resourceName → the CRM record it's linked to. Sub-people each
  // get their OWN Google contact (own resourceName), so they must be in this map
  // too — otherwise a spouse's provider-side edit would never reconcile. `kind`
  // picks the right updater (contacts vs /people) on the pull side; the push side
  // is provider-agnostic (ep.updateContact takes the resourceName directly).
  type RnTarget = { obj: AnyContact; kind: 'contact' | 'person'; id: string };
  const crmByRn = new Map<string, RnTarget>();
  crmContacts.forEach((c) => {
    const r = c.resourceName as string | undefined;
    if (r) crmByRn.set(r, { obj: c, kind: 'contact', id: c.id as string });
    for (const pp of ((c.people as AnyContact[] | undefined) || [])) {
      const pr = pp.resourceName as string | undefined;
      if (pr) crmByRn.set(pr, { obj: pp, kind: 'person', id: pp.id as string });
    }
  });
  let pulledEdits = 0, pushedEdits = 0, pushAuthFailed = false;
  for (const p of pulled) {
    const rn = p.resourceName as string | undefined;
    const tgt = rn ? crmByRn.get(rn) : undefined;
    if (!tgt) continue;
    const crm = tgt.obj;
    if (syncedFieldsEqual(crm, p)) continue; // already in sync — nothing to do
    const provTime = p.updatedAt ? new Date(p.updatedAt as string).getTime() : 0;
    const crmTime = crm.updatedAt ? new Date(crm.updatedAt as string).getTime() : 0;
    if (provTime > crmTime) {
      // Provider wins → pull into CRM (right record: contact or sub-person).
      try {
        if (tgt.kind === 'person') await vApi.updatePerson(tgt.id, syncFields(p));
        else await vApi.updateContact(tgt.id, syncFields(p));
        pulledEdits++;
      } catch (e) { console.error('[contactSync] edit-pull failed', e); }
    } else if (ep.updateContact && rn && !pushAuthFailed) {
      // CRM wins (newer, or equal-but-different → CRM is the tiebreak) → push to
      // the provider. Skip once an auth failure is seen (every push will fail).
      try {
        await ep.updateContact(rn, syncFields(crm));
        pushedEdits++;
      } catch (e) {
        const status = (e as { status?: number })?.status;
        const msg = String((e as { message?: string })?.message || '');
        if (status === 401 || /not authenticated|unauthenticated|invalid[_ ]?grant|invalid credentials/i.test(msg)) {
          pushAuthFailed = true;
          console.error('[contactSync] edit-push auth failure — CRM edit did not reach the provider; reconnect needed', e);
        } else {
          console.error('[contactSync] edit-push failed', e);
        }
      }
    }
  }

  // CRM → provider reconcile (parity): link existing matches, create the rest.
  let linked = 0, pushed = 0, scopeBlocked = false, pendingPush = 0;
  if (ep.createContact) {
    // Prefer the server-side preference (survives device changes). Fall back
    // to localStorage so the opt-in still works if the API call fails or the
    // agent is not yet logged in to the CRM backend.
    let pushOptIn = getContactPushOptIn();
    try {
      const serverPrefs = await vApi.getSyncPrefs();
      if (serverPrefs.contactPushOptIn !== null && serverPrefs.contactPushOptIn !== undefined) {
        pushOptIn = serverPrefs.contactPushOptIn ? 'yes' : 'no';
        // Keep localStorage in sync so the UI reflects the server value instantly.
        setContactPushOptIn(pushOptIn);
      }
    } catch { /* best-effort — localStorage fallback is already set above */ }
    const gByEmail = new Map<string, string>();
    const gByPhone = new Map<string, string>();
    pulled.forEach((p) => {
      const prn = p.resourceName as string | undefined; if (!prn) return;
      const em = p.email as string | undefined; if (em) gByEmail.set(em.toLowerCase(), prn);
      const k1 = normPhone(p.phone1); if (k1) gByPhone.set(k1, prn);
      const k2 = normPhone(p.phone2); if (k2) gByPhone.set(k2, prn);
    });
    // Flatten top-level contacts AND their sub-people (e.g. spouses in one
    // household card) into a single list of linkable units, so each sub-person
    // becomes its own linked/created Google contact during the connect sweep —
    // not just the primary. Previously sub-people only reached Google when
    // edited in the form, so existing households were skipped on connect.
    // Carries the full synced-field set (via syncFields) so a newly-created
    // provider contact gets address / birthday / social too, not just the core.
    type Linkable = { kind: 'contact' | 'person'; id: string; resourceName?: string } & Record<string, unknown>;
    const linkables: Linkable[] = [];
    for (const c of crmContacts) {
      linkables.push({ kind: 'contact', id: c.id as string, resourceName: c.resourceName as string | undefined, ...syncFields(c) });
      for (const p of ((c.people as AnyContact[] | undefined) || [])) {
        linkables.push({ kind: 'person', id: p.id as string, resourceName: p.resourceName as string | undefined, ...syncFields(p) });
      }
    }
    // Persist the provider link back onto the right record (sub-people use the
    // /people endpoint, not /contacts).
    const writeLink = (u: Linkable, fields: Record<string, unknown>) =>
      u.kind === 'person' ? vApi.updatePerson(u.id, fields) : vApi.updateContact(u.id, fields);

    const unlinked = linkables.filter((u) => u.id && !u.resourceName);
    for (const u of unlinked) {
      const em = (u.email as string | undefined)?.toLowerCase();
      const cp1 = normPhone(u.phone1);
      const cp2 = normPhone(u.phone2);
      const matchRn = (em && gByEmail.get(em)) || (cp1 && gByPhone.get(cp1)) || (cp2 && gByPhone.get(cp2)) || null;
      if (matchRn) {
        try { await writeLink(u, { resourceName: matchRn }); linked++; }
        catch (e) { console.error('[contactSync] link-existing failed', e); }
        continue;
      }
      // Creating a NEW contact in the user's provider account needs their
      // one-time opt-in. Until then, count it (so the UI can prompt) but never
      // write to their Google. Linking existing matches above is unaffected.
      if (pushOptIn !== 'yes') { pendingPush++; continue; }
      if (scopeBlocked) continue; // creating needs a write scope we don't have
      try {
        const created = await ep.createContact(syncFields(u));
        if (created?.resourceName) {
          // Link-back is critical: if it fails, this record stays unlinked and
          // the NEXT sync re-creates it → DUPLICATE Google contact. Retry a few
          // times before giving up, and log loudly if it never lands.
          let linkedBack = false;
          for (let attempt = 0; attempt < 3 && !linkedBack; attempt++) {
            try {
              await writeLink(u, { resourceName: created.resourceName, syncId: created.id ?? null });
              linkedBack = true;
            } catch (e) {
              if (attempt < 2) await new Promise((r) => setTimeout(r, 300));
              else console.error('[contactSync] CRITICAL: created Google contact but could not link it back — duplicate risk on next sync', created.resourceName, e);
            }
          }
          if (linkedBack) pushed++;
        }
      } catch (e) {
        const status = (e as { status?: number })?.status;
        const msg = String((e as { message?: string })?.message || '');
        if (status === 403) {
          scopeBlocked = true;
        } else if (status === 401 || /not authenticated|unauthenticated|invalid[_ ]?grant|invalid credentials/i.test(msg)) {
          // The provider rejected the push for AUTH reasons — the token's gone /
          // not authenticated (the "withResourceName: 0" silent-failure mode in
          // CLAUDE.md). Every remaining push will fail the same way, so stop and
          // surface it: the contacts stay safe in the CRM but aren't reaching the
          // provider, and the user needs to reconnect.
          pushAuthFailed = true;
          console.error('[contactSync] push-to-provider auth failure — contacts persisted in CRM but did NOT reach the provider; reconnect needed', e);
          break;
        } else {
          console.error('[contactSync] push-to-provider failed', e);
        }
      }
    }
  }

  emitSync({ phase: 'done', source: 'contacts', linked, pushed, pulledEdits, pushedEdits, providerRemoved, scopeBlocked, pushAuthFailed, truncated, quiet });
  return { pulled, pulledEdits, pushedEdits, linked, pushed, scopeBlocked, pushAuthFailed, truncated, pendingPush, providerRemoved, providerRemovedCleared };
}
