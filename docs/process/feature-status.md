# Velocity CRM — Feature Status (what's testable vs. backend-blocked)

**Updated 2026-07-02.** Scope = the Contacts / Sync / Email / Calendar work merged
from PR #41 (`mike/finishing-sync`) + Permissions module (CLM-19638 epic) + Website Studio module (CLM-19706 epic). Use this to avoid testing things that can't work yet.

Legend: ✅ done & testable end-to-end · ⏳ frontend done, **blocked on backend** · 🚫 not built / out of scope.

---

## ✅ Testable now

- **Context management API** — `GET/POST/DELETE /dotnet-api/api/users/{id}/contexts` + `PUT /dotnet-api/api/users/{id}/contexts/{contextId}/activate`. Activate sets is_default atomically; returns reissue reminder. Guards: cannot remove active or last context. CLM-19653 deployed 2026-07-02.

- **Next.js middleware route guards** — Public whitelist (login, invite, forgot-password, reset-password, verify-email); permission-gated route map (extensible); agent-blocked routes; MLS coordinator confinement. CLM-19666 deployed 2026-07-02.

- **Nav userType wiring + hardcoded role removal** — `userType` flows through UserAuth → options.ts → SessionSync → AuthUser store. TopNav `isAgent` now reads `user_type` from store (reactive to context switch + reissue). Zero hardcoded org-role strings in nav. CLM-19668 deployed 2026-07-02.

- **User management API** — `GET/PATCH /dotnet-api/api/users/*` endpoints live. List org users (filter by role/status/userType, paged), get by id, patch profile (self or admin), patch status (RequireAdmin, syncs credentials.active), patch role (RequireAdmin, call /auth/reissue after). CLM-19648 deployed 2026-07-02.

- **JWT `user_type` claim** — Every access token now carries `user_type: "broker"|"agent"` (from `app_user_contexts.user_type`, migration 0040). `org_id` is always populated. `/api/auth/me` includes `userType` in the response. Use this for endpoint scoping: broker → by org_id; agent → by org_id + sub. CLM-19766 + CLM-19767 deployed 2026-07-02.

- **Role-based permissions system** — JWT now carries a `permissions: string[]` claim populated from `public.role_permissions`. Frontend uses `useHasPermission(key)` / `hasPermission(key)` (store/crm-auth.ts). .NET protects endpoints with `[RequirePermission("key")]`. Active keys: `manage-mls-action-button` (admin role only). Migrations 0033 (permissions table), 0034 (role_permissions + seed), 0035 (corrective — removed manage-mls-action-button from owner role). MLS coordinator nav gate now uses `useHasPermission()` — no more dual role/permission checks in TopNav.

- **Website Studio — Broker** — All backend endpoints live under `/dotnet-api/api/website-studio/broker/`. Covers: homepage templates, settings, website style/colors, SEO, Google Analytics, Google Maps, domain/SSL, carousel (slides CRUD + activate/deactivate/reorder + display options + auto-activate + feed check + video locations/slides), navigation, custom pages, testimonials, press, homepage designer (style-section, footer, address), setup-status, publish flow. CLM-19713–19718 deployed. FE endpoint wiring documented in CLM-19765.

- **Website Studio — Agent Website** — All backend endpoints live under `/dotnet-api/api/agent-website/`. Covers: config, activation, plan (Stripe subscription status), homepage templates (CRUD + activate), carousel (same shape as broker), publish flow. Stripe subscriptions/checkout/portal/webhook/payment-methods under `/dotnet-api/api/stripe/`. CLM-19718 deployed.

- **Contact two-way sync** — pull from Google, import, link/dedupe, push new CRM
  contacts to Google, **field edits both directions** (incl. address / birthday /
  website-social), **sub-people** (household members). Last-write-wins.
- **Calendar two-way sync** — create / edit / delete reconcile (self-heal).
- **Inbox** — live pull, mark-read. **Contact Activity timeline** — shows the
  contact's real **sent + received** correspondence.
- **Avatars** — light pastel palette, white initials.
- **Sync status toast** — counts for Contacts / Emails / Events.
- **Recycle Bin** — delete sends contacts to bin, Restore returns them to the contact
  list, Delete Forever hard-deletes. 30-day auto-purge cron running. Sub-people
  (group members) are also recoverable individually. → `docs/features/recycle-bin.md`
- **Email Outbox UI** — composer sends via `POST /dotnet-api/api/email/send`
  (SendGrid); queued items show in the Outbox; cancel queued works. Cc/Bcc stored.
  Gaps still open: email signature persistence, attachments. → `docs/features/email-send-outbox.md`

> Caveat on all sync: it uses a **short-lived Google token** (~1 hr) cached in the
> browser. After it expires you'll be asked to re-connect. Durable "stay signed
> in" is a backend item (below). Pushing to Google also needs the Contacts-write
> scope granted at connect.

---

## ⏳ Frontend done — backend incomplete

1. **"Deleted in Google" detection** — accurate detection needs Google's **explicit
   delete delta** (incremental syncToken). Client-side absence-guessing was removed
   (it false-flagged dozens). So the surface is **dormant**: it won't show even
   genuine Google-side deletes until the incremental path is wired server-side.
   → `docs/features/sync-backend.md` §3b
2. **Email signature persistence** — composer has an editable signature stored in
   `localStorage` today. Needs `GET/PUT /api/email/signature` so it follows the agent
   across devices. → `docs/features/email-send-outbox.md`
3. **Durable provider reconnect** — server-side OAuth refresh-token flow is **off**;
   needs a company-owned **Google Web OAuth client** (prod). Until then, token
   expiry = re-consent. → tasks #22/#23, `docs/features/sync-backend.md` §3a
   ⚠️ **Blocked harder:** Google OAuth 403 access_denied on **both** `velocity.gabriels.net`
   and `suite.gabriels.ai`. Root cause: OAuth consent screen likely in **Testing** mode
   (limits to ~100 explicit test users); additionally neither production domain may be in
   Authorized JavaScript Origins. Fix: add test users in Google Cloud Console, and add
   both domains to authorized origins. Tracked: CLM-19703 / CLM-19686.
4. **Incremental / faster sync** — every pull is currently a **full pull**.
   syncToken-based incremental (faster, and the source of #1's delete signal) is a
   backend item. → `docs/features/sync-backend.md` §3b/§3d

---

## 🚫 Not built / out of scope

- **Microsoft 365 contacts** — MS is mail/calendar only; no Outlook contact sync.
- **Google OAuth verification + CASA** — required before non-test users can use the
  restricted scopes in production. Lead-time item. → §3g
- **Password reset** — login page has no real reset endpoint yet.
- **Background 24/7 sync worker / push webhooks** — **intentionally not built**
  (product decision: sync on open + while active, like Outlook). Not a gap.
- **Badge wording** — the contact-detail badge still reads "Removed at provider";
  aligning it to "Deleted in Google" is a pending frontend tweak.
- **Support module, Stripe/billing** — separate modules, **fully stubbed** (not part
  of this sync work). Don't test.

---

## Bottom line for testing the guide

Test the ✅ list freely. For ⏳ items, the **UI is final** but needs Jeya's backend
deployed before it does anything — so a delete won't appear in the bin, a Google-side
delete won't surface, and SendGrid sending won't work until then. Those aren't bugs
to chase; they're awaiting backend deploy.
