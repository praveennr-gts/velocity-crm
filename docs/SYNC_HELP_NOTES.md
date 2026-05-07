# Sync Help — Candidate Bullets for "How Sync Works"

Working list of points that would be useful for an agent to know about how
Velocity's contact sync behaves. Curate before adding to the Connect
Provider modal's "How Sync Works" panel (`js/connect-modal.jsx`).

The modal currently shows 4 bullets:
- Google → Velocity
- Velocity → Google
- Updates Sync
- Safe Deletes

Append candidates below. Each entry: short label, then 1-sentence agent-
facing explanation. Keep tone matching the existing 4 bullets — declarative,
no jargon, no "we" / "our".

---

## Candidates

### Duplicate Detection
Velocity matches contacts by email, phone, or your provider's record ID — so
a contact already in Velocity won't be added again from Google or Outlook.

### Dismissed Contacts
Dismissed contacts stay dismissed across browsers and devices. Restore them
anytime from the Dismissed view.

### Multi-Person Households
Spouses, partners, and family members can share one Velocity contact.
Matching is applied to each person independently.

### Privacy
Velocity reads your contacts to keep them in sync. Disconnect anytime from
the avatar menu to stop syncing immediately.

### Fields That Sync
Both directions sync the contact-information fields: name, email, phone
numbers (primary + secondary), company, job title, full address (street,
city, state, ZIP, country), birthday, and the social/web URL (website,
LinkedIn, Instagram, or Facebook — type is preserved on round-trip).

CRM-only fields stay in Velocity: notes, tags, contact types (Buyer / Seller
/ etc.), lead status (Hot / Warm / Cold), groups, score, and contact source.
These don't have a clean equivalent on Google or Outlook so syncing them
would either lose meaning or pollute the provider's contacts.

Sub-people (spouses, partners, family members on a multi-person household)
sync the same field set as primary contacts. Address and the social/web URL
fall back to the household's value when not set on the sub-person directly.

### Updates to Email or Phone
Email and phone are how Velocity matches a contact to a Google or Outlook
record on first sync. Once linked, the connection is held by an internal
provider ID — so changing the email or phone on either side updates the
matching record without breaking the link.

### Edits and Deletions
Edit a contact in Velocity or in Google, and the change syncs to the other
side automatically. The same is true for deletions — clearing a field in
one place clears it in the other on the next sync.

If a contact is edited in both places between syncs, each field is handled
on its own. Whichever side actually changed a field wins for that field, so
edits to different fields don't fight each other. If the same field is
edited on both sides at once, the more recently saved record wins for that
field.

Example: change Sarah's address in Velocity while she changes her phone in
Google — both updates land. Clear her birthday in Velocity and it
disappears from Google too. No manual merging needed.

### Sync Frequency
New contacts and updates flow both directions automatically. Provider →
Velocity pulls run every ~14 minutes while the CRM tab is open, plus a fresh
pull whenever you re-focus the tab if it's been idle more than 5 minutes.
Velocity → Provider pushes happen ~10 seconds after any contact change.
Updates use the same intervals as new contacts — there's no separate
schedule. Identical timing for Google and Microsoft 365.

You can force an immediate pull with the **Sync Now** button on the Sync
Contacts toolbar.

---

## Notes / Open Questions

- Bulk dismiss workflow — worth surfacing in this panel? Or save for a
  separate onboarding tip after first sync completes?
- Phone normalization caveat (country-code edge cases) — too technical for
  this panel; better as a help-center article.
- Cross-provider switching (Gmail → Outlook) — does the dismissed list carry
  over? Today, no — IDs are namespaced per provider. Worth documenting if it
  becomes a real workflow.
