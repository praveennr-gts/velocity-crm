// ── Outlook / Microsoft Graph Email Integration ─────────────
// Credentials & scopes come from js/config.js (VELOCITY_CONFIG.microsoft).
const OUTLOOK_CLIENT_ID = (window.VELOCITY_CONFIG || {}).microsoft?.clientId || "";
const OUTLOOK_AUTHORITY = (window.VELOCITY_CONFIG || {}).microsoft?.authority || "https://login.microsoftonline.com/common";
const OUTLOOK_SCOPES = (window.VELOCITY_CONFIG || {}).microsoft?.scopes || ["Mail.Read", "Mail.Send", "User.Read"];
const GRAPH_BASE = (window.VELOCITY_CONFIG || {}).microsoft?.graphBase || "https://graph.microsoft.com/v1.0";

// MSAL instance (created once)
let msalInstance = null;
let msalAccount = null;

function getOutlookMsal() {
  if (msalInstance) return msalInstance;
  if (typeof msal === "undefined" || !msal.PublicClientApplication) return null;
  msalInstance = new msal.PublicClientApplication({
    auth: {
      clientId: OUTLOOK_CLIENT_ID,
      authority: OUTLOOK_AUTHORITY,
      redirectUri: window.location.origin
    },
    // localStorage so the user stays connected across browser restarts;
    // sessionStorage would force re-auth on every browser close.
    // MSAL stores its refresh tokens here and uses them for silent
    // re-acquisition via acquireTokenSilent on subsequent visits.
    cache: { cacheLocation: "localStorage", storeAuthStateInCookie: false }
  });
  return msalInstance;
}

// Initialize MSAL — must be called after MSAL script loads
async function initOutlook() {
  const inst = getOutlookMsal();
  if (!inst) return null;
  await inst.initialize();
  const resp = await inst.handleRedirectPromise();
  if (resp) { msalAccount = resp.account; }
  const accounts = inst.getAllAccounts();
  if (accounts.length > 0) { msalAccount = accounts[0]; }
  return msalAccount;
}

// Sign in via popup
async function outlookSignIn() {
  const inst = getOutlookMsal();
  if (!inst) throw new Error("MSAL not loaded");
  try {
    const resp = await inst.loginPopup({ scopes: OUTLOOK_SCOPES });
    msalAccount = resp.account;
    // Notify the app for post-sign-in work (e.g., calendar pull) — mirrors
    // the velocity:google-signed-in event from gmail.js.
    try { window.dispatchEvent(new CustomEvent("velocity:outlook-signed-in", { detail: msalAccount })); } catch (e) {}
    return msalAccount;
  } catch (err) {
    console.error("Outlook sign-in failed:", err);
    throw err;
  }
}

// Sign out
async function outlookSignOut() {
  const inst = getOutlookMsal();
  if (!inst || !msalAccount) return;
  await inst.logoutPopup({ account: msalAccount });
  msalAccount = null;
}

// Get an access token SILENTLY. This must never pop interactive UI: it's
// called by background work (session restore on app open, auto calendar pull,
// inbox poll), and an interactive fallback here threw an unsolicited Microsoft
// "grant calendar access" consent dialog at the user on app open / logout.
// If the silent token can't be obtained (e.g. expired overnight, or consent
// was reset), return null and let the caller surface a "reconnect" affordance.
// Interactive consent happens ONLY via outlookSignIn() (the explicit Connect
// button), which calls loginPopup with a real user gesture.
async function getOutlookToken() {
  const inst = getOutlookMsal();
  if (!inst || !msalAccount) return null;
  try {
    const resp = await inst.acquireTokenSilent({ scopes: OUTLOOK_SCOPES, account: msalAccount });
    return resp.accessToken;
  } catch (err) {
    // Do NOT fall back to acquireTokenPopup — that pops consent without a user
    // gesture. Caller treats null as "not connected / reconnect needed".
    console.warn("Outlook silent token failed; reconnect needed:", (err && err.errorCode) || err);
    return null;
  }
}

// Graph API helper
async function graphFetch(endpoint, options = {}) {
  const token = await getOutlookToken();
  if (!token) throw new Error("Not authenticated");
  const resp = await fetch(GRAPH_BASE + endpoint, {
    ...options,
    headers: {
      "Authorization": "Bearer " + token,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error("Graph API error " + resp.status + ": " + txt);
  }
  if (resp.status === 204 || resp.status === 202) return null; // No content (e.g., send mail)
  const text = await resp.text();
  if (!text) return null;
  return JSON.parse(text);
}

// Get current user profile
async function getOutlookProfile() {
  return graphFetch("/me");
}

// Send an email via Graph API
async function outlookSendEmail({ to, cc, subject, body, isHtml }) {
  const toRecipients = to.split(",").map(e => e.trim()).filter(Boolean).map(e => ({
    emailAddress: { address: e }
  }));
  const ccRecipients = cc ? cc.split(",").map(e => e.trim()).filter(Boolean).map(e => ({
    emailAddress: { address: e }
  })) : [];

  const message = {
    subject: subject || "(No subject)",
    body: {
      contentType: isHtml ? "HTML" : "Text",
      content: body || ""
    },
    toRecipients,
    ccRecipients
  };

  await graphFetch("/me/sendMail", {
    method: "POST",
    body: JSON.stringify({ message, saveToSentItems: true })
  });
  return true;
}

// Fetch emails sent to or received from a specific email address
async function outlookFetchEmails(contactEmail, maxResults = 50) {
  if (!contactEmail) return { sent: [], received: [] };
  console.log("[Outlook Sync] Fetching emails for:", contactEmail);

  const fields = "$select=id,subject,bodyPreview,from,toRecipients,ccRecipients,sentDateTime,receivedDateTime,isRead,hasAttachments";

  // Fetch recent Inbox + SentItems then filter client-side for this contact
  // This avoids unreliable $search/$filter operators
  const cel = contactEmail.toLowerCase();
  const myEmail = (msalAccount?.username || "").toLowerCase();

  // Fetch recent messages from ALL folders — encode space in $orderby
  const inboxResp = await graphFetch(
    "/me/messages?$top=200&$orderby=receivedDateTime%20desc&" + fields
  ).catch(e => { console.error("[Outlook Sync] Messages fetch error:", e.message); return { value: [], _err: e.message }; });

  // Fetch recent sent messages
  const sentResp = await graphFetch(
    "/me/mailFolders/SentItems/messages?$top=200&$orderby=sentDateTime%20desc&" + fields
  ).catch(e => { console.error("[Outlook Sync] SentItems fetch error:", e.message); return { value: [], _err: e.message }; });

  const inboxMsgs = inboxResp?.value || [];
  const sentMsgs = sentResp?.value || [];
  console.log("[Outlook Sync]", contactEmail, "— All msgs:", inboxMsgs.length, "SentItems:", sentMsgs.length);

  // Log unique from addresses (excluding self) to help debug matching
  const fromAddrs = new Set();
  inboxMsgs.forEach(m => { const a = (m.from?.emailAddress?.address||"").toLowerCase(); if(a && a !== myEmail) fromAddrs.add(a); });
  console.log("[Outlook Sync] Other 'from' addresses:", [...fromAddrs].slice(0, 20).join(", "));
  console.log("[Outlook Sync] Looking for:", cel);

  // Filter: emails FROM this contact (exclude our own sent mail)
  const received = inboxMsgs.filter(m => {
    const fromAddr = (m.from?.emailAddress?.address || "").toLowerCase();
    return fromAddr === cel && fromAddr !== myEmail;
  }).slice(0, maxResults).map(m => ({
    id: "ol_r_" + m.id.slice(-12),
    msgId: m.id,
    t: "Email",
    sub: "Received",
    d: (m.receivedDateTime || "").slice(0, 10),
    dt: m.receivedDateTime,
    m: (m.bodyPreview || "").slice(0, 200),
    subject: m.subject || "",
    preview: m.bodyPreview || "",
    from: m.from?.emailAddress?.address || "",
    fromName: m.from?.emailAddress?.name || "",
    hasAttachments: m.hasAttachments,
    synced: true
  }));

  // Filter sent: emails TO this contact
  const sent = sentMsgs.filter(m => {
    const toAddrs = (m.toRecipients || []).map(r => (r.emailAddress?.address || "").toLowerCase());
    const ccAddrs = (m.ccRecipients || []).map(r => (r.emailAddress?.address || "").toLowerCase());
    return toAddrs.includes(cel) || ccAddrs.includes(cel);
  }).slice(0, maxResults).map(m => ({
    id: "ol_s_" + m.id.slice(-12),
    msgId: m.id,
    t: "Email",
    sub: "Sent",
    d: (m.sentDateTime || m.receivedDateTime || "").slice(0, 10),
    dt: m.sentDateTime || m.receivedDateTime,
    m: (m.bodyPreview || "").slice(0, 200),
    subject: m.subject || "",
    preview: m.bodyPreview || "",
    hasAttachments: m.hasAttachments,
    synced: true
  }));

  // Also find near-misses: msgs from @same-domain that didn't match exactly
  const domain = cel.split("@")[1];
  const nearMiss = inboxMsgs.filter(m => {
    const fromAddr = (m.from?.emailAddress?.address || "").toLowerCase();
    return fromAddr !== myEmail && fromAddr !== cel && domain && fromAddr.endsWith("@" + domain);
  }).map(m => m.from?.emailAddress?.address).slice(0, 5);

  console.log("[Outlook Sync]", contactEmail, "— matched sent:", sent.length, "received:", received.length, "near-miss from same domain:", nearMiss);
  return { received, sent, _debug: { fromAddrs: [...fromAddrs].slice(0, 15), nearMiss } };
}

// Read full email body
async function outlookReadEmail(messageId) {
  return graphFetch("/me/messages/" + messageId + "?$select=id,subject,body,from,toRecipients,ccRecipients,receivedDateTime,hasAttachments,attachments");
}

// Check if user is connected
function isOutlookConnected() {
  return !!msalAccount;
}

function getOutlookAccount() {
  return msalAccount;
}

Object.assign(window, {
  initOutlook, outlookSignIn, outlookSignOut, isOutlookConnected, getOutlookAccount,
  getOutlookProfile, outlookSendEmail, outlookFetchEmails, outlookReadEmail
});
