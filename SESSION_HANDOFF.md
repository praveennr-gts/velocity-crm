# Session Handoff — Velocity CRM Project

Current snapshot of project state for AI agent continuity. **If you're picking up a session after a context loss, read this end-to-end first.** Then check `git log --oneline` and `CLAUDE.md`.

Last updated: **June 12, 2026** — Next.js dev env on 5174 + PRs #33–#36 (email/calendar sync, OAuth split, removed-at-provider, design parity). See June 12 section below.

---

## June 12, 2026 — Next.js dev env live; email/calendar sync, removed-at-provider, OAuth split, design parity sweep (PRs #33–#36)

### Local dev environment (THE setup — read before debugging "errors" on 5174)
- 5174 now runs **velocity-nextjs** (the real deploy app), NOT the Vite prototype (`velocity-app` container stopped; 8000 nginx reference untouched).
- Node 24 installed on the host; deps via `corepack yarn install` in velocity-nextjs/; run `corepack yarn dev --port 5174` (5174 reuses the Google OAuth origin whitelist).
- `.env.local` (gitignored) points at **tunneled localhost backends**; `dev-tunnel.sh` (gitignored) holds the SSH tunnel. One command, leave the terminal open:
  `ssh -N -L 5100:localhost:5100 -L 13000:localhost:3000 -L 13001:localhost:3001 jeyam@172.18.56.46`
  - 5100 = dev-server .NET auth (login DIES without it), 13000/13001 = dev-server CRM/portfolio APIs (same DB as Alex — 16 contacts). Local Docker keeps 3000/3001 for the 8000 reference.
- **The recurring red "1 error" dev toast + empty Synced rail + login failures are almost always the VPN (FortiClient over Wi-Fi) or the closed ssh window** — check `Test-NetConnection 172.18.56.46 -Port 22` and ports 5100/13000 first. Offered (pending): SSH key + auto-reconnect loop to end this class of problem.
- UNRESOLVED at session end: Mike saw the dev error badge once more with the tunnel UP — likely stale badge or expired Google token (1h); awaiting his overlay screenshot to rule out a regression from the parity ports.

### Open PRs awaiting Jeya (review in order; all have docs/PR/<N>.md)
1. **#33 email/calendar sync port** (mike/email-calendar-sync) — real composer send, live inbox pull + mark-read, contact email timeline, TWO-WAY calendar sync (pull -30/+90d with externalId/etag dedup; push planned Call/Tour/Meeting/Task with loop-safety markers). Follow-up task: gate email UI on config capabilities after merge.
2. **#34 Google OAuth client split** (mike/google-prod-oauth-split) — hostname-based prod client (suite.gabriels.ai, sensitive-only scopes = FREE verification) vs dev client; `GOOGLE_PROD_CLIENT_ID` placeholder in config.js; docs/GOOGLE_PRODUCTION_CHECKLIST.md is the runbook.
3. **#35 removed-at-provider flag** (mike/removed-at-provider-flag) — gmailFetchContacts now does REAL People-API syncToken incremental sync surfacing deletions; **migration 0018** (provider_removed_at on contacts+people — Jeya must run on dev DB); red badge on contact header, click-to-clear.
4. **#36 design parity sweep** (mike/design-parity-sweep — CURRENT CHECKOUT) — see below.

### Design parity sweep (PR #36) — method + status
- Root cause: velocity-nextjs was ported from a pre-June-10 SNAPSHOT of crm/app; later Vite design work never re-ported. Method: **full-file diff vs crm/app (design source of truth)**, port everything except framework lines ("use client", @/lib/crm imports, next/navigation).
- DONE at Vite parity: globals.css (card actions, sync-board 240px col floor, footer min-height 33px, pipeline 320px, top-nav z-index), GridView, Ic, TagIconBtn (+ Manage Tags TwoColModal), SyncBoard (fixes Mike's rail first-card + empty-state position: stale 10px spacer), ClientBoard, cells, filters, PhI, QuickActions, Toast, Tip, SDot, AV, SortMenu, ContactsBulkBar, StatCard, ALL 10 modals (ActivityModal gains the 'note' action), contact/TagsTab. tsc: 1038 vs 1044 baseline (−6, zero new).
- REMAINING (next session, task #28): **DealsTab port** (crm/app/src/components/contact/DealsTab.tsx 466 lines + replace ContactDetail's stub table), **Notes tab redesign** (inside ContactDetail: table + ActivityModal action="note" + subject), EventsTab 15-line drift check (has Next-specific backend wiring — line-level, not wholesale; ALSO will conflict with PR #33's EventsTab changes), TopNav My Listings icon (TabHome isz 16; TopNav has router/avatar specifics — targeted only), Tasks tab last-row border.
- KANBAN_COLUMN_LIMIT / SYNC_RAIL_PAGE_SIZE added to nextjs constants at test value 10; production wants 15/50 (deferred decision).

### Identity/ownership decisions (parked as launch-week tasks)
- Google production verification waits for **suite.gabriels.ai** (live next week, Jeya). Then: Cloud Identity Free org on the company domain → NEW production project under the org (existing personal "GTS CRM" project stays dev) → sensitive-only consent screen → free verification (2–6 wks). Walkthrough in this session + GOOGLE_PRODUCTION_CHECKLIST.md.
- Company email: WorkMail is terminating; Mike leaning M365 (~$4 Exchange Online P1; Business Basic $6 / Standard $12.50 for apps). M365 tenant also becomes the Azure home for the Outlook OAuth app (free publisher verification).
- Meta app + App-Review approvals currently on Mike's personal Facebook — approvals attach to the App ID and transfer; move into a company Business Portfolio + business verification when social work resumes.

### Permissions QoL
- `.claude/settings.json` (gitignored) now has prefix-pattern allowlist (read-only bash/PS/MCP) — fixes "always allow" never sticking (settings.local.json had 59KB of exact-command entries).

## May 23, 2026 — Instagram publishing fix + UI polish for retry/partial states

### The big diagnostic — IG was never actually throttled

After PC reboot the team came back to retry IG publishing assuming the throttle from the May 21 debug burst had cleared. Token refreshed, account is Tester (added via Meta dashboard), but `meta_100 / error_subcode 33 "Authorization Error"` kept firing on every IG publish attempt.

After a full afternoon of diagnostics (raw API tests, account state checks, IG account-type queries, tester role registration, Page↔IG linkage verification), confirmed:

- Token is valid ✓
- All scopes correctly targeted at the IG user id ✓
- Page↔IG linkage intact ✓
- IG account exists with prior media ✓
- `POST /<ig_user_id>/media` works — container is created ✓
- `POST /<ig_user_id>/media_publish` works — **post lands on Instagram** ✓
- **`GET /<creation_id>?fields=status_code` returns 100/33 indefinitely** ✗

The `waitForIgContainerReady` polling loop was the failure point — it hits the broken status endpoint, gets 100/33, throws `mapMetaError(...) → PublishFatalError`, and the worker abandons the publish BEFORE ever calling `/media_publish`. The container was processing fine in Meta's internal state the whole time.

**Hidden underneath the broken status endpoint:** the actual processing error was `meta_9004` — Meta couldn't fetch the localhost cover_url (`http://localhost:8000/zPhotos/1.webp`). Even with the status endpoint working, this would still fail processing.

### Fixes shipped in `crm/api/src/lib/publishers/MetaPublisher.ts`

1. **`waitForIgContainerReady`** — when the status endpoint returns code=100 subcode=33, treat it as IN_PROGRESS and keep waiting up to `IG_PROCESSING_TIMEOUT_MS`. After the timeout, exit gracefully (not throw) so the next step can take a shot. Added a 20s minimum wait before the loop can return successfully.
2. **`publishIgMediaContainer`** — retry the publish call up to 6 times on Meta error `9007 / subcode 2207027` ("Media is not ready, please wait"). 15s between attempts = ~90s of additional tolerance for the container to finish processing in the background after the poll loop exits.
3. **`createIgMediaContainer`** — only forward `cover_url` when it's an HTTPS URL. Localhost/HTTP cover URLs fail Meta's server-side fetch and cascade into 9004 during processing.

### Verification

Two real IG Reels published live during diagnostics today:
- `https://www.instagram.com/reel/DYsLSqSEkgS/` (manual diagnostic via direct API)
- `https://www.instagram.com/p/18126977506538175` (via actual MetaPublisher code after fixes)

### UI improvements shipped in `crm/js/social-marketing.jsx`

End-of-day yesterday the per-platform Retry button was hidden on draft posts (`!editable` gate). With repeated failed-publish debugging needed, fixed several UX gaps:

- **Retry button + state chip on platform tiles** now visible regardless of post lifecycle (was only rendering when `post.status==='published'`). Critical for retrying from draft state without curl.
- **Auto-retry stays "Posting" purple** — BullMQ runs up to 5 retries with exponential backoff for retryable errors. Card pill stays purple with the natural Posting animation while retries are in flight. Only flips to red `Post Failed` after BullMQ truly gives up. Avoids the false "warning" feeling of an amber retrying state.
- **Per-platform summary line** under the card status pill — compact `IG ✓ · FB ⟳ · TT ✗` row, visible when state is `publishing`, `partial`, or `publish_failed`. Uses ✓ / ⟳ / ✗ glyphs with color tint per state.
- **Partial-success card status** — when some platforms posted and some failed, card shows amber `Posted to N of M` instead of green Posted or red Post Failed. Dynamic label is computed from `cardPublishes` array.
- **List endpoint returns `publishes` inline** — `GET /social-posts` now includes the per-platform publish rows so the landing page cards can render the summary without an N+1 fetch. One grouped query in `crm/api/src/routes/social-posts.ts`.
- **Tile becomes non-toggleable once attempted** — prevents the agent from accidentally removing a platform mid-publish or after a posted attempt; the retry button is the only way to re-fire that platform.

### FB Reel — same fix pattern, same outcome

FB Reel diagnostic mid-afternoon revealed identical broken-poll behavior. The upload succeeds, copyright_check completes, but `video_status` never advances past `upload_complete` — Meta just sits at that state forever. Calling `upload_phase=finish` anyway returns 200 + a post_id and the Reel goes live.

Applied parallel fixes in `MetaPublisher.ts`:
- **`waitForFbReelReady`** — exit early when both `video_status === 'upload_complete'` AND `copyright_check_status === 'complete'` after the 15s minimum wait. If the timeout hits with those two flags set, return successfully instead of throwing.
- **`finishFbReelPublish`** — retry up to 5 times × 15s on any error message containing "still processing", "not ready", "processing", or "pending". Captures Meta's transient finish-side delays without burning the BullMQ retry budget.

Live FB Reel published via the actual publisher: `https://www.facebook.com/reel/1384434500183568/`.

### Remaining work

- **App Review screencast not yet recorded** — script drafted and ready; both IG and FB will actually complete on camera now (no need to narrate around failures).
- **Meta App Review still pending submission**.
- **TikTok app audit still pending submission**.
- **Bump cache buster**: `velocity_crm.html` v=414.

### Key files this session

- `crm/api/src/lib/publishers/MetaPublisher.ts` — `waitForIgContainerReady`, `publishIgMediaContainer`, `createIgMediaContainer` resilience
- `crm/api/src/routes/social-posts.ts` — list endpoint returns `publishes` inline (with `inArray` import)
- `crm/js/social-marketing.jsx` — retry/partial/auto-retry UI, per-platform card summary
- `crm/velocity_crm.html` — cache buster v=414

---

## May 21–22, 2026 — TikTok integration + Meta App Review prep + S3 video hosting

### Where things stand (the elevator pitch)

- **TikTok Direct Post pipeline is functional end-to-end.** A render was successfully posted to a sandbox TikTok account at `2026-05-21 23:40:18 UTC` (post id `v_pub_url~v2-1.7642493790863312910`). Sandbox accounts must be set to **Private account = ON** in the TikTok app/web until TikTok approves the app for audit. The connected account is `michael / user9879292366135`.
- **Meta IG/FB publishing is still gated on App Review.** Business Verification (the long-pole item) **cleared May 21**. Next: Access Verification (Tech Provider) and App Review submission. There's still an active throttle on the `velocity.test.agent` IG account from May 21 debug attempts — expected to clear within 24-48 hours of the last failed attempt.
- **Render pipeline is optimized.** NVENC (hardware H.264 on the Quadro P400) is wired and confirmed firing via `/tmp/ffmpeg-shim.log` inside `crm-render-worker-1`. All Meta-compliance fixes (Main profile, no B-frames, faststart, 48k stereo, BT.709) live behind `RENDER_LEGACY_MODE=off`. Set `RENDER_LEGACY_MODE=on` in `.env` to roll back to the May-15 IG-accepted config for diagnostic A/B.
- **Storage is S3.** `STORAGE_BACKEND=s3`, bucket `velocity-crm-renders-dev` in `us-east-1`. Public-read on `/renders/*` prefix. Bala provisioned the IAM credentials. The S3 URL prefix `https://velocity-crm-renders-dev.s3.us-east-1.amazonaws.com/renders/` is **verified in the TikTok dev portal** via signature file at `/renders/tiktokTrK0Iui9Yhe5QhFs66a0R7RULNtm9oNs.txt`.
- **ngrok** is upgraded to Hobby ($10/mo, 5 GB bandwidth). Tunnel `https://endurance-flatly-haste.ngrok-free.dev` points at `api:3000` (not frontend — flipped to support OAuth callbacks). Production will eliminate ngrok entirely once the API is on a real domain.

### TikTok — what's done and what's left

| Done | Pending |
|------|---------|
| App created in TikTok dev portal in Sandbox mode (org "Gabriels Technology Solutions, Inc.") | Submit for audit (lifts private-account requirement, allows public posting) |
| Client Key + Client Secret in `.env` (`TIKTOK_CLIENT_KEY=sbaw05mk3tfxjm3wni`, secret also set) | Frontend "Connect TikTok" CTA in connected-accounts strip — not yet built |
| Login Kit + Content Posting API products added | Add S3 prefix to TikTok portal for production bucket when we cut over |
| Direct Post toggle ON; PKCE/S256 OAuth flow working | |
| URL prefix `https://velocity-crm-renders-dev.s3.us-east-1.amazonaws.com/renders/` verified | |
| Target user added: `user9879292366135` (Michael's TikTok) | |
| Privacy/Terms additions drafted for gabrielstechnology.com (handed off to website team for both Meta AND TikTok sections) | |
| `crm/api/src/lib/publishers/TikTokPublisher.ts` — full Init → Pull → Status-poll → external_post_id flow | |

### Meta — what's done and what's left

| Done | Pending |
|------|---------|
| Business Verification approved May 21 | Submit App Review (`instagram_content_publish`, `pages_manage_posts`, `instagram_basic`, `pages_show_list`, `pages_read_engagement`, `read_insights`, `business_management`, `instagram_manage_insights`) |
| Logo uploaded (Alex's 1024×1024 from PR #2) | Record screencast for App Review Allowed Usage (one ~2-3min covers all 8) |
| App config fields filled (privacy URL, terms URL, data deletion, category) | After Business Verification clears propagation, check if Access Verification (Tech Provider) section has unlocked new actions |
| Data handling info added (AWS as processor, no government requests) | First successful Velocity Test Agent IG+FB post once throttle clears (this gives us a clean run for the screencast) |
| `pages_manage_posts` set to ready for testing | |
| Page Access Token import flow established (PATs from Graph API Explorer expire ~1-2hr; refresh via `META_TEMP_PAT` env var + admin import endpoint) | |
| `read_insights` test call fired | |

### Known UI bugs (small, deferrable)

1. **OAuth popup doesn't auto-close** after TikTok callback. Account is saved correctly; user has to X out manually. Root cause: Chrome's COOP headers from TikTok's auth flow nullify `window.opener` enough to break `window.close()`. The fallback "Close this window" button at 800ms isn't appearing either — needs investigation. See `crm/api/src/routes/oauth.ts` around line 641 (TikTok success HTML) and `crm/js/social-marketing.jsx:6660` (frontend listener).
2. **Per-platform Retry button hidden on draft posts.** When a publish fails, the modal shows a chip-with-retry per-platform — but the gate `!editable` (line 7902) means it only renders when `isPublished=true`. Draft posts with one failed platform have no UI escape. Workaround for now: hit `POST /social-posts/:id/publish/:publishRowId/retry` directly via curl. Fix: change gate to render when `s.state==='failed'` regardless of editable.

### Critical fixes shipped May 21–22 (in commit 5e4802f)

- `isPlatformLive('tiktok')` was missing — `NODE_ENV=production` in the API container fell through to the catch-all "other platforms" branch that returns false. Added explicit TikTok credential check.
- BullMQ `jobId` was `payload.publishRowId`. Retry endpoint reuses the same row → same jobId → BullMQ silently refuses to enqueue against completed jobs. Switched to `payload.idempotencyKey.replace(/:/g,'_')` (BullMQ rejects `:` in custom IDs).
- `S3Storage` was using `??` instead of `||` for public-base URL fallback; docker-compose passes unset env as empty strings, which `??` doesn't catch, so URL came back as just `/renders/file.mp4`.

### Critical files this session

- `crm/api/src/lib/publishers/TikTokPublisher.ts` (new) — Direct Post via Content Posting API
- `crm/api/src/lib/publishers/registry.ts` — `isPlatformLive` TikTok branch
- `crm/api/src/lib/social-publish-queue.ts` — jobId fix
- `crm/api/src/routes/oauth.ts` — TikTok PKCE/S256 + callback HTML
- `crm/api/src/lib/oauth-state.ts` — `codeVerifier` field in state payload
- `crm/docker-compose.yml` — TIKTOK_*, AWS_*, RENDER_LEGACY_MODE env passthrough; tunnel → api:3000
- `crm/render/src/storage.ts` — S3Storage class
- `crm/render/src/render-job.ts`, `audio-mux.ts` — LEGACY_MODE flag wrapping NVENC + Meta-compliance ffmpeg overrides
- `crm/render/ffmpeg-shim.sh` — POSIX shell shim that exec's system ffmpeg (avoids Node stdio EPIPE)
- `crm/render/Dockerfile` — apt ffmpeg + /opt/remotion-bin shim
- `velocity-icon-1024.png` — Alex's app icon

### How to verify on a fresh machine

```powershell
# 1. After cloning, copy .env from the old machine (gitignored — must be brought over manually)
# 2. Bring up the stack
cd "C:\Users\micha\OneDrive\Desktop\Velocity CRM\crm"
docker compose up -d --build
# 3. Wait for API to be listening
docker logs velocity-api --tail 5
# 4. Smoke-check the API + tunnel
curl http://localhost:3000/health
curl https://endurance-flatly-haste.ngrok-free.dev/health
# 5. Frontend
# Open http://localhost:8000 → Social Marketing → pick a listing → render → post
```

### Open punch list for the next session

1. Confirm IG+FB throttle has lifted — try a single Velocity Test Agent post early
2. Check Meta dashboard for new Access Verification (Tech Provider) actions now that Business Verification cleared
3. Record App Review screencast (one ~2-3 min covering all 8 permissions in context)
4. Submit Meta App Review
5. Submit TikTok app for audit
6. Fix the two UI bugs (popup-not-closing, retry-button-hidden-on-draft)
7. Build the frontend "Connect TikTok" CTA card in the connected-accounts strip
8. Rebase + merge Tom/Alex's PR #2 (logo + minor adjustments — has merge conflicts with main)

### Bootstrap message for a fresh Claude session

If you start a new chat with Claude (e.g., on a new PC), paste this:

> I'm continuing the Velocity CRM project. Please read `SESSION_HANDOFF.md` at the project root (especially the May 22 section at the top) and `CLAUDE.md` first. Most recent state: TikTok end-to-end publishing works in sandbox (proved 2026-05-21 23:40 UTC), Meta Business Verification cleared, render pipeline is on NVENC + S3. Two known UI bugs and a punch list at the bottom of the handoff doc. I just moved PCs — confirm Docker is running, `.env` exists at `crm/.env`, and `docker compose up -d` brings the stack up cleanly, then we'll pick up wherever I tell you next.

---

## Older sessions (historical context)

The sections below capture earlier phases of the project. Newest still-relevant items are pulled forward into the May 22 section above.

---

## Active branch — `add-social-publishing` (current, May 17–19)

Latest commits: `7bbd598` (composer polish), `86ded6b` (Social Studio polish — schedule UX, hashtag fix, LinkedIn removal). 6 commits ahead of `origin/add-social-publishing` — **not yet pushed**.

### What shipped (May 17–19)

End-to-end social publishing flow is now functional. Key surfaces:

- **Schedule UX**: explicit Manual/Schedule toggle on the composer's Publish row. Toggle off = save as draft, agent publishes manually from the rendered post card. Toggle on = reveals Date + Time pickers with 30-min lead-time + past-time hiding; saves with `scheduled_at` set so the BullMQ `scheduled-publish-sweeper` auto-fires it at the chosen time.
- **AI Generate caption hashtag preservation** — system prompt now hard-requires 4–6 hashtags, user prompt uses "Target length" instead of "Maximum" so Claude doesn't drop them. `trimToBudget` in `crm/api/src/lib/anthropic.ts` is hashtag-aware (detects a trailing `#tag #tag` line and trims body only, never slicing hashtags). Caption budget = 350 chars, Claude max = 400 (budget + 50 headroom).
- **Status field color picker**: 5 swatches in submenu (Gold / Green / Blue / Red / Transparent) as circles; field swatch is a rounded square. Custom row = transparent. Pill renders with `rgba(15,23,32,.15)` frosted backdrop when transparent.
- **LinkedIn fully removed** from the publishing pipeline (frontend SOCIAL_PLATFORMS, PLATFORM_KEYS, CAPTION_HARD_CAPS, PlatformGlyph; backend SupportedPlatform union, registry, sweeper set, route enums). Contact-side LinkedIn URL fields + Gmail sync intentionally kept — those are CRM-contact things, unrelated to listing publishing.
- **Modal composer polish**: outside-click no longer closes (X only), sqft uses comma separator, status pill `top: 26` to clear mobile IG account info overlay, mute button bumped to 32×32, platform icons rebalanced (`(connected && on) ? .98 : .45` opacity).
- **Landing page polish**: hero subtitle reworked, "60 seconds" not "30", Recent Posts in title case, connected-accounts chip strip centered under the 3 hero images via a 272px width container.

### Publishing pipeline — fully wired end-to-end

Infrastructure existed from earlier Phase A; we added the consumer UX. Components:

- `POST /social-posts/:id/publish` — manual publish; fans out one BullMQ job per selected platform
- `GET /social-posts/:id/publish-status` — polled by the detail panel to update per-platform chips
- `POST /social-posts/:id/publish/:publishRowId/retry` — per-platform retry on failed rows
- `scheduled-publish-sweeper.ts` — boots from `server.ts`, polls every 30s for scheduled posts whose render is complete and time has arrived, then fans out same as manual
- `MetaPublisher.ts` — only live publisher (Instagram + Facebook). TikTok / YouTube fall through to mock or throw in prod.

### Phase 1 platform list (final per marketing)

- **Instagram + Facebook**: live via Meta publisher. Need Meta App Review (`instagram_content_publish`, `pages_manage_posts`) for production users.
- **TikTok**: kept in UI + queue, publisher not yet built. Needs TikTok Content Posting API app review.
- **LinkedIn**: REMOVED entirely. Agents don't post listings there.
- **YouTube**: deferred to a separate "Property Video for Website + YouTube" project (16:9 format, different surface).

### What's open / next-up

- **TikTok publisher implementation** + TikTok app approval — biggest near-term unlock
- **Meta App Review** — submit + screencast + business verification for IG + FB production
- **MLS listings sync** — **Jeya's first deliverable**. Replace seed data in `velocity_listings.listings` with live MLS pull. Schema diff + sync mechanism + conflict resolution.
- **Render-side consistency sweep** — `crm/render/src/SocialPostComposition.tsx` uses absolute positioning; the preview spacing tweaks from this session (stats↔price gap, status pill top, sqft commas — sqft already had it) should be reflected in the MP4 render for visual parity. Stats `marginTop`, status pill top, price-stats gap all worth one focused pass.
- **Manual Publish CTA on rendered card** — `PostDetailPanel` has the Publish button + per-platform chips + polling already. Verify it works for drafts on a real run.
- **`publishedAt` column** — `social_posts.firstPublishedAt` exists; surface it in the UI so the post card shows "Published Apr 17 9:00 AM" vs "Draft."

### Key files touched this session

- `crm/js/social-marketing.jsx` — 1k+ lines of changes (composer modal, schedule UX, status field, landing page)
- `crm/api/src/lib/anthropic.ts` — caption prompt + `trimToBudget` hashtag preservation
- `crm/api/src/lib/publishers/registry.ts` + `crm/api/src/workers/scheduled-publish-sweeper.ts` — LinkedIn removal from type union + sweeper supported set
- `crm/api/src/routes/social-posts.ts`, `social-accounts.ts` — z.enum platform lists
- `crm/js/data.js` — seed post `platforms[]` arrays (LinkedIn removed)
- `crm/velocity_crm.html` — cache buster bumped to `v=321`

### Verification

```
docker exec velocity-api node -e "console.log('ANTHROPIC:', (process.env.ANTHROPIC_API_KEY||'').length, 'AZURE:', (process.env.AZURE_SPEECH_KEY||'').length)"
# Expect: ANTHROPIC: 108  AZURE: 84
```

Open `velocity_crm.html`, navigate to Social Marketing, pick Burnt Point listing, open composer, click AI Generate caption — expect hashtags in output. Toggle Schedule → pick today + future time → save → sweeper should fire publish at scheduled time (verify with `docker logs velocity-api`).

### Onboarding new collaborators

- **Jeya (DB)**: see `VELOCITY_CRM_JEYA_ACCESS_HANDOFF.pdf` at project root. Scope: `crm/api/src/db/`, `crm/db/migrations/`, `crm/listings/db/`, listings API routes.
- **Alex (frontend)**: continues on `crm/js/*` and `crm/*.html`. Avoid touching DB schema or migrations.
- **Shared seam**: `crm/api/src/routes/*.ts` — API contract changes get documented in PR descriptions.

---

## Active branch (PREVIOUS) — `affinity-search-results`

Worktree: `/Users/arekkusu/Dev/velocity-crm/.claude/worktrees/kind-perlman-4877a7`. Tracking `origin/affinity-search-results`. Latest commit: `41bb5cf` ("Affinity: saved-search listing tools (Phases 1–3)").

Open PR target: `main` (not yet opened from this branch — push includes the `social-marketing.jsx` upstream fix described below; double-check before opening).

### What shipped

All on Affinity, all backed by the existing Portfolio API. **No backend changes.**

- **Saved-view mode** at `affinity_listings.html?view=saved`. The standalone `affinity_portfolio.html` is now a thin redirect (preserves `?type=sales|rentals`). One chrome serves both Sales and My Portfolio.
- **Filter chrome**: chip-driven Location panel (NY/NJ/CT with Leaflet map), Status / Price / Bedrooms / Bathrooms / More popovers anchored to the filter bar.
- **Property Portfolio side drawer** (header user-icon → `#pflioBtn`): name + account/sign-out chips, Chats / Saved Sales / Saved Rentals / Saved Searches sections. Uses `vPortfolioVisitor.listSavedListings` + `listSavedSearches`. Unresolved saved-listing UUIDs are joined against the CRM `/listings/:id` endpoint with dev headers so addresses/photos resolve.
- **Status-action modals** (per-card status pill): Listing Alert, Go Tour, Toured, Remove Saved Listing. All persist via one `PATCH /saved-listings/:id` writing `{status, notes}` where `notes` is a JSON blob: `{text, alerts:{newListings,priceChanges}, freq, keepEmails}`.
- **Saved-view bottom toolbar**: per-card selection checkboxes, Share Listings (To + Message → `vPortfolioVisitor.sendMessage` per listing), Listing PDF (progress modal + `window.print()` with `@media print` rules hiding chrome), Save All (PATCHes each row to refresh saved-on date), Compare overlay (slide-up, up to 4 columns of attributes).
- **Chats drawer** (left of the Property Portfolio drawer): styled to mirror `affinity_listing.html`'s `.chat-panel` (black header "Chat", listing strip, agent/visitor bubbles, send-icon input). Z-ordered **under** the portfolio drawer (10950 < 11000) so the portfolio renders on top at the seam; portfolio backdrop is suppressed when `body.chat-open` so the chat isn't darkened. Opens from card chat-icons AND from rows in the Chats section of the portfolio drawer. Closing portfolio also closes chat.
- **Edit Profile / Register modal**: 4 fields (Name / Phone / Email / Password). Routes through `VP.register(...)` or `PATCH /users/me`.
- **Pagination**: real, hides when total ≤ page size.

### Unrelated upstream fix included in this commit

`crm/js/social-marketing.jsx` had two `const prevPostTypeRef` declarations in the same scope (introduced in commit `ca35fc1` "Production-grade audio…"). Babel-in-browser fails parsing silently, leaving Velocity's `<App/>` unmounted → blank `velocity_crm.html`. Renamed the second occurrence (line ~3110) to `prevPostTypeMusicRef`. **Worth flagging upstream** — anyone working off recent `main` will hit a blank Velocity page until this lands.

### Figma references

- File: `Mut2MSKWplaA1jRexfrEpd` ("Platform-Pages")
- Affinity Phase 2 canvas: node `1056:163178` ("My Portfolio Phase 2 Listing Tools") — ~30 frames covering every state implemented above
- Property Portfolio drawer: `1056:163253`
- Chat drawer reference: pattern lifted from `affinity_listing.html`'s `.chat-panel`

### Key files / functions (grep-friendly)

- `website/affinity_listings.html` is now a ~2400-line single file housing everything. Major surfaces (search for the exact strings):
  - `SAVED_VIEW`, `SAVED_TAB`, `SAVED_KIND`, `RENTAL_THRESHOLD`, `selectedSavedIds`
  - `function applyFilters`, `function renderCards`, `function renderPager`, `function refreshSaved`
  - `function openLtModal`, `function runStatusAction`, `patchStatusAndNotes`
  - `function actionShare/actionPrint/actionSave/actionCompare`
  - `window.openCommentsDrawer`, `window.openEditProfileModal`
  - `IC` icon dict + `renderPortfolio({saved, searches, byId, messages})` inside the portfolio modal IIFE
- `website/affinity_portfolio.html` is a 20-line redirect — do not edit.
- `website/js/portfolio-client.js` is the visitor SDK; new code calls `request("PATCH", ...)` directly when `setListingStatus` is not enough (carries only status). Not modified in this branch.

### What's still open / possibly-next

- **Saved Search modals** in Figma (`1056:163355` Update + `1056:163363` Create) — current "Save This Search" modal covers most; an explicit Update flow is unbuilt.
- **Print template per listing** (`1056:163342`) — current Print is a stylesheet-based `window.print()`; pixel-perfect template deferred.
- **Velocity side**: doesn't surface the new `notes` JSON (alerts/freq/keepEmails). The agent currently sees raw text only.
- **Mobile responsive** — desktop only.
- **The chat drawer's send button** uses the listing-page `chat-panel` Enter-to-send pattern. The textarea-to-Enter behavior was added but bubble alignment depends on the message `source` field — agent-side messages aren't easy to verify yet because the dev fixture only has visitor messages.
- **Listing Alert email persistence**: the alert prefs land in `notes` JSON; there's no backend job that actually emails on price changes. Plumbing for an alerts subscription endpoint would be the natural next step.

### Verification quick-start

```
# Servers (preview)
http://localhost:8081/affinity_listings.html           # Sales
http://localhost:8081/affinity_listings.html?view=saved # My Portfolio
http://localhost:8080/velocity_crm.html?admin=1        # CRM (agent side)

# Smoke-test fast path
1. Open Sales — should show 42 listings, no saved-bar.
2. Open ?view=saved — saved-bar visible, only the visitor's saved listings.
3. Click a card pill → pick "Go Tour" → modal → save → pill flips, notes persisted.
4. Header user-icon → Property Portfolio drawer slides in from right.
5. Click a row in the Chats section → chat drawer slides in to the left.
6. Click × on the Property Portfolio → both close together.
```

---

## 🆕 May 12 (evening) — Notes for Alex

### What shipped tonight (commits `97f1ffa` → `f907c1e`)

The Social Marketing composer is now feature-complete for the demo phase. Everything below is **working live** in dev:

| Stage | What's done | Code |
|---|---|---|
| **3 — Voice** | Azure Speech TTS wired end-to-end. "Generate Voice" button below narration synthesizes via real neural voices (6 of them, alpha-ordered). Voice sample audition: clicking each voice in the dropdown plays a 6-sec pre-rendered "Hi, I am the [name] voice…" clip — no Azure quota burned per audition. | `crm/api/src/lib/azure-speech.ts`, `crm/api/static/voice-samples/`, samples + manifest + endpoint |
| **4 — Music** | Static library at `crm/api/static/music/`. Cross-style fallback (one curated track plays under any style). Volume control (3-bar selector next to Music label, low/med/high, applies live). Render pipeline injects music + voiceover as Shotstack audio layers. | `crm/api/src/lib/music-library.ts`, `crm/api/src/lib/shotstack-spec.ts` |
| **7 — Claude** | Caption + narration AI generation via real Anthropic Claude API. Stateless endpoints so no abandoned-draft side effects. Length-budgeted (server-side `trimToBudget`) so output always fits the UI counter. Strips preamble (`**VOICEOVER SCRIPT — …**` etc.) that Claude sometimes adds. | `crm/api/src/lib/anthropic.ts` |
| **8 — Fair Housing lint** | "Check FHA" link in caption + narration headers. Claude-powered when key present, regex fallback otherwise. Inline panel with severity-coded issue cards and one-click Apply suggestions. | `crm/api/src/lib/anthropic.ts` (`lintCopy`), `crm/api/src/routes/social-posts.ts` |

### API container env vars (CRITICAL — these are not in source control)

When restarting the API container, all five of these must be set or the matching feature falls back to mock mode:

```
DATABASE_URL              postgres://postgres:postgres@host.docker.internal:5432/velocity
PORTFOLIO_DATABASE_URL    postgres://postgres:postgres@host.docker.internal:5432/portfolio
LISTINGS_DATABASE_URL     postgres://listings_reader:readonly@host.docker.internal:5432/velocity_listings
ANTHROPIC_API_KEY         sk-ant-api03-…  ← in Michael's notes; rotate if shared
AZURE_SPEECH_KEY          30mh…           ← in Michael's notes
AZURE_SPEECH_REGION       eastus
```

Restart command (PowerShell, fill in keys):

```powershell
docker stop velocity-api; docker rm velocity-api
docker run -d --name velocity-api -p 3000:3000 `
  -e DATABASE_URL='postgres://postgres:postgres@host.docker.internal:5432/velocity' `
  -e PORTFOLIO_DATABASE_URL='postgres://postgres:postgres@host.docker.internal:5432/portfolio' `
  -e LISTINGS_DATABASE_URL='postgres://listings_reader:readonly@host.docker.internal:5432/velocity_listings' `
  -e ANTHROPIC_API_KEY='<key>' `
  -e AZURE_SPEECH_KEY='<key>' `
  -e AZURE_SPEECH_REGION='eastus' `
  --add-host host.docker.internal:host-gateway `
  velocity-crm-api:dev
```

### Music library curation — TODO tomorrow morning (~15 min)

Only one track is in the library so far: `crm/api/static/music/cinematic-1.mp3`. The cross-style fallback plays this under every style until others are added.

**To finish the library:** download 14 more tracks from Mixkit (free, commercial-license, no signup) and drop them into `crm/api/static/music/` with these filenames:

```
cinematic-2.mp3   cinematic-3.mp3
luxury-1.mp3      luxury-2.mp3      luxury-3.mp3
inspirational-1.mp3   inspirational-2.mp3   inspirational-3.mp3
upbeat-1.mp3      upbeat-2.mp3      upbeat-3.mp3
ambient-1.mp3     ambient-2.mp3     ambient-3.mp3
```

Suggested tracks per style are in `crm/api/static/music/README.md`. After dropping the files:

```powershell
docker cp "<file>" velocity-api:/app/static/music/<filename>
```

Or rebuild the container — both work, `docker cp` is faster for iteration.

### Open items / known unknowns

1. **Stages 5 + 6 (Meta / TikTok / LinkedIn posting)** — blocked on dev app creation. See `docs/PLATFORM_APPROVALS_CHECKLIST.pdf`. Nothing engineering-side until those approvals land.
2. **RENDER VIDEO button is currently manual** — agent must click it before MP4 exists. When Stages 5/6 land, `Publish` should auto-render → wait → post in one action, demoting the manual button to "Preview MP4." See conversation discussion (~commit `6a47c58` era).
3. **Voice preview = synth audio matches MP4**, but only after agent clicks Generate Voice. Modal-open voice preview is intentionally silent now (was auto-playing browser TTS, sounded nothing like the real voice — removed in `f907c1e`).
4. **Music + voiceover URLs in Shotstack edit are PUBLIC URLs.** Render workers fetch them. The `/music/*` and `/voice-samples/*` routes are CORS-allowed (`Cross-Origin-Resource-Policy: cross-origin`) and auth-bypassed in `middleware/auth.ts`. Don't refactor that without updating both routes.
5. **Volume defaults** (linear values, all sub-1.0): music low=0.08 / med=0.20 / high=0.40 ; voice low=0.45 / med=0.75 / high=1.00. Apply live via dedicated useEffects, no track restart.

### Files touched tonight (high-traffic, expect to keep iterating)

- `crm/js/social-marketing.jsx` — composer UI (cache key bumped from v=132 to v=155)
- `crm/api/src/routes/social-posts.ts` — generation + lint + music + voice endpoints
- `crm/api/src/lib/anthropic.ts` — Claude client + lint
- `crm/api/src/lib/azure-speech.ts` — TTS client
- `crm/api/src/lib/music-library.ts` — track manifest + selector
- `crm/api/src/lib/shotstack-spec.ts` — edit builder (now mixes audio)
- `crm/api/src/middleware/auth.ts` — `/music/*` + `/voice-samples/*` + `/social-renders/callback` allowlisted public

### What works end-to-end right now

1. Open Social Marketing → pick a listing → compose new post
2. AI Generate caption → real Claude → fits 280-char counter
3. Pick voice → audition samples → click Generate Voice → real Azure neural voice synthesizes
4. Pick music style → real MP3 plays in preview at chosen volume
5. Check FHA → Claude lints caption for Fair Housing violations
6. Render Video → Shotstack mock runs in 5 sec → returns placeholder MP4 (real Shotstack needs `SHOTSTACK_API_KEY`)
7. Save → post persists in DB with music style + voice + caption + script + audio URL

### Volume / UX choices we settled on (no need to revisit)

- Voice "None" + Music "None" both pinned at top of dropdown, rest alpha
- Voice dropdown stays OPEN while auditioning (clicks elsewhere closes)
- AI Generate buttons show pulsing dots + "engaged" purple while in-flight
- Photo X tile button moved to true top-right corner (size 13/20 px)
- Volume bars: 5/9/13 px heights, 7 px wide, middle bar aligns with dropdown chevron
- No captions on volume bars or mute button (icons are conventional)

---

---

## Where we are

**Phase 4 (CRM frontend ↔ Portfolio API):** ✅ done
**Phase 5 (visitor website ↔ Portfolio API):** ✅ done
**Phase 6a (real-time):** ✅ done — SSE, toasts, presence, unread badges
**Step C (anonymous chat + magic-link auth):** ✅ done
**Step D (direct messages + visitor inbox):** ✅ done — uses thread-switcher dropdown on both chat panels (Messages page deleted)
**Chat-in-Inbox (Dashboard):** ✅ done — Chat type renders alongside Lead/Email/Text; row clears on agent reply; Call button on every row
**Chat-in-Activity timeline:** ✅ done — Portfolio bridge projects each chat into a CRM `activities` row with 30-min burst-collapse, indexed for scale; live-refresh on SSE event
**Toast click flow:** ✅ refined — opens chat panel only (no navigation); listing tile in chat panel is clickable and routes to detail page → Listings tab → listing detail overlay
**SendGrid integration (Step C-2 / Phase 6b):** ⏭ deferred — magic link returned in API response in dev, silently auto-verifies
**Step E (Suggest with Note):** ⏭ next planned
**Phase 6e (persist read_at + hydrate vRealtime on boot):** ⏭ pending
**Phase 6f (dashboard "Conversations" inbox):** ⏭ subsumed by Chat-in-Inbox
**Real auth (replace dev-mode headers):** ⏭ pending
**Programmer review checkpoint:** ⏭ planned after E/6e

---

## Social Marketing — DB work deferred until posting integration

Current Social Marketing surface is entirely client-side: the video
preview generator (Ken Burns patterns + photo carousel), the post
composer UI, and the recent-posts list (stored in localStorage
under `velocity:social-posts`). Fine for the design / preview-tuning
phase we're in.

When real posting integration ships (Phase 2 — wire up Instagram,
Facebook, TikTok APIs), the following tables will be needed in the
CRM DB. Capturing here so they're not forgotten:

- **`social_accounts`** — agent's connected platform accounts
  (OAuth tokens for Instagram, Facebook page tokens, TikTok creds).
  One row per (agent, platform).
- **`social_posts`** — record of each post the agent creates.
  Columns: caption, photos JSONB, post type (carousel/video/single),
  listing_id (FK), tone, status (draft/scheduled/published/failed),
  scheduled_for, published_at, created_by_agent_id.
- **`social_post_publishes`** — per-platform publish attempts.
  One post fans out to N platforms; each gets its own row with
  platform-specific external id, status, error message. Lets us
  retry a failed Facebook publish without re-doing the Instagram
  one that already succeeded.
- **`social_post_analytics`** (optional v1) — synced view /
  engagement counts pulled back from each platform's API.

Not blocking current work. Build when wiring real posting APIs.

---

## May 12 (afternoon) — Portfolio DB clarification + scale notes

### What the Portfolio service actually is

The **Portfolio service is a shared backend for visitor experiences on
broker websites** — NOT a CRM-specific service. The naming previously
suggested otherwise; the DB has been renamed from `velocity_portfolio`
to plain `portfolio` to reflect this.

It stores:
- **Registered visitor accounts** (`portfolio_users`) — people who sign
  up on a broker site to save listings
- **Saved listings** (`saved_listings`) — visitor-saved or
  agent-suggested
- **Saved searches** (`saved_searches`) — with criteria + alert
  frequency (instant/daily/weekly/off)
- **Email alerts** (`alert_deliveries`) — the saved-search → digest
  pipeline, with SendGrid tracking ids
- **Listing chat** (`listing_messages`) — visitor ↔ agent conversation
  on a property
- **In-app notifications** (`notifications`) — for visitor and agent
- **Multi-tenant sites** (`portfolio_sites`) — one row per broker
  website; every other table chains to a `site_id`

The CRM consumes Portfolio data too (so agents can see visitors' saved
searches, suggest listings, chat with visitors), but the visitor-facing
broker websites are the primary user.

### Production scale context

This Postgres database will **replace an existing MSSQL Server portfolio
DB** that today supports thousands of broker websites including
**Sothebys** (our largest partner). DB sizing decisions are driven by
visitor volume from those broker sites, not CRM agent count.

The schema is production-ready (multi-tenant root, soft-deletes, audit
columns, source attribution on saved_searches/saved_listings). The work
to reach Sothebys-scale traffic is operational, not schematic.

**Production topology:** the Portfolio DB will live on its own server /
cluster (separate from CRM DB and Listings source). Each service
connects via its own env var (DATABASE_URL, PORTFOLIO_DATABASE_URL,
LISTINGS_DATABASE_URL), so separating into three hosts is a config
change, not a code change. There's exactly one cross-DB connection: the
CRM API opens a dedicated LISTEN connection to the Portfolio DB primary
for pg_notify-driven SSE events.

**Full deployment + scale checklist** for Jeya is in
`docs/PORTFOLIO_DEPLOYMENT_NOTES.md`. Covers PgBouncer, read replicas,
RLS for tenant isolation, partitioning of historical tables, monitoring,
and the MSSQL → Postgres migration considerations.

### Local rename impact (Alex, May 13)

The DB name change requires recreating the local DB once:

```bash
# Drop old (only if you have data you don't need)
docker exec velocity-pg psql -U postgres -c "DROP DATABASE IF EXISTS velocity_portfolio"

# Create new
docker exec velocity-pg psql -U postgres -c "CREATE DATABASE portfolio"

# Rerun migrations
for f in portfolio/db/migrations/*.sql; do
  docker cp "$f" velocity-pg:/tmp/p.sql
  docker exec velocity-pg psql -U postgres -d portfolio -f /tmp/p.sql
done

# Restart Portfolio API + CRM API with updated env vars (just the
# DB name in PORTFOLIO_DATABASE_URL changes — var name stays the same)
```

---

## May 12 session — Listings service (temporary local DB)

**Branch:** `add-listings-service` (NOT merged to main yet — review first).

Listings were a JS const in `crm/js/data.js` until this session. That made
Alex's work on the Listings tab / Portfolio tab / website listings shaky:
he had no real data layer to build production-grade interactions against.
This session stood up the real data path end-to-end:

- **New `velocity_listings` Postgres database** (separate from `velocity`
  and `portfolio`, lives in the same Docker container).
- **Migrations** in `listings/db/migrations/` —
  `0001_listings_init.sql` (schema + 7 indexes), `0002_seed_demo_listings.sql`
  (30 demo NYC listings with ids matching the existing `stableUid` output
  so existing `saved_listings.listing_id` references still resolve),
  `0003_grant_reader_role.sql` (creates `listings_reader` SELECT-only role).
- **Drizzle schema** and **read-only DB client** in `listings/db/`.
- **CRM API route** `crm/api/src/routes/listings.ts` exposes
  `GET /listings` (with price/beds/baths/sqft/type/city/status/pagination
  filters) and `GET /listings/:id`. Returns 503 when
  `LISTINGS_DATABASE_URL` isn't set.
- **Frontend boot loader** in `crm/js/data.js` fetches `/listings` on
  app start and replaces the JS const's contents with API data. Falls
  back to the JS seed if the API is unreachable so the CRM still works.
- **`window.vListingsApi`** added to `crm/js/api-client.js` for any
  future client-side fetches (filters, single-listing pulls).
- **`app.jsx` loading gate** — awaits `window.LISTINGS_READY` (the boot
  fetch promise) before mounting `<App/>`. 5s hard ceiling so the gate
  never blocks forever. Renders a small "Loading listings…" spinner
  meanwhile.

**Important: this is the TEMPORARY local stand-in.** Jeya will swap
either the env var or `listings/db/client.ts` over to the real listings
source when he joins. See `listings/README.md` for the migration path.

### Setup for anyone picking this up (Alex on May 13)

```bash
git pull origin main             # if branch has been merged
# OR:
git checkout add-listings-service git pull origin add-listings-service

# 1. Create the velocity_listings database (one-time)
docker exec velocity-pg psql -U postgres -c "CREATE DATABASE velocity_listings"

# 2. Run the three migrations in order
docker cp listings/db/migrations/0001_listings_init.sql velocity-pg:/tmp/
docker cp listings/db/migrations/0002_seed_demo_listings.sql velocity-pg:/tmp/
docker cp listings/db/migrations/0003_grant_reader_role.sql velocity-pg:/tmp/
docker exec velocity-pg psql -U postgres -d velocity_listings -f /tmp/0001_listings_init.sql
docker exec velocity-pg psql -U postgres -d velocity_listings -f /tmp/0002_seed_demo_listings.sql
docker exec velocity-pg psql -U postgres -d velocity_listings -f /tmp/0003_grant_reader_role.sql

# 3. Verify
docker exec velocity-pg psql -U postgres -d velocity_listings -c "SELECT count(*) FROM listings"
# → 30

# 4. Rebuild + restart the CRM API container with the new env var
cd crm/api && docker build -t velocity-crm-api:dev . && cd ../..
docker stop velocity-api 2>/dev/null
docker run -d --rm --name velocity-api -p 3000:3000 \
  -e DATABASE_URL="postgres://postgres:postgres@host.docker.internal:5432/velocity" \
  -e PORTFOLIO_DATABASE_URL="postgres://postgres:postgres@host.docker.internal:5432/portfolio" \
  -e LISTINGS_DATABASE_URL="postgres://listings_reader:readonly@host.docker.internal:5432/velocity_listings" \
  --add-host=host.docker.internal:host-gateway \
  velocity-crm-api:dev

# 5. Test
curl -s -H "X-Dev-Org-Id: 00000000-0000-0000-0000-000000000001" \
        -H "X-Dev-Agent-Id: 00000000-0000-0000-0000-000000000002" \
     "http://localhost:3000/listings?limit=3"
```

If Alex skips step 4 (forgets the env var), the CRM API returns 503 on
`/listings`, the frontend logs a warning, and falls back to the JS seed
data. So nothing is hard-broken — but he'll be working against stale
data instead of the real DB.

### What this means for Alex's work tomorrow

- The Listings tab in the contact detail panel now sources from a real
  DB. Filters can move to server-side calls (use `window.vListingsApi.list({priceMin, priceMax, beds, ...})`)
  when scale matters — but the current client-side filter on
  `window.LISTING_DATA` still works without changes.
- The Portfolio tab's saved-listings references resolve correctly because
  the seeded ids match the existing `stableUid(addr|city)` output.
- The website's `affinity:listings` localStorage bridge is still
  populated (now from API data instead of the JS const) — no website
  changes needed.

## May 11 session — Social Marketing video previews

Entire session focused on `crm/js/social-marketing.jsx` (with one
small seed-data tweak in `crm/js/data.js`). **No changes to contact
details, ListingsTab, PortfolioTab, contacts page, or any backend.**

What changed:
- Unified the 8 Ken Burns patterns (P1–P8) into a clean
  `(direction × zoom-direction)` matrix at 1.0 ↔ 1.50 zoom
  magnitude. All patterns now share the same structure; they
  differ only in pan direction and whether zoom is IN or OUT.
- Split the photo-slot animation into two stacked CSS animations:
  `vp-opacity` (linear easing → clean crossfade with no dim
  moment) and `vp-motion` (ease-in-out → continuous motion
  through transitions, no "freeze at edge").
- For zoom-OUT patterns (P3–P8), `bp1` is overshot by ~6% so the
  destination edge of the photo is reached at the END of the
  fully-visible window (not during fade-out). For zoom-IN
  patterns (P1/P2), the `transform-origin` is pinned to the pan
  destination so scale-up doesn't pull the destination edge
  off-screen.
- P7/P8 were re-designed for real estate framing: they now START
  zoomed on the BOTTOM corners (property detail) and reveal
  upward, instead of starting zoomed on the sky.
- Demo photo pool expanded from 7 → 10 in `data.js` so previews
  exercise all 8 patterns plus repeat-wrap.

Open question (next session): whether to add 3 zoom-IN counterparts
(vertical T→B + zoom IN, and two diagonal zoom-INs ending on the
bottom corners) to balance the 2-IN / 6-OUT split currently in the
matrix.

Cache versions bumped: `social-marketing.jsx?v=107`, `data.js?v=24`.

---

## Project structure

```
Velocity CRM/                  ← project root
├── README.md                  ← architecture overview
├── CLAUDE.md                  ← AI agent context, file map
├── SESSION_HANDOFF.md         ← this file
├── .gitignore
├── .git/                      ← Git initialized May 7
│
├── crm/                       ← Velocity CRM application
│   ├── velocity_crm.html      ← main app shell
│   ├── agents.html, ...
│   ├── js/                    ← all CRM frontend JSX/JS
│   │   ├── app.jsx            ← root, holds activeChat state for app-level chat panel
│   │   ├── listings.jsx       ← ListingsTab, PortfolioTab, ListingChatPanel, ChatBubble
│   │   ├── api-client.js      ← window.vApi (CRM) + window.vPortfolioApi (Portfolio)
│   │   │                        + onEvent(SSE)
│   │   ├── realtime-state.js  ← window.vRealtime: unread + presence tracking
│   │   ├── realtime-toast.js  ← global toast renderer (vanilla JS)
│   │   ├── contacts-page.jsx  ← Active Clients list, UnreadDot + PresenceDot
│   │   ├── dashboard-page.jsx ← Dashboard with embedded Active Clients widget (also gets dots)
│   │   └── detail-page.jsx    ← contact detail; hero has "Message" button (direct chat)
│   ├── api/                   ← CRM Fastify API (port 3000)
│   │   ├── src/
│   │   │   ├── server.ts
│   │   │   ├── lib/{env,events-bus}.ts      ← LISTEN/NOTIFY → SSE fanout
│   │   │   ├── middleware/auth.ts
│   │   │   └── routes/{contacts,activities,leads,agents,admin,people,
│   │   │              dismissed,events}.ts
│   │   └── ...
│   └── db/migrations/
│       ├── 0001_init.sql … 0006_status_allow_empty.sql
│       ├── 0007_activities_web_type.sql ← Web/portfolio activity type
│       └── 0008_activities_chat_type.sql ← Chat type + direction column +
│                                          partial index for burst-collapse
│
├── website/                   ← simulated public broker websites
│   ├── affinity_listing.html  ← listing detail; chat panel + thread switcher + anon popover
│   ├── affinity_listings.html ← search results page
│   ├── affinity_portfolio.html ← My Portfolio
│   ├── print_listing.html
│   └── js/
│       ├── affinity-data.js    ← listings catalog
│       └── portfolio-client.js ← visitor Portfolio API client; injects global FAB,
│                                  global toast, header chip; setListingPageContext;
│                                  chatLead/verifyMagicLink/establishSession helpers
│
├── portfolio/                 ← Portfolio service (saved searches, listings, chat, presence)
│   ├── db/migrations/
│   │   ├── 0001_portfolio_init.sql
│   │   ├── 0002_notify_triggers.sql        ← pg_notify on listing_messages insert
│   │   ├── 0003_notify_includes_visitor.sql ← payload now includes email/name
│   │   ├── 0004_magic_link_tokens.sql      ← passwordless auth columns
│   │   └── 0005_messages_listing_optional.sql ← listing_id NULL = direct thread
│   └── api/                   ← Portfolio Fastify API (port 3001)
│       ├── src/
│       │   ├── server.ts
│       │   ├── lib/{env,auth,account-access,events-bus,presence,crm-bridge}.ts
│       │   ├── db/{schema,client}.ts
│       │   └── routes/{sites,users,accounts,saved-searches,saved-listings,
│       │              listing-messages,notifications,events,chat-leads}.ts
│       └── ...
│
├── listings/                  ← MLS read-only consumer (scaffolding)
└── docs/                      ← out-of-band documentation
```

---

## Two backend services + Postgres

| Service | Folder | Port | Database |
|---|---|---|---|
| CRM API | `crm/api/` | 3000 | `velocity` |
| Portfolio API | `portfolio/api/` | 3001 | `portfolio` |

Both run in Docker against the same `velocity-pg` container. CRM API also opens a dedicated `LISTEN` connection to the Portfolio DB so it can receive presence + chat events.

### Run all three locally

```bash
# Postgres (already running per docker ps)
docker run -d --rm --name velocity-pg -p 5432:5432 \
  -e POSTGRES_PASSWORD=postgres \
  -v velocity-pg-data:/var/lib/postgresql/data \
  postgres:16

# CRM API
cd crm/api
docker build -t velocity-crm-api:dev .
docker run -d --rm --name velocity-api -p 3000:3000 \
  -e DATABASE_URL="postgres://postgres:postgres@host.docker.internal:5432/velocity" \
  -e PORTFOLIO_DATABASE_URL="postgres://postgres:postgres@host.docker.internal:5432/portfolio" \
  --add-host=host.docker.internal:host-gateway \
  velocity-crm-api:dev

# Portfolio API
cd ../../portfolio/api
docker build -t velocity-portfolio-api:dev .
docker run -d --rm --name velocity-portfolio-api -p 3001:3001 \
  -e PORTFOLIO_DATABASE_URL="postgres://postgres:postgres@host.docker.internal:5432/portfolio" \
  -e NODE_ENV=development \
  --add-host=host.docker.internal:host-gateway \
  velocity-portfolio-api:dev

# Frontend (no build step) — Windows/PowerShell:
powershell -ExecutionPolicy Bypass -File ".claude\serve.ps1"
# → http://localhost:8091/
```

Verify both APIs:
```bash
curl http://localhost:3000/health   # → {"status":"ok","db":true}
curl http://localhost:3001/health   # → {"status":"ok","db":true}
```

CRM API logs should show `[crm events-bus] connected to Portfolio DB`.
Portfolio API logs should show `[events-bus] connected, listening on portfolio_events`.

> ⚠ **Gotcha:** the CRM API needs **both** `DATABASE_URL` (its own DB) AND
> `PORTFOLIO_DATABASE_URL` (for the events-bus `LISTEN`). Missing the
> second silently disables agent realtime — toasts won't pop, presence
> won't update, live-refresh won't fire. The signature log line is
> `[crm events-bus] PORTFOLIO_DATABASE_URL not set; agent realtime disabled`.
> Always include both env vars when rebuilding the CRM API container.

### Test URLs

- CRM (admin mode): `http://localhost:8091/crm/velocity_crm.html?admin=1`
- Visitor website listing detail: `http://localhost:8091/website/affinity_listing.html?id=<listingId>`
- Visitor website search results: `http://localhost:8091/website/affinity_listings.html`
- Visitor My Portfolio: `http://localhost:8091/website/affinity_portfolio.html`

(Messages page `affinity_messages.html` was DELETED in Step D — its UX is now in the chat panel's thread dropdown.)

---

## Apply all migrations on a fresh DB

CRM (`velocity` database):
```bash
for f in 0001_init 0002_org_scoping 0003_soft_deletes_and_audit 0004_dismissed_provider_contacts 0005_social_fields 0006_status_allow_empty 0007_activities_web_type 0008_activities_chat_type; do
  docker cp "crm/db/migrations/$f.sql" velocity-pg:/tmp/m.sql
  docker exec velocity-pg psql -U postgres -d velocity -f /tmp/m.sql
done
```

Portfolio (`portfolio` database):
```bash
for f in 0001_portfolio_init 0002_notify_triggers 0003_notify_includes_visitor 0004_magic_link_tokens 0005_messages_listing_optional; do
  docker cp "portfolio/db/migrations/$f.sql" velocity-pg:/tmp/p.sql
  docker exec velocity-pg psql -U postgres -d portfolio -f /tmp/p.sql
done
```

---

## Real-time architecture (Phase 6a)

Visitor and agent chat live-updates via Server-Sent Events:

```
┌─ Visitor browser ──────┐                    ┌─ Agent browser (CRM) ─┐
│ EventSource → /events  │                    │ EventSource → /events │
│ (Portfolio API :3001)  │                    │ (CRM API :3000)       │
└──────┬─────────────────┘                    └──────┬────────────────┘
       │ SSE                                         │ SSE
       │                                             │
   Portfolio API ◄── pg_notify('portfolio_events') ──┐
       │                                             │
       └───────────► Postgres (portfolio) ──┘
                              │ trigger on
                              │ INSERT/UPDATE listing_messages
                              ▼
                     CRM API ◄── LISTEN on portfolio_events ── (separate pg client)
                              │
                              ▼
                     CRM API → its own SSE clients
```

Event types currently emitted:
- `listing_message_created` — new chat message (per-listing OR direct)
- `presence_changed` — visitor online/offline / current listing changed

Both APIs have separate `events-bus.ts` modules. Both subscribe to the SAME Postgres NOTIFY channel from different DB connections. To swap to Redis Pub/Sub later: replace those two files only, rest of the code unchanged.

### Presence tracking

`portfolio/api/src/lib/presence.ts` holds an in-memory `Map<userId, entry>`. Visitor SSE-open marks online, SSE-close marks offline. The visitor's website also POSTs `/presence` with `currentListingId` on each listing detail page load. Cleanup ticker every 15s evicts entries idle >60s. Each transition fires `presence_changed`.

CRM agent sees:
- Green dot next to each visitor in Active Clients (and Dashboard widget)
- Tooltip: "Viewing 159 Jennings Rd"

---

## What's verified working

### Sync slice 1 (CRM ↔ Google Contacts)
✅ All 7 sync test scenarios — see git log around `c463cf2`. Linkage persistence, bidirectional push/pull, multi-person households, manual dismiss/restore, bulk import, field-level merge.

### Phase 4: CRM listings + portfolio tabs
✅ Saved searches (Listings tab), saved listings (Portfolio tab), status dropdown wired to PATCH /saved-listings/:id, listing chat panel reads/writes /listing-messages.

### Phase 5: visitor website
✅ Sign-in / register modal (`portfolio-client.js`), Save (heart) button (POST /saved-listings), My Portfolio page with status dropdown, listing chat panel, lead-capture bridge creates CRM contact + 🌐 Registered activity on registration.

### Phase 6a: real-time
✅ Visitor chat panel live-updates on agent reply.
✅ CRM toast slide-in (bottom-right, 14s with hover pause + progress bar).
✅ Soft chime + tab title flicker.
✅ Click-through routing (toast → contact detail → Portfolio tab → chat panel auto-opens with listing).
✅ Live ingest of new contacts (lead arrives, appears in Active Clients within ~1s without refresh).
✅ Unread red dot/badge on contact rows + listing rows; clears when agent opens that thread.
✅ Live presence: green dot + "Viewing X" sub-line, updates as visitor pages.

### Step C: anonymous chat + magic-link
✅ Anonymous lead-capture popover on listing detail (Drift/LiveChat-style growth animation: ~650ms).
✅ Returning user with password → password sign-in form inside the popover.
✅ Returning user without password → "Check your email" + dev silent auto-verify.
✅ Magic-link token: 32 random bytes hex, 15-min expiry, single-use, server-validated.
✅ Account-existence not revealed (uniform response shape, no enumeration).

### Step D: direct messages + thread switcher
✅ Schema: `listing_messages.listing_id` nullable; NULL = direct thread.
✅ POST `/listing-messages` accepts `listingId: null`; GET supports `listingId='direct'` filter.
✅ Agent CRM hero "Message" button opens chat panel with `💬 Direct` badge.
✅ ListingChatPanel + visitor chat panel both have a thread dropdown at top.
✅ Switching the dropdown loads that thread on the same surface (no remount/navigation).
✅ `affinity_messages.html` deleted; nav links removed.
✅ Toast click + global FAB navigate to last-viewed listing's detail page (`localStorage.velocity:lastListingId`) with chat auto-opened, dropdown set to direct via `?thread=direct`.

### Performance hardening
✅ FAB injection deferred to `requestIdleCallback` so it never blocks initial paint.
✅ `<link rel="preconnect" href="http://localhost:3001">` on all visitor pages.
✅ SSE only opens after sign-in (logged-out visitors pay nothing).
✅ Production deploy notes in commit message of `7dfd622`: defer attribute, CDN minify, hashed cache filenames.

---

## Where the next session should pick up

**Step E — Suggest with Note** is queued. Build:
- Agent on Listings tab clicks a "Suggest with Note" affordance on a listing row.
- Modal: pick status (default Suggested) + type a quick message.
- One submit → POSTs `/saved-listings` (status=Suggested, source=agent_suggestion) AND `/listing-messages` (the note, on that listing's thread).
- Visitor's Portfolio tab + chat panel both show the suggestion + the message in real time.

After E:
- **Phase 6e** — persist `read_at`. Add server endpoint that bulk-marks a thread read; CRM hydrates `vRealtime` on boot from a `GET /listing-messages/unread-summary` so badges survive reload.
- **Phase 6f** — dashboard "Conversations" inbox showing all unread chats grouped by contact, click → open chat panel.

Then optional: **Step C-2 (SendGrid)**, **real auth**, **programmer review checkpoint**.

---

## Known issues / quirks

1. **`affinity_messages.html` is gone** — its UX is in the chat panel's thread dropdown now. If you see references in old commits, ignore them.
2. **Magic link in dev** — `POST /chat-leads` returns `magicLinkToken` in the response when `NODE_ENV !== 'production'`. Frontend silently auto-verifies after 1.5s, simulating the email-click flow. In production, the token is omitted and the visitor must click the actual email link.
3. **Mock listing IDs** — `crm/js/data.js` derives listing ids deterministically from address+city via `stableUid` (so they survive page reloads). The CRM publishes `LISTING_DATA` to `localStorage["affinity:listings"]`; the website reads from that.
4. **`message` payload** — the SSE NOTIFY payload caps message body at 200 chars (server-side). Full body comes through `GET /listing-messages` when the panel opens or refreshes.
5. **Presence cleanup** — visitor entries age out after 60s of no SSE heartbeat. If a visitor's network drops, they show "online" for up to 60s after.
6. **CRM "Message" button on contact hero** — fails gracefully (alerts) if the contact hasn't registered on a Portfolio site (no `portfolio_users.email` match → no account to open the direct thread on).
7. **Em-dashes in JSON via curl** — `FST_ERR_CTP_INVALID_CONTENT_LENGTH`. curl/bash issue, not API bug. Real frontend code is unaffected.
8. **Password hashing in `portfolio/api/src/routes/users.ts` and `chat-leads.ts`** — placeholder `hashPasswordDevOnly`. Replace with bcrypt or argon2id before production.
9. **Real auth for both APIs is TBD.** Today, dev-mode header auth is the only path. Production needs visitor-session validation + agent JWT.
10. **No SendGrid yet.** Magic link emails + Phase 6 digest emails both pending.

---

## Diagnostic helpers (browser console)

While running the CRM frontend:

```javascript
window.__contacts                  // live React state
window.__velocityDismissed()       // dismissed-set state
window.__velocityForceSync()       // force bidirectional Google Contacts sync
window.__velocityChat              // {open, close, minimize, expand} for chat panel
window.__velocityActiveChatScope   // {accountId, listingId} when chat panel is open
window.vRealtime.snapshot()        // unread + presence state
window.vPortfolioApi.onEvent(fn)   // subscribe raw to SSE events for debugging
```

While running the website:

```javascript
window.vPortfolioVisitor.currentUser()   // local identity (email, accountId, userId)
window.vPortfolioVisitor.snapshot()      // (n/a — use currentUser + currentAccount)
window.AFFINITY_SITE_ID                  // resolved site uuid
localStorage.getItem("velocity:lastListingId")
```

---

## Git checkpoints (most recent first)

```
6672add  Visitor chat: thread-switcher dropdown + remove Messages page
e9c209a  Fix white screen: messages.length in threads useEffect was TDZ
a6ecf53  Always render the thread switcher bar
55104b2  Agent chat panel: thread-switcher dropdown at the top
4ea679d  Load portfolio-client.js on affinity_listings.html search results page
0d478ff  Global 'Ask Your Agent' FAB on every website page
7dfd622  Production hardening for chat: idle FAB inject + preconnect hint
23d6072  Visitor toast routing: direct → Messages inbox, listing → auto-opened chat
e7d0071  Phase 6 Step D (2/2): visitor Messages inbox  ← later replaced by 6672add
d68da57  Phase 6 Step D (1/2): direct messages — agent side
00f7b7a  Slow popover entry to ~1s
... (many more — see `git log --oneline`)
ceaa60d  Phase 6a step 1/4: SSE infrastructure on Portfolio API + visitor live chat
880bb96  Portfolio Phase 3 follow-up: listing-messages + notifications routes
1c2df85  Portfolio Phase 3: API package + core route handlers
a7229ca  Portfolio Phase 2: Drizzle schema.ts + db client.ts
ae866e9  Portfolio Phase 1: initial schema + migration applied
ea8fc3a  Add website/js/affinity-data.js
c44600a  Reorganize: partition project into crm/, website/, portfolio/, listings/, docs/
c463cf2  Baseline: Velocity CRM pre-reorganization
```

Use `git log --stat <hash>` to see what changed in any prior commit.

---

## When in doubt

1. Read the per-folder `README.md` (one in each top-level folder).
2. `git log --stat <commit-hash>` — see exactly what changed.
3. Both Fastify API folders have heavily-commented `routes/` files — pattern-match from existing handlers.
4. **Don't speculate about state — verify with curl or psql.** Diagnostic helpers exist for a reason.
