# velocity-render

Remotion-based video renderer for Velocity CRM social posts. Replaces
the Shotstack render path; produces pixel-perfect MP4 versions of the
`AnimatedPostPreview` component from `crm/js/social-marketing.jsx`.

## Why this exists

The Shotstack rendering pipeline had two structural problems:
1. **Cost trajectory**: per-minute pricing that scaled linearly with
   agent count, making bundled-pricing impossible at scale.
2. **Preview-to-render mismatch**: Shotstack's HTML asset compositor
   wouldn't reliably reproduce the preview's CSS-animated overlays —
   positioning drifted, animation curves differed, text occasionally
   overlapped.

Remotion solves both: we render the same React/JSX that powers the
preview, so output matches by construction. Per-render pricing
(via Remotion's Automator tier) is flat $0.01/render with no surge
charges at high volume.

## Status

**Phase 1 (current)**: Scaffold + first composition. Renders locally
via `npm run render:demo`. No queue, no storage, no API integration yet.

**Phase 2 (next)**: Worker container + BullMQ queue + R2 storage.

**Phase 3**: API route swap, audio mux (voice + music via ffmpeg),
production cutover. Shotstack code stays available behind an env flag
until Remotion is verified in production.

## Quickstart

```bash
cd crm/render
npm install
npm run studio          # opens Remotion Studio for live preview at localhost:3000
npm run render:demo     # renders out/demo.mp4 with the sample props
```

## File layout

```
crm/render/
├── package.json
├── tsconfig.json
├── remotion.config.ts       # Studio/CLI defaults (codec, fps, concurrency)
├── src/
│   ├── index.ts             # registerRoot entry
│   ├── Root.tsx             # registers SocialPost composition
│   ├── SocialPostComposition.tsx   # the actual JSX → MP4
│   ├── render-job.ts        # programmatic render API (worker calls this)
│   ├── timing.ts            # SLOT_MS_BY_TONE, dimensions, entrance times
│   ├── types.ts             # SocialPostProps contract
│   └── demo-props.json      # sample input for `render:demo`
└── README.md
```

## Keeping in sync with the preview

`SocialPostComposition.tsx` and `crm/js/social-marketing.jsx`'s
`AnimatedPostPreview` MUST stay visually equivalent. The two render
the same agent-facing artifact — one to a browser DOM (preview), one
to an MP4 (this package). When you change one, change both:

- Layout (positions, fonts, colors)  → `SocialPostComposition.tsx`
- Animation timing                    → `timing.ts` AND the preview's
                                       TONE_PRESETS + CSS keyframes
- Per-element entrance/exit          → `OVERLAY_ENTRANCE_SEC` AND
                                       the preview's vp-* keyframes

If you find yourself making the same change twice often, it's a
signal to extract the layout/timing into a shared module — the data
ports from the existing constants in social-marketing.jsx fairly
cleanly if you want to do that consolidation later.

## License

Remotion is source-available. Free for companies ≤3 employees;
commercial license required for production use at 4+ employees.
Velocity is 100 employees → we need a paid license before going live.

Velocity's tier: **Remotion for Automators** at $0.01/render,
$100/mo minimum. Developers don't require seats (vs Creator tier).

Procurement contact + license key are stored in 1Password under
"Remotion License". Set the license key via the
`REMOTION_LICENSE_KEY` environment variable on the worker container
in production. Local dev does not require a license.
