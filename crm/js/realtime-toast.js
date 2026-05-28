/**
 * realtime-toast.js — global agent notification surface for real-time
 * Portfolio events.
 *
 * Subscribes to window.vPortfolioApi.onEvent at script load and renders
 * slide-in toasts in the bottom-right when an interesting event arrives.
 * Today only handles `listing_message_created` (visitor sent a chat
 * message); same pattern can extend for status changes, saved listings,
 * registrations, etc.
 *
 * Toast UX:
 *   • Slides in from the right
 *   • Auto-dismisses after 8s
 *   • Click → fires window.dispatchEvent("velocity:open-contact-chat",
 *     {detail:{visitorEmail, listingId}}) so a higher-level component
 *     (or future inbox) can route the user there. Today the user can
 *     just navigate manually; click-through wiring lands in a follow-up.
 *   • Multiple toasts stack vertically with newest on top
 *   • Soft "ping" sound, debounced to one per 2 seconds (opt-out via
 *     localStorage 'velocity:notify:sound' = 'off')
 *   • Tab title flicker when the tab isn't focused (Slack/Gmail style)
 *
 * Pure DOM + vanilla JS so it doesn't tangle with React reconciliation.
 */
(function(){
  if(!window.vPortfolioApi || typeof window.vPortfolioApi.onEvent !== "function") {
    console.warn("[realtime-toast] vPortfolioApi.onEvent not available; skipping");
    return;
  }

  // Container — created lazily on first toast.
  let container = null;
  function getContainer(){
    if(container) return container;
    container = document.createElement("div");
    container.id = "velocity-toast-host";
    container.style.cssText = "position:fixed;bottom:24px;right:24px;z-index:5000;display:flex;flex-direction:column-reverse;gap:10px;font-family:'Open Sans',sans-serif;pointer-events:none";
    document.body.appendChild(container);
    return container;
  }

  // Soft notification sound (debounced). Skipped when the user opted out.
  let lastSoundAt = 0;
  function playPing(){
    if(localStorage.getItem("velocity:notify:sound") === "off") return;
    const now = Date.now();
    if(now - lastSoundAt < 2000) return;
    lastSoundAt = now;
    try{
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator(); const g = ctx.createGain();
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.18);
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(); osc.stop(ctx.currentTime + 0.26);
      setTimeout(()=>ctx.close().catch(()=>{}), 400);
    }catch(e){ /* AudioContext blocked until user interacts; that's fine */ }
  }

  // Tab title flicker for unread events when the tab isn't focused.
  let unreadCount = 0;
  let originalTitle = null;
  let titleInterval = null;
  function bumpUnread(){
    if(document.visibilityState === "visible") return;
    if(originalTitle === null) originalTitle = document.title;
    unreadCount += 1;
    if(titleInterval) return;
    let on = false;
    titleInterval = setInterval(() => {
      on = !on;
      document.title = on ? `(${unreadCount}) New message` : originalTitle;
    }, 1500);
  }
  document.addEventListener("visibilitychange", () => {
    if(document.visibilityState === "visible"){
      if(titleInterval){ clearInterval(titleInterval); titleInterval = null; }
      if(originalTitle !== null){ document.title = originalTitle; originalTitle = null; }
      unreadCount = 0;
    }
  });

  // ── Toast rendering ───────────────────────────────────────────────────
  function escapeHtml(s){
    return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }
  // Toast lifetime: 14s default. The timer pauses while the agent's
  // mouse is over the toast (so they can read/click without rushing) and
  // resumes when they leave. Click anywhere on the toast (except the ×)
  // dispatches velocity:open-contact-chat so app-level code can route
  // the user to that contact + the right chat panel.
  const TOAST_MS = 14000;
  function showToast(opts){
    const host = getContainer();
    const el = document.createElement("div");
    el.style.cssText = [
      "min-width:300px","max-width:380px","background:#0f1720","color:#fff",
      "border-radius:8px","padding:12px 14px","box-shadow:0 12px 32px rgba(15,23,32,.35)",
      "border:1px solid #2a3444","font-size:12.5px","line-height:1.45",
      "pointer-events:auto","cursor:pointer",
      "transform:translateX(420px)","opacity:0","transition:transform .25s ease, opacity .25s ease",
      "display:flex","gap:10px","align-items:flex-start","position:relative","overflow:hidden"
    ].join(";");
    el.innerHTML = ''
      + '<div style="width:32px;height:32px;border-radius:50%;background:#5a52e0;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:11px;flex-shrink:0">' + escapeHtml(opts.initials || "👤") + '</div>'
      + '<div style="flex:1;min-width:0">'
      +   '<div style="font-weight:700;color:#fff;font-size:12.5px;display:flex;justify-content:space-between;align-items:baseline;gap:8px">'
      +     '<span>' + escapeHtml(opts.title || "New message") + '</span>'
      +     '<span style="font-size:10px;color:#94a3b8;font-weight:500">just now</span>'
      +   '</div>'
      +   (opts.subtitle ? '<div style="font-size:11px;color:#cbd5e1;margin-top:2px">' + escapeHtml(opts.subtitle) + '</div>' : '')
      +   (opts.body ? '<div style="font-size:12px;color:#e2e8f0;margin-top:6px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">' + escapeHtml(opts.body) + '</div>' : '')
      +   '<div style="font-size:10.5px;color:#5a52e0;margin-top:8px;font-weight:600;letter-spacing:.04em;text-transform:uppercase">' + escapeHtml(opts.cta || "Click to open chat →") + '</div>'
      + '</div>'
      + '<div data-act="x" style="color:#64748b;font-size:18px;line-height:1;margin-left:6px;cursor:pointer;padding:0 4px;align-self:flex-start">×</div>'
      + '<div data-progress style="position:absolute;left:0;bottom:0;height:2px;background:#5a52e0;width:100%;transform-origin:left;transition:transform '+TOAST_MS+'ms linear"></div>';
    host.appendChild(el);
    requestAnimationFrame(() => {
      el.style.transform = "translateX(0)"; el.style.opacity = "1";
      // Kick the progress bar AFTER the slide-in completes so the
      // transition timing is honored.
      requestAnimationFrame(() => { el.querySelector("[data-progress]").style.transform = "scaleX(0)"; });
    });
    const dismiss = () => {
      el.style.transform = "translateX(420px)"; el.style.opacity = "0";
      setTimeout(() => el.remove(), 260);
    };

    // Pausable timer: store remaining time on pause, reset on resume.
    let remaining = TOAST_MS;
    let startedAt = Date.now();
    let timer = setTimeout(dismiss, remaining);
    el.addEventListener("mouseenter", () => {
      if(!timer) return;
      clearTimeout(timer); timer = null;
      remaining -= (Date.now() - startedAt);
      // Freeze the progress bar where it is.
      const bar = el.querySelector("[data-progress]");
      const pct = Math.max(0, remaining) / TOAST_MS;
      bar.style.transition = "none";
      bar.style.transform = "scaleX(" + pct + ")";
    });
    el.addEventListener("mouseleave", () => {
      if(timer) return;
      startedAt = Date.now();
      timer = setTimeout(dismiss, remaining);
      const bar = el.querySelector("[data-progress]");
      bar.style.transition = "transform " + remaining + "ms linear";
      requestAnimationFrame(() => { bar.style.transform = "scaleX(0)"; });
    });

    el.addEventListener("click", (e) => {
      // × button → just dismiss, don't route.
      if(e.target && e.target.dataset && e.target.dataset.act === "x"){
        if(timer) clearTimeout(timer);
        dismiss();
        return;
      }
      if(timer) clearTimeout(timer);
      // Route via a custom event handled in app.jsx. Default: open the
      // contact's chat panel. Email toasts override `eventName` so they
      // can open the contact's Activity tab (or the EmailReader)
      // instead — keeps showToast a single rendering primitive.
      try{
        window.dispatchEvent(new CustomEvent(opts.eventName || "velocity:open-contact-chat", { detail: opts.payload || {} }));
      }catch{}
      dismiss();
    });
  }

  // ── Subscribe to API events ───────────────────────────────────────────
  window.vPortfolioApi.onEvent(({type, data}) => {
    if(type !== "listing_message_created") return;
    // Suppress when the agent currently has THIS exact thread open in
    // the chat panel — they're already seeing the live-append, no need
    // to also pop a toast. The panel sets/clears window.__velocityActiveChatScope
    // on mount/unmount.
    const scope = window.__velocityActiveChatScope;
    if(scope && scope.accountId === data.accountId && scope.listingId === data.listingId) return;

    // Resolve the contact's display name. The trigger payload includes
    // visitorName + visitorEmail so we can render a friendly title even
    // before the contact list has loaded.
    const name = data.visitorName || data.visitorEmail || "Visitor";
    const initials = (name.match(/\b[A-Z]/g) || []).join("").slice(0,2)
      || (data.visitorEmail || "?").charAt(0).toUpperCase();

    // Resolve listing address for the subtitle. LISTING_DATA is loaded
    // by the CRM globally, so look up by id (stable across reloads).
    let listingLabel = "a saved listing";
    if(window.LISTING_DATA && Array.isArray(window.LISTING_DATA)){
      const m = window.LISTING_DATA.find(l => l.id === data.listingId);
      if(m) listingLabel = m.addr;
    }

    showToast({
      initials,
      title:    `${name}`,
      subtitle: `Asked about ${listingLabel}`,
      body:     data.body,
      payload:  { visitorEmail: data.visitorEmail, listingId: data.listingId, accountId: data.accountId },
    });
    playPing();
    bumpUnread();
  });

  // Expose for diagnostics.
  window.__velocityToast = { showToast };
  console.log("[realtime-toast] subscribed to vPortfolioApi.onEvent");
})();
