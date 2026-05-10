# Velocity Help

In-product guided tours and contextual help. Self-contained, additive, removable.

## What's here

```
help/
├── README.md            ← this file
└── dashboard-tour.js    ← Dashboard tour + floating "?" FAB
```

## How it works

A single `<script>` tag in `crm/velocity_crm.html` loads `dashboard-tour.js`. On page boot, it:

1. Injects a floating `?` help button (bottom-right) — always available
2. If this is the user's first time on the Dashboard (no `velocity:help:dashboard-tour:seen` localStorage flag), auto-runs the tour after a short delay so React has finished mounting
3. Lazy-loads [Driver.js](https://driverjs.com) from CDN only when the tour first fires

The tour walks 5–6 widgets via `data-tour="..."` attributes already present on the dashboard markup:
- `dashboard-stats` — top-row stat cards
- `dashboard-leads` — New Leads (skipped if widget isn't rendered)
- `dashboard-active` — Active Clients
- `dashboard-inbox` — Unread Inbox
- `dashboard-schedule` — Today's Schedule

## Performance

- ~50 lines of always-loaded vanilla JS for the FAB + boot logic
- Driver.js (~3 KB gzipped) and its CSS are **not loaded until the tour fires**
- Zero impact on existing JS/JSX bundles
- No dependencies on React, Babel, or any project-internal code

## Adding a tour for another page

1. Add `data-tour="my-page-thing"` attributes to anchor elements
2. Append a `runMyPageTour()` function modeled on `runDashboardTour`
3. Wire it to a route or trigger (FAB context-aware, page-load auto-run, etc.)

## Removing this feature

1. Delete the `help/` folder
2. Remove the `<script src="../help/dashboard-tour.js"></script>` tag from `crm/velocity_crm.html`
3. (Optional) Strip `data-tour="..."` attributes from `crm/js/dashboard-page.jsx` — they're inert without this code

No DB changes, no API changes, no state migrations.

## Diagnostics

From the browser console:

```js
// Re-run the tour ignoring the "seen" flag
VelocityHelp.runDashboardTour();

// Reset the "seen" flag so the next reload auto-runs the tour again
VelocityHelp.resetSeen();
```

## Pinned dependency

Driver.js is pinned to `1.3.1` via the CDN URL. Bump intentionally after re-validating the styling and behavior — auto-bumping risks subtle visual breakage.
