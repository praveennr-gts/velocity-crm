# Velocity CRM — Style Guide

Single source of truth for color across the new app (`crm/app`). All brand and
semantic colors are **CSS custom properties** defined once in
`crm/app/src/global.css` under `:root`. Change a token there and it updates
everywhere — no hardcoded hex values scattered across files.

> Status: **brand + semantic = DONE.** **Neutrals = pending design pass (Alex).**

---

## Tokens (live in the app)

### Brand
| Token | Value | Used for |
|---|---|---|
| `--primary` | `#5a52e0` | Brand purple — buttons, active states, links, focus |
| `--primary-hover` | `#4a43c9` | Hover of the above |
| `--icon-indigo` | `#818cf8` | Default icon color + icon rollovers, checkbox-checked |
| `--violet` | `#8b5cf6` | Kanban/sync hovers, the "Closed" pipeline stage |
| `--brand-gold` | `#FFCC33` | Selected nav, Primary stars, count badge, accents |

### Semantic
| Token | Value | Used for |
|---|---|---|
| `--danger` | `#ef4444` | Delete / destructive |
| `--success` | `#22c55e` | Success / confirmation |
| `--warning` | `#f59e0b` | Status / attention amber |

### `-rgb` companions
For colors used in translucent `rgba()` glows/shadows, there's a matching
comma-triplet token: `--primary-rgb` (90,82,224), `--icon-indigo-rgb`
(129,140,248), `--violet-rgb` (139,92,246), `--brand-gold-rgb` (255,204,51).

---

## How to use them

```css
/* CSS / CSS-in-JS */
color: var(--primary);
background: var(--brand-gold);
box-shadow: 0 0 0 3px rgba(var(--primary-rgb), .12);
```

```tsx
// React inline styles
<div style={{ color: 'var(--primary)', borderColor: 'var(--danger)' }} />
```

**⚠ One caveat — SVG `fill`/`stroke`.** CSS `var()` does **not** resolve inside
SVG presentation *attributes* (`<svg fill="...">`). Set the color via `style`
instead:

```tsx
// ❌ won't work:  <svg fill="var(--brand-gold)">
// ✅ works:
<svg style={{ fill: 'var(--brand-gold)' }} />
<svg style={{ stroke: 'var(--primary)' }} />
```

**Don't** reintroduce raw hex for any color that has a token. If a new shade is
genuinely needed, add a token here first.

---

## Open task — neutral ramp (for Alex)

The grays, borders/dividers, and background surfaces are **not yet tokenized** —
on purpose. The app has accumulated several near-duplicate neutrals doing the
same job (e.g. ~7 barely-different border grays). A real system should
**consolidate** those before we lock them as tokens, and that's a design call,
not a find/replace.

**Visual references in this folder:**
- [`neutrals-inventory.html`](./neutrals-inventory.html) — every neutral in use
  today, grouped by job (text grays / on-dark text / borders·dividers·separators
  / backgrounds), sorted by how often each appears, with a "most used" badge.
- [`gold-options.html`](./gold-options.html) — the brand-gold comparison
  (Original vs A/C); we shipped **C `#FFCC33`**.

**What to decide (then hand back and we'll tokenize):**
1. **Collapse near-duplicates** — for each group, which hex each one snaps to
   (or new values).
2. **Name the steps** — proposed: `--text-strong / --text / --text-muted /
   --text-faint`, `--text-on-dark`, `--border / --border-strong`, `--divider`,
   `--bg-page / --bg-subtle / --bg-surface`, and whether `--bg-tint` (the
   purple `#f5f3ff`) stays distinct.
3. **Flag intentional outliers** — anything that must stay its own value.

Once the neutral ramp is defined, it gets wired in exactly like the brand/semantic
tokens above, completing the style guide.
