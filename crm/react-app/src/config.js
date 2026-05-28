// @ts-nocheck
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
// ============================================================

window.VELOCITY_CONFIG = {

  // ── Google / Gmail ──────────────────────────────────────────
  // Register origins + scopes in Google Cloud Console:
  //   APIs & Services → Credentials → OAuth 2.0 Client ID
  // Required APIs: Gmail API, People API (both must be enabled)
  google: {
    clientId: "775400406570-f2boftits6ib81h0gocsl7o2ig40etgc.apps.googleusercontent.com",
    scopes: [
      "https://www.googleapis.com/auth/gmail.send",        // Send email from QA/user mailbox
      "https://www.googleapis.com/auth/gmail.readonly",    // Read emails for contact timeline
      "https://www.googleapis.com/auth/userinfo.email",    // Get signed-in user's display name
      "https://www.googleapis.com/auth/contacts",          // Read/write Google Contacts for sync
      "https://www.googleapis.com/auth/calendar.events"    // Read/write Calendar events (two-way sync)
    ],
    userInfoEndpoint: "https://www.googleapis.com/oauth2/v2/userinfo",
    peopleApiBase: "https://people.googleapis.com/v1"
  },

  // ── Microsoft 365 / Outlook ─────────────────────────────────
  // Register redirect URIs + scopes in Azure AD:
  //   App registrations → <this app> → Authentication
  //   Single-page application: add https://<your-origin>
  microsoft: {
    clientId: "a999d792-9c5f-4939-afcd-eab84f66b190",
    authority: "https://login.microsoftonline.com/common",
    scopes: ["Mail.Read", "Mail.Send", "User.Read", "Calendars.ReadWrite"],
    graphBase: "https://graph.microsoft.com/v1.0"
  }
};

// Convenience getter: joined Gmail scope string (space-separated for GIS)
window.VELOCITY_CONFIG.google.scopeString =
  window.VELOCITY_CONFIG.google.scopes.join(" ");
