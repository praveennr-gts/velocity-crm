# Velocity CRM — Feature Status (what's testable vs. backend-blocked)

**Updated 2026-06-18.** Scope = the Contacts / Sync / Email / Calendar work on
`mike/finishing-sync`. Use this to avoid testing things that can't work yet.

Legend: ✅ done & testable end-to-end · ⏳ frontend done, **blocked on backend
deploy** (don't expect it to work yet) · 🚫 not built / out of scope.

---

## ✅ Testable now (client-side, runs against the live API)

- **Contact two-way sync** — pull from Google, import, link/dedupe, push new CRM
  contacts to Google, **field edits both directions** (incl. address / birthday /
  website-social), **sub-people** (household members). Last-write-wins.
- **Calendar two-way sync** — create / edit / delete reconcile (self-heal).
- **Inbox** — live pull, mark-read. **Contact Activity timeline** — shows the
  contact's real **sent + received** correspondence.
- **Avatars** — light pastel palette, white initials.
- **Sync status toast** — counts for Contacts / Emails / Events.
- **Recycle Bin UI, "Deleted in Google" filter UI, Email Outbox UI** — they
  render, but have no data until their backends land (see ⏳).

> Caveat on all sync: it uses a **short-lived Google token** (~1 hr) cached in the
> browser. After it expires you'll be asked to re-connect. Durable "stay signed
> in" is a backend item (below). Pushing to Google also needs the Contacts-write
> scope granted at connect.

---

## ⏳ Frontend done — BLOCKED on backend (don't test end-to-end yet)

1. **Recycle Bin** — deletes DO soft-delete (recoverable in DB), but the bin
   can't **list / restore / permanently-delete** them: needs `GET /contacts/trash`,
   `POST /contacts/:id/restore`, `DELETE /contacts/:id/permanent`, + 30-day purge
   cron. Bin shows empty until then. → `docs/RECYCLE_BIN.md`
2. **"Deleted in Google" detection** — accurate detection needs Google's **explicit
   delete delta** (incremental syncToken). Client-side absence-guessing was removed
   (it false-flagged dozens). So the surface is **dormant**: it won't show even
   genuine Google-side deletes until the incremental path is wired server-side.
   → `docs/SYNC_BACKEND_HANDOFF.md` §3b
3. **Email SENDING + offline outbox** — the composer still sends via the **Gmail
   stand-in** (works only if Gmail is connected; logs an activity). Production send
   via **SendGrid** + the durable outbox (queue/retry/webhooks) isn't built:
   `POST /email/send`, `email_outbox` table/worker. → `docs/EMAIL_SEND_OUTBOX.md`
4. **Durable provider reconnect** — server-side OAuth refresh-token flow is **off**;
   needs a company-owned **Google Web OAuth client** (prod). Until then, token
   expiry = re-consent. → tasks #22/#23, `docs/SYNC_BACKEND_HANDOFF.md` §3a
5. **Incremental / faster sync** — every pull is currently a **full pull**.
   syncToken-based incremental (faster, and the source of #2's delete signal) is a
   backend item. → §3b/§3d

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
