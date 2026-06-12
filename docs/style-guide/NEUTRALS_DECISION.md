# Neutral ramp — consolidation decision (Alex)

Answer to the open task in [STYLE_GUIDE.md](./STYLE_GUIDE.md) §"Open task — neutral
ramp". Decisions made from the live counts in [`neutrals-inventory.html`](./neutrals-inventory.html)
(re-verified against current source — counts have grown since the snapshot but the
ranking holds), plus one neutral the inventory missed (`#f8fafc`, 18 uses).

**The absorptions below are already applied in this branch** (mechanical
find/replace across `crm/app/src`, 38 files). Verified in the running app:
before/after screenshots of the contacts list and contact detail are visually
identical — the retired values were true duplicates. What's left for
tokenization is one `var()` per keeper.

## The ramp — 12 tokens

### Text
| Token | Value | Absorbs (already replaced) | Notes |
|---|---|---|---|
| `--text-strong` | `#334155` | `#1f2937` | = existing `TXTNAME` constant |
| `--text` | `#64748b` | `#475569` | = existing `TXT` constant |
| `--text-muted` | `#94a3b8` | — | = existing `TXTSUB`; most-used color in the app |
| `--text-faint` | `#cbd5e1` | — | placeholders/disabled; also appears as a light border — kept as one value, one token |
| `--text-on-dark` | `#b0b8c4` | `#b0b8c8` | |

### Borders / dividers
| Token | Value | Absorbs | Notes |
|---|---|---|---|
| `--border-strong` | `#d4d4e8` | `#d5d9e2`, `#d1d5db` | interactive controls (inputs, dropdowns, modals). Kept the purple-cast variant deliberately — harmonizes with `--primary`. Inspected in-app and approved |
| `--border` | `#e2e8f0` | `#e5e7eb`, `#e8eaef` | cards / tables / containers |
| `--divider` | `#f1f5f9` | — | hairline row separators (inventory listed it under backgrounds; its dominant job is dividing) |

### Backgrounds
| Token | Value | Absorbs | Notes |
|---|---|---|---|
| `--bg-page` | `#eef1f6` | — | page + table-header background |
| `--bg-subtle` | `#f9fafb` | `#f8f9fb`, `#fafbfc`, `#f8fafc` | zebra rows, hovers, button fills |
| `--bg-surface` | `#ffffff` | — | cards / modals |
| `--bg-tint` | `#f5f3ff` | — | **stays distinct** — it's the brand-purple hover tint, semantically tied to `--primary`, not a neutral. Consider naming it `--primary-tint` instead |

## Intentional outliers (not part of the ramp)
- Dark chrome (`#0f1720` nav, `#1b2330`) — legacy shell colors, out of scope.
- `--text-faint` (`#cbd5e1`) border-ish uses were **not** snapped to `--border-strong`
  (visibly lighter); it stays its own value.

## Hand-back notes for tokenization
- Every keeper above is now the *only* spelling of its job in `crm/app/src` —
  tokenizing is a 1:1 hex→`var()` swap per value.
- Mind the SVG caveat from the style guide (`fill`/`stroke` via `style`, not attributes).
- `lib/constants.ts` `TXT`/`TXTSUB`/`TXTNAME` should become re-exports of the
  tokens (or be replaced by them) so the TS and CSS sides can't drift.
