// ============================================================
// Velocity CRM — OAuth & API Configuration
// ============================================================
// This file is the single source of truth for all third-party
// provider credentials and scopes. Dev teams edit THIS file per
// environment (dev / QA / prod); do not hardcode credentials in
// individual provider files.
//
// Load order: this file must be loaded BEFORE gmail.js, outlook.js,
// and email-provider.js (it already is in velocity_crm.html).
//
// ── Google client strategy (see docs/GOOGLE_PRODUCTION_CHECKLIST.md) ──
// Two OAuth clients, selected by hostname at load time:
//
//   PRODUCTION (suite.gabriels.ai) — "sensitive-only" client: contacts +
//   calendar + userinfo. These scopes pass Google's FREE verification, so
//   real users connect without being whitelisted as test users. The
//   restricted Gmail scopes (gmail.send / gmail.readonly) are EXCLUDED —
//   adding either to a client forces the paid annual CASA security
//   assessment. Email features stay hidden in production until that
//   investment is made (capabilities flags below tell the UI what the
//   active client can do).
//
//   DEV / QA (everything else: localhost, velocity.gabriels.net) — the
//   original full-scope client in Testing mode. Team members must be on
//   the client's test-user list (Google Cloud Console → OAuth consent
//   screen → Test users) and refresh tokens expire every 7 days.
// ============================================================

(function () {
  // Filled in once the production OAuth client exists in Google Cloud
  // Console (checklist step 2). Until then production falls back to the
  // dev client — sync works for whitelisted testers only.
  var GOOGLE_PROD_CLIENT_ID = ""; // e.g. "NNNN-xxxx.apps.googleusercontent.com"

  var GOOGLE_DEV_CLIENT_ID = "775400406570-f2boftits6ib81h0gocsl7o2ig40etgc.apps.googleusercontent.com";

  var PROD_HOSTS = ["suite.gabriels.ai"];
  var isProdHost = PROD_HOSTS.indexOf(window.location.hostname) !== -1;
  var useProdClient = isProdHost && !!GOOGLE_PROD_CLIENT_ID;

  if (isProdHost && !GOOGLE_PROD_CLIENT_ID) {
    console.warn("[VELOCITY_CONFIG] Production host but GOOGLE_PROD_CLIENT_ID is unset — " +
      "falling back to the dev OAuth client (test-user whitelist applies).");
  }

  // Scope sets. RESTRICTED scopes (gmail.*) live ONLY in the dev list.
  var SENSITIVE_SCOPES = [
    "https://www.googleapis.com/auth/userinfo.email",    // Signed-in user's display name
    "https://www.googleapis.com/auth/contacts",          // Read/write Google Contacts for sync
    "https://www.googleapis.com/auth/calendar.events"    // Read/write Calendar events (two-way sync)
  ];
  var DEV_SCOPES = [
    "https://www.googleapis.com/auth/gmail.send",        // Send email from QA/user mailbox
    "https://www.googleapis.com/auth/gmail.readonly"     // Read emails for contact timeline
  ].concat(SENSITIVE_SCOPES);

  var googleScopes = useProdClient ? SENSITIVE_SCOPES : DEV_SCOPES;

  window.VELOCITY_CONFIG = {

    // ── Google / Gmail ──────────────────────────────────────────
    // Register origins + scopes in Google Cloud Console:
    //   APIs & Services → Credentials → OAuth 2.0 Client ID
    // Required APIs: Gmail API, People API, Calendar API
    google: {
      clientId: useProdClient ? GOOGLE_PROD_CLIENT_ID : GOOGLE_DEV_CLIENT_ID,
      scopes: googleScopes,
      userInfoEndpoint: "https://www.googleapis.com/oauth2/v2/userinfo",
      peopleApiBase: "https://people.googleapis.com/v1",
      // ── Durable reconnect (server-side OAuth) ──────────────────────
      // When TRUE, gmail.js uses the authorization-code flow (GIS
      // initCodeClient) and sources its access token from the backend
      // (/oauth/google/token), which holds an encrypted refresh token and
      // mints fresh tokens server-side — so the connection survives
      // logout/login and gaps > 1 hr without a re-consent click.
      // When FALSE (default), the legacy GIS *token* flow is used unchanged.
      //
      // Prerequisites before flipping ON (see docs/GOOGLE_OAUTH_SERVER_SIDE.md):
      //   1. A Google *Web* OAuth client WITH a client secret (the popup/
      //      "postmessage" code flow needs a confidential client).
      //   2. Backend env set + migration 0019 run + route enabled (Jeya):
      //      GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, OAUTH_TOKEN_KEY.
      // Leave FALSE until both exist.
      serverFlow: false,
      // What the ACTIVE client is allowed to do — UI gates email features
      // on these so a sensitive-only production client never fires
      // Gmail-API calls that would 403.
      capabilities: {
        emailSend: googleScopes.indexOf("https://www.googleapis.com/auth/gmail.send") !== -1,
        emailRead: googleScopes.indexOf("https://www.googleapis.com/auth/gmail.readonly") !== -1,
        contacts: true,
        calendar: true
      }
    },

    // ── Microsoft 365 / Outlook ─────────────────────────────────
    // Register redirect URIs + scopes in Azure AD:
    //   App registrations → <this app> → Authentication
    //   Single-page application: add https://<your-origin>
    microsoft: {
      clientId: "a999d792-9c5f-4939-afcd-eab84f66b190",
      authority: "https://login.microsoftonline.com/common",
      scopes: ["Mail.Read", "Mail.Send", "User.Read", "Calendars.ReadWrite"],
      graphBase: "https://graph.microsoft.com/v1.0",
      // Azure publisher verification is a separate (also free) process;
      // M365 capabilities stay full until that's revisited.
      capabilities: { emailSend: true, emailRead: true, contacts: false, calendar: true }
    }
  };

  // Convenience getter: joined Gmail scope string (space-separated for GIS)
  window.VELOCITY_CONFIG.google.scopeString =
    window.VELOCITY_CONFIG.google.scopes.join(" ");
})();
