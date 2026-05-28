/**
 * realtime-state.js — in-memory unread-message tracking for the agent CRM.
 *
 * Subscribes to vPortfolioApi.onEvent (visitor → agent message stream)
 * and maintains a Map<emailLower, Set<listingId>> of unread messages
 * per contact. UI components subscribe via vRealtime.subscribe(fn) so
 * they can render red dots without prop-drilling.
 *
 * Why in-memory only (today):
 *   The persistent source of truth is `listing_messages.read_at` on the
 *   server. This module is the live mirror — it's how the agent's
 *   currently-loaded CRM tab knows what's unread without a refresh.
 *   When read_at is wired (Phase 6b polish), this module will hydrate
 *   itself on boot from a `GET /listing-messages?unread=true&forAgent`
 *   summary endpoint.
 *
 * Public API (window.vRealtime):
 *   getUnreadListings(email)  → Set<listingId> for that contact (read-only)
 *   countUnreadFor(email)     → number — total unread listings for contact
 *   isUnread(email, listingId)→ boolean — single (contact, listing) check
 *   markRead(email, listingId)→ remove one (or all if listingId omitted)
 *   addUnread(email, listingId)→ used by the event subscriber; UI should
 *                               not call this directly
 *   subscribe(fn)             → fn() runs whenever the state changes;
 *                               returns an unsubscribe function
 */
(function(){
  // emailLower -> Set<listingId | '__direct__'>
  const unread = new Map();
  // emailLower -> Map<listingId | '__direct__', {messageId, body, createdAt, contactId?}>
  // Holds enough metadata to render an Inbox row for each unread thread.
  const unreadDetails = new Map();
  // Subscribers: fired on any state change. UI components register here
  // and re-render with fresh counts.
  const subs = new Set();
  const notify = () => { for(const fn of subs){ try{ fn(); }catch(e){ console.warn("[vRealtime sub]", e); } } };

  function key(email){ return String(email||"").trim().toLowerCase(); }
  // Use a string sentinel for direct threads so the same Map handles
  // both per-listing and direct unread state.
  const DIRECT = '__direct__';
  function listingKey(listingId){ return listingId ? String(listingId) : DIRECT; }

  // ── Presence tracking ────────────────────────────────────────────
  // Map<emailLower, {state:'online'|'offline', currentListingId, since}>
  // Fed by presence_changed events over the SSE bus. UI components
  // subscribe via the same vRealtime.subscribe(fn) mechanism as unread.
  const presenceByEmail = new Map();
  function presenceKey(email){ return key(email); }

  const api = {
    // ── Unread listings ───────────────────────────────────────────
    getUnreadListings(email){
      const k = key(email);
      return unread.get(k) || new Set();
    },
    countUnreadFor(email){
      const s = unread.get(key(email));
      return s ? s.size : 0;
    },
    isUnread(email, listingId){
      const s = unread.get(key(email));
      return !!(s && s.has(listingId));
    },
    addUnread(email, listingId){
      const k = key(email);
      if(!k) return;
      const lk = listingKey(listingId);
      let s = unread.get(k);
      if(!s){ s = new Set(); unread.set(k, s); }
      const before = s.size;
      s.add(lk);
      if(s.size !== before) notify();
    },
    // Same as addUnread but also captures the message body + timestamp
    // so the Dashboard Inbox can render a row with a real preview.
    recordUnreadMessage(email, listingId, info){
      const k = key(email);
      if(!k) return;
      const lk = listingKey(listingId);
      let s = unread.get(k);
      if(!s){ s = new Set(); unread.set(k, s); }
      s.add(lk);
      let dm = unreadDetails.get(k);
      if(!dm){ dm = new Map(); unreadDetails.set(k, dm); }
      dm.set(lk, {
        messageId: info && info.messageId,
        body:      info && info.body || "",
        createdAt: info && info.createdAt || new Date().toISOString(),
        listingId: listingId || null,
        visitorEmail: email,
        visitorName:  info && info.visitorName || null,
      });
      notify();
    },
    markRead(email, listingId){
      const k = key(email);
      const s = unread.get(k);
      if(!s) return;
      let changed = false;
      // Collect server-side messageIds we need to sync BEFORE we clear the
      // local details. Without this, the local clear happens first and we
      // lose the mapping to the backend rows that need PATCH /read calls.
      const dm = unreadDetails.get(k);
      const messageIdsToSync = [];
      if(listingId !== undefined){
        const lk = listingKey(listingId);
        if(dm && dm.has(lk)){
          const detail = dm.get(lk);
          if(detail && detail.messageId) messageIdsToSync.push(detail.messageId);
        }
        if(s.delete(lk)) changed = true;
        if(dm){ dm.delete(lk); if(dm.size === 0) unreadDetails.delete(k); }
      } else {
        if(dm){
          for(const detail of dm.values()){
            if(detail && detail.messageId) messageIdsToSync.push(detail.messageId);
          }
        }
        if(s.size > 0){ s.clear(); changed = true; }
        unreadDetails.delete(k);
      }
      if(s.size === 0) unread.delete(k);
      if(changed) notify();
      // Server sync — fire-and-forget. Without this, the local "read"
      // state was wiped on every reload because the server still
      // considered the messages unread and re-hydrated them on the next
      // SSE/load cycle. Skip when vPortfolioApi isn't wired (offline
      // mode, dev environments) — the in-memory clear above is still
      // valid for the current session.
      if(messageIdsToSync.length && window.vPortfolioApi && window.vPortfolioApi.markMessageRead){
        messageIdsToSync.forEach(id => {
          window.vPortfolioApi.markMessageRead(id).catch(e =>
            console.warn("[vRealtime] markMessageRead failed:", id, e?.message || e)
          );
        });
      }
    },
    // Returns one entry per unread thread (per-listing OR direct), with
    // the latest message metadata. Used by the Dashboard Inbox to
    // surface chat messages alongside emails and texts.
    getUnreadInboxItems(){
      const out = [];
      for(const [emailKey, dm] of unreadDetails){
        for(const [lk, info] of dm){
          out.push({
            // Synthetic id stable across renders so React keys + the
            // pin/dismiss machinery in InboxSection don't churn.
            id:           "chat:" + emailKey + ":" + lk,
            type:         "chat",
            visitorEmail: info.visitorEmail,
            visitorName:  info.visitorName,
            listingId:    info.listingId,
            isDirect:     lk === DIRECT,
            body:         info.body,
            createdAt:    info.createdAt,
            messageId:    info.messageId,
          });
        }
      }
      // Most recent unread first.
      out.sort((a,b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
      return out;
    },
    // ── Presence ──────────────────────────────────────────────────
    // getPresence(email) → { state, currentListingId, since } or null
    getPresence(email){
      return presenceByEmail.get(presenceKey(email)) || null;
    },
    isOnline(email){
      const p = presenceByEmail.get(presenceKey(email));
      return !!(p && p.state === "online");
    },
    setPresence(email, state, currentListingId){
      const k = presenceKey(email);
      if(!k) return;
      const cur = presenceByEmail.get(k);
      const next = { state, currentListingId: currentListingId || null, since: Date.now() };
      // Suppress no-op notifications.
      if(cur && cur.state === next.state && (cur.currentListingId||"") === (next.currentListingId||"")) return;
      presenceByEmail.set(k, next);
      notify();
    },
    // ── Subscription / diagnostics ────────────────────────────────
    subscribe(fn){
      subs.add(fn);
      return () => subs.delete(fn);
    },
    snapshot(){
      const o = {unread:{}, presence:{}};
      for(const [k, v] of unread) o.unread[k] = Array.from(v);
      for(const [k, v] of presenceByEmail) o.presence[k] = v;
      return o;
    },
  };
  window.vRealtime = api;

  // Wire up the live event source. Wait until vPortfolioApi exists since
  // this script may load before realtime-toast or before api-client
  // initialization completes (defensive — load order today guarantees it,
  // but be safe).
  // ── Initial hydration ─────────────────────────────────────────────
  // On agent CRM boot, the SSE stream only delivers FUTURE events.
  // Without a snapshot, every visitor who's already online is invisible
  // until they next change a page. We fetch the current snapshot once
  // from the Portfolio API and seed vRealtime so the green dots paint
  // immediately on refresh. Live SSE updates take over from there.
  async function hydrateFromSnapshot(){
    try{
      if(!window.vPortfolioApi || !window.vPortfolioApi.get) return;
      const r = await window.vPortfolioApi.get("/presence/snapshot");
      const rows = (r && r.data) || [];
      for(const row of rows){
        api.setPresence(row.visitorEmail, "online", row.currentListingId);
      }
      if(rows.length > 0) console.log("[vRealtime] hydrated presence snapshot:", rows.length, "online");
    }catch(e){
      console.warn("[vRealtime] snapshot hydrate failed:", e?.message||e);
    }
  }

  function tryAttach(){
    if(!window.vPortfolioApi || typeof window.vPortfolioApi.onEvent !== "function"){
      return false;
    }
    // Kick off snapshot hydration in parallel with SSE subscription.
    hydrateFromSnapshot();
    window.vPortfolioApi.onEvent(({type, data}) => {
      if(type === "listing_message_created"){
        // Skip the agent's own messages (server suppresses echo, but defensive).
        if(data.authorAgentId) return;
        // Record full message info so the Dashboard Inbox can render a
        // proper row, not just a count.
        api.recordUnreadMessage(data.visitorEmail, data.listingId, {
          messageId:   data.id,
          body:        data.body || "",
          createdAt:   data.createdAt,
          visitorName: data.visitorName,
        });
        return;
      }
      if(type === "presence_changed"){
        api.setPresence(data.visitorEmail, data.state, data.currentListingId);
        return;
      }
    });
    console.log("[vRealtime] subscribed to vPortfolioApi.onEvent");
    return true;
  }
  if(!tryAttach()){
    // Retry once on next tick in case load order ever changes.
    setTimeout(tryAttach, 0);
  }
})();
