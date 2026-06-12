# How Sync Works — modal copy + test checklist

Concise, user-facing outline for the Connect-modal "How Sync Works" panel.
Also the test checklist: each bullet is one behavior to verify. (Full mechanics
+ decisions live in `SYNC_HELP_NOTES.md`.)

---

### Connect
- Choose **Google** or **Microsoft 365** and authorize in the popup.
- Connection is separate from your Velocity login — reconnect if a token expires.

### Bring contacts in  (provider → Velocity)
- Your provider contacts appear in the **Synced** rail to review.
- **Import** one into a status column (New / Warm / Hot / Cold) — fast or detailed.
- **Merge**: drag a synced card onto an existing contact to add it as a household member.
- **Dismiss** ones you don't want; restore them from the Dismissed list.
- Contacts already in Velocity are auto-hidden (matched by email, phone, or provider ID).

### Send contacts out  (Velocity → provider)
- New contacts you create in Velocity are **automatically added** to your provider.
- Imported and merged contacts stay **linked** to their provider record.

### Edits sync both ways
- Edit in Velocity → **name / phone / email / company** push to your provider.
- Edit in your provider → pulled into the linked contact on the next sync (**most recent change wins**).
- **Status, tags, and score stay in Velocity only** (never pushed).

### Deletes
- Delete a card from the **rail** → removes it from your provider.
- Delete a contact in **Velocity** → choose whether to also delete it from your provider.
- Velocity data is **persistent** — a sync error never wipes your contacts.

### When sync runs
- On opening **Sync Contacts** and via **Sync Now** — only while you're in the CRM (no background syncing).

---

### While testing (not modal copy)
- Outbound create/edit/delete is **Gmail only** right now (Outlook write not wired).
- If a push fails with **"needs Contacts write access" (403)**, the Google OAuth app needs Contacts *write* scope (Console change).
- Imported contacts now **persist** (survive reload) — check List/Grid/Active Clients. The **Sync view's** status columns are still session-scoped, so they won't re-show imports after a reload.
- Not yet built: **"removed at provider"** flagging (needs incremental sync).
