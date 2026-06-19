# Contact Sync — Backend Handoff (for Jeya)

**Status:** the new app (`crm/app`, :5174) has a **fully working client-side reference** of provider contact sync — real Google login, live contact pull, import/dismiss/merge, and push-back — reusing the exact provider layer from the legacy app (:8000). This doc explains what runs client-side today and **what must move server-side / be hardened for production.**

---

## 1. What's implemented & working (client-side)

| Capability | How | Where |
|---|---|---|
| OAuth login (Google) | Google Identity Services token client (popup) | `public/oauth/gmail.js`, `config.js` |
| OAuth login (Microsoft) | MSAL popup (mail/calendar only — **no contacts**) | `public/oauth/outlook.js` |
| Provider facade | `window.emailProvider` (connect/disconnect/fetchContacts/…) | `public/oauth/email-provider.js` |
| Connect modal + open logic | first-run once / silent reconnect / Sync-click | `src/components/modals/ConnectProviderModal.tsx`, `src/store/provider.tsx` |
| Live contact pull | People API `people/me/connections` → Synced rail | `src/pages/Contacts.tsx` `doSyncContacts()` |
| Dedupe vs CRM | by resourceName / email / phone (+ sub-people) | `doSyncContacts()` |
| Import / dismiss / merge / push-back | drag-to-import, create/update to People API | `Contacts.tsx`, `SyncBoard.tsx` |

The provider files (`config.js`, `gmail.js`, `outlook.js`, `email-provider.js`) are **copied verbatim from `crm/js`** into `crm/app/public/oauth/` and loaded via `<script>` in `index.html` alongside GIS / MSAL / gapi. This is intentional for a faithful reference — **rewrite to TS modules for production** if desired.

---

## 2. Console config required (done for dev, repeat for prod)

- **Google Cloud Console** → OAuth client `775400406570-…` → *Authorized JavaScript origins*: add each origin (`http://localhost:5174` added for dev; add the **production domain** for prod). Gmail API + People API must be enabled.
- **Azure AD** → app `a999d792-…` → Authentication → SPA redirect URI: add origins (only needed if Microsoft mail/calendar is used).
- Client IDs/scopes live in `public/oauth/config.js` — **move to env-based config per environment** for prod.

---

## 3. Production hardening — the real backend work

### 3a. Token storage & refresh ⚠️ (biggest item)
- **Today:** GIS gives a **short-lived access token** (~1h) cached in `localStorage` (`gmailToken`/`gmailExpiry`); silent refresh works only while the tab is open. MSAL caches in `localStorage` too.
- **Problem:** no **refresh token** → an agent who returns after the token expires must re-consent; tokens in `localStorage` are XSS-exposed.
- **Prod:** server-side **OAuth auth-code flow** → store **refresh tokens server-side** (encrypted), mint short-lived access tokens, never expose long-lived secrets to the browser. This is what makes the **"already connected on return"** experience seamless and keeps secrets out of the browser. (It is NOT needed for background polling — see 3b; we don't poll in the background.)

### 3b. Sync triggers — open + active only (NO background worker) ✅ product decision
- **Today:** pull on opening the Sync view / "Sync Now," plus an auto-pull on a ~14-min interval **only while the tab is visible**. When the CRM is closed, nothing syncs.
- **Prod:** **keep this model.** Sync **on CRM open + while the agent is active**, exactly like Outlook (which refreshes only when you open it and while you're using it). **Do NOT** build a cron/queue worker that polls every agent around the clock, and **do NOT** wire push notifications/webhooks — if the agent isn't in the CRM there's no one to show updated contacts to, and the next open will refresh anyway. This avoids large idle overhead/quota across many agents.
- Use People API **`syncToken`** so each on-open pull is **incremental** (only changes since the last sync) and fast/cheap, rather than full-pulling (we currently full-pull the first 100).

### 3c. Dismissed blocklist persistence — ✅ DONE (server-backed)
- **Status (2026-06-17):** the Next.js app persists the dismissed blocklist **server-side** via the `/dismissed` API — `vApi.getDismissed` / `checkDismissed` (bounded index-backed ANY() lookup on the current page's ids) / `addDismissed` / `bulkDismissed` / `removeDismissed` (`lib/crm/client.ts`). A CRM-only delete of a synced contact calls `addDismissed`; the Sync-view split calls `checkDismissed`; "Show Dismissed" calls `getDismissed` and resolves each entry by `resourceName`. So dismissals **survive reload + sync across devices**, and there IS a backing table. (Earlier "React state only" note was the pre-server reference state.) See `docs/SYNC_HELP_NOTES.md` for the canonical semantics.

### 3d. Pagination & scale — ✅ pagination DONE; quota backoff remains
- **Status (2026-06-17):** `gmailFetchContacts` (`public/oauth/gmail.js`) **walks every page** internally (`do…while (nextPageToken && pages < MAX_PAGES)`, `MAX_PAGES = 25` ≈ 2,500 changes/pull). The `pageSize: 100` in `contactSync` is just the per-request size (People API max), not a 100-contact cap.
- **Incremental `syncToken`** is persisted **server-side** via the **`/sync-token` API** — `vApi.getSyncToken(provider)` / `vApi.putSyncToken(provider, token)` (`lib/crm/client.ts`), backed by the **`contact_sync_tokens`** table (route: `crm/api/src/routes/sync-tokens.ts`). An expired/invalid token (Google 400 FAILED_PRECONDITION) triggers an automatic full re-sync.
- **Page cap surfaced:** if the cap is hit, the pull sets `truncated`; this now shows the user an amber **"More Contacts Sync Next Pass"** note (not just a console warning), and the rest syncs on the next pass.
- **429 / 503 quota handling:** DONE — `gmailFetchRetry` (`public/oauth/gmail.js`) wraps every People-API contacts call with `Retry-After`-aware exponential backoff, composing with the 401 auth-retry.

### 3e. Two-way push & conflict resolution — ✅ DONE (last-write-wins)
- **Status (2026-06-17):** create / update / delete to Google all work client-side, and the sync now does **bidirectional conflict resolution** on linked contacts (`lib/crm/contactSync.ts`): **last-write-wins by `updatedAt`** in both directions — provider-newer pulls into the CRM, CRM-newer pushes to the provider (so an edit that didn't reach Google — offline, or a push that auth-failed — self-heals on the next sync). A **phone-normalized field-equality gate** ensures we only act when the data actually differs, so reformatting can't cause a push↔pull ping-pong.
- The **auth-failure mode** (`withResourceName: 0`) is now **surfaced + auto-recovered**: a push 401 sets `pushAuthFailed`, the status toast warns, and `store/provider.tsx` attempts one silent reconnect → re-sync, escalating to the Connect modal only if that fails. Transient 429/503s get exponential-backoff retry (`gmailFetchRetry`).
- **Remaining for server-side:** field-level merge (vs whole-record LWW) is out of scope by design; LWW is the production policy. When the provider layer is shared back to `crm/js/gmail.js`, carry over `gmailFetchRetry` + `gmailDeleteContact`.

### 3f. Microsoft 365 contacts
- **Not implemented** anywhere (legacy included) — MS is mail/calendar only. To support: add Graph scope `People.Read`/`Contacts.ReadWrite` and map `/me/contacts` in `outlook.js`.

### 3g. Google OAuth verification ⚠️
- Scopes requested include **restricted/sensitive** ones (`gmail.readonly`, `gmail.send`, `contacts`, `calendar.events`). For production (outside test users), Google requires **OAuth app verification + a CASA security assessment** for restricted scopes. This is a lead-time item — flag early.

### 3h. Email sending — SendGrid outbox ⚠️
- **Gmail OAuth is for pulling only.** SendGrid is the sole sending path — `gmail.send` scope is not used.
- Agent-sent emails are queued in `public.email_outbox` (CRM schema, .NET API owned) and processed by the mailer microservice worker.
- `From: Velocity CRM <crm@suite.gabriels.ai>`, `Reply-To: {agent.email}`. SPF/DKIM/DMARC setup required on `suite.gabriels.ai` before go-live.
- Sent emails appear in the **CRM outbox UI only** — not in the agent's Gmail Sent folder. UI must communicate this clearly.
- Activity is logged on **confirmed delivery** (SendGrid webhook `delivered` event), not at enqueue time.
- Full spec: [Email Send & Outbox](team/mike-email-send-outbox.md) — frontend wiring is DONE on this branch (composer → `/api/email/send`, Outbox UI, cancel). Remaining gaps (cc/bcc, transport default, signature persistence, attachments) tracked in `docs/BACKEND_PUNCHLIST.md` #3.

---

## 4. How to run the reference
1. Connect: click the avatar → **Connect to sync**, or open the Sync Contacts view (auto-prompts). Pick **Google** → real Google login.
2. After login, the **Synced rail fills with your real Google contacts** (deduped against existing CRM contacts).
3. Drag a card into a status column to import; dismiss/merge as needed; "Sync Now" re-pulls.
4. Microsoft connects for mail/calendar but **won't populate contacts** (by design).
