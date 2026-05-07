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
  // emailLower -> Set<listingId>
  const unread = new Map();
  // Subscribers: fired on any state change. UI components register here
  // and re-render with fresh counts.
  const subs = new Set();
  const notify = () => { for(const fn of subs){ try{ fn(); }catch(e){ console.warn("[vRealtime sub]", e); } } };

  function key(email){ return String(email||"").trim().toLowerCase(); }

  const api = {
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
      if(!k || !listingId) return;
      let s = unread.get(k);
      if(!s){ s = new Set(); unread.set(k, s); }
      const before = s.size;
      s.add(listingId);
      if(s.size !== before) notify();
    },
    markRead(email, listingId){
      const k = key(email);
      const s = unread.get(k);
      if(!s) return;
      let changed = false;
      if(listingId){
        if(s.delete(listingId)) changed = true;
      } else {
        if(s.size > 0){ s.clear(); changed = true; }
      }
      if(s.size === 0) unread.delete(k);
      if(changed) notify();
    },
    subscribe(fn){
      subs.add(fn);
      return () => subs.delete(fn);
    },
    // Diagnostic helper
    snapshot(){
      const o = {};
      for(const [k, v] of unread) o[k] = Array.from(v);
      return o;
    },
  };
  window.vRealtime = api;

  // Wire up the live event source. Wait until vPortfolioApi exists since
  // this script may load before realtime-toast or before api-client
  // initialization completes (defensive — load order today guarantees it,
  // but be safe).
  function tryAttach(){
    if(!window.vPortfolioApi || typeof window.vPortfolioApi.onEvent !== "function"){
      return false;
    }
    window.vPortfolioApi.onEvent(({type, data}) => {
      if(type !== "listing_message_created") return;
      // Skip the agent's own messages (would never reach here anyway —
      // server suppresses echo — but defensive).
      if(data.authorAgentId) return;
      api.addUnread(data.visitorEmail, data.listingId);
    });
    console.log("[vRealtime] subscribed to vPortfolioApi.onEvent");
    return true;
  }
  if(!tryAttach()){
    // Retry once on next tick in case load order ever changes.
    setTimeout(tryAttach, 0);
  }
})();
