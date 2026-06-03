# Migration Decisions — `crm/` (port 8000) → `crm/app/` (port 5174)

This file tracks deliberate design / behavior differences between the
original app at `crm/velocity_crm.html` and the new Vite + React + TS
app at `crm/app/`.

**Default migration rule:** verbatim port. Match the original byte-for-
byte unless explicitly listed here. If something is different and it's
NOT in this file, it's a regression — file a bug.

---

## ✅ Avatar colors are identity colors (not status-coupled)

**Where:** `crm/app/src/lib/helpers.ts` — `avatarColor()` + `AV_COLORS`
palette. Used by every `<AV name={…} />` in the list / grid / kanban /
dashboard / detail panel.

**What:** 10 Tailwind-300/400 pastel colors. A polynomial rolling hash
of the contact's full name picks one deterministically. Same name →
same color, every session, every machine.

**Why this is intentional:**
- **Avatar = identity, status = state.** A contact's avatar should
  not change when their status changes (Warm → Hot). Coupling avatar
  color to status would break visual recognition of individual people
  ("Sarah was the teal one… wait, now she's amber?") and would make
  every contact within a single status bucket look identical.
- **Status is already encoded 4× on a row** (Status cell dot, Status
  text, filter chips, kanban column). A 5th encoding via avatar would
  crowd the row out of any sensible hierarchy.
- **Industry convention.** Gmail, Google Contacts, Slack, Microsoft
  Teams, Notion, Linear, Asana, HubSpot, Salesforce, Pipedrive — all
  use identity colors for avatars, never status-coupled. Material
  Design explicitly documents this pattern.

**If you want to surface status more strongly without breaking
identity:** add a 2px colored ring around the avatar, or a small
overlay dot at the corner (Slack-style presence). Both leave the
identity color intact.

---

## ✅ Status indicators are circles (not rounded squares)

**Where:** `crm/app/src/components/SDot.tsx` + `helpers.ts:sDotStyle()`.
Used in list-view Status cells, kanban column headers, dashboard
Status filter, and the status filter dropdown.

**Original at port 8000:** `.stdot { border-radius: 3px }` — small
rounded squares (~tag/label/chip aesthetic).

**New at port 5174:** `border-radius: 50%` — pure circles.

**Why this is intentional:**
- **Status is state, not a category.** Circles read as "live state"
  indicators (Gmail/Slack/Linear/Material Design convention). Rounded
  squares read as tag/label chips (Trello/GitHub/Jira label
  convention). The semantic match is circle = state.
- **Tags already use the rounded-pill shape** in the new app
  (e.g. the `<MultiCell>` cell rendering tags / types). Mixing
  rounded squares for both status AND tags blurs the visual language.
- The original's rounded-square `.stdot` reflects 2010-2015 desktop
  CRM aesthetics. Circle status dots are the current convention
  across HubSpot, Salesforce, Pipedrive, and modern design systems.

**Migration cost:** minor visual divergence vs port 8000. Frozen
original stays as-is; new app moves forward.

---

## How to add entries here

Each entry should have:
- **Where** — files affected
- **What** — concrete description of the difference
- **Why this is intentional** — the user-facing or maintenance rationale
- (Optional) **If you want to revert / further iterate** — the
  pointer / cost of doing so

Keep entries short. The file is meant to be a quick reference during
code review, not a design treatise.
