# Ken Burns Patterns — Full Reference (incl. Listing Video candidates)

**Audience:** Anyone working on the Social Marketing video preview OR the future Listing Videos / YouTube product. Captures the full 22-pattern matrix we evaluated on May 12, 2026 so we don't re-derive it later.

**Current production state (Social Marketing, 9:16 aspect):** 10 patterns — 4 horizontal pan+zoom, 4 diagonal pan+zoom, 2 pure horizontal pans. Vertical pan+zoom patterns were retired because in 9:16 they only show the center ~65% of photo width (the left and right ~17.5% are never visible). 12 patterns from the evaluation set were retired from the Social Marketing surface but **may be useful for Listing Video / YouTube (16:9 aspect)** — see notes per-pattern below.

---

## Universal settings

These apply to every pattern unless noted otherwise:

- **Zoom magnitude:** 1.0 ↔ 1.50 (50% delta), where applicable
- **Motion easing:** linear (constant speed end-to-end, no slow-fast-slow)
- **Opacity easing:** linear (clean crossfade, no dim moment)
- **Crossfade:** 2% of cycle on each end
- **Photo lifecycle:** 17.5% of cycle (fade-in 2% + visible 13.5% + fade-out 2%)
- **bp1 overshoot on directional patterns:** ±6% so the destination edge is reached during the bright window with linear motion easing
- **bgSize:** `cover` for horizontal-only motion; `auto 120%` for any pattern with vertical motion (needs Y overscan since cover-fit on a 4:3 landscape photo in a 9:16 frame has no vertical slack)

---

## ✅ Production patterns (kept in Social Marketing — 10 total)

### Horizontal pan with zoom — P1–P4

| # | Pan | Zoom | Spec |
|---|---|---|---|
| P1 | L→R | IN  (1.0 → 1.50) | `bp0:"0% 50%", bp1:"100% 50%", ox:"100%", oy:"50%", bgSize:"cover"` |
| P2 | R→L | IN  (1.0 → 1.50) | `bp0:"100% 50%", bp1:"0% 50%", ox:"0%", oy:"50%", bgSize:"cover"` |
| P3 | L→R | OUT (1.50 → 1.0) | `bp0:"0% 50%", bp1:"106% 50%", ox:"0%", oy:"50%", bgSize:"cover"` |
| P4 | R→L | OUT (1.50 → 1.0) | `bp0:"100% 50%", bp1:"-6% 50%", ox:"100%", oy:"50%", bgSize:"cover"` |

### Diagonal pan with zoom (real-estate-optimized) — P5–P8

| # | Pan | Zoom | Spec |
|---|---|---|---|
| P5 | TL→BR | IN  (1.0 → 1.50) | `bp0:"0% 0%", bp1:"100% 100%", ox:"100%", oy:"100%", bgSize:"auto 120%"` |
| P6 | TR→BL | IN  (1.0 → 1.50) | `bp0:"100% 0%", bp1:"0% 100%", ox:"0%", oy:"100%", bgSize:"auto 120%"` |
| P7 | BL→TR | OUT (1.50 → 1.0) | `bp0:"0% 100%", bp1:"106% -6%", ox:"0%", oy:"100%", bgSize:"auto 120%"` |
| P8 | BR→TL | OUT (1.50 → 1.0) | `bp0:"100% 100%", bp1:"-6% -6%", ox:"100%", oy:"100%", bgSize:"auto 120%"` |

Diagonals deliberately land the zoomed moment on the BOTTOM corners (where the property sits in exterior shots). Unlike pure vertical pans, diagonals sweep through the whole photo — every pixel is visible at some point because bp X and bp Y both traverse the full 0%→100% range.

### Pure horizontal pan, no zoom — P9–P10

| # | Pan | Zoom | Spec |
|---|---|---|---|
| P9  | L→R | none | `bp0:"0% 50%", bp1:"106% 50%", ox:"50%", oy:"50%", bgSize:"cover"` |
| P10 | R→L | none | `bp0:"100% 50%", bp1:"-6% 50%", ox:"50%", oy:"50%", bgSize:"cover"` |

Calm surveying feel — shows the whole image in a different way without the zoom drama. Particularly good for 9:16 vertical posts where the eye benefits from time to take in detail.

---

## 🗄️ Retired from Social Marketing (Listing Video / 16:9 candidates)

These 12 patterns were evaluated but didn't make the Social Marketing cut for the 9:16 aspect. They're documented here because **most are likely strong picks for the Listing Video / YouTube product** at the 16:9 landscape aspect (see `LISTING_VIDEOS_PRODUCT_BRIEF.md`). When that product ships, revisit these.

### Vertical pan with zoom (retired May 12)

Same issue as pure verticals — `bgSize:"auto 120%"` on a 4:3 photo in 9:16 frame keeps bp X fixed at center, so only the center ~65% of photo width is ever visible. Left and right 17.5% permanently cropped. In 16:9 the geometry inverts (more vertical slack relative to width) and these may become viable.

| Original # | Pan | Zoom | Spec |
|---|---|---|---|
| P5 (v1) | T→B | IN  | `sf:1.0, st:1.50, bp0:"50% 0%", bp1:"50% 100%", ox:"50%", oy:"100%", bgSize:"auto 120%"` |
| P6 (v1) | B→T | IN  | `sf:1.0, st:1.50, bp0:"50% 100%", bp1:"50% 0%", ox:"50%", oy:"0%", bgSize:"auto 120%"` |
| P7 (v1) | T→B | OUT | `sf:1.50, st:1.0, bp0:"50% 0%", bp1:"50% 106%", ox:"50%", oy:"0%", bgSize:"auto 120%"` |
| P8 (v1) | B→T | OUT | `sf:1.50, st:1.0, bp0:"50% 100%", bp1:"50% -6%", ox:"50%", oy:"100%", bgSize:"auto 120%"` |

### Diagonal pan with zoom (sky-landing variants)

| Original # | Pan | Zoom | Why retired from Social | Listing Video potential |
|---|---|---|---|---|
| P13 (eval) | TL→BR | OUT | Starts zoomed on sky for exterior shots | ✅ Good for interior shots in 16:9 |
| P14 (eval) | TR→BL | OUT | Starts zoomed on sky | ✅ Good for interior shots in 16:9 |
| P15 (eval) | BL→TR | IN  | Ends zoomed on sky | ✅ Good for "open up to sky" reveals on 16:9 wide |
| P16 (eval) | BR→TL | IN  | Ends zoomed on sky | ✅ Same as above, mirrored |

Specs (all use `bgSize:"auto 120%"`):
- P13: `sf:1.50, st:1.0, bp0:"0% 0%", bp1:"106% 106%", ox:"0%", oy:"0%"`
- P14: `sf:1.50, st:1.0, bp0:"100% 0%", bp1:"-6% 106%", ox:"100%", oy:"0%"`
- P15: `sf:1.0, st:1.50, bp0:"0% 100%", bp1:"100% 0%", ox:"100%", oy:"0%"`
- P16: `sf:1.0, st:1.50, bp0:"100% 100%", bp1:"0% 0%", ox:"0%", oy:"0%"`

### Pure zoom, no pan

| Original # | Type | Spec | Why retired from Social | Listing Video potential |
|---|---|---|---|---|
| P17 (eval) | Pure zoom IN, center | `sf:1.0, st:1.50, bp0:"50% 50%", bp1:"50% 50%", ox:"50%", oy:"50%", bgSize:"cover"` | Boring in 9:16 — doesn't show much of the photo | ✅ Strong in 16:9 — center push-in feels cinematic on wide aspect |
| P18 (eval) | Pure zoom OUT, center | `sf:1.50, st:1.0, bp0:"50% 50%", bp1:"50% 50%", ox:"50%", oy:"50%", bgSize:"cover"` | Same as above | ✅ Reveal-style framing for hero shots |

### Pure vertical pan, no zoom

| Original # | Pan | Spec | Why retired from Social | Listing Video potential |
|---|---|---|---|---|
| P21 (eval) | T→B | `sf:1.0, st:1.0, bp0:"50% 0%", bp1:"50% 106%", ox:"50%", oy:"50%", bgSize:"auto 120%"` | Limited vertical content visible per slice in 9:16 | ⚠️ Possibly worth re-evaluating for 16:9 (more vertical slack relative to width) |
| P22 (eval) | B→T | `sf:1.0, st:1.0, bp0:"50% 100%", bp1:"50% -6%", ox:"50%", oy:"50%", bgSize:"auto 120%"` | Same as above | ⚠️ Same as above |

---

## Why aspect ratio matters for which patterns work

The 9:16 (vertical) social-post aspect is much taller than it is wide. With a 4:3 landscape photo:
- **`bgSize:"cover"` overflow:** 2.37× container width horizontally, zero vertical slack (height matches exactly)
- **`bgSize:"auto 120%"` overflow:** 3.16× horizontal, 20% vertical slack

So in 9:16:
- **Horizontal motion** can travel wide — patterns covering the photo edge-to-edge feel substantial.
- **Vertical motion** is limited — even with overscan, you only get 20% slack.
- **Pure center zoom** doesn't show much variety — you start at the center and end at the center, just bigger or smaller.

In 16:9 (landscape) — what the Listing Video product will use — the geometry inverts:
- **`bgSize:"cover"` on a 4:3 photo:** photo width matches container width, ~33% vertical overflow
- More vertical slack means **pure vertical pans** and **center zooms** become genuinely interesting
- **Diagonal motion** also works better in either direction (no sky/property bias because the wider aspect lets you compose around the subject)

That's why some patterns retired here are likely **Listing Video winners**.

---

## When the Listing Video product ships

Open this doc, look at the "Listing Video potential" column, and evaluate each retired pattern in 16:9. Strong candidates to copy back:

1. **P17 / P18** (pure center zoom in/out) — classic film grammar at 16:9
2. **P13–P16** (all 4 sky-direction diagonals) — likely all become viable on interior shots
3. **P21 / P22** (pure vertical pan) — worth re-evaluating; more slack in 16:9

The current 14 Social Marketing patterns should mostly carry over too. The full 22 might end up as the Listing Video set with very little culling.
