# Google OAuth — Production Verification Checklist

> Goal: real users connect Google **contact + calendar sync** on
> **https://suite.gabriels.ai** without being whitelisted as test users —
> using Google's **free** verification tier (no CASA payment).
>
> Owner of Console steps: whoever owns the "GTS CRM" Google Cloud project
> (Mike). Code side is already in place (`velocity-nextjs/public/oauth/config.js`).

---

## Why two OAuth clients

| Scope | Tier | Verification |
|---|---|---|
| `contacts`, `calendar.events` | Sensitive | **Free** Google review (2–6 weeks) |
| `userinfo.email` | Non-sensitive | None |
| `gmail.send`, `gmail.readonly` | **Restricted** | Paid annual CASA assessment (~$500–few $k/yr) |

One restricted scope on a client drags the whole client into CASA. So:

- **Production client** (`suite.gabriels.ai`) → sensitive-only scopes, free
  verification, unlimited users, no 7-day token expiry. **Email features
  hidden in production** until CASA is funded.
- **Dev client** (existing, full scopes) → stays in Testing mode for the
  team: test-user whitelist + weekly reconnect.

`config.js` picks the client by hostname; `capabilities.emailSend/emailRead`
tell the UI what the active client may call.

---

## Do NOW (before suite.gabriels.ai is live)

- [ ] **1. Verify domain ownership of `gabriels.ai`** — [Search Console](https://search.google.com/search-console)
      → Add property → Domain → add the DNS TXT record. Needs DNS access
      only, not a live site. Do this first; DNS problems surface slowly.
- [ ] **2. Create the production OAuth client** — Google Cloud Console →
      APIs & Services → Credentials → Create OAuth client ID (Web).
      Name it clearly (e.g. "Velocity Suite — Production").
      Paste the new client id into `GOOGLE_PROD_CLIENT_ID` in
      `velocity-nextjs/public/oauth/config.js`.
- [ ] **3. Decide final branding** — app name shown on the consent screen
      (currently "GTS CRM" — keep or rename to match the Suite branding),
      logo (120×120px), support email, developer contact.
- [ ] **4. Draft Privacy Policy + Terms of Service** — must end up hosted
      on `gabriels.ai` (e.g. `https://suite.gabriels.ai/privacy`,
      `/terms`) and linked on the consent screen. Usually the long pole —
      start the draft now. Must mention Google user data handling
      (Limited Use compliance language).
- [ ] **5. Enable required APIs on the project** — People API, Google
      Calendar API (Gmail API stays enabled for the dev client).

## Do at LAUNCH WEEK (once suite.gabriels.ai is live)

- [ ] **6. Production client config** — Authorized JavaScript origins:
      `https://suite.gabriels.ai`. (No redirect URI needed for the GIS
      token flow the app uses.)
- [ ] **7. Dev client** — add `https://suite.gabriels.ai` to its origins
      too, so the team can test sync on the production URL while
      verification is pending (fallback path in config.js).
- [ ] **8. Host privacy policy + ToS** at their final URLs.
- [ ] **9. OAuth consent screen** (production client's project settings):
      app name, logo, support email, **app domain = gabriels.ai** (must be
      Search-Console-verified, step 1), homepage `https://suite.gabriels.ai`,
      privacy/ToS links, authorized domain `gabriels.ai`.
- [ ] **10. Record the demo video** (unlisted YouTube): ~2 minutes showing
      the consent screen with the final app name, the user granting
      contacts + calendar scopes, and the app using them (sync contacts,
      calendar import/push). Narration or captions in English.
- [ ] **11. Write scope justifications** (one short paragraph each):
      - `contacts` — two-way sync of the agent's address book with CRM contacts
      - `calendar.events` — two-way sync of CRM appointments with the agent's calendar
      - `userinfo.email` — display the connected account in the UI
- [ ] **12. Publish app → In production** and **submit for verification**.

## While the review runs (2–6 weeks)

- Existing test users keep working through the dev client — nothing breaks.
- Google emails questions to the developer contact — answer fast, each
  round-trip adds days.
- Until `GOOGLE_PROD_CLIENT_ID` is set, suite.gabriels.ai silently falls
  back to the dev client (console warning) — whitelisted testers only.

## After approval

- [ ] Confirm `GOOGLE_PROD_CLIENT_ID` is set in config.js and deployed.
- [ ] Connect a NON-whitelisted Google account on suite.gabriels.ai —
      should work with no "unverified app" warning and no test-user entry.
- [ ] Verify token longevity: connected account should NOT need weekly
      reconnects anymore.

## Later (when email features ship to production)

- CASA Tier 2 security assessment via a Google-authorized lab (annual,
  ~$500–few $k depending on lab/tier — get current quotes).
- Add `gmail.send` + `gmail.readonly` to the production client, re-verify.
- Flip `capabilities.emailSend/emailRead` handling — the UI gates are
  driven by config.js, so no component changes should be needed.

## Microsoft 365 note

Azure has its own (free) **publisher verification** for the Outlook side —
separate process, not blocking Google. Revisit when M365 users matter.

---

*Follow-up code task (after PR #33 merges): gate the email-feature UI
(composer real-send, inbox pull, contact email timeline) on
`VELOCITY_CONFIG.google.capabilities` so the production client never
calls Gmail APIs it lacks. The connect-time mailbox validation is already
gated (email-provider.js).*
