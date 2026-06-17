// ── Email Provider Abstraction Layer ──────────────────────────
// Routes calls to the active provider (Microsoft 365 or Gmail).
// Only one provider can be active at a time.
//
// ── Contact data contract ─────────────────────────────────────
// fetchContacts() returns: { contacts: Contact[], nextPageToken: string|null, totalPeople: number }
// Each Contact has the shape:
//   {
//     id:            string,   // unique per app, prefixed by source ("gc_", "dev_", etc.)
//     resourceName?: string,   // provider-native ID (e.g. "people/c12345") — required for updates
//     name:          string,
//     email:         string,
//     phone:         string,   // primary phone (same as phone1, kept for backwards compat)
//     phone1:        string,
//     phone1Type:    string,   // "mobile" | "work" | "home" | …
//     phone2:        string,
//     phone2Type:    string,
//     company:       string,
//     title:         string,
//     source:        string,   // "Google" | "Microsoft 365" | "Manual"
//     updatedAt:     string    // ISO 8601
//   }
// This is the canonical shape the MS SQL Server integration will map to.

const emailProvider = {
  _active: null, // "microsoft365" | "gmail" | null
  _user: null,   // {name, username, provider}

  // Try to restore previous session.
  // IMPORTANT: this key MUST live in localStorage (not sessionStorage) so it
  // survives a browser close. sessionStorage gets wiped on close, which would
  // strand the cached Gmail/MSAL tokens in localStorage and force a re-login
  // on every browser restart even though the tokens are still valid.
  async init() {
    let last = localStorage.getItem("emailProvider");
    // Migrate: older builds wrote this key to sessionStorage. If we don't see
    // it in localStorage but a previous tab in this session left it behind,
    // promote it so future browser-close restores work.
    if (!last) {
      const legacy = sessionStorage.getItem("emailProvider");
      if (legacy) { last = legacy; localStorage.setItem("emailProvider", legacy); }
    }
    if (last === "microsoft365") {
      try {
        const acct = await initOutlook();
        if (acct) {
          this._active = "microsoft365";
          this._user = { name: acct.name, username: acct.username, provider: "microsoft365" };
          return this._user;
        }
      } catch (e) { console.error("M365 restore failed:", e); }
    } else if (last === "gmail") {
      try {
        const acct = await initGmail();
        if (acct) {
          this._active = "gmail";
          this._user = { name: acct.name, username: acct.email, provider: "gmail" };
          return this._user;
        }
      } catch (e) { console.error("Gmail restore failed:", e); }
    }
    return null;
  },

  // Connect to a specific provider
  async connect(providerName) {
    // Disconnect current if different
    if (this._active && this._active !== providerName) {
      await this.disconnect();
    }
    if (providerName === "microsoft365") {
      const acct = await outlookSignIn();
      this._active = "microsoft365";
      this._user = { name: acct.name, username: acct.username, provider: "microsoft365" };
      localStorage.setItem("emailProvider", "microsoft365");

      // Validate mailbox — check for real emails
      const validation = await this.validateMailbox();
      if (!validation.valid) {
        this._user.warning = validation.warning;
      }
      return this._user;
    } else if (providerName === "gmail") {
      const acct = await gmailSignIn();
      this._active = "gmail";
      this._user = { name: acct.name, username: acct.email, provider: "gmail" };
      localStorage.setItem("emailProvider", "gmail");

      // Validate Gmail mailbox — only when the active OAuth client has
      // the gmail.readonly scope. The production (sensitive-only) client
      // doesn't, and the call would 403 (see config.js capabilities).
      const caps = (window.VELOCITY_CONFIG || {}).google?.capabilities;
      if (!caps || caps.emailRead) {
        const validation = await gmailValidateMailbox();
        if (!validation.valid) {
          this._user.warning = "Could not access Gmail inbox.";
        }
      }
      return this._user;
    }
    throw new Error("Unknown provider: " + providerName);
  },

  // Disconnect current provider
  async disconnect() {
    if (this._active === "microsoft365") {
      try { await outlookSignOut(); } catch (e) { /* ignore */ }
    } else if (this._active === "gmail") {
      try { gmailSignOut(); } catch (e) { /* ignore */ }
    }
    this._active = null;
    this._user = null;
    localStorage.removeItem("emailProvider");
    sessionStorage.removeItem("emailProvider"); // belt-and-suspenders for legacy
  },

  // Get current account info
  getAccount() { return this._user; },
  isConnected() { return !!this._active && !!this._user; },
  getProviderName() { return this._active; },

  // Display label
  providerLabel() {
    if (this._active === "microsoft365") return "Microsoft 365";
    if (this._active === "gmail") return "Google";
    return null;
  },

  // Provider icon color
  providerColor() {
    if (this._active === "microsoft365") return "#0078d4";
    if (this._active === "gmail") return "#ea4335";
    return "#22c55e";
  },

  // Send email
  async sendEmail(opts) {
    if (this._active === "microsoft365") return outlookSendEmail(opts);
    if (this._active === "gmail") return gmailSendEmail(opts);
    throw new Error("No email provider connected");
  },

  // Fetch emails for a contact
  async fetchEmails(contactEmail, maxResults) {
    if (this._active === "microsoft365") return outlookFetchEmails(contactEmail, maxResults);
    if (this._active === "gmail") return gmailFetchEmails(contactEmail, maxResults);
    throw new Error("No email provider connected");
  },

  // Read full email
  async readEmail(messageId) {
    if (this._active === "microsoft365") return outlookReadEmail(messageId);
    if (this._active === "gmail") return gmailReadEmail(messageId);
    throw new Error("No email provider connected");
  },

  // ── Inbox ───────────────────────────────────────────────────
  // Recent unread inbox items in CRM inbox shape. Gmail-only for now
  // (Outlook inbox pull not implemented) — returns [] rather than
  // throwing so callers can merge unconditionally.
  async fetchRecentInbox(maxResults, opts) {
    if (this._active === "gmail") return gmailFetchRecentInbox(maxResults, opts);
    return [];
  },

  // Mark a provider message read (called when an inbox item is dismissed).
  // Best-effort: no-op for providers without support.
  async markRead(messageId) {
    if (this._active === "gmail") return gmailMarkRead(messageId);
  },

  // ── Calendar ────────────────────────────────────────────────
  // Same routed-by-provider pattern as email. The provider modules
  // (google-calendar.js / outlook-calendar.js) expose matching shapes:
  // pull → { matched, orphaned, range }, create/update → provider event.
  async pullCalendarEvents(contacts, opts) {
    if (this._active === "gmail") return pullGoogleCalendarEvents(contacts, opts);
    if (this._active === "microsoft365") return outlookPullCalendarEvents(contacts, opts);
    throw new Error("No email provider connected");
  },

  async createCalendarEvent(activity, contact) {
    if (this._active === "gmail") return createCalendarEvent(activity, contact);
    if (this._active === "microsoft365") return outlookCreateCalendarEvent(activity, contact);
    throw new Error("No email provider connected");
  },

  async updateCalendarEvent(eventId, activity, contact) {
    if (this._active === "gmail") return updateCalendarEvent(eventId, activity, contact);
    if (this._active === "microsoft365") return outlookUpdateCalendarEvent(eventId, activity, contact);
    throw new Error("No email provider connected");
  },

  async deleteCalendarEvent(eventId, sendUpdates) {
    if (this._active === "gmail") return deleteCalendarEvent(eventId, sendUpdates);
    if (this._active === "microsoft365") return outlookDeleteCalendarEvent(eventId);
    throw new Error("No email provider connected");
  },

  // The provider-native event id field on a CRM activity, so callers can
  // read/store the right marker without checking the provider themselves.
  eventIdField() {
    if (this._active === "gmail") return "googleEventId";
    if (this._active === "microsoft365") return "outlookEventId";
    return null;
  },

  // Fetch contacts from connected provider
  async fetchContacts(opts) {
    if (this._active === "gmail") return gmailFetchContacts(opts);
    throw new Error("Contact sync not available for " + (this._active || "no provider"));
  },

  // Search contacts in the connected provider. Returns { contacts: Contact[] }.
  // Used for on-demand search across the user's entire address book rather
  // than only what has already been paginated into local state.
  async searchContacts(query) {
    if (this._active === "gmail") return gmailSearchContacts(query);
    return { contacts: [] };
  },

  // Fetch specific contacts by provider resourceName. Used by the Dismissed
  // view to show blocklisted contacts the incremental sync pull won't return
  // (e.g. a CRM-deleted contact that still lives at the provider). Gmail-only.
  async getContactsByResourceNames(resourceNames) {
    if (this._active === "gmail") return gmailGetContactsByResourceNames(resourceNames);
    return { contacts: [] };
  },

  // Create a contact in the connected provider
  async createContact(opts) {
    if (this._active === "gmail") return gmailCreateContact(opts);
    throw new Error("Contact create not available for " + (this._active || "no provider"));
  },

  // Update an existing contact in the connected provider
  async updateContact(resourceName, opts) {
    if (this._active === "gmail") return gmailUpdateContact(resourceName, opts);
    throw new Error("Contact update not available for " + (this._active || "no provider"));
  },

  // Delete a contact from the connected provider (Gmail only — irreversible).
  async deleteContact(resourceName) {
    if (this._active === "gmail") return gmailDeleteContact(resourceName);
    throw new Error("Contact delete not available for " + (this._active || "no provider"));
  },

  // Validate mailbox has real, accessible emails (Microsoft 365 specific)
  async validateMailbox() {
    if (this._active !== "microsoft365") return { valid: true };
    try {
      const token = await getOutlookToken();
      if (!token) return { valid: false, warning: "Could not get access token." };
      const resp = await fetch("https://graph.microsoft.com/v1.0/me/messages?$top=10&$select=from,receivedDateTime", {
        headers: { Authorization: "Bearer " + token }
      });
      if (!resp.ok) return { valid: false, warning: "Could not access mailbox." };
      const data = await resp.json();
      const msgs = data.value || [];
      if (msgs.length < 3) {
        return { valid: false, warning: "This Microsoft 365 mailbox appears nearly empty. Your email may be hosted on a different service (e.g., AWS WorkMail, Google Workspace). Email sync requires Microsoft 365 Exchange Online." };
      }
      // Check if all messages are from system addresses
      const systemDomains = ["microsoft.com", "microsoftonline.com", "office365.com", "outlook.com"];
      const systemKeywords = ["noreply", "mailer-daemon", "postmaster", "member_services", "no-reply"];
      const realMsgs = msgs.filter(m => {
        const from = (m.from?.emailAddress?.address || "").toLowerCase();
        const isSystem = systemDomains.some(d => from.endsWith("@" + d)) ||
                         systemKeywords.some(k => from.includes(k));
        return !isSystem;
      });
      if (realMsgs.length === 0) {
        return { valid: false, warning: "This Microsoft 365 mailbox only contains system emails. Your business email may be hosted externally. Full email sync requires Microsoft 365 Exchange Online." };
      }
      return { valid: true };
    } catch (e) {
      return { valid: false, warning: "Mailbox validation failed: " + e.message };
    }
  }
};

Object.assign(window, { emailProvider });
