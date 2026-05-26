/**
 * portfolio-client.js — website-side glue for the Portfolio API.
 *
 * Scope: the simulated visitor websites under /website. This file does NOT
 * ship with the CRM frontend (that has its own client at crm/js/api-client.js).
 *
 * Responsibilities:
 *   • Visitor identity stored in localStorage (no real session yet — dev only).
 *   • Portfolio API calls with X-Portfolio-Auth-Type: visitor headers.
 *   • A small sign-in / register modal that lazy-renders into the page when
 *     the visitor first tries to do a portfolio action (e.g. click Save).
 *   • Convenience: window.vPortfolioVisitor = {api, signIn, register, signOut,
 *     ensureSignedIn, currentUser, currentAccount, renderHeader, ...}.
 *
 * Production swap-out: the broker-site team owns visitor auth in production.
 * When that ships, replace the `signIn` / `register` flow here with a redirect
 * to their auth endpoint and read the resulting session from a cookie. The
 * rest of this file (save listing, status change, post comment) is portable.
 */
(function(){
  // ── Configuration ─────────────────────────────────────────────────────
  // For dev, the simulated website runs on the same machine as the
  // Portfolio API container (port 3001). When this moves to prod, swap to
  // the published API URL (likely behind the broker site's reverse proxy).
  const PORTFOLIO_BASE = "http://localhost:3001";
  const LS_KEY = "velocityPortfolioVisitor.v1";

  // ── localStorage-backed identity ─────────────────────────────────────
  // The dev simulation stores the visitor's id and account id between page
  // loads. In production, identity comes from a session cookie set by the
  // broker site — this whole block goes away.
  function readIdentity(){
    try{
      const raw = localStorage.getItem(LS_KEY);
      if(!raw) return null;
      const parsed = JSON.parse(raw);
      if(!parsed || !parsed.userId) return null;
      return parsed;
    }catch(e){ return null; }
  }
  function writeIdentity(id){
    if(!id) localStorage.removeItem(LS_KEY);
    else localStorage.setItem(LS_KEY, JSON.stringify(id));
  }

  // ── HTTP helper ──────────────────────────────────────────────────────
  // Adds the dev-mode visitor auth headers when an identity is present.
  // Returns parsed JSON, or throws an Error with the API's error message.
  async function request(method, path, opts){
    opts = opts || {};
    const id = readIdentity();
    const headers = { "Accept": "application/json" };
    if(id && id.userId){
      headers["X-Portfolio-Auth-Type"] = "visitor";
      headers["X-Portfolio-User-Id"]   = id.userId;
    }
    let body;
    if(opts.body !== undefined){
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(opts.body);
    }
    let url = PORTFOLIO_BASE + path;
    if(opts.params){
      const qs = Object.entries(opts.params)
        .filter(([,v])=>v!==undefined && v!==null && v!=="")
        .map(([k,v])=>encodeURIComponent(k)+"="+encodeURIComponent(v))
        .join("&");
      if(qs) url += (url.includes("?")?"&":"?") + qs;
    }
    const res = await fetch(url, { method, headers, body });
    const text = await res.text();
    let data; try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    if(!res.ok){
      const msg = (data && (data.message||data.error)) || ("HTTP "+res.status);
      const err = new Error(msg);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  // ── Sign-in / register / sign-out ────────────────────────────────────
  // The dev API's /users/login + /users/register both return {user, account}.
  // We persist user.id, account.id, plus light cosmetic fields (email/name)
  // for the header chip. Anything else needed is fetched on demand.
  async function signIn(siteId, email, password){
    const data = await request("POST","/users/login",{ body:{ sourceSiteId:siteId, email, password } });
    const id = {
      userId:    data.user.id,
      accountId: data.account ? data.account.id : null,
      email:     data.user.email,
      name:      data.user.name || "",
      siteId:    siteId,
    };
    writeIdentity(id);
    renderHeader();
    return id;
  }
  async function register(siteId, email, password, name){
    const data = await request("POST","/users/register",{ body:{ sourceSiteId:siteId, email, password, name } });
    const id = {
      userId:    data.user.id,
      accountId: data.account.id,
      email:     data.user.email,
      name:      data.user.name || name || "",
      siteId:    siteId,
    };
    writeIdentity(id);
    renderHeader();
    return id;
  }
  function signOut(){
    // Close the SSE connection FIRST so the server's req.raw 'close'
    // hook fires markOffline(userId) → presence_changed{state:'offline'}.
    // Without this, the agent's CRM keeps showing the visitor as online
    // until the next 60s cleanup sweep on the server.
    _closeEventStream();
    writeIdentity(null);
    renderHeader();
  }
  function currentUser(){ return readIdentity(); }
  function currentAccount(){ const id = readIdentity(); return id && id.accountId ? id.accountId : null; }

  // ── Sign-in / register modal ─────────────────────────────────────────
  // Lazily mounted into <body> the first time a portfolio action runs while
  // unauthenticated. Returns a Promise that resolves with the new identity
  // on success, rejects on cancel.
  function buildModal(siteId){
    return new Promise((resolve, reject)=>{
      const overlay = document.createElement("div");
      overlay.style.cssText = "position:fixed;inset:0;background:rgba(15,23,32,.55);z-index:5000;display:flex;align-items:center;justify-content:center;font-family:'Montserrat',sans-serif;";
      overlay.innerHTML = ''
        + '<div style="background:#fff;border-radius:8px;padding:28px 28px 22px;width:380px;max-width:calc(100vw - 32px);box-shadow:0 20px 60px rgba(0,0,0,.25);">'
        + '  <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:18px;">'
        + '    <div style="display:flex;gap:18px;font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:.05em;">'
        + '      <span data-tab="signin" class="vp-tab" style="cursor:pointer;padding-bottom:4px;border-bottom:2px solid #404078;color:#1f1f1f;">Sign In</span>'
        + '      <span data-tab="register" class="vp-tab" style="cursor:pointer;padding-bottom:4px;border-bottom:2px solid transparent;color:#999;">Register</span>'
        + '    </div>'
        + '    <span data-act="close" style="cursor:pointer;color:#999;font-size:18px;line-height:1;">×</span>'
        + '  </div>'
        + '  <form data-form="signin" style="display:flex;flex-direction:column;gap:10px;">'
        + '    <input name="email" type="email" placeholder="Email" required style="padding:10px 12px;border:1px solid #ccc;border-radius:4px;font-size:13px;font-family:inherit;"/>'
        + '    <input name="password" type="password" placeholder="Password" required style="padding:10px 12px;border:1px solid #ccc;border-radius:4px;font-size:13px;font-family:inherit;"/>'
        + '    <button type="submit" style="margin-top:8px;padding:10px;background:#404078;color:#fff;border:none;border-radius:4px;font-size:13px;font-weight:600;cursor:pointer;font-family:inherit;">Sign In</button>'
        + '  </form>'
        + '  <form data-form="register" style="display:none;flex-direction:column;gap:10px;">'
        + '    <input name="name" type="text" placeholder="Full name" required style="padding:10px 12px;border:1px solid #ccc;border-radius:4px;font-size:13px;font-family:inherit;"/>'
        + '    <input name="email" type="email" placeholder="Email" required style="padding:10px 12px;border:1px solid #ccc;border-radius:4px;font-size:13px;font-family:inherit;"/>'
        + '    <input name="password" type="password" placeholder="Password (8+ chars)" minlength="8" required style="padding:10px 12px;border:1px solid #ccc;border-radius:4px;font-size:13px;font-family:inherit;"/>'
        + '    <button type="submit" style="margin-top:8px;padding:10px;background:#404078;color:#fff;border:none;border-radius:4px;font-size:13px;font-weight:600;cursor:pointer;font-family:inherit;">Create Account</button>'
        + '  </form>'
        + '  <div data-err style="margin-top:10px;color:#b91c1c;font-size:12px;min-height:14px;"></div>'
        + '</div>';
      document.body.appendChild(overlay);
      const errEl = overlay.querySelector("[data-err]");
      const setErr = m => { errEl.textContent = m || ""; };
      const close = (resolveWith)=>{
        document.body.removeChild(overlay);
        if(resolveWith) resolve(resolveWith); else reject(new Error("Cancelled"));
      };
      overlay.querySelector("[data-act='close']").addEventListener("click", ()=>close(null));
      overlay.addEventListener("click", e=>{ if(e.target===overlay) close(null); });
      // Tab toggling.
      const setTab = name=>{
        overlay.querySelectorAll(".vp-tab").forEach(t=>{
          const on = t.dataset.tab===name;
          t.style.borderBottomColor = on ? "#404078" : "transparent";
          t.style.color = on ? "#1f1f1f" : "#999";
        });
        overlay.querySelector("[data-form='signin']").style.display   = name==="signin"   ? "flex" : "none";
        overlay.querySelector("[data-form='register']").style.display = name==="register" ? "flex" : "none";
        setErr("");
      };
      overlay.querySelectorAll(".vp-tab").forEach(t=>t.addEventListener("click", ()=>setTab(t.dataset.tab)));
      // Submit handlers.
      overlay.querySelector("[data-form='signin']").addEventListener("submit", async e=>{
        e.preventDefault();
        setErr("Signing in…");
        try{
          const id = await signIn(siteId, e.target.email.value, e.target.password.value);
          close(id);
        }catch(err){ setErr(err.message || "Sign-in failed"); }
      });
      overlay.querySelector("[data-form='register']").addEventListener("submit", async e=>{
        e.preventDefault();
        setErr("Creating account…");
        try{
          const id = await register(siteId, e.target.email.value, e.target.password.value, e.target.name.value);
          close(id);
        }catch(err){ setErr(err.message || "Registration failed"); }
      });
    });
  }

  // ensureSignedIn — returns identity, opening the modal if needed.
  async function ensureSignedIn(siteId){
    const cur = readIdentity();
    if(cur) return cur;
    return await buildModal(siteId);
  }

  // ── Header injection ─────────────────────────────────────────────────
  // Drops a small "Welcome, Sarah · Sign Out" chip into the existing
  // .hdr-actions container, or a "Sign In" link if logged out. We re-render
  // on identity change so callers don't have to.
  function renderHeader(){
    const host = document.querySelector(".hdr-actions");
    if(!host) return;
    let chip = host.querySelector("[data-vp-chip]");
    if(!chip){
      chip = document.createElement("span");
      chip.setAttribute("data-vp-chip","");
      chip.style.cssText = "font-size:11px;font-weight:600;color:#404078;cursor:pointer;letter-spacing:.04em;text-transform:uppercase;display:inline-flex;align-items:center;gap:8px;";
      // Insert before the flag span so it sits with the user icon.
      const flag = host.querySelector(".flag");
      host.insertBefore(chip, flag || null);
    }
    // The Hi-<name> chip and the notifications bell are both intentionally
    // suppressed in the header — the user prefers a quieter strip with
    // only the search/profile/flag icons. Sign-in is still triggered
    // implicitly via VP.ensureSignedIn() from save / chat / profile flows,
    // and the profile-icon drawer surfaces sign-out and notifications.
    _removeNotificationsBell(host);
    chip.innerHTML = '';
    chip.style.display = 'none';
  }

  // ── Notifications bell + drawer ──────────────────────────────────────
  // The portfolio API has no SSE event for notification_created (only
  // listing_message_created, presence_changed, lead_created). We poll
  // /notifications/unread-count every 30s while the visitor is signed in
  // so the badge stays roughly fresh without burning the connection.
  let _notifPollTimer = null;
  function _removeNotificationsBell(host){
    const ex = host && host.querySelector("[data-vp-bell]");
    if(ex) ex.remove();
    if(_notifPollTimer){ clearInterval(_notifPollTimer); _notifPollTimer = null; }
  }
  function _renderNotificationsBell(host){
    let bell = host.querySelector("[data-vp-bell]");
    if(!bell){
      bell = document.createElement("span");
      bell.setAttribute("data-vp-bell","");
      bell.style.cssText = "position:relative;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;color:#404078;margin-left:4px";
      bell.innerHTML = ''
        + '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>'
        + '<span data-badge style="position:absolute;top:-2px;right:-2px;min-width:16px;height:16px;padding:0 4px;border-radius:9px;background:#dc2626;color:#fff;font-size:9px;font-weight:700;display:none;align-items:center;justify-content:center;line-height:1;letter-spacing:0;text-transform:none">0</span>';
      const chip = host.querySelector("[data-vp-chip]");
      host.insertBefore(bell, chip || host.firstChild);
      bell.addEventListener("click", e => { e.stopPropagation(); _openNotificationsDrawer(); });
    }
    _refreshBellBadge();
    if(!_notifPollTimer){
      _notifPollTimer = setInterval(_refreshBellBadge, 30000);
    }
  }
  function _refreshBellBadge(){
    const host = document.querySelector(".hdr-actions");
    const bell = host && host.querySelector("[data-vp-bell]");
    if(!bell) return;
    const id = readIdentity();
    if(!id || !id.userId){ _removeNotificationsBell(host); return; }
    request("GET","/notifications/unread-count").then(r => {
      const badge = bell.querySelector("[data-badge]");
      if(!badge) return;
      const n = (r && typeof r.count === "number") ? r.count : 0;
      if(n > 0){
        badge.textContent = n > 99 ? "99+" : String(n);
        badge.style.display = "inline-flex";
      } else {
        badge.style.display = "none";
      }
    }).catch(()=>{});
  }
  function _fmtNotifTime(iso){
    if(!iso) return "";
    const d = new Date(iso); if(isNaN(d)) return "";
    const diff = (Date.now() - d.getTime())/1000;
    if(diff < 60) return "just now";
    if(diff < 3600) return Math.floor(diff/60) + "m ago";
    if(diff < 86400) return Math.floor(diff/3600) + "h ago";
    const m = String(d.getMonth()+1).padStart(2,"0"), dd = String(d.getDate()).padStart(2,"0");
    return m+"-"+dd;
  }
  function _openNotificationsDrawer(){
    const existing = document.getElementById("__vpNotifDrawer");
    if(existing){ existing.__close(); return; }
    const drawer = document.createElement("aside");
    drawer.id = "__vpNotifDrawer";
    drawer.style.cssText = "position:fixed;top:60px;right:16px;width:340px;max-width:calc(100vw - 32px);max-height:calc(100vh - 88px);background:#fff;border:1px solid #e2e8f0;border-radius:8px;box-shadow:0 18px 48px rgba(15,23,32,.18);z-index:5500;display:flex;flex-direction:column;font-family:'Montserrat',sans-serif;color:#1f1f1f;overflow:hidden;transform-origin:top right;transform:scale(.94);opacity:0;transition:transform .18s ease, opacity .18s ease";
    drawer.innerHTML = ''
      + '<div style="display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid #e2e8f0;background:#fafafa">'
      +   '<span style="font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase">Notifications</span>'
      +   '<span style="display:flex;align-items:center;gap:8px">'
      +     '<button type="button" data-act="mark-all" style="background:none;border:none;color:#404078;font-size:11px;font-weight:600;cursor:pointer;font-family:inherit;padding:4px 6px;border-radius:4px">Mark all read</button>'
      +     '<button type="button" data-act="close" aria-label="Close" style="background:none;border:none;color:#999;font-size:18px;line-height:1;cursor:pointer;padding:0 4px;font-family:inherit">×</button>'
      +   '</span>'
      + '</div>'
      + '<div data-list style="flex:1;overflow-y:auto;padding:6px 0;min-height:60px"></div>';
    document.body.appendChild(drawer);
    requestAnimationFrame(()=>{ drawer.style.transform = "scale(1)"; drawer.style.opacity = "1"; });

    const listEl = drawer.querySelector("[data-list]");
    function paint(rows){
      if(!rows || !rows.length){
        listEl.innerHTML = '<div style="padding:32px 16px;text-align:center;color:#94a3b8;font-size:12.5px">No notifications</div>';
        return;
      }
      listEl.innerHTML = rows.map(n => {
        const unread = !n.readAt;
        const bg = unread ? "#f8f9ff" : "#fff";
        const dot = unread ? '<span style="position:absolute;left:8px;top:14px;width:7px;height:7px;border-radius:50%;background:#404078"></span>' : '';
        return ''
          + '<div data-id="'+_escapeHtml(n.id)+'" style="position:relative;padding:10px 14px 10px 24px;border-bottom:1px solid #f1f5f9;cursor:'+(unread?"pointer":"default")+';background:'+bg+'">'
          +   dot
          +   '<div style="font-size:12.5px;font-weight:'+(unread?"700":"600")+';color:#1f1f1f;margin-bottom:2px">'+_escapeHtml(n.title || "Notification")+'</div>'
          +   (n.body ? '<div style="font-size:11.5px;color:#475569;line-height:1.4;margin-bottom:4px">'+_escapeHtml(n.body)+'</div>' : '')
          +   '<div style="font-size:10.5px;color:#94a3b8;font-weight:500">'+_escapeHtml(_fmtNotifTime(n.createdAt))+'</div>'
          + '</div>';
      }).join("");
      // Click an unread row to mark it read.
      listEl.querySelectorAll("[data-id]").forEach(row => {
        row.addEventListener("click", async () => {
          const id = row.getAttribute("data-id");
          try{ await window.vPortfolioVisitor.markNotificationRead(id); }catch{}
          await load();
          _refreshBellBadge();
        });
      });
    }
    async function load(){
      try{
        const r = await window.vPortfolioVisitor.listNotifications({limit:30});
        paint((r && r.data) || []);
      }catch(e){
        listEl.innerHTML = '<div style="padding:24px 16px;text-align:center;color:#b91c1c;font-size:12px">Couldn\'t load notifications</div>';
      }
    }
    drawer.querySelector("[data-act='mark-all']").addEventListener("click", async () => {
      try{ await window.vPortfolioVisitor.markAllNotificationsRead(); }catch{}
      await load();
      _refreshBellBadge();
    });
    function close(){
      drawer.style.transform = "scale(.94)"; drawer.style.opacity = "0";
      document.removeEventListener("click", outside);
      setTimeout(()=>drawer.remove(), 180);
    }
    drawer.__close = close;
    drawer.querySelector("[data-act='close']").addEventListener("click", close);
    function outside(e){
      const host = document.querySelector(".hdr-actions");
      const bell = host && host.querySelector("[data-vp-bell]");
      if(drawer.contains(e.target)) return;
      if(bell && bell.contains(e.target)) return;
      close();
    }
    setTimeout(()=>document.addEventListener("click", outside), 0);
    load();
  }

  // ── Realtime event stream (SSE) ──────────────────────────────────────
  // One persistent EventSource per signed-in visitor. The Portfolio API
  // pushes scoped events (filtered server-side to this visitor's accounts)
  // and we fan them out to in-page subscribers.
  //
  // Because browsers' EventSource doesn't accept custom headers, we pass
  // visitor auth via query params in dev. When real session-cookie auth
  // ships, the cookie auto-attaches and we drop the query params.
  let _es = null;
  const _eventSubs = new Set();   // Set<(event:object)=>void>
  function _openEventStream(){
    if(_es) return;
    const id = readIdentity();
    if(!id || !id.userId) return;
    const url = PORTFOLIO_BASE + "/events?authType=visitor&userId=" + encodeURIComponent(id.userId);
    try{
      const es = new EventSource(url);
      _es = es;
      // Browser EventSource auto-reconnects on drop, but if the *server*
      // explicitly closes we drop our reference so the next signed-in
      // action triggers a fresh open.
      es.addEventListener("error", () => {
        // Don't churn — only nuke the reference on a hard close.
        if(es.readyState === 2 /* CLOSED */){ _es = null; }
      });
      // Backend currently emits one event type — easy to add more.
      es.addEventListener("listing_message_created", (e) => {
        try{
          const data = JSON.parse(e.data);
          for(const fn of _eventSubs){ try{ fn({type:"listing_message_created", data}); }catch(err){ console.warn("[vp event sub]", err); } }
        }catch{}
      });
    }catch(e){
      console.warn("[vp event stream] open failed:", e?.message||e);
    }
  }
  function _closeEventStream(){
    if(!_es) return;
    try{ _es.close(); }catch{}
    _es = null;
  }
  function onEvent(fn){
    _eventSubs.add(fn);
    _openEventStream();   // lazy-open on first subscription
    return () => _eventSubs.delete(fn);
  }

  // Re-open / close the stream when identity changes.
  const _origSignIn   = signIn;
  const _origRegister = register;
  const _origSignOut  = signOut;
  // (We re-export wrappers below in vPortfolioVisitor so callers go through
  // these and the stream lifecycle stays in sync with auth state.)

  // ── Public API ───────────────────────────────────────────────────────
  window.vPortfolioVisitor={
    base: PORTFOLIO_BASE,
    request,
    signIn:   async (...a) => { const r = await _origSignIn(...a);   _openEventStream(); return r; },
    register: async (...a) => { const r = await _origRegister(...a); _openEventStream(); return r; },
    signOut:  ()       => { _closeEventStream(); _origSignOut(); },
    currentUser, currentAccount,
    ensureSignedIn,
    renderHeader,
    onEvent,    // subscribe to server-pushed events: onEvent(({type, data}) => { ... })
    // ── Chat lead capture (anonymous → registered in one step) ────
    // Posts {sourceSiteId, email, name?, listingId?, message?} to
    // /chat-leads. Returns either:
    //   {created:true, user, account, sessionUserId}
    //     → caller stores the identity in localStorage and proceeds as
    //       if signed in.
    //   {created:false, needsVerify:true, devToken, devVerifyUrl}
    //     → email already registered. Caller shows "check your email"
    //       UX. In DEV the response includes a dev verify URL so the
    //       simulation page can present a clickable button.
    chatLead: (siteId, email, opts) => request(
      "POST", "/chat-leads", { body: {
        sourceSiteId: siteId,
        email,
        name:      opts && opts.name,
        phone:     opts && opts.phone,
        listingId: opts && opts.listingId,
        message:   opts && opts.message,
      }}
    ),
    // ── Inquiry-form lead capture (un-qualified tip) ──────────────
    // Distinct from chatLead: the visitor isn't committing to becoming
    // a portfolio user — they just filled out the right-rail "Request
    // Information" form. This writes ONLY a CRM `leads` row that lands
    // in the agent's "New Leads" dashboard widget. No portfolio_user,
    // no portfolio_account, no auto-signed-in session. Returns
    // {leadId} on success.
    leadInquiry: (siteId, opts) => request(
      "POST", "/lead-inquiry", { body: {
        sourceSiteId: siteId,
        name:         opts && opts.name,
        email:        opts && opts.email,
        phone:        opts && opts.phone,
        listingId:    opts && opts.listingId,
        listingLabel: opts && opts.listingLabel,
        message:      opts && opts.message,
      }}
    ),
    // Verify a magic-link token → returns {user, account, sessionUserId}.
    verifyMagicLink: (token) => request("GET", "/users/verify", {
      params: { token }
    }),
    // After a successful chat-lead or verify, persist the identity
    // locally and re-open the SSE event stream so chat works.
    establishSession: (data) => {
      if(!data || !data.user || !data.account) return null;
      const id = {
        userId:    data.user.id,
        accountId: data.account.id,
        email:     data.user.email,
        name:      data.user.name || "",
        siteId:    data.user.sourceSiteId,
      };
      writeIdentity(id);
      renderHeader();
      _openEventStream();
      return id;
    },

    // Convenience for the listing detail page.
    saveListing: (accountId, listingId, status, notes)=>request(
      "POST","/saved-listings",{ body:{ accountId, listingId, status:status||"Interested", notes:notes||undefined } }
    ),
    listSavedListings: (accountId, status)=>request(
      "GET","/saved-listings",{ params:{ accountId, status } }
    ),
    setListingStatus: (id, status)=>request(
      "PATCH","/saved-listings/"+id, { body:{ status } }
    ),
    listMessages: (accountId, listingId)=>request(
      "GET","/listing-messages",{ params:{ accountId, listingId } }
    ),
    sendMessage: (accountId, listingId, body)=>request(
      "POST","/listing-messages",{ body:{ accountId, listingId, body } }
    ),
    // Visitor-side agent lookup (id → public profile). Cached in-memory
    // for the session so the chat drawer doesn't re-fetch on every
    // re-paint. Returns null on miss/failure so the caller can fall back
    // to a default avatar.
    getAgent: (function(){
      const cache = new Map();   // id -> Promise<{id,name,initials,email}|null>
      return function getAgent(id){
        if(!id) return Promise.resolve(null);
        if(cache.has(id)) return cache.get(id);
        const p = request("GET", "/agents/" + encodeURIComponent(id))
          .then(a => a || null)
          .catch(() => null);
        cache.set(id, p);
        return p;
      };
    })(),
    listSavedSearches: (accountId, opts)=>request(
      "GET","/saved-searches",{ params:{ accountId, includeArchived: opts && opts.includeArchived ? 1 : undefined } }
    ),
    createSavedSearch: (accountId, name, criteria, alertFrequency)=>request(
      "POST","/saved-searches",{ body:{ accountId, name, criteria: criteria||{}, alertFrequency: alertFrequency||"off" } }
    ),
    updateSavedSearch: (id, patch)=>request(
      "PATCH","/saved-searches/"+encodeURIComponent(id),{ body: patch||{} }
    ),
    deleteSavedSearch: (id)=>request(
      "DELETE","/saved-searches/"+encodeURIComponent(id)
    ),
    deleteSavedListing: (id)=>request(
      "DELETE","/saved-listings/"+encodeURIComponent(id)
    ),
    markMessageRead: (id)=>request(
      "PATCH","/listing-messages/"+encodeURIComponent(id)+"/read"
    ),
    deleteMessage: (id)=>request(
      "DELETE","/listing-messages/"+encodeURIComponent(id)
    ),
    listMyAccounts: ()=>request(
      "GET","/accounts/mine"
    ),
    getAccountMembers: (accountId)=>request(
      "GET","/accounts/"+encodeURIComponent(accountId)+"/members"
    ),
    // Update the signed-in visitor's profile. Accepts any subset of
    // {name, phone, preferences, marketingOptIn, alertsOptIn}.
    // Refreshes the localStorage identity + header chip on success.
    updateProfile: async (patch)=>{
      const updated = await request("PATCH","/users/me",{ body: patch||{} });
      const cur = readIdentity();
      if(cur && updated){
        writeIdentity({
          ...cur,
          email: updated.email || cur.email,
          name:  updated.name  || cur.name,
        });
        renderHeader();
      }
      return updated;
    },
    listNotifications: (opts)=>request(
      "GET","/notifications",{ params:{ unread: opts && opts.unread ? 1 : undefined, limit: opts && opts.limit } }
    ),
    notificationsUnreadCount: ()=>request(
      "GET","/notifications/unread-count"
    ),
    markNotificationRead: (id)=>request(
      "PATCH","/notifications/"+encodeURIComponent(id)+"/read"
    ),
    markAllNotificationsRead: ()=>request(
      "POST","/notifications/mark-all-read"
    ),
  };

  // ── Global agent-reply toast ─────────────────────────────────────────
  // Shows a small slide-in toast bottom-right whenever the visitor's
  // agent posts a message — on ANY page of the site, not just the
  // listing detail page. Click → navigate to the listing detail page
  // (or to My Portfolio for general-thread messages, in a future
  // schema change).
  //
  // The listing detail page registers itself via setListingPageContext
  // so we can SUPPRESS the global toast for messages on the listing
  // the visitor is already viewing — that page has its own per-listing
  // toast/badge UX.
  let _scopedListingId = null;
  function setListingPageContext(listingId){
    _scopedListingId = String(listingId||"") || null;
    // Tell the server the visitor is now "viewing" this listing so the
    // agent's CRM presence dot can show "Viewing 159 Jennings Rd".
    // Best-effort; failures are logged but don't break the page.
    if(readIdentity()){
      request("POST", "/presence", { body:{ currentListingId: _scopedListingId } })
        .catch(e => console.warn("[vp presence] POST /presence failed:", e?.message||e));
    }
  }
  function clearListingPageContext(){
    _scopedListingId = null;
    // No "left this listing" presence update needed — when the visitor
    // navigates to another page, that page either calls
    // setListingPageContext (new listing → server transition) OR doesn't
    // (server keeps the old listingId until SSE close clears it).
    // For accurate "no longer on a listing" UX (e.g. visitor went to
    // search results), the server can be told explicitly:
    if(readIdentity()){
      request("POST", "/presence", { body:{ currentListingId: null } }).catch(()=>{});
    }
  }

  function _escapeHtml(s){
    return String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  }
  function _resolveListingAddress(listingId){
    // Best-effort — both the website's affinity-data.js and the CRM
    // publish their listings into localStorage 'affinity:listings'.
    try{
      const raw = localStorage.getItem("affinity:listings");
      if(!raw) return null;
      const all = JSON.parse(raw);
      if(!Array.isArray(all)) return null;
      const m = all.find(l => String(l.id) === String(listingId));
      return m ? m.addr : null;
    }catch{ return null; }
  }

  function _showGlobalToast(opts){
    const t = document.createElement("div");
    t.style.cssText = "position:fixed;right:24px;bottom:90px;width:300px;max-width:calc(100vw - 48px);background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:12px 14px;box-shadow:0 10px 28px rgba(15,23,32,.18);z-index:5000;cursor:pointer;font-family:'Montserrat',sans-serif;font-size:12.5px;color:#1f1f1f;display:flex;gap:10px;align-items:flex-start;transform:translateY(20px);opacity:0;transition:transform .25s ease, opacity .25s ease";
    t.innerHTML = ''
      + '<div style="width:30px;height:30px;border-radius:50%;background:#404078;color:#fff;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-weight:700;font-size:11px">A</div>'
      + '<div style="flex:1;min-width:0">'
      +   '<div style="font-weight:700;font-size:12.5px;display:flex;justify-content:space-between;gap:8px">'
      +     '<span>'+_escapeHtml(opts.title)+'</span>'
      +     '<span style="font-size:10px;color:#999;font-weight:500">just now</span>'
      +   '</div>'
      +   (opts.subtitle ? '<div style="font-size:11px;color:#999;margin-top:2px">'+_escapeHtml(opts.subtitle)+'</div>' : '')
      +   '<div style="font-size:11.5px;color:#58585a;margin-top:6px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">'+_escapeHtml(opts.body||"")+'</div>'
      +   '<div style="font-size:10px;color:#404078;margin-top:6px;font-weight:600;text-transform:uppercase;letter-spacing:.04em">Click to open →</div>'
      + '</div>'
      + '<span data-act="x" style="color:#999;font-size:16px;line-height:1;cursor:pointer;padding:0 2px">×</span>';
    document.body.appendChild(t);
    requestAnimationFrame(()=>{ t.style.transform="translateY(0)"; t.style.opacity="1"; });
    const dismiss = ()=>{
      t.style.transform="translateY(20px)"; t.style.opacity="0";
      setTimeout(()=>t.remove(), 260);
    };
    const timer = setTimeout(dismiss, 12000);
    t.addEventListener("click", e => {
      clearTimeout(timer);
      if(e.target && e.target.dataset && e.target.dataset.act === "x"){ dismiss(); return; }
      if(opts.onClick) opts.onClick();
      dismiss();
    });
  }

  // Subscribe once, after the API client is fully initialized.
  function _wireGlobalToast(){
    if(typeof window.vPortfolioVisitor.onEvent !== "function") return;
    window.vPortfolioVisitor.onEvent(({type, data}) => {
      if(type !== "listing_message_created") return;
      // Only show toasts to recipients (not echoes of own messages).
      // Server already filters, but defensive: agent's reply has
      // authorAgentId set, visitor reply has authorUserId set.
      if(!data.authorAgentId) return;
      // Only show for accounts the visitor belongs to.
      const id = readIdentity();
      if(!id || !id.accountId || data.accountId !== id.accountId) return;
      // If we're on the listing detail page for THIS listing, the
      // page handles it (live-append or per-page toast). Skip.
      if(_scopedListingId && _scopedListingId === String(data.listingId)) return;
      // If a chat drawer (lc-drawer / global direct chat) is currently
      // open AND displaying the same thread, suppress the toast — the
      // visitor is already seeing the new message live-append.
      const activeScope = window.__affinityActiveChatScope;
      if(activeScope && activeScope.accountId === data.accountId){
        const incomingKey = data.listingId || "__direct__";
        if(activeScope.threadKey === incomingKey) return;
      }
      const addr = _resolveListingAddress(data.listingId) || "a listing";
      _showGlobalToast({
        title:    "Your agent replied",
        subtitle: data.listingId ? ("About " + addr) : "Direct message",
        body:     data.body || "",
        onClick:  () => {
          // We always land the visitor on a listing detail page (the
          // chat panel lives there). The thread switcher dropdown
          // inside the panel handles direct vs per-listing context.
          // For direct messages, route to the LAST listing the
          // visitor opened — falls back to whatever's first in the
          // catalog.
          let targetListing = data.listingId;
          if(!targetListing){
            targetListing = localStorage.getItem("velocity:lastListingId");
            if(!targetListing){
              try{
                const raw = localStorage.getItem("affinity:listings");
                if(raw){ const a = JSON.parse(raw); if(Array.isArray(a) && a.length) targetListing = a[0].id; }
              }catch{}
            }
          }
          if(!targetListing) return;
          const threadParam = data.listingId ? '' : '&thread=direct';
          window.location.href = "affinity_listing.html?id=" + encodeURIComponent(targetListing) + "&openChat=1" + threadParam;
        },
      });
    });
  }

  // Expose context setters so listing detail pages can suppress the
  // global toast for their own listing.
  window.vPortfolioVisitor.setListingPageContext   = setListingPageContext;
  window.vPortfolioVisitor.clearListingPageContext = clearListingPageContext;
  // Open the global chat drawer programmatically. Pass {thread: "__direct__"}
  // (default) or {thread: "<listingId>"} to pre-select a thread.
  window.vPortfolioVisitor.openChat = (opts) => _openGlobalDirectChat(opts);

  // ── Global "Ask Your Agent" FAB on every page ───────────────────────
  // Pages that already have their own FAB (listing detail page sets
  // up a per-listing pill in its own HTML) skip this — we just check
  // for an existing #chatFab. Otherwise we inject a small floating
  // pill bottom-right that opens the lead-capture popover (logged-out)
  // OR jumps to the Messages inbox (signed-in).
  function _injectGlobalFab(){
    if(document.getElementById("chatFab")) return;  // page has its own
    const fab = document.createElement("button");
    fab.id = "chatFab";
    fab.type = "button";
    fab.style.cssText = "position:fixed;right:24px;bottom:24px;background:#404078;color:#fff;padding:13px 20px;border-radius:30px;font-size:13px;font-weight:600;letter-spacing:.03em;cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.18);display:flex;align-items:center;gap:8px;z-index:900;border:none;font-family:'Montserrat',sans-serif";
    fab.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:16px;height:16px"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>Ask Your Agent';
    document.body.appendChild(fab);
    fab.addEventListener("click", async () => {
      const id = readIdentity();
      if(id && id.accountId){
        // Signed in → open the direct-message thread in place. No
        // navigation: the visitor stays on whatever page they're on.
        // Prefer the page-local listings drawer (consistent visual with
        // per-listing chats) when it's available; otherwise fall back
        // to the self-contained global drawer.
        if(typeof window.openCommentsDrawer === "function"){
          window.openCommentsDrawer({direct: true});
        } else {
          _openGlobalDirectChat();
        }
        return;
      }
      // Logged out → open the dark LiveChat-style popover (same look
      // as the listing detail page's anonymous form). Lifted into
      // portfolio-client.js so EVERY page gets it, not just listing
      // detail. On non-listing pages we don't capture a listingId;
      // after registration we navigate to the visitor's last-viewed
      // listing with chat auto-opened.
      const sid = window.AFFINITY_SITE_ID || (window.AFFINITY_DOMAIN
        ? await request("GET","/sites/by-domain",{ params:{ domain: window.AFFINITY_DOMAIN } }).then(s=>{ window.AFFINITY_SITE_ID = s.id; return s.id; }).catch(()=>null)
        : null);
      if(!sid) { alert("Couldn't reach the Portfolio service."); return; }
      _openGlobalAnonPopover(sid);
    });
  }

  // ── Global LiveChat-style anonymous popover ──────────────────────────
  // Shown by the global FAB on every non-listing-detail page (search
  // results, My Portfolio, etc.). Same dark welcome card UX as the
  // listing detail page's openAnonPopover but no message field — the
  // visitor's first chat message happens on whatever listing detail
  // page they land on after registration.
  //
  // Why not just lift the existing one? The listing-page version is
  // tightly coupled to its in-page chat panel (renders the form
  // inline, transitions to chat panel on submit). This one is fully
  // self-contained — injects its own DOM, animates open/close, and
  // navigates the visitor on success.
  function _openGlobalAnonPopover(siteId){
    // If a popover is already open, close it.
    const existing = document.getElementById("__velocityAnonPop");
    if(existing){ existing.remove(); return; }
    const fab = document.getElementById("chatFab");
    if(fab){ fab.style.opacity = "0"; fab.style.pointerEvents = "none"; }
    const pop = document.createElement("aside");
    pop.id = "__velocityAnonPop";
    pop.style.cssText = "position:fixed;right:24px;bottom:24px;width:340px;max-width:calc(100vw - 32px);height:460px;max-height:calc(100vh - 48px);background:#0f1720;color:#fff;border-radius:12px;box-shadow:0 0 60px rgba(255,255,255,.15),0 18px 50px rgba(15,23,32,.45);z-index:1300;display:flex;flex-direction:column;font-family:'Montserrat',sans-serif;overflow:hidden;transform:scale(.18);transform-origin:bottom right;opacity:0;transition:transform .65s cubic-bezier(.2,.85,.3,1.05),opacity .45s ease .12s";
    pop.innerHTML = ''
      + '<div style="padding:14px 16px;display:flex;align-items:center;gap:12px;border-bottom:1px solid #2a3444">'
      +   '<div style="width:44px;height:44px;border-radius:50%;background:#5a52e0;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;color:#fff;flex-shrink:0;position:relative">A'
      +     '<span style="position:absolute;right:-2px;bottom:-2px;width:12px;height:12px;border-radius:50%;background:#22c55e;border:2px solid #0f1720"></span>'
      +   '</div>'
      +   '<div style="flex:1;line-height:1.3">'
      +     '<div style="font-size:13.5px;font-weight:700">Affinity Real Estate</div>'
      +     '<div style="font-size:11.5px;color:#94a3b8">Live agent</div>'
      +   '</div>'
      +   '<span data-act="x" style="cursor:pointer;color:#94a3b8;font-size:18px;line-height:1;padding:0 4px">×</span>'
      + '</div>'
      + '<div style="flex:1;overflow-y:auto;padding:18px 18px 12px">'
      +   '<div style="font-size:13px;line-height:1.55;color:#e2e8f0;margin-bottom:18px"><b style="color:#fff">Hi! 👋</b><br/>Tell us a bit about yourself and we\'ll connect you with an agent.</div>'
      +   '<form data-form="lead">'
      +     '<label style="display:block;font-size:11px;font-weight:600;color:#cbd5e1;margin-bottom:5px;letter-spacing:.04em;text-transform:uppercase">Name</label>'
      +     '<input name="name" type="text" placeholder="Full name" required autocomplete="name" style="width:100%;background:#1a2129;color:#fff;border:1px solid #2a3444;border-radius:6px;padding:10px 12px;font-size:13px;font-family:inherit;margin-bottom:14px;outline:none;transition:border-color .15s"/>'
      +     '<label style="display:block;font-size:11px;font-weight:600;color:#cbd5e1;margin-bottom:5px;letter-spacing:.04em;text-transform:uppercase">Email</label>'
      +     '<input name="email" type="email" placeholder="you@example.com" required autocomplete="email" style="width:100%;background:#1a2129;color:#fff;border:1px solid #2a3444;border-radius:6px;padding:10px 12px;font-size:13px;font-family:inherit;margin-bottom:14px;outline:none;transition:border-color .15s"/>'
      +     '<label style="display:block;font-size:11px;font-weight:600;color:#cbd5e1;margin-bottom:5px;letter-spacing:.04em;text-transform:uppercase">Phone <span style="color:#64748b;font-weight:400;text-transform:none;letter-spacing:0">(optional)</span></label>'
      +     '<input name="phone" type="tel" placeholder="(555) 555-1234" autocomplete="tel" style="width:100%;background:#1a2129;color:#fff;border:1px solid #2a3444;border-radius:6px;padding:10px 12px;font-size:13px;font-family:inherit;margin-bottom:14px;outline:none;transition:border-color .15s"/>'
      +     '<button type="submit" style="width:100%;padding:12px;background:#5a52e0;color:#fff;border:none;border-radius:6px;font-size:13.5px;font-weight:700;cursor:pointer;font-family:inherit;letter-spacing:.02em">Start Chat</button>'
      +     '<div style="margin-top:14px;font-size:10.5px;color:#64748b;text-align:center;line-height:1.55">Already have an account? Use the same email — we\'ll send you a sign-in link.</div>'
      +   '</form>'
      +   '<div data-status style="margin-top:14px;font-size:12px;color:#94a3b8;line-height:1.5;min-height:14px"></div>'
      + '</div>';
    document.body.appendChild(pop);
    requestAnimationFrame(() => { pop.style.transform = "scale(1)"; pop.style.opacity = "1"; });

    const close = () => {
      pop.style.transform = "scale(.18)"; pop.style.opacity = "0";
      setTimeout(() => { pop.remove(); if(fab){ fab.style.opacity = ""; fab.style.pointerEvents = ""; } }, 600);
    };
    pop.querySelector("[data-act='x']").onclick = close;
    pop.querySelector("[data-form='lead']").onsubmit = async (e) => {
      e.preventDefault();
      const name  = e.target.name.value.trim();
      const email = e.target.email.value.trim();
      const phone = e.target.phone ? e.target.phone.value.trim() : "";
      const statusEl = pop.querySelector("[data-status]");
      if(!name || !email) return;
      statusEl.textContent = "Connecting…";
      try{
        // Phone is optional. When provided, lands on the portfolio_user
        // and the auto-created CRM contact so the agent has a callback
        // number alongside the email channel.
        const r = await request("POST","/chat-leads",{ body:{ sourceSiteId: siteId, email, name, phone: phone || undefined } });
        if(r.created){
          // New user: silent registration. If the current page already has
          // a chat drawer (search results, etc.) just open it in-place;
          // otherwise navigate to a listing detail page so they land
          // somewhere they can chat from.
          writeIdentity({
            userId: r.user.id, accountId: r.account.id,
            email: r.user.email, name: r.user.name || name,
            siteId: siteId,
          });
          renderHeader();
          _openEventStream();
          if(typeof window.openCommentsDrawer === "function"){
            close();
            window.openCommentsDrawer({direct: true});
          } else {
            let target = localStorage.getItem("velocity:lastListingId");
            if(!target){
              try{ const raw = localStorage.getItem("affinity:listings"); if(raw){ const a = JSON.parse(raw); if(Array.isArray(a) && a.length) target = a[0].id; } }catch{}
            }
            if(target){
              window.location.href = "affinity_listing.html?id=" + encodeURIComponent(target) + "&openChat=1&thread=direct";
            } else {
              close();
            }
          }
        } else if(r.needsVerify){
          // Existing email — magic-link path, mirrors listing detail.
          // For dev, auto-verify silently.
          const formEl = pop.querySelector("[data-form='lead']");
          formEl.style.display = "none";
          statusEl.innerHTML = '<div style="background:#1a2129;border:1px solid #2a3444;border-radius:6px;padding:14px"><h4 style="font-size:13px;font-weight:700;color:#fff;margin:0 0 6px">Check your email</h4><p style="font-size:12px;color:#cbd5e1;margin:0 0 6px;line-height:1.5">We sent a sign-in link to <b>' + email.replace(/[<>&]/g,"") + '</b>. Click the link to continue.</p><div style="font-size:11px;color:#94a3b8">The link expires in 15 minutes.</div></div>';
          if(r.magicLinkToken){
            setTimeout(async () => {
              try{
                const v = await request("GET","/users/verify",{ params:{ token: r.magicLinkToken } });
                writeIdentity({ userId:v.user.id, accountId:v.account.id, email:v.user.email, name:v.user.name||"", siteId });
                renderHeader();
                _openEventStream();
                if(typeof window.openCommentsDrawer === "function"){
                  close();
                  window.openCommentsDrawer({direct: true});
                } else {
                  let target = localStorage.getItem("velocity:lastListingId");
                  if(!target){
                    try{ const raw = localStorage.getItem("affinity:listings"); if(raw){ const a = JSON.parse(raw); if(Array.isArray(a) && a.length) target = a[0].id; } }catch{}
                  }
                  if(target){
                    window.location.href = "affinity_listing.html?id=" + encodeURIComponent(target) + "&openChat=1&thread=direct";
                  } else { close(); }
                }
              }catch{ /* leave the message on screen */ }
            }, 1500);
          }
        }
      }catch(err){
        statusEl.innerHTML = '<div style="color:#fca5a5">Couldn\'t send: ' + (err && err.message || "") + '</div>';
      }
    };
  }

  // ── Global direct-message chat drawer ────────────────────────────────
  // Opened by the "Ask Your Agent" FAB when the visitor is already
  // signed in. Renders a self-contained slide-in panel (no external
  // CSS) so it works on every page that injects the global FAB —
  // search results, My Portfolio, etc. The visitor stays on the
  // current page; no navigation to the listing detail page.
  function _escDirect(s){
    return String(s||"").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  }
  function _closeGlobalDirectChat(panel){
    if(!panel) return;
    panel.style.transform = "translateX(100%)";
    if(typeof panel.__cleanup === "function"){ try{ panel.__cleanup(); }catch{} }
    setTimeout(() => {
      if(panel.parentNode) panel.parentNode.removeChild(panel);
      const fab = document.getElementById("chatFab");
      if(fab){ fab.style.opacity = ""; fab.style.pointerEvents = ""; }
    }, 320);
  }
  function _openGlobalDirectChat(opts){
    const initialThread = (opts && opts.thread) || "__direct__";
    // Toggle: clicking the FAB while the drawer is open and on the SAME
    // thread closes it. If a specific thread is requested and the drawer
    // is already open on a different thread, switch threads instead.
    const existing = document.getElementById("__velocityDirectChat");
    if(existing){
      if(existing.__activeId === initialThread){ _closeGlobalDirectChat(existing); return; }
      const sel = existing.querySelector("[data-thread]");
      if(sel){
        // If the option isn't there yet, add it so the switcher reflects
        // the requested thread until refreshThreadList catches up.
        if(!Array.from(sel.options).find(o => o.value === initialThread)){
          const opt = document.createElement("option");
          opt.value = initialThread; opt.textContent = initialThread === "__direct__" ? "💬 Direct message" : "Listing";
          sel.appendChild(opt);
        }
        sel.value = initialThread;
        sel.dispatchEvent(new Event("change", {bubbles: true}));
      }
      return;
    }
    const id = readIdentity();
    if(!id || !id.accountId) return;
    const fab = document.getElementById("chatFab");
    if(fab){ fab.style.opacity = "0"; fab.style.pointerEvents = "none"; }

    // If the Property Portfolio drawer is open, slide in to its left
    // (offset by the portfolio's 380px width) and sit above it so the
    // visitor sees both side-by-side. Otherwise pin to the right edge.
    const withPflio = !!document.querySelector(".pflio-modal-wrap.open");
    const rightOffset = withPflio ? 380 : 0;
    const zIndex = withPflio ? 12000 : 1200;

    const panel = document.createElement("aside");
    panel.id = "__velocityDirectChat";
    panel.style.cssText = "position:fixed;top:0;right:" + rightOffset + "px;bottom:0;width:400px;max-width:100vw;background:#fff;border-left:1px solid #e2e8f0;box-shadow:-12px 0 32px rgba(15,23,32,.10);z-index:" + zIndex + ";display:flex;flex-direction:column;font-family:'Montserrat',sans-serif;transform:translateX(100%);transition:transform .32s cubic-bezier(.2,.9,.3,1.05)";
    panel.innerHTML = ''
      + '<div style="display:flex;align-items:center;justify-content:space-between;padding:14px 18px;border-bottom:1px solid #e2e8f0;background:#0f1720;color:#fff">'
      +   '<span data-title style="font-size:14px;font-weight:600;letter-spacing:.02em">Chat with your agent</span>'
      +   '<button type="button" data-act="close" aria-label="Close" style="background:none;border:none;color:#cbd5e1;font-size:22px;line-height:1;cursor:pointer;padding:0 4px;font-family:inherit">×</button>'
      + '</div>'
      + '<div style="display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid #e2e8f0;background:#f8fafc">'
      +   '<select data-thread style="flex:1;padding:7px 28px 7px 10px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;font-size:12.5px;color:#1f1f1f;cursor:pointer;font-family:inherit;font-weight:500;height:34px"><option value="__direct__">💬 Direct message</option></select>'
      + '</div>'
      + '<div data-list style="flex:1;overflow-y:auto;padding:16px 16px 8px;display:flex;flex-direction:column;gap:12px">'
      +   '<div data-empty style="margin:auto;color:#94a3b8;font-size:12.5px;text-align:center;padding:0 24px">Loading…</div>'
      + '</div>'
      + '<div style="display:flex;align-items:center;gap:8px;padding:10px 12px;border-top:1px solid #e2e8f0;background:#fff">'
      +   '<input type="text" data-input placeholder="Ask a question…" autocomplete="off" style="flex:1;padding:10px 12px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px;font-family:inherit;outline:none"/>'
      +   '<button type="button" data-send disabled aria-label="Send" style="width:40px;height:40px;border:none;border-radius:6px;background:#404078;color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="13 6 19 12 13 18"/></svg></button>'
      + '</div>';
    document.body.appendChild(panel);
    requestAnimationFrame(() => { panel.style.transform = "translateX(0)"; });

    const listEl   = panel.querySelector("[data-list]");
    const inputEl  = panel.querySelector("[data-input]");
    const sendEl   = panel.querySelector("[data-send]");
    const closeBtn = panel.querySelector("[data-act='close']");
    const threadEl = panel.querySelector("[data-thread]");
    const titleEl  = panel.querySelector("[data-title]");

    // Active thread state. `__direct__` = no-listing direct thread;
    // anything else = per-listing thread keyed by listing.id.
    let activeId = initialThread;
    let threads  = [];
    panel.__activeId = activeId;
    // Publish the active chat scope so the global toast suppresses
    // pop-ups for messages the visitor is already watching live.
    function publishScope(){
      const id = readIdentity();
      if(id && id.accountId){
        window.__affinityActiveChatScope = { accountId: id.accountId, threadKey: activeId };
      }
    }
    publishScope();

    function bubble(m){
      const isAgent = m.source === "agent" || m.fromAgent === true || (m.createdByAgentId && !m.createdByUserId);
      const style = isAgent
        ? "align-self:flex-start;background:#f1f5f9;color:#334155;border-radius:4px 12px 12px 12px"
        : "align-self:flex-end;background:#dde2f5;color:#1e293b;border-radius:12px 4px 12px 12px";
      return '<div data-msg-id="' + _escDirect(m.id) + '" style="font-size:12.5px;line-height:1.5;max-width:82%;padding:10px 12px;word-break:break-word;' + style + '">' + _escDirect(m.body || "") + '</div>';
    }
    function paint(msgs){
      if(!msgs || !msgs.length){
        listEl.innerHTML = '<div data-empty style="margin:auto;color:#94a3b8;font-size:12.5px;text-align:center;padding:0 24px">No messages yet — start the conversation.</div>';
        return;
      }
      listEl.innerHTML = msgs.map(bubble).join("");
      listEl.scrollTop = listEl.scrollHeight;
      // Fire read receipts for inbound (agent) messages now in view.
      for(const m of msgs){
        const isAgent = m.source === "agent" || m.fromAgent === true || (m.createdByAgentId && !m.createdByUserId) || (!m.authorUserId && m.authorAgentId);
        if(!isAgent) continue;
        if(m.readAt) continue;
        window.vPortfolioVisitor.markMessageRead(m.id).catch(()=>{});
      }
    }
    function paintTitle(){
      if(activeId === "__direct__"){ titleEl.textContent = "Chat with your agent"; return; }
      const t = threads.find(x => x.id === activeId);
      titleEl.textContent = t && t.label ? t.label : "Chat with your agent";
    }
    async function refreshThreadList(){
      try{
        // Fetch ALL listing-messages for this account (no listingId
        // filter) so we can group them into selectable threads.
        const r = await window.vPortfolioVisitor.listMessages(id.accountId, undefined);
        const groups = new Map();
        for(const m of (r && r.data) || []){
          const k = m.listingId || "__direct__";
          if(!groups.has(k)) groups.set(k, { listingId: m.listingId, messages: [] });
          groups.get(k).messages.push(m);
        }
        // Resolve listing details from the catalog the CRM publishes.
        let catalog = [];
        try{ const raw = localStorage.getItem("affinity:listings"); if(raw){ const p = JSON.parse(raw); if(Array.isArray(p)) catalog = p; } }catch{}
        const byId = {};
        for(const l of catalog) byId[l.id] = l;

        const ts = [];
        const dg = groups.get("__direct__");
        ts.push({
          id: "__direct__", listing: null, label: "💬 Direct message",
          lastAt: dg ? dg.messages[dg.messages.length-1].createdAt : null,
        });
        for(const [k, g] of groups){
          if(k === "__direct__") continue;
          // Address fallback: published CRM catalog → in-page affinity
          // seed (window.AFFINITY) → cryptic placeholder.
          let detail = byId[k] || null;
          if((!detail || !detail.addr) && window.AFFINITY && typeof window.AFFINITY.findListing === "function"){
            const seed = window.AFFINITY.findListing(k);
            if(seed && seed.addr) detail = seed;
          }
          ts.push({
            id: k, listing: detail,
            label: detail && detail.addr ? detail.addr : ("Listing " + String(k).slice(0,8)),
            lastAt: g.messages[g.messages.length-1].createdAt,
          });
        }
        ts.sort((a,b) => (b.lastAt||"").localeCompare(a.lastAt||""));
        threads = ts;
        threadEl.innerHTML = ts.map(t =>
          '<option value="' + _escDirect(t.id) + '"' + (t.id === activeId ? " selected" : "") + '>' + _escDirect(t.label) + '</option>'
        ).join("");
        paintTitle();
      }catch(e){
        // Non-fatal — keep the existing dropdown contents.
      }
    }
    async function loadActive(){
      try{
        const key = activeId === "__direct__" ? "direct" : activeId;
        const r = await window.vPortfolioVisitor.listMessages(id.accountId, key);
        paint((r && r.data) || []);
      }catch(err){
        listEl.innerHTML = '<div style="margin:auto;color:#b91c1c;font-size:12.5px;text-align:center;padding:0 24px">Couldn\'t load messages</div>';
      }
    }

    let unsub = null;
    if(typeof window.vPortfolioVisitor.onEvent === "function"){
      unsub = window.vPortfolioVisitor.onEvent(({type, data}) => {
        if(type !== "listing_message_created") return;
        const ident = readIdentity();
        if(!ident || data.accountId !== ident.accountId) return;
        const incomingKey = data.listingId || "__direct__";
        // Refresh the thread list so brand-new threads show up.
        refreshThreadList();
        // Only live-append if the event belongs to the active thread.
        if(incomingKey !== activeId) return;
        if(listEl.querySelector('[data-msg-id="' + _escDirect(data.id) + '"]')) return;
        const empty = listEl.querySelector("[data-empty]");
        if(empty) listEl.innerHTML = "";
        listEl.insertAdjacentHTML("beforeend", bubble(data));
        listEl.scrollTop = listEl.scrollHeight;
      });
    }

    function onKey(e){ if(e.key === "Escape") _closeGlobalDirectChat(panel); }
    document.addEventListener("keydown", onKey);
    panel.__cleanup = () => {
      document.removeEventListener("keydown", onKey);
      if(unsub) unsub();
      if(window.__affinityActiveChatScope) window.__affinityActiveChatScope = null;
    };

    threadEl.addEventListener("change", () => {
      activeId = threadEl.value || "__direct__";
      panel.__activeId = activeId;
      publishScope();
      paintTitle();
      listEl.innerHTML = '<div data-empty style="margin:auto;color:#94a3b8;font-size:12.5px;text-align:center;padding:0 24px">Loading…</div>';
      loadActive();
    });
    closeBtn.addEventListener("click", () => _closeGlobalDirectChat(panel));
    inputEl.addEventListener("input", () => { sendEl.disabled = !inputEl.value.trim(); });
    inputEl.addEventListener("keydown", (e) => {
      if(e.key === "Enter" && !e.shiftKey && inputEl.value.trim()){ e.preventDefault(); sendEl.click(); }
    });
    sendEl.addEventListener("click", async () => {
      const text = inputEl.value.trim();
      if(!text) return;
      sendEl.disabled = true;
      try{
        const targetListing = activeId === "__direct__" ? null : activeId;
        await window.vPortfolioVisitor.sendMessage(id.accountId, targetListing, text);
        inputEl.value = "";
        await loadActive();
        await refreshThreadList();
      }catch(err){
        alert("Couldn't send: " + (err && err.message || err));
      }finally{
        sendEl.disabled = !inputEl.value.trim();
        inputEl.focus();
      }
    });

    refreshThreadList();
    loadActive();
    inputEl.focus();
  }

  // Auto-render the header chip and (if signed in) open the event stream
  // once the DOM is ready. Wire the global toast at the same time so it
  // listens for the rest of the page's lifetime.
  //
  // Performance: critical-path work (header chip + event stream so chat
  // works) runs immediately on DOMContentLoaded. The FAB injection and
  // toast wiring are deferred to browser-idle time via requestIdleCallback
  // so they never compete with the visitor's first interaction or the
  // page's Core Web Vitals (LCP/CLS/INP). Falls back to setTimeout on
  // browsers without requestIdleCallback (older Safari).
  function _bootDom(){
    renderHeader();
    if(readIdentity()) _openEventStream();
    const _idle = window.requestIdleCallback || (cb => setTimeout(cb, 1));
    _idle(() => {
      _wireGlobalToast();
      _injectGlobalFab();
    }, { timeout: 2000 });
  }
  if(document.readyState==="loading"){
    document.addEventListener("DOMContentLoaded", _bootDom);
  } else {
    _bootDom();
  }
})();
