# Listing Videos — Product Brief (Future Surface)

**Status:** Future product, not yet started. Build AFTER Social Marketing is shipped and the Listings/Portfolio integration is stable.
**Working name:** "Listing Videos" or "Property Tours" — deliberately host-agnostic so we can add Vimeo / Wistia / agent-hosted later without renaming.
**One-line pitch:** Auto-generate cinematic listing tour videos, publish to YouTube, and embed automatically on the listing's detail page on the agent's website. Closes a loop nobody else closes.

---

## Why this is a separate product, not part of Social Marketing

Agents don't categorize YouTube as social. They think of it as **content / SEO**, alongside their website and search presence — not alongside Instagram and TikTok. The mental models, formats, and lifecycles are different:

| Dimension | Social Marketing | Listing Videos |
|---|---|---|
| Mental category | Feed / engagement | Content / SEO |
| Format | 9:16 vertical (mobile-first) | 16:9 landscape (desktop, TV, embed) |
| Length | ~17 seconds (current Ken Burns) | 60–90 seconds (slower pacing, voiceover) |
| Lifecycle | Dies in 48 hours | Ranks for years |
| Distribution | Instagram, Facebook, TikTok | YouTube, agent's website (embed) |
| Cadence | Multiple per listing milestone | One canonical per listing |
| Production value | Quick, frequent | Higher polish, less frequent |

Forcing YouTube into the Social Marketing surface would compromise both: Social loses focus on quick-cadence feed posts, YouTube would feel awkward as "just another platform checkbox." Separate products, shared infrastructure underneath.

---

## The killer feature: auto-embed on the listing detail page

The standard pattern in the real estate industry:

1. Agent uses **Tool A** (BombBomb, Animoto, Loom) to make a property video
2. Agent uploads manually to YouTube
3. Agent uses **Tool B** (Real Geeks, kvCORE, custom website) for their listing pages
4. Agent manually copies the YouTube embed code into the listing page (if they remember)

Velocity closes this loop automatically:

1. Agent picks a listing in Velocity → "Create Listing Video"
2. Reuses photos + listing details from the existing listings table
3. Generates cinematic 16:9 video with optional AI voiceover
4. One-click publish → uploaded to YouTube (via API, posted under the agent's connected channel)
5. **Automatically** the video appears on the listing detail page on the agent's website — no copy/paste, no embed code, no agent action needed

That last step is the moat. Concrete value drivers:

- **Dual SEO**: video ranks on YouTube AND on the agent's website. Pages with video are increasingly favored by Google for local real estate queries.
- **Conversion lift**: listing pages with embedded video see roughly 1.5–2x time-on-page and meaningfully higher inquiry rates vs. photo-only.
- **Zero marginal effort for the agent**: same "create from listing" workflow they already know. The video shows up on the listing page automatically because the system already knows which listing the video belongs to.
- **Compounding brand**: every video carries the agent's intro/outro/voiceover/URL. The agent's YouTube channel grows alongside their listing inventory.

Nobody else is doing this loop. The closest analogs are point-tool products that solve half the problem.

---

## What to build (high-level scope)

### Leverages what we already have

- **Listings table** (shipped May 12) — videos read the same `listings` rows. No new data model for property facts.
- **Photo carousel** in `social-marketing.jsx` — reusable. The Ken Burns engine, pattern matrix, and photo cycling all transfer over with format + pacing tweaks.
- **Platform-account-connection pattern** — same shape as Instagram/Facebook/TikTok auth, just pointed at YouTube Data API v3.
- **Listing detail page rendering** in `website/affinity_listing.html` — gains a video embed slot.

### New backend additions

- **`listing_videos` table** (likely in the CRM or Portfolio DB, TBD):
  - `id`, `listing_id` (FK to listings), `agent_id` (FK to agents)
  - `script` (voiceover text, generated or user-edited)
  - `youtube_video_id` (after upload — drives the embed URL)
  - `aspect_ratio` ('16:9' default; '9:16' option for YouTube Shorts later)
  - `tone` ('cinematic' / 'energetic' / 'luxury' — same vocabulary as Social Marketing)
  - `duration_sec`, `published_at`, `view_count` (synced from YouTube), `status` ('draft' | 'rendering' | 'uploaded' | 'failed')
  - Standard audit columns

- **YouTube Data API v3 integration**:
  - OAuth flow for agent to connect their YouTube channel
  - Upload endpoint (resumable upload for >100MB files)
  - Webhook / poll to track upload status + view counts
  - Quota management (YouTube has daily upload quotas; design for one or two videos per agent per day, queueing beyond)

- **Voiceover generation** (optional but high-value):
  - Script template per listing (auto-generated from listing facts: "Welcome to [addr]. This [type] features [beds] bedrooms, [baths] baths, [sqft] square feet of...")
  - Agent edits the script before render
  - TTS via ElevenLabs (more natural voices, ~$0.30 per 1k chars) or Azure Speech (cheaper, less natural)
  - Optional: voice cloning so the agent's own voice narrates (ElevenLabs supports this)

- **Video rendering**:
  - Option A: server-side rendering with FFmpeg + photo carousel + voiceover track. Scales but needs render infrastructure.
  - Option B: client-side via MediaRecorder / Web Codecs. Free but slower and battery-intensive.
  - Option C: third-party service like Shotstack or Bannerbear. Fastest to ship, ongoing per-render cost.
  - Likely Option C for MVP, Option A when volume justifies it.

### New frontend surfaces

- **Listing Videos page** (sibling to Social Marketing under Marketing):
  - Picks a listing → previews video → edits voiceover script → publishes
  - Shows draft / rendering / uploaded states
  - Re-render with different tone or photos
  - Per-video analytics (views from YouTube, embed views from agent site)

- **Website listing detail page** (`website/affinity_listing.html`):
  - When a `listing_videos` row exists for the listing with `status='uploaded'`, render the YouTube embed in a prominent slot (above the fold or right under the photo gallery)
  - Track embed views and lead conversion attribution

### Auth surface

- Agent connects YouTube via OAuth (one-time per agent)
- Token stored in `agents` table or a dedicated `agent_integrations` table

---

## Effort estimate (rough)

| Phase | Scope | Effort |
|---|---|---|
| 1 | Schema + listing_videos table + basic page UI | 2–3 days |
| 2 | YouTube OAuth + upload integration | 3–4 days |
| 3 | Video rendering pipeline (start with Shotstack/Bannerbear) | 3–5 days |
| 4 | Voiceover (script template + TTS integration) | 2–3 days |
| 5 | Auto-embed on agent's listing detail page | 1–2 days |
| 6 | Analytics + sync (view counts, status updates) | 2 days |

**Total: ~3 weeks of focused work.** Could ship a minimal "Listing Videos that auto-embed" v1 in ~2 weeks by skipping voiceover (silent video with on-screen text overlay) and using a third-party render service.

---

## Open questions to resolve when planning

- **Render approach**: build server-side now or use Shotstack/Bannerbear API for MVP?
- **Voice provider**: ElevenLabs (premium, voice cloning) vs. Azure (cheaper, decent) vs. agent records their own audio
- **Where do videos live database-wise**: CRM DB (`velocity`) since this is agent-facing tooling, or new `velocity_videos` DB for parity with the listings split?
- **Pricing model**: included in CRM seat price, or add-on tier? YouTube upload + voiceover both have hard costs.
- **Shorts companion**: when an agent publishes a Listing Video, also auto-generate a 9:16 cutdown for YouTube Shorts? Low marginal effort, doubles distribution.

---

## Why now to write this down

The temptation when an idea is fresh is "we'll remember it." We won't. This brief locks in:
- The strategic positioning (separate from Social Marketing, deliberately)
- The differentiating feature (auto-embed loop)
- The dependency on what's already shipped (listings table, photo carousel)
- The natural place in the roadmap (after Social Marketing's done + listings is stable)

When we come back to this — likely 4–8 weeks from now — we won't waste a session re-discovering the rationale.
