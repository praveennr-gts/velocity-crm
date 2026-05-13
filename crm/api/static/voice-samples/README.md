# Voice Sample Library

Pre-rendered narration samples — one MP3 per Azure neural voice we
expose in the composer. Powers the "audition voice on dropdown change"
UX (see Stage 3 work) without burning Azure quota every time an agent
clicks through the voice list.

## Files

| Voice | File | Source voice |
|---|---|---|
| jenny  | `jenny.mp3`  | `en-US-JennyNeural`  — warm female |
| aria   | `aria.mp3`   | `en-US-AriaNeural`   — professional female |
| amber  | `amber.mp3`  | `en-US-AmberNeural`  — energetic female |
| davis  | `davis.mp3`  | `en-US-DavisNeural`  — casual male |
| guy    | `guy.mp3`    | `en-US-GuyNeural`    — newscaster male |
| tony   | `tony.mp3`   | `en-US-TonyNeural`   — friendly male |

Each clip is ~40KB / ~6 seconds. All files use the same canonical
narration so the agent can compare voices apples-to-apples:

> "Welcome to this beautiful four bedroom home in the heart of the
> city. Schedule your private tour today."

## Why these are committed (vs music MP3s which aren't)

These samples are **deterministic** — synthesized from a fixed script
with a fixed voice id. Anyone who runs the regeneration recipe below
gets byte-identical (or close-enough) audio out. Committing them
means:

- Frontend works in fresh clones without anyone having to regenerate
- No Azure quota burned on first-boot of a new dev environment
- Voice gallery UX behaves the same in every environment

Total size: ~245 KB across all 6 files. Negligible for a Git repo.

Background music MP3s are NOT committed because they're licensed
content (curator picks from Mixkit/Epidemic/etc.) — see
`../music/README.md` for that workflow.

## Regenerating the samples

Re-run when:
- We change the canonical sample script
- We add or rename a voice in the dropdown
- Azure releases a new generation of a neural voice and we want fresh audio

### Prereqs

- Local API container running with `AZURE_SPEECH_KEY` + `AZURE_SPEECH_REGION` set
- Dev auth headers (or production JWT) handy

### Recipe (bash, run from this folder)

```bash
for voice in jenny aria amber davis guy tony; do
  echo "Synthesizing $voice..."
  curl -s -X POST http://localhost:3000/social-marketing/synthesize-voice \
    -H "Content-Type: application/json" \
    -H "X-Dev-Org-Id: 00000000-0000-0000-0000-000000000001" \
    -H "X-Dev-Agent-Id: 00000000-0000-0000-0000-000000000002" \
    -d "{\"text\":\"Welcome to this beautiful four bedroom home in the heart of the city. Schedule your private tour today.\",\"voice\":\"$voice\",\"rate\":\"medium\"}" \
    | grep -o '"audioUrl":"data:audio/mp3;base64,[^"]*"' \
    | sed 's/.*base64,//' \
    | sed 's/"$//' \
    | base64 -d > "$voice.mp3"
done
```

Total Azure cost: ~480 characters of neural synthesis. F0 free tier
covers 500K chars/month, so this is well inside the free quota.

## Adding a new voice

1. Add the voice to `VOICE_PRESETS` in `crm/js/social-marketing.jsx`
   and `VOICE_PRESETS` in `crm/api/src/lib/azure-speech.ts`.
2. Re-run the recipe above (add the new voice key to the for-loop).
3. Commit the new MP3.
4. The frontend voice gallery picks it up automatically — no other
   wiring required.

## Adding a new sample text

If we want multiple samples per voice (e.g., a "luxury" sample and a
"casual" sample), this folder convention extends as:

```
aria.mp3            ← default
aria.luxury.mp3
aria.casual.mp3
```

Frontend would need a small change to switch sample variants — defer
until there's a UX reason to need it.
