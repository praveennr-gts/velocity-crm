# Email Send + Outbox

> **This doc has moved.** The canonical version (backend complete, frontend wiring
> checklist, API shapes, status flow, ops items) is at:
>
> **[docs/team/mike-email-send-outbox.md](team/mike-email-send-outbox.md)**

---

<!-- archived original spec below — superseded 2026-06-19 -->

**Status (2026-06-17):** NOT built. The frontend composer currently sends via
`emailProvider.sendEmail` (Gmail API) as a **reference stand-in**; when no
provider is connected it just **logs a CRM activity without actually sending**
(`components/crm/modals/EmailComposer.tsx`). There is **no SendGrid integration
and no `/email/send` endpoint** in `crm/api`. Production email sending + a
best-practice **offline outbox** (queue → send → retry, like Gmail's offline
outbox) needs the backend work below.

---

## Target architecture

```
Composer ──POST /email/send──▶ CRM API ──▶ SendGrid (transactional send)
   │                              │
   │                              ├─ enqueue (server-side outbox: queued→sending→sent/failed)
   │                              ├─ retry w/ backoff
   └─◀── status (queued/sent/failed) ◀─ delivery/bounce webhooks
```

**Key point:** sending goes through SendGrid **server-side**, so it depends on
the **CRM backend being reachable**, NOT on the Gmail/Outlook OAuth connection.
The provider connection remains for **pulling** (inbox, sent history, contacts,
calendar). Today's "you must be connected to send" is an artifact of the Gmail
stand-in and goes away with SendGrid.

**Where the queue lives:** server-side (a `email_outbox` table) is the
best-practice choice — durable, survives reload/device change, retried by the
server even if the user closes the tab. The frontend just POSTs and reflects
status. (A client-only queue would lose mail on device change and can't retry
while closed.)

---

## Backend work (Jeya)

1. **SendGrid integration** — `@sendgrid/mail`; API key in env/secret
   (`SENDGRID_API_KEY`), never in the browser.
2. **Sender identity & deliverability** — a **verified sending domain** with
   SPF / DKIM / DMARC (SendGrid domain authentication). Decide the **From**
   strategy:
   - shared CRM domain (e.g. `agent-name@send.gabriels.net`) with `Reply-To` =
     the agent's real email, **or**
   - per-agent verified sender. (Shared domain is the usual SendGrid pattern.)
3. **`POST /email/send`** — body `{ to, cc?, subject, body, contactId? }`;
   validates, enqueues into `email_outbox`, returns `{ id, status: 'queued' }`.
   (Multi-tenant scoped like the other routes.)
4. **`email_outbox` table + worker** — columns: id, org/agent, to/cc/subject/body,
   contactId, status (`queued|sending|sent|failed`), attempts, lastError,
   externalId (SendGrid message id), timestamps. A worker/cron sends queued rows
   via SendGrid with **exponential backoff** + a max-attempts cap.
5. **`GET /email/outbox`** (+ optional `DELETE /email/outbox/:id` to cancel) so
   the frontend can show pending/failed sends and let the user retry/cancel.
6. **Delivery / bounce / spam webhooks** from SendGrid → update row status;
   surface bounces to the user (don't silently drop).
7. **Activity logging** — log the CRM "Sent" activity only when status flips to
   **sent** (not on enqueue), so we never show "Sent" for mail that didn't go
   out. (Mirrors the composer's current connected-send rule.)
8. **Decision — mirror to the user's Gmail "Sent"?** SendGrid sends do NOT pass
   through the user's Gmail, so they won't appear in their Gmail Sent folder or
   the provider-pull email timeline unless we also (a) insert via the Gmail API
   (`messages.insert`, requires scope) or (b) BCC the user. Decide whether sent
   mail must appear in the agent's mailbox.

## Frontend work (after the endpoint exists)

- Replace `emailProvider.sendEmail` in `EmailComposer.tsx` with `POST /email/send`.
- **Do NOT gate Send on the provider connection** — gate on the CRM backend
  (so sending works whether or not Gmail is connected).
- **Outbox UI** — a small "Outbox" view/badge listing queued/failed sends with
  retry/cancel; reflect status from `GET /email/outbox`.
- Log the activity only on confirmed `sent` (server already enforces this; the
  composer should stop optimistically logging on enqueue).
- Offline behavior: if the POST fails (backend unreachable), keep the email in a
  local pending state and re-POST on reconnect — the **server** outbox then owns
  retry once accepted.

## Open decisions (Mike / Jeya)
- **Does SendGrid fully replace the Gmail-provider send**, or do connected users
  still send "as Gmail" (provider.sendEmail) with SendGrid as the path for the
  rest? (Simplest + most consistent: SendGrid for all outbound.)
- From-address / domain strategy (#2 above).
- Mirror-to-Gmail-Sent (#8 above).

> Cross-ref: `docs/SYNC_BACKEND_HANDOFF.md` (provider sync) and
> `docs/GOOGLE_PRODUCTION_CHECKLIST.md` (OAuth/prod). This outbox is independent
> of the Google prod-client work — SendGrid is its own track.
