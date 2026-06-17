// ── Gmail / Google API Email Integration ─────────────────────
// Credentials & scopes come from js/config.js (VELOCITY_CONFIG.google).
const GMAIL_CLIENT_ID = (window.VELOCITY_CONFIG || {}).google?.clientId || "";
const GMAIL_SCOPES = (window.VELOCITY_CONFIG || {}).google?.scopeString || "";
const GMAIL_USERINFO_ENDPOINT = (window.VELOCITY_CONFIG || {}).google?.userInfoEndpoint || "https://www.googleapis.com/oauth2/v2/userinfo";
const GMAIL_PEOPLE_BASE = (window.VELOCITY_CONFIG || {}).google?.peopleApiBase || "https://people.googleapis.com/v1";

let gmailTokenClient = null;
let gmailAccessToken = null;
let gmailAccount = null; // {name, email}
let gapiInited = false;
let gisInited = false;

// ── Token auto-refresh ─────────────────────────────────────────────
// Google access tokens last ~1 hour. Without refresh, mid-session work
// suddenly starts 401'ing (push fails, pull fails, calendar fails) and
// the user has to logout/login to recover. requestAccessToken with
// prompt:"" attempts a silent refresh — works as long as the user is
// still signed into Google in this browser AND has previously authorized.
// Resolves to the new access_token on success, null on failure (which
// falls back to the existing reconnect flow).
function gmailRefreshTokenSilent() {
  // Server flow: re-fetch from the backend (which refreshes server-side).
  if (gmailServerFlowOn()) return gmailServerApplyToken().catch(() => null);
  return new Promise((resolve) => {
    if (!gmailTokenClient) return resolve(null);
    let settled = false;
    const safety = setTimeout(() => { if (!settled) { settled = true; resolve(null); } }, 5000);
    // Re-bind callback to capture the new token. The token client persists
    // across the whole session so we just patch its callback for this call.
    const previousCallback = gmailTokenClient.callback;
    gmailTokenClient.callback = (resp) => {
      if (settled) return;
      settled = true;
      clearTimeout(safety);
      gmailTokenClient.callback = previousCallback;
      if (resp.error || !resp.access_token) return resolve(null);
      gmailAccessToken = resp.access_token;
      gapi.client.setToken({ access_token: resp.access_token });
      const lifeSec = resp.expires_in || 3600;
      try {
        localStorage.setItem("gmailToken", resp.access_token);
        localStorage.setItem("gmailExpiry", String(Date.now() + lifeSec * 1000));
      } catch (e) { /* ignore */ }
      // Notify listeners (e.g. the calendar pull circuit-breaker in app.jsx)
      // that a fresh token is in hand so they can reset their auth-fail state.
      try { window.dispatchEvent(new CustomEvent("velocity:google-token-refreshed")); } catch (e) {}
      resolve(resp.access_token);
    };
    try {
      // Silent (hidden-iframe) refresh — no popup. See gmailSilentRefresh.
      gmailTokenClient.requestAccessToken({ prompt: "none" });
    } catch (e) {
      if (!settled) { settled = true; clearTimeout(safety); resolve(null); }
    }
  });
}

// Wrap a Google API call with one auto-retry on 401. Errors from gapi.client
// surface as objects with a `status` or `result.error.code` of 401. Errors
// from raw fetch surface as Response objects with .status === 401, which the
// caller has typically already inspected and re-thrown — for those, the
// message tends to contain "Request had invalid authentication credentials".
async function withGoogleAuthRetry(fn) {
  try {
    return await fn();
  } catch (e) {
    const status = e && (e.status || e.code || (e.result && e.result.error && e.result.error.code));
    const msg = (e && (e.message || (e.result && e.result.error && e.result.error.message))) || "";
    const is401 = status === 401 || /unauthorized|invalid.*credentials|invalid.*token/i.test(msg);
    if (!is401) throw e;
    // Token expired mid-session — try silent refresh once.
    const fresh = await gmailRefreshTokenSilent();
    if (!fresh) throw e; // Refresh failed; surface the original error so caller can prompt reconnect.
    return await fn();
  }
}

// Wait for gapi.client to load. The Google API script tag is loaded async,
// so on a cold page boot React may mount and call initGmail() BEFORE gapi
// is on window. Previously we rejected immediately in that case, which
// caused auto-reconnect to silently fail on browser-restart cold loads.
// Now we poll for gapi up to ~5s before giving up.
function ensureGapi() {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const ready = () => {
      if (gapiInited) return resolve();
      gapi.load("client", async () => {
        try {
          await gapi.client.init({});
          await gapi.client.load("gmail", "v1");
          gapiInited = true;
          resolve();
        } catch (e) { reject(e); }
      });
    };
    const tick = () => {
      if (typeof gapi !== "undefined") return ready();
      if (Date.now() - startedAt > 5000) return reject(new Error("Google API not loaded (timeout)"));
      setTimeout(tick, 100);
    };
    tick();
  });
}

// ── Server-side OAuth bridge (durable reconnect) ───────────────────
// When VELOCITY_CONFIG.google.serverFlow is ON, the access token comes from
// the backend (which holds an encrypted refresh token and mints fresh tokens
// server-side) instead of the GIS token client. These helpers adapt that into
// the same module-scoped gmailAccessToken / gmailAccount this file already
// uses, so every downstream API call (send/fetch/contacts/calendar) works
// unchanged. When the flag is OFF, none of this runs.
function gmailServerFlowOn() {
  return !!(window.googleServerFlow && window.googleServerFlow.enabled && window.googleServerFlow.enabled());
}

// Pull a fresh access token from the backend and apply it locally. Throws if
// there is no stored connection (so callers can fall back to the modal).
async function gmailServerApplyToken() {
  const tok = await window.googleServerFlow.getToken();
  if (!tok || !tok.accessToken) throw new Error("No Google connection on the backend");
  gmailAccessToken = tok.accessToken;
  try { if (typeof gapi !== "undefined" && gapi.client) gapi.client.setToken({ access_token: tok.accessToken }); } catch (e) {}
  try {
    // Cache for UI fast-path only; the backend is the source of truth and
    // refreshes on the next getToken() call near expiry.
    localStorage.setItem("gmailToken", tok.accessToken);
    if (tok.expiresAt) localStorage.setItem("gmailExpiry", String(new Date(tok.expiresAt).getTime()));
  } catch (e) {}
  try { window.dispatchEvent(new CustomEvent("velocity:google-token-refreshed")); } catch (e) {}
  return tok.accessToken;
}

// Resolve the connected account label. Uses the userinfo endpoint (the
// userinfo.email scope is always granted, incl. the sensitive-only prod client
// that lacks Gmail scope), falling back to any cached label.
async function gmailServerFetchAccount() {
  try {
    const info = await fetch(GMAIL_USERINFO_ENDPOINT, {
      headers: { Authorization: "Bearer " + gmailAccessToken }
    }).then(r => r.ok ? r.json() : null);
    if (info && info.email) {
      gmailAccount = { name: info.name || info.email, email: info.email };
      try { localStorage.setItem("gmailAccount", JSON.stringify(gmailAccount)); } catch (e) {}
    }
  } catch (e) { /* label is best-effort */ }
  return gmailAccount;
}

// Connect via the server-side code flow (replaces the GIS token popup).
async function gmailServerSignIn() {
  await ensureGapi();
  const res = await window.googleServerFlow.connect(); // { email } — throws on cancel
  await gmailServerApplyToken();
  if (res && res.email) gmailAccount = { name: res.email, email: res.email };
  await gmailServerFetchAccount(); // upgrade display name from userinfo
  try { localStorage.setItem("gmailEverAuthorized", "1"); } catch (e) {}
  try { window.dispatchEvent(new CustomEvent("velocity:google-signed-in", { detail: gmailAccount })); } catch (e) {}
  return gmailAccount;
}

// Restore on load: ask the backend for a token; null if not connected.
async function gmailServerRestore() {
  try { await ensureGapi(); } catch (e) {}
  try {
    await gmailServerApplyToken();
  } catch (e) { return null; }
  const cachedAcct = localStorage.getItem("gmailAccount");
  if (cachedAcct) { try { gmailAccount = JSON.parse(cachedAcct); } catch (e) {} }
  if (!gmailAccount) await gmailServerFetchAccount();
  return gmailAccount;
}

// Initialize Gmail — try to restore session
async function initGmail() {
  if (gmailServerFlowOn()) return gmailServerRestore();
  try {
    await ensureGapi();
    // Cached token + account survive browser close (localStorage). Access
    // tokens expire (~1hr) so we always verify with a profile call before
    // claiming we're connected. If the cached token is dead, attempt a
    // silent re-auth (prompt: "none") which works as long as the user is
    // still signed into Google in this browser AND has previously
    // authorized the app.
    const cached = localStorage.getItem("gmailToken");
    const cachedAcct = localStorage.getItem("gmailAccount");
    const cachedExpiry = parseInt(localStorage.getItem("gmailExpiry") || "0", 10);
    if (cached && cachedAcct) {
      gmailAccessToken = cached;
      gapi.client.setToken({ access_token: cached });
      gmailAccount = JSON.parse(cachedAcct);
      // Fast path: if the cached token still has > 60s of life, trust it
      // and skip the API verify roundtrip. This is what makes "close
      // browser, reopen, instantly connected" work within the 1-hour token
      // window. After expiry we try silent re-auth, then fall back to modal.
      if (cachedExpiry > Date.now() + 60_000) {
        // If the cached label lacks the email (e.g. connected on a client
        // without Gmail scope), resolve it via the always-granted userinfo
        // endpoint so the avatar menu can show the address on restore.
        if (!gmailAccount || !gmailAccount.email) { try { await gmailServerFetchAccount(); } catch (e) { /* best-effort */ } }
        return gmailAccount;
      }
      // Token expired (or close to it) — try silent re-auth.
      const refreshed = await gmailSilentRefresh();
      if (refreshed) return refreshed;
      // Silent re-auth failed → clear everything; the app will surface the modal.
      gmailAccessToken = null;
      gmailAccount = null;
      localStorage.removeItem("gmailToken");
      localStorage.removeItem("gmailAccount");
      localStorage.removeItem("gmailExpiry");
      return null;
    }
    return null;
  } catch (e) {
    console.error("Gmail init error:", e);
    return null;
  }
}

// Attempt to silently refresh a Google access token using the user's
// existing Google session. Returns the gmailAccount on success, null on
// failure (e.g., user signed out of Google, or never authorized this app).
async function gmailSilentRefresh() {
  if (gmailServerFlowOn()) {
    try { await gmailServerApplyToken(); return gmailAccount || await gmailServerFetchAccount(); }
    catch (e) { return null; }
  }
  if (!GMAIL_CLIENT_ID) return null;
  try { await ensureGapi(); } catch (e) { return null; }
  if (typeof google === "undefined" || !google.accounts?.oauth2) return null;
  return new Promise((resolve) => {
    let settled = false;
    const safety = setTimeout(() => { if (!settled) { settled = true; resolve(null); } }, 5000);
    try {
      const client = google.accounts.oauth2.initTokenClient({
        client_id: GMAIL_CLIENT_ID,
        scope: GMAIL_SCOPES,
        callback: async (resp) => {
          if (settled) return; settled = true; clearTimeout(safety);
          if (resp.error || !resp.access_token) { resolve(null); return; }
          gmailAccessToken = resp.access_token;
          gapi.client.setToken({ access_token: resp.access_token });
          try {
            const profile = await gapi.client.gmail.users.getProfile({ userId: "me" });
            const cachedAcct = localStorage.getItem("gmailAccount");
            gmailAccount = cachedAcct
              ? JSON.parse(cachedAcct)
              : { name: profile.result.emailAddress, email: profile.result.emailAddress };
            const lifeSec = resp.expires_in || 3600;
            const expiryMs = Date.now() + lifeSec * 1000;
            localStorage.setItem("gmailToken", resp.access_token);
            localStorage.setItem("gmailAccount", JSON.stringify(gmailAccount));
            localStorage.setItem("gmailExpiry", String(expiryMs));
            resolve(gmailAccount);
          } catch (e) { resolve(null); }
        },
        error_callback: () => { if (!settled) { settled = true; clearTimeout(safety); resolve(null); } }
      });
      // prompt:"none" forces a SILENT token grant via a hidden iframe — no
      // popup. If the user hasn't authorized or is signed out of Google, GIS
      // fires error_callback and we resolve null (no UI flash); the app then
      // falls back to an explicit, user-initiated reconnect. ("" would let GIS
      // pop the account chooser — the modal that flashed on login.)
      client.requestAccessToken({ prompt: "none" });
    } catch (e) { if (!settled) { settled = true; clearTimeout(safety); resolve(null); } }
  });
}

// Sign in via Google Identity Services popup
function gmailSignIn() {
  return new Promise(async (resolve, reject) => {
    // Server flow: code-client popup → backend exchange (durable refresh token).
    if (gmailServerFlowOn()) {
      try { return resolve(await gmailServerSignIn()); }
      catch (e) { return reject(e); }
    }
    if (!GMAIL_CLIENT_ID) return reject(new Error("Gmail Client ID not configured. Set GMAIL_CLIENT_ID in gmail.js"));
    try {
      await ensureGapi();
    } catch (e) {
      return reject(e);
    }
    if (typeof google === "undefined" || !google.accounts?.oauth2) {
      return reject(new Error("Google Identity Services not loaded"));
    }
    gmailTokenClient = google.accounts.oauth2.initTokenClient({
      client_id: GMAIL_CLIENT_ID,
      scope: GMAIL_SCOPES,
      callback: async (resp) => {
        if (resp.error) return reject(new Error(resp.error));
        gmailAccessToken = resp.access_token;
        gapi.client.setToken({ access_token: resp.access_token });
        // Get user profile
        try {
          const profile = await gapi.client.gmail.users.getProfile({ userId: "me" });
          gmailAccount = { name: profile.result.emailAddress, email: profile.result.emailAddress };
          // Also try to get display name from userinfo
          try {
            const info = await fetch(GMAIL_USERINFO_ENDPOINT, {
              headers: { Authorization: "Bearer " + resp.access_token }
            }).then(r => r.json());
            if (info.name) gmailAccount.name = info.name;
          } catch (e) { /* display name optional */ }
          // Persist token + when it expires so init() can fast-path on next
          // visit without an API roundtrip. expires_in is seconds.
          const lifeSec = resp.expires_in || 3600;
          const expiryMs = Date.now() + lifeSec * 1000;
          localStorage.setItem("gmailToken", resp.access_token);
          localStorage.setItem("gmailAccount", JSON.stringify(gmailAccount));
          localStorage.setItem("gmailExpiry", String(expiryMs));
          // Mark that this browser has authorized the app at least once.
          // This flag persists across logout so future sign-ins use
          // "select_account" instead of forcing the full consent screen.
          localStorage.setItem("gmailEverAuthorized", "1");
          // Notify the app that a Google session is now active so any
          // post-sign-in work (e.g., calendar pull) can fire immediately
          // instead of waiting on a polling timer.
          try { window.dispatchEvent(new CustomEvent("velocity:google-signed-in", { detail: gmailAccount })); } catch (e) {}
          resolve(gmailAccount);
        } catch (e) {
          reject(new Error("Failed to get Gmail profile: " + e.message));
        }
      }
    });
    // Decide which prompt mode to request. First-time grants need the full
    // consent screen — Google requires explicit user opt-in to each scope.
    // Once we know Google has a prior consent on file (the user has signed
    // in to this app before on this browser), we use "select_account" so
    // returning users only see the account picker, not the scope checkboxes.
    //
    // Tracked via a dedicated `gmailEverAuthorized` localStorage flag that
    // is INTENTIONALLY NOT cleared on logout — logout in our UX means "stop
    // syncing", not "revoke access". The user's grant on Google's side is
    // still valid, so re-prompting for full consent every login is wasted
    // friction. The flag is only cleared when the user explicitly revokes
    // the app from their Google account settings (which we can't detect, so
    // we just leave it; if Google rejects the silent re-auth, GIS itself
    // shows the consent UI as a fallback).
    //
    // Note: even with "select_account", Google may still show full consent
    // if their session is stale, scopes changed, or they choose to re-verify.
    // That's outside our control.
    const everAuthorized = localStorage.getItem("gmailEverAuthorized") === "1";
    const promptMode = everAuthorized ? "select_account" : "consent";
    gmailTokenClient.requestAccessToken({ prompt: promptMode });
  });
}

// Sign out — clears the local session ("stop syncing this browser") but
// deliberately does NOT revoke the OAuth grant on Google's side. Revoking
// would force the user to re-walk the entire consent screen (re-tick every
// scope checkbox) on the next sign-in, which is not what "logout" means in
// our UX. The user's prior grant stays valid on Google's side, so the next
// gmailSignIn can use prompt:"select_account" to skip the consent UI
// entirely.
//
// Note: gmailEverAuthorized is also intentionally preserved so the prompt
// logic in gmailSignIn correctly chooses select_account on next login.
//
// If a user genuinely wants to revoke the grant, they can do it from their
// Google account settings (myaccount.google.com → Security → Third-party
// access). That's the standard place users expect to revoke OAuth grants.
function gmailSignOut() {
  // Server flow: also revoke + delete the stored refresh token on the backend.
  // Best-effort and fire-and-forget — local teardown below is what severs the
  // session in this tab regardless.
  if (gmailServerFlowOn()) { try { window.googleServerFlow.disconnect(); } catch (e) {} }
  gmailAccessToken = null;
  gmailAccount = null;
  if (typeof gapi !== "undefined" && gapi.client) gapi.client.setToken(null);
  localStorage.removeItem("gmailToken");
  localStorage.removeItem("gmailAccount");
  localStorage.removeItem("gmailExpiry");
}

// Send email via Gmail API
async function gmailSendEmail({ to, cc, subject, body, isHtml }) {
  if (!gmailAccessToken) throw new Error("Not authenticated with Gmail");
  const toList = to.split(",").map(e => e.trim()).filter(Boolean);
  const ccList = cc ? cc.split(",").map(e => e.trim()).filter(Boolean) : [];
  const boundary = "boundary_" + Date.now();
  const mimeLines = [
    "MIME-Version: 1.0",
    "To: " + toList.join(", "),
  ];
  if (ccList.length) mimeLines.push("Cc: " + ccList.join(", "));
  mimeLines.push("Subject: " + (subject || "(No subject)"));
  if (isHtml) {
    mimeLines.push("Content-Type: text/html; charset=UTF-8");
    mimeLines.push("");
    mimeLines.push(body || "");
  } else {
    mimeLines.push("Content-Type: text/plain; charset=UTF-8");
    mimeLines.push("");
    mimeLines.push(body || "");
  }
  const raw = mimeLines.join("\r\n");
  // Base64url encode
  const encoded = btoa(unescape(encodeURIComponent(raw)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const resp = await gapi.client.gmail.users.messages.send({
    userId: "me",
    resource: { raw: encoded }
  });
  return resp.result;
}

// Parse email headers from Gmail message
function _parseGmailHeaders(msg) {
  const headers = msg.payload?.headers || [];
  const get = name => (headers.find(h => h.name.toLowerCase() === name.toLowerCase()) || {}).value || "";
  const fromRaw = get("From");
  const fromMatch = fromRaw.match(/<(.+?)>/);
  const fromEmail = fromMatch ? fromMatch[1] : fromRaw;
  const fromName = fromRaw.replace(/<.*>/, "").trim().replace(/^"|"$/g, "") || fromEmail;
  return {
    from: fromEmail.toLowerCase(),
    fromName: fromName,
    to: get("To"),
    cc: get("Cc"),
    subject: get("Subject"),
    date: get("Date"),
  };
}

// Fetch emails involving a contact
async function gmailFetchEmails(contactEmail, maxResults = 50) {
  if (!gmailAccessToken) return { sent: [], received: [] };
  const myEmail = (gmailAccount?.email || "").toLowerCase();
  console.log("[Gmail Sync] Fetching for:", contactEmail);

  try {
    // Restrict to messages BETWEEN this contact and the connected account.
    // The previous query `from:X OR to:X` returned threads where the contact
    // was merely CC'd among many recipients, including conversations between
    // other people that happened to copy the contact — not what the agent
    // expects on a contact's Activity tab. New query requires both parties
    // to appear: (from contact AND to/cc me) OR (from me AND to/cc contact).
    const q = myEmail
      ? "(from:" + contactEmail + " AND (to:" + myEmail + " OR cc:" + myEmail + ")) OR " +
        "(from:" + myEmail + " AND (to:" + contactEmail + " OR cc:" + contactEmail + "))"
      : "from:" + contactEmail + " OR to:" + contactEmail; // fallback if account email is unknown
    const listResp = await gapi.client.gmail.users.messages.list({
      userId: "me",
      q,
      maxResults: Math.min(maxResults * 2, 200)
    });
    const messageIds = (listResp.result.messages || []).map(m => m.id);
    console.log("[Gmail Sync]", contactEmail, "— found", messageIds.length, "message IDs");
    if (messageIds.length === 0) return { sent: [], received: [] };

    // Fetch message metadata in batches
    const messages = [];
    const batchSize = 20;
    for (let i = 0; i < messageIds.length; i += batchSize) {
      const batch = messageIds.slice(i, i + batchSize);
      const fetches = batch.map(id =>
        gapi.client.gmail.users.messages.get({
          userId: "me",
          id: id,
          format: "metadata",
          metadataHeaders: ["From", "To", "Cc", "Subject", "Date"]
        }).then(r => r.result).catch(() => null)
      );
      const results = await Promise.all(fetches);
      results.forEach(r => { if (r) messages.push(r); });
    }

    const received = [];
    const sent = [];

    messages.forEach(msg => {
      const h = _parseGmailHeaders(msg);
      const isSentByMe = h.from === myEmail;
      const dateStr = h.date ? new Date(h.date).toISOString() : "";
      console.log("[Gmail Sync] msg:", h.subject?.slice(0,40), "| from:", h.from, "| to:", h.to?.slice(0,60), "| sentByMe:", isSentByMe);
      const base = {
        msgId: msg.id,
        t: "Email",
        m: (msg.snippet || "").slice(0, 200),
        subject: h.subject || "",
        preview: msg.snippet || "",
        from: h.from,
        fromName: h.fromName,
        to: h.to || "",
        cc: h.cc || "",
        synced: true
      };
      if (isSentByMe) {
        sent.push({ ...base, id: "gm_s_" + msg.id.slice(-12), sub: "Sent",
          d: dateStr.slice(0, 10), dt: dateStr });
      } else {
        received.push({ ...base, id: "gm_r_" + msg.id.slice(-12), sub: "Received",
          d: dateStr.slice(0, 10), dt: dateStr });
      }
    });

    console.log("[Gmail Sync]", contactEmail, "— sent:", sent.length, "received:", received.length);
    return { received: received.slice(0, maxResults), sent: sent.slice(0, maxResults) };
  } catch (e) {
    console.error("[Gmail Sync] Error:", e);
    return { sent: [], received: [] };
  }
}

// Fetch recent unread inbox messages (sender-agnostic). Used by the
// Dashboard's Inbox section + KPI to show real Gmail mail instead of seed
// data. Returns items in the CRM's inbox-state shape (id, contactName,
// contactEmail, channel, subject, snippet, dt, source, msgId) so they
// merge cleanly into the existing `inbox` array. Defaults to unread-only
// so the "Unread Inbox" label stays honest.
async function gmailFetchRecentInbox(maxResults = 20, opts = {}) {
  if (!gmailAccessToken) return [];
  const q = opts.q || "in:inbox is:unread";
  try {
    const listResp = await gapi.client.gmail.users.messages.list({
      userId: "me", q, maxResults
    });
    const ids = (listResp.result.messages || []).map(m => m.id);
    if (ids.length === 0) return [];

    // Batch-fetch metadata (same shape as gmailFetchEmails, but we keep
    // them all as "received" — sender-agnostic inbox pull).
    const messages = [];
    const batchSize = 20;
    for (let i = 0; i < ids.length; i += batchSize) {
      const batch = ids.slice(i, i + batchSize);
      const fetches = batch.map(id =>
        gapi.client.gmail.users.messages.get({
          userId: "me", id, format: "metadata",
          metadataHeaders: ["From", "To", "Subject", "Date"]
        }).then(r => r.result).catch(() => null)
      );
      const results = await Promise.all(fetches);
      results.forEach(r => { if (r) messages.push(r); });
    }

    return messages.map(msg => {
      const h = _parseGmailHeaders(msg);
      const dt = h.date ? new Date(h.date).toISOString() : "";
      return {
        id: "in_gm_" + msg.id.slice(-12),
        msgId: msg.id,
        source: "gmail",
        channel: "email",
        contactName: h.fromName || h.from || "(unknown)",
        contactEmail: h.from || "",
        subject: h.subject || "",
        snippet: (msg.snippet || "").slice(0, 200),
        dt
      };
    }).filter(item => item.dt) // drop items with no parseable date
      .sort((a, b) => b.dt.localeCompare(a.dt));
  } catch (e) {
    console.error("[Gmail] gmailFetchRecentInbox error:", e);
    return [];
  }
}

// Mark a Gmail message as read by removing the UNREAD label. Called when
// the agent reads/replies/dismisses an inbox item in the CRM so the same
// message doesn't re-surface on the next inbox poll. Silent on failure —
// the local dismissed-set still hides the row, so a Gmail-side error
// degrades gracefully (re-toast on next poll, but at least the inbox is
// clean).
async function gmailMarkRead(messageId) {
  if (!gmailAccessToken || !messageId) return false;
  try {
    await gapi.client.gmail.users.messages.modify({
      userId: "me",
      id: messageId,
      resource: { removeLabelIds: ["UNREAD"] }
    });
    return true;
  } catch (e) {
    console.warn("[Gmail] markRead failed:", messageId, e?.message || e);
    return false;
  }
}

// Read full email body
async function gmailReadEmail(messageId) {
  const resp = await gapi.client.gmail.users.messages.get({
    userId: "me",
    id: messageId,
    format: "full"
  });
  return resp.result;
}

function isGmailConnected() { return !!gmailAccount && !!gmailAccessToken; }
function getGmailAccount() { return gmailAccount; }

// Validate mailbox — check we can actually read real emails
async function gmailValidateMailbox() {
  try {
    const resp = await gapi.client.gmail.users.messages.list({
      userId: "me", maxResults: 5, q: "in:inbox"
    });
    const count = resp.result.resultSizeEstimate || 0;
    return { valid: count >= 1, messageCount: count };
  } catch (e) {
    return { valid: false, messageCount: 0, error: e.message };
  }
}

// Fetch contacts from Google People API
function _gmailMapPersonToContact(person) {
  const names = person.names || [];
  const phones = person.phoneNumbers || [];
  const emails = person.emailAddresses || [];
  const orgs = person.organizations || [];
  const addresses = person.addresses || [];
  const birthdays = person.birthdays || [];
  const urls = person.urls || [];
  const displayName = names[0]?.displayName || "";
  const phone1 = phones[0]?.canonicalForm || phones[0]?.value || "";
  const phone1Type = (phones[0]?.type || "mobile").toLowerCase();
  const phone2 = phones[1]?.canonicalForm || phones[1]?.value || "";
  const phone2Type = (phones[1]?.type || "mobile").toLowerCase();
  const email = emails[0]?.value || "";
  const company = orgs[0]?.name || "";
  const title = orgs[0]?.title || "";
  // Address: prefer the first address. Google splits into structured fields.
  const a = addresses[0] || {};
  const address = a.streetAddress || "";
  const city = a.city || "";
  const state = a.region || "";
  const zip = a.postalCode || "";
  const country = a.country || "";
  // Birthday: Google's structured `date` is preferred, but some contacts only
  // have `text`. We emit YYYY-MM-DD when possible, else empty (CRM tolerates "").
  const bd = birthdays[0]?.date;
  let birthday = "";
  if (bd && bd.year && bd.month && bd.day) {
    birthday = String(bd.year).padStart(4, "0") + "-" + String(bd.month).padStart(2, "0") + "-" + String(bd.day).padStart(2, "0");
  }
  // The CRM's contact form keeps one social/web URL per contact: a value
  // (`social`) plus a type discriminator (`socialType`: website | linkedin |
  // instagram | facebook). Google's People API stores urls as { value, type }
  // — type is a free-form string. We round-trip the type label so a contact
  // imported as a LinkedIn URL stays a LinkedIn URL after a push/pull cycle.
  // If the type isn't one we recognize, default to "website".
  const socialUrlVal = urls[0]?.value || "";
  const rawType = (urls[0]?.type || "").toLowerCase();
  const recognized = ["website","linkedin","instagram","facebook"];
  const social = socialUrlVal;
  const socialType = recognized.includes(rawType) ? rawType : "website";
  const sources = person.metadata?.sources || [];
  const updateTime = sources.reduce((latest, s) => {
    const t = s.updateTime;
    return t && (!latest || t > latest) ? t : latest;
  }, null);
  if (!displayName) return null;
  return {
    id: "gc_" + (person.resourceName || "").replace("people/", ""),
    resourceName: person.resourceName || "",
    name: displayName,
    phone: phone1,
    phone1: phone1,
    phone1Type: phone1Type,
    phone2: phone2,
    phone2Type: phone2Type,
    email: email,
    company: company,
    title: title,
    address: address,
    city: city,
    state: state,
    zip: zip,
    country: country,
    birthday: birthday,
    social: social,
    socialType: socialType,
    source: "Google",
    updatedAt: updateTime || null
  };
}

// Pull the user's Google connections.
//
// Incremental sync via syncToken (§9): pass the syncToken returned by a prior
// pull to get ONLY the connections changed since then — including DELETED ones,
// which Google returns as a person with metadata.deleted === true. We always
// request a fresh nextSyncToken so the next pull can be incremental too.
//
// People API contract notes:
//   • requestSyncToken is incompatible with sortOrder, so we don't sort here
//     (callers order the rail themselves).
//   • nextSyncToken is only present on the LAST page of a sync, so we paginate
//     internally (capped) to obtain it plus the full delta. If we hit the cap
//     before the last page, we return no token → the next pull is a full sync.
//   • An expired/invalid syncToken yields HTTP 400 (EXPIRED_SYNC_TOKEN); we
//     recover by re-running as a full sync.
//
// Returns: { contacts, deleted: string[] (resourceNames), syncToken, nextPageToken, totalPeople }
// Exponential-backoff retry for transient Google API errors — 429 (rate limit)
// and 503 (unavailable). Respects a Retry-After header when present; otherwise
// backs off 0.5s → 1s → 2s (+ jitter). Any other status (401/403/400/404…) and
// the final attempt return the Response immediately for the caller to inspect /
// throw, so existing error handling is unchanged. Composes INSIDE
// withGoogleAuthRetry (which handles 401 → silent refresh): auth-retry outside,
// rate-limit-retry inside. Drop-in for `fetch(url, options)`; returns a Response.
async function gmailFetchRetry(url, options, retries = 3) {
  for (let attempt = 0; ; attempt++) {
    const resp = await fetch(url, options);
    if ((resp.status !== 429 && resp.status !== 503) || attempt >= retries) return resp;
    const ra = parseInt((resp.headers && resp.headers.get("retry-after")) || "", 10);
    const waitMs = Number.isFinite(ra)
      ? Math.min(ra * 1000, 30000)
      : Math.min(2000, 500 * Math.pow(2, attempt)) + Math.floor(Math.random() * 250);
    await new Promise((r) => setTimeout(r, waitMs));
  }
}

async function gmailFetchContacts({ pageSize = 100, pageToken = null, syncToken = null } = {}) {
  if (!gmailAccessToken) return { contacts: [], deleted: [], syncToken: null, nextPageToken: null };
  const PERSON_FIELDS = "names,phoneNumbers,emailAddresses,organizations,addresses,birthdays,urls,metadata";
  const MAX_PAGES = 25; // ~2500 changes per pull — far beyond any incremental delta

  // One page fetch, wrapped with withGoogleAuthRetry so a single 401 triggers a
  // silent token refresh + one retry.
  const fetchPage = (pToken, sToken) => withGoogleAuthRetry(async () => {
    const params = new URLSearchParams({
      personFields: PERSON_FIELDS,
      pageSize: String(Math.min(pageSize, 100)),
      requestSyncToken: "true"
    });
    if (sToken) params.set("syncToken", sToken);
    if (pToken) params.set("pageToken", pToken);
    const resp = await gmailFetchRetry(
      GMAIL_PEOPLE_BASE + "/people/me/connections?" + params.toString(),
      { headers: { Authorization: "Bearer " + gmailAccessToken } }
    );
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      const e = new Error(err.error?.message || "Failed to fetch contacts");
      e.status = resp.status;
      throw e;
    }
    return resp.json();
  });

  // Walk every page of one sync, splitting live vs. deleted connections and
  // capturing the final nextSyncToken.
  const collectAll = async (sToken) => {
    const contacts = [];
    const deleted = [];
    let pToken = pageToken;
    let nextSyncToken = null;
    let pages = 0;
    do {
      const data = await fetchPage(pToken, sToken);
      for (const person of (data.connections || [])) {
        if (person.metadata && person.metadata.deleted) {
          if (person.resourceName) deleted.push(person.resourceName);
        } else {
          const mapped = _gmailMapPersonToContact(person);
          if (mapped) contacts.push(mapped);
        }
      }
      if (data.nextSyncToken) nextSyncToken = data.nextSyncToken;
      pToken = data.nextPageToken || null;
      pages++;
    } while (pToken && pages < MAX_PAGES);
    return { contacts, deleted, nextSyncToken, truncated: !!pToken };
  };

  try {
    let result;
    try {
      result = await collectAll(syncToken);
    } catch (e) {
      // Expired/invalid syncToken → full re-sync (Google: 400 FAILED_PRECONDITION).
      if (syncToken && (e.status === 400 || /sync.?token|expired/i.test(e.message || ""))) {
        console.warn("[Google Contacts] syncToken expired — running a full re-sync");
        result = await collectAll(null);
      } else {
        throw e;
      }
    }
    if (result.truncated) {
      // Didn't reach the last page, so no token was issued — next pull is full.
      console.warn("[Google Contacts] page cap hit; deferring remaining changes to next sync");
    }
    return {
      contacts: result.contacts,
      deleted: result.deleted,
      syncToken: result.nextSyncToken,
      nextPageToken: null,
      totalPeople: result.contacts.length,
      truncated: !!result.truncated
    };
  } catch (e) {
    console.error("[Google Contacts] Error:", e);
    return { contacts: [], deleted: [], syncToken: null, nextPageToken: null };
  }
}

// Search contacts via Google People API searchContacts endpoint.
// Matches across name, email, phone, company. Returns up to ~30 results.
async function gmailSearchContacts(query) {
  if (!gmailAccessToken || !query || query.length < 1) return { contacts: [] };
  try {
    // Warm up the cache first (required by Google; a preceding empty-query call
    // initializes the server-side index for this session).
    // This is a no-op if already warmed this session.
    if (!gmailSearchContacts._warmed) {
      try {
        await fetch(
          GMAIL_PEOPLE_BASE + "/people:searchContacts?" + new URLSearchParams({
            query: "",
            readMask: "names"
          }).toString(),
          { headers: { Authorization: "Bearer " + gmailAccessToken } }
        );
      } catch (e) { /* ignore */ }
      gmailSearchContacts._warmed = true;
    }
    const params = new URLSearchParams({
      query: query,
      readMask: "names,phoneNumbers,emailAddresses,organizations,addresses,birthdays,urls,metadata",
      pageSize: "30"
    });
    const resp = await fetch(
      GMAIL_PEOPLE_BASE + "/people:searchContacts?" + params.toString(),
      { headers: { Authorization: "Bearer " + gmailAccessToken } }
    );
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      console.error("[Google Contacts Search] API error:", resp.status, err);
      return { contacts: [] };
    }
    const data = await resp.json();
    const results = data.results || [];
    const contacts = results.map(r => _gmailMapPersonToContact(r.person || {})).filter(Boolean);
    return { contacts };
  } catch (e) {
    console.error("[Google Contacts Search] Error:", e);
    return { contacts: [] };
  }
}

// Fetch specific contacts by their People API resourceNames. Used by the
// Dismissed view to show contacts the incremental sync pull won't re-return
// (e.g. a CRM-deleted-but-still-at-Google contact that's on the blocklist).
// Uses people:batchGet (max 200 resourceNames per request), chunked.
// Returns { contacts: Contact[] } in the same shape as gmailFetchContacts.
async function gmailGetContactsByResourceNames(resourceNames = []) {
  if (!gmailAccessToken || !resourceNames.length) return { contacts: [] };
  const PERSON_FIELDS = "names,phoneNumbers,emailAddresses,organizations,addresses,birthdays,urls,metadata";
  // Only People API resourceNames are batchGet-able; ignore any non-"people/" ids.
  const valid = resourceNames.filter((rn) => typeof rn === "string" && rn.indexOf("people/") === 0);
  const out = [];
  try {
    for (let i = 0; i < valid.length; i += 200) {
      const chunk = valid.slice(i, i + 200);
      const params = new URLSearchParams({ personFields: PERSON_FIELDS });
      chunk.forEach((rn) => params.append("resourceNames", rn));
      const data = await withGoogleAuthRetry(async () => {
        const r = await gmailFetchRetry(
          GMAIL_PEOPLE_BASE + "/people:batchGet?" + params.toString(),
          { headers: { Authorization: "Bearer " + gmailAccessToken } }
        );
        if (!r.ok) { const e = new Error("batchGet failed"); e.status = r.status; throw e; }
        return r.json();
      });
      for (const item of (data.responses || [])) {
        // Entries Google can't return (deleted at provider, no access) have no
        // person — skip them silently.
        if (item.person) { const m = _gmailMapPersonToContact(item.person); if (m) out.push(m); }
      }
    }
    return { contacts: out };
  } catch (e) {
    console.error("[Google Contacts batchGet] Error:", e);
    return { contacts: out };
  }
}

// Create a contact in Google Contacts via People API
async function gmailCreateContact({ name, email, phone1, phone1Type, phone2, phone2Type, company, title, address, city, state, zip, country, birthday, social, socialType }) {
  if (!gmailAccessToken) throw new Error("Not authenticated with Gmail");
  const nameParts = (name || "").split(" ");
  const givenName = nameParts[0] || "";
  const familyName = nameParts.slice(1).join(" ") || "";
  const body = { names: [{ givenName, familyName }] };
  if (email) body.emailAddresses = [{ value: email, type: "work" }];
  const phones = [];
  if (phone1) phones.push({ value: phone1, type: phone1Type || "mobile" });
  if (phone2) phones.push({ value: phone2, type: phone2Type || "mobile" });
  if (phones.length) body.phoneNumbers = phones;
  if (company || title) body.organizations = [{ name: company || "", title: title || "" }];
  // Address: Google splits into structured fields. We send only when at least
  // one component is set, otherwise omit entirely.
  if (address || city || state || zip || country) {
    body.addresses = [{ streetAddress: address || "", city: city || "", region: state || "", postalCode: zip || "", country: country || "", type: "home" }];
  }
  // Birthday: parse YYYY-MM-DD into Google's structured date.
  if (birthday) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthday);
    if (m) body.birthdays = [{ date: { year: parseInt(m[1],10), month: parseInt(m[2],10), day: parseInt(m[3],10) } }];
  }
  // urls[0] carries the CRM's social/web link with its type label (website /
  // linkedin / instagram / facebook) — Google accepts free-form types here.
  if (social) body.urls = [{ value: social, type: (socialType || "website") }];
  // Wrapped with withGoogleAuthRetry so a 401 from an expired token triggers
  // a silent refresh + one retry instead of a hard failure that surfaces to
  // the auto-push wrapper.
  const person = await withGoogleAuthRetry(async () => {
    const resp = await gmailFetchRetry(GMAIL_PEOPLE_BASE + "/people:createContact", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + gmailAccessToken,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      const e = new Error(err.error?.message || "Failed to create contact");
      e.status = resp.status;
      throw e;
    }
    return resp.json();
  });
  return {
    id: "gc_" + (person.resourceName || "").replace("people/", ""),
    name: name,
    resourceName: person.resourceName
  };
}

// Update an existing contact in Google Contacts via People API
async function gmailUpdateContact(resourceName, { name, email, phone1, phone1Type, phone2, phone2Type, company, title, address, city, state, zip, country, birthday, social, socialType }) {
  if (!gmailAccessToken) throw new Error("Not authenticated with Gmail");
  // First fetch the current person to get the etag (required for updates).
  // Pulling the same fields we'll send so Google's PATCH doesn't surprise us.
  // Both the GET and the PATCH below are wrapped with withGoogleAuthRetry so
  // an expired token triggers a silent refresh instead of failing the push.
  const current = await withGoogleAuthRetry(async () => {
    const getResp = await gmailFetchRetry(
      GMAIL_PEOPLE_BASE + "/" + resourceName + "?personFields=names,phoneNumbers,emailAddresses,organizations,addresses,birthdays,urls,metadata",
      { headers: { Authorization: "Bearer " + gmailAccessToken } }
    );
    if (!getResp.ok) {
      const err = await getResp.json().catch(() => ({}));
      const e = new Error(err.error?.message || "Failed to fetch contact for update");
      e.status = getResp.status;
      throw e;
    }
    return getResp.json();
  });
  const etag = current.etag;
  // Build updated body. Empty arrays clear the field on Google's side.
  const nameParts = (name || "").split(" ");
  const givenName = nameParts[0] || "";
  const familyName = nameParts.slice(1).join(" ") || "";
  const body = { etag, names: [{ givenName, familyName }] };
  if (email) body.emailAddresses = [{ value: email, type: "work" }];
  else body.emailAddresses = [];
  const phones = [];
  if (phone1) phones.push({ value: phone1, type: phone1Type || "mobile" });
  if (phone2) phones.push({ value: phone2, type: phone2Type || "mobile" });
  body.phoneNumbers = phones;
  if (company || title) body.organizations = [{ name: company || "", title: title || "" }];
  else body.organizations = [];
  if (address || city || state || zip || country) {
    body.addresses = [{ streetAddress: address || "", city: city || "", region: state || "", postalCode: zip || "", country: country || "", type: "home" }];
  } else body.addresses = [];
  if (birthday) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthday);
    body.birthdays = m ? [{ date: { year: parseInt(m[1],10), month: parseInt(m[2],10), day: parseInt(m[3],10) } }] : [];
  } else body.birthdays = [];
  // Mirror gmailCreateContact: send the CRM's `social` field as the urls
  // entry, tagging it with `socialType` (website / linkedin / instagram /
  // facebook). A previous refactor renamed the destructured `website` arg
  // to `social`/`socialType` but left a `website` reference here, throwing
  // ReferenceError on every push and silently failing all auto-pushes.
  if (social) body.urls = [{ value: social, type: (socialType || "website") }];
  else body.urls = [];
  const updateFields = "names,emailAddresses,phoneNumbers,organizations,addresses,birthdays,urls";
  return withGoogleAuthRetry(async () => {
    const resp = await gmailFetchRetry(
      GMAIL_PEOPLE_BASE + "/" + resourceName + ":updateContact?updatePersonFields=" + updateFields,
      {
        method: "PATCH",
        headers: {
          Authorization: "Bearer " + gmailAccessToken,
          "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
      }
    );
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      const e = new Error(err.error?.message || "Failed to update contact");
      e.status = resp.status;
      throw e;
    }
    return resp.json();
  });
}

// Delete a contact from Google (People API). Irreversible on Google's side.
// Wrapped with withGoogleAuthRetry so an expired token silently refreshes.
async function gmailDeleteContact(resourceName) {
  if (!gmailAccessToken) throw new Error("Not authenticated with Gmail");
  return withGoogleAuthRetry(async () => {
    const resp = await gmailFetchRetry(
      GMAIL_PEOPLE_BASE + "/" + resourceName + ":deleteContact",
      { method: "DELETE", headers: { Authorization: "Bearer " + gmailAccessToken } }
    );
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      const e = new Error(err.error?.message || "Failed to delete contact");
      e.status = resp.status;
      throw e;
    }
    return true;
  });
}

Object.assign(window, {
  initGmail, gmailSignIn, gmailSignOut, isGmailConnected, getGmailAccount,
  gmailSendEmail, gmailFetchEmails, gmailFetchRecentInbox, gmailReadEmail,
  gmailMarkRead, gmailValidateMailbox, gmailFetchContacts,
  gmailSearchContacts, gmailCreateContact, gmailUpdateContact, gmailDeleteContact
});
