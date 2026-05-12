# Background Music Library

This folder holds the MP3 files used as background music for social
post videos (Stage 4 of the Social Marketing rollout).

## How it works

- The **manifest** (which files exist, what mood they map to) lives at
  `crm/api/src/lib/music-library.ts`.
- The **actual MP3 files** live here.
- When an agent renders a post with `music = "cinematic"` (for example),
  the server picks a random `cinematic-*.mp3` from this folder and adds
  it to the Shotstack edit as an audio layer at -18 dB (or -24 dB if
  there's also voiceover).
- Files declared in the manifest that aren't on disk yet are silently
  skipped — the system stays functional with a partial library.

## What to download (15 minutes, no signup)

The manifest expects 15 tracks across 5 mood styles. All listed
tracks are **free, commercial-use OK, post-safe on IG/TikTok/LinkedIn,
no attribution required** — that's the only kind we accept here.

### Source

**Mixkit Free Music**: <https://mixkit.co/free-stock-music/>
License: free for commercial + social use, no attribution required.
No signup needed — just click "Download Free Music" on any track.

### File naming convention

Save downloads with these exact names so the manifest finds them:

```
cinematic-1.mp3    cinematic-2.mp3    cinematic-3.mp3
luxury-1.mp3       luxury-2.mp3       luxury-3.mp3
inspirational-1.mp3  inspirational-2.mp3  inspirational-3.mp3
upbeat-1.mp3       upbeat-2.mp3       upbeat-3.mp3
ambient-1.mp3      ambient-2.mp3      ambient-3.mp3
```

### Suggested tracks per style

These names match the title hints in `music-library.ts`. Anything in
the same mood works — feel free to substitute.

| Filename | Mixkit search → pick something matching |
|---|---|
| cinematic-1.mp3 | "Cinematic Time Lapse" or any orchestral build |
| cinematic-2.mp3 | "Hopeful Cinematic" — emotive mid-tempo |
| cinematic-3.mp3 | "Cinematic Drone" — atmospheric |
| luxury-1.mp3 | "Relaxing Piano" — slow solo piano |
| luxury-2.mp3 | "Serene View" — gentle pad + piano |
| luxury-3.mp3 | "Soft Ambient Piano" — sparse, expensive-feeling |
| inspirational-1.mp3 | "Hopeful Awakening" — major-key build |
| inspirational-2.mp3 | "Uplifting Pop" — bright, melodic |
| inspirational-3.mp3 | "Sunny Day" — warm, optimistic |
| upbeat-1.mp3 | "Happy Travel" — percussive, energetic |
| upbeat-2.mp3 | "Tech Vibes" — modern, driving |
| upbeat-3.mp3 | "Summer Walk" — bouncy, light |
| ambient-1.mp3 | "Ambient Underwater" — textural, no melody |
| ambient-2.mp3 | "Slow Tide" — calm, slow waves |
| ambient-3.mp3 | "Deep Space" — atmospheric, sparse |

## Download tips

1. Open <https://mixkit.co/free-stock-music/> in a browser.
2. Filter by **mood** (left sidebar) to find the categories.
3. Click any track to preview. When you find one you like, click
   **"Download free music"** and save with the matching filename.
4. Drop the MP3 into this folder.
5. (Optional) Rebuild the API container so the new file is included:
   `docker build -t velocity-crm-api:dev crm/api && docker restart velocity-api`
6. Or, in dev with the volume-mounted setup, files appear immediately.

## What if I want to swap to Epidemic Sound later?

Drop new MP3s with the same filenames in this folder. Zero code
changes — the manifest references files by name, not by license.

## What if I want to add more tracks per mood?

1. Add new entries to `MUSIC_TRACKS` in
   `crm/api/src/lib/music-library.ts` (id, file, title, style, duration).
2. Drop the MP3 here with the new filename.
3. Rebuild the API container.

The render selector picks a random track per render, so more tracks =
more variety in posts.

## What gets committed to git?

Per `.gitignore`, only this README. MP3s are excluded so the repo
doesn't bloat. Each environment (dev / staging / prod) maintains
its own music library on disk or via a CI step that pulls from S3.
