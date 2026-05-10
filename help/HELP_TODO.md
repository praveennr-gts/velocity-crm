# Help System — Deferred Tasks

Living notes for the in-app help/tour system. The engine
(`velocity-help.js`) and the dashboard tour (`tours/dashboard.js`) are
demo-ready as of the v=11 cut. The items below are non-blocking but
should be addressed before the help system goes in front of real
customers (vs. investors / partners).

---

## When you start building tours for other pages

These come up the moment a *second* tour gets registered.

### 1. Enforce `match()` for tour selection
Today the engine's `findActivePageTour()` falls back to "first registered
tour" if no `match()` returns true. That works in single-tour
deployments. Once Contacts and Dashboard both register, the FAB needs
to pick the right one based on current route.

- **File:** `help/velocity-help.js`, `findActivePageTour()`
- **Fix:** require `match()` to return true for a tour to be eligible;
  log a warning if no tour matches the current page rather than
  silently falling back.

### 2. Lazy-load per-page tour files
Today every tour `<script>` tag loads on every page. Fine for 1–2
tours; wasteful at 5+. Each tour file is ~200 lines but they add up.

- **Approach:** load only the engine globally; load
  `tours/<page>.js` from the page's HTML (each page knows which
  tour applies).
- Already partially done — dashboard tour is only loaded by
  `velocity_crm.html`. Just keep this discipline as new pages add
  tours.

### 3. Accumulate named placements
As tours need more popover positions, add them to
`VelocityHelp.placements` rather than letting individual tours
reinvent positioning. Candidates likely to come up:

- `rightOfTarget` — popover to the right of a side panel/widget
- `belowTargetCenter` — for short widgets where above-target is awkward
- `leftOfTarget` — mirror of right
- `pinnedTopRight`, `pinnedBottomRight` — fixed corners

**File:** `help/velocity-help.js`, the `placements` object near
`aboveTargetLeft`.

---

## Production-readiness gaps (before customer-facing)

### 4. Mobile responsiveness
Nothing in the tour system has been tested below ~768px viewport.

- Popover is hard-coded to 360px wide — overflows narrow screens
- FAB position (bottom-right at 30px) collides with mobile nav
- Column-walk steps assume horizontal table layout; mobile may
  collapse columns to cards
- **Likely fix scope:** media query in the engine CSS to clamp
  popover width to `min(360px, calc(100vw - 32px))`; reposition FAB
  above mobile nav; skip column walks on narrow screens (or rework
  them as row-walks).

### 5. Accessibility
- **No focus trap inside the popover.** Tab key escapes to page
  content behind the dim layer. Need to capture/release focus on
  popover render/destroy.
- **No ARIA live region for step changes.** Screen readers don't
  announce when the user advances. Add `aria-live="polite"` to the
  popover body, or fire a hidden announcer element on each step.
- **Color-only info.** "Red dot means unread" / "Green dot means
  online" violates WCAG. Add icons or text labels alongside colors.
- **`aria-label` on buttons** — currently the icon-only Prev/Next
  Section buttons have aria-labels (good); double-check all hover-
  reveal affordances are keyboard reachable.

### 6. Analytics instrumentation
No telemetry on tour engagement. Without it, we won't know which
sections users skip, where they drop off, or whether the contextual
entry (module-title click) gets used.

- Events to fire: `tour_started`, `step_viewed` (with section/step
  id), `tour_completed`, `tour_abandoned` (with last-seen step),
  `contextual_entry` (with section id).
- Hook locations: in the engine's `runTour`, `onHighlightStarted`,
  `onDestroyed`, and the FAB click handler.

### 7. Multi-tour coordination
When multiple tours exist, edge cases:

- User opens dashboard, switches to contacts mid-tour. Dashboard
  tour is still mid-flight in memory. Need to destroy on route
  change.
- First-run banner runs once globally. Should it be per-tour?
  (Probably yes — see Contacts Inbox separately from Dashboard.)
- Different `LS_SEEN_KEY` per tour vs. one global "user has seen
  any tour." Suggest per-tour keys, namespaced.

---

## Engine cleanup nice-to-haves

These don't block anything; flag them when you next touch the file.

- **Unused `outroPlayed` variable** in `runTour` (line ~1967). Leftover
  from earlier iteration where the outro played a separate animation.
  Safe to remove.
- **The `playOutroAnimation` function** (line ~1617) — verify it's
  still wired up by `closeTourWithAnimation`; if not, dead code.
- **CSS string is ~750 lines** inside `injectBrandOverrides`. Could
  split into its own template-literal export at the top of the file
  for navigability, or a separate `tour-styles.js`. Cosmetic.
- **`_driverPromise` lazy-load pattern** is fine for one-time CDN
  load, but if we ever want offline-friendly mode, vendor Driver.js
  into the project.

---

## How to test the tour after edits

```
1. Hard-refresh velocity_crm.html (Ctrl+Shift+R)
2. Click "Help" in the top nav → FAB appears bottom-right
3. Click FAB → tour starts at Welcome
4. Walk through with Next; verify:
   - Backlight stays steady (no blink between steps)
   - Active Clients overview popover sits ABOVE the widget,
     left-aligned
   - Column walk wraps each column with one purple border, top of
     header to bottom of last row
   - Backlight opacity is the SAME on overview and column steps
   - No "ghost popover" visible at old position during transitions
5. Close with Esc, ✕, or arrow-right past last step
6. Verify FAB returns to bottom-right after tour close
7. Test contextual entry: hover any module title with a help section
   → gold ? pill appears → click → tour opens at that section, no
   FAB flight
```

## Reset for re-testing

```js
// In browser console:
window.VelocityHelp.resetSeen();
location.reload();
```
