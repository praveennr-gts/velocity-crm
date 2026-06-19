# Social Publishing — Architecture & Design

> Phase A: connect a Meta (Instagram Business + Facebook Page) account
> and publish rendered MP4s end-to-end. Designed so platforms 2-4
> (LinkedIn, TikTok, future) are 1-file additions.

**Status:** branch `add-social-publishing` open, not yet merged into `develop`. Development paused — not in active sprint.

---

## 1. Why this design

Real-estate agents work across multiple social platforms (IG, FB, LinkedIn,
TikTok) with **different post lifecycles**:

- Each platform has its **own OAuth dance**, scopes, and token expiry rules
- A single CRM post fans out to **multiple platforms in one click**, each
  of which can succeed or fail independently
- **Retries** must be per-platform (a Facebook failure shouldn't re-run a
  successful Instagram post)
- Tokens are **sensitive secrets** that need encryption at rest
- We want to add new platforms **without touching existing code**

The shape that drops out:

```
                            ┌───────────────────────┐
                            │   Composer (React)    │
                            │ "Publish to ▣ IG ▣ FB"│
                            └──────────┬────────────┘
                                       │ POST /posts/:id/publish
                                       ▼
                            ┌───────────────────────┐
                            │ social-posts.ts route │
                            │  validates + enqueues │
                            └──────────┬────────────┘
                                       │ BullMQ "social-publishes"
                                       ▼
              ┌────────────────────────┴───────────────────────┐
              │           social-publish-worker (Node)         │
              │   pulls jobs, picks publisher, retries failures│
              └──┬──────────────────────┬─────────────────┬────┘
                 │                      │                 │
            ┌────▼─────┐         ┌──────▼─────┐    ┌──────▼─────┐
            │ Meta     │         │ LinkedIn   │    │ TikTok     │
            │ Publisher│         │ Publisher  │    │ Publisher  │
            │ (Phase A)│         │ (later)    │    │ (later)    │
            └──────────┘         └────────────┘    └────────────┘
                 │
            ┌────▼────────────┐
            │ Meta Graph API  │  ← real post lands on
            │   (external)    │     real Instagram/Facebook
            └─────────────────┘
```

Every box on the left is **our code**, every box on the right is **someone
else's API**. The strategy pattern (`SocialPublisher` interface) is the
seam — that's where adding platform N+1 happens.

---

## 2. Data flow for a single publish

### Happy path

1. Agent clicks **"Publish to: ▣ Instagram ▣ Facebook"** in the composer
2. `POST /social-posts/:id/publish` with `{platforms: ['instagram', 'facebook']}`
3. Route validates: post is rendered, agent owns it, agent has connected
   accounts for each requested platform
4. Route INSERTS one row in `social_post_publishes` per platform with
   `status: 'pending'`
5. Route enqueues N jobs in the `social-publishes` BullMQ queue, one per
   publish row, with `idempotency_key = ${post_id}:${platform}:${account_id}`
6. Worker picks up each job:
   a. Loads the publish row + account + post + rendered video URL
   b. Calls `publisher.publish({post, account, videoUrl})` for that platform
   c. On success: updates row → `status: 'posted'`, captures
      `external_post_id` + `external_permalink`
   d. On retryable failure: increments `retry_count`, sets `next_retry_at`,
      throws so BullMQ retries with exponential backoff
   e. On terminal failure: sets `status: 'failed'`, records `error_code` +
      `error_message`
7. Composer polls `GET /social-posts/:id/publish-status` every ~3s and
   shows per-platform check / cross / spinner state
8. Once all rows are terminal (posted or failed), polling stops

### Why a separate queue from rendering

`social-renders` and `social-publishes` are different lifecycles:
- A render is a long, CPU-bound operation (~60-90s of Chrome + ffmpeg)
- A publish is a short, network-bound operation (~5-15s of API calls)

Sharing a queue would either bottleneck publishes behind renders OR
require careful worker concurrency math. Separate queues = separate
worker pools, scaled independently:

```
render-worker  (1+ replicas)   — CPU-heavy
publish-worker (2-4 replicas)  — network-heavy, idle most of the time
```

### Why idempotency keys

BullMQ retries jobs on transient failures. Without an idempotency key,
retrying a "we got a 504 from Meta" job after Meta actually succeeded
would post the same video TWICE. The key encodes the exact intent:
"publish post X to platform Y with account Z." If a worker sees a key
that has already produced an `external_post_id` for the matching publish
row, it skips the API call and just refreshes the local row.

---

## 3. Token security

OAuth access tokens grant **publish-on-behalf-of-user** authority. Loss
of a single token = an attacker can post arbitrary content to an agent's
business Instagram account. Treated accordingly.

### At-rest encryption

Tokens are stored in `social_accounts.access_token` / `refresh_token`,
but **never in plaintext**. All token columns go through
`lib/oauth-tokens.ts`:

- **Cipher:** AES-256-GCM (authenticated encryption — tampering is detectable)
- **Key:** 32 bytes, base64-encoded, in `OAUTH_TOKEN_KEY` env var
- **IV:** 12 random bytes per encryption, prepended to the ciphertext
- **Storage format:** `v1:<base64(iv || ciphertext || authTag)>` — the
  `v1:` prefix allows key rotation without a destructive migration
- Read path: `decryptToken(row.access_token)` returns the plaintext
- Write path: `encryptToken(plaintext)` returns the stored format

The encryption module is **the only code path** that touches plaintext
tokens after an OAuth callback. Routes, publishers, and workers
operate on the encrypted form until they need to make an HTTP call.

### Logs

- Plaintext tokens **never** logged (enforced by structured logging that
  redacts any field named `access_token` / `refresh_token`)
- Token presence/absence and expiry are logged for debugging
- The OAuth `state` parameter is logged in full (it's a one-time
  nonce, useless to attackers after the request completes)

### Key rotation

The `v1:` prefix supports a future `v2:` rotation: decryption tries the
current key first, falls back to a previous key for legacy rows. A
background job re-encrypts old rows to the new key. Not implemented now
— scaffold via the version prefix only.

### OAuth CSRF protection

The `state` parameter on `/oauth/meta/start` is:
1. A random 32-byte token (cryptographically random, not Math.random)
2. Stored in Redis with key `oauth:state:<token>` and 5-minute TTL
3. The Redis value carries `{agent_id, org_id, return_to}` — the agent
   we're authorizing for, plus the URL to redirect to after callback
4. `/oauth/meta/callback` reads the state from the query string,
   GETs+DELs the Redis key (atomic via `GETDEL`), and rejects the
   request if the state isn't present
5. If the agent on the callback doesn't match the agent the state was
   issued for, reject with 403

This prevents an attacker from tricking an authenticated agent into
linking the attacker's Instagram account to the agent's CRM record.

---

## 4. The `SocialPublisher` interface

```typescript
interface PublishInput {
  post:     SocialPost;        // includes rendered_video_url
  account:  DecryptedSocialAccount;
  videoUrl: string;            // public URL — Meta fetches from here
}

interface PublishResult {
  externalPostId:   string;
  externalPermalink: string;
}

interface SocialPublisher {
  /**
   * Post the video to the platform. Must be idempotent under
   * retry — if called twice with the same input, the second call
   * either returns the same result (preferred, when the platform
   * supports it) or returns the result of the original call by
   * looking up via the post's metadata.
   *
   * Throws PublishRetryError for transient failures (network, 5xx,
   * rate limit) — the worker catches and reschedules.
   *
   * Throws PublishFatalError for permanent failures (auth lost, post
   * rejected by policy) — the worker marks the row failed and stops.
   */
  publish(input: PublishInput): Promise<PublishResult>;

  /**
   * Refresh the account's tokens if needed. Called before each publish.
   * Returns the (possibly-updated) decrypted account record.
   */
  refreshTokens?(account: DecryptedSocialAccount): Promise<DecryptedSocialAccount>;
}
```

The publishers we ship:

| Class              | Platforms                | Mode              |
|--------------------|--------------------------|-------------------|
| `MetaPublisher`    | Instagram, Facebook Reels| Real Meta API     |
| `LinkedInPublisher`| LinkedIn (later)         | Real LinkedIn API |
| `TikTokPublisher`  | TikTok (later)           | Real TikTok API   |
| `MockPublisher`    | All (testing only)       | Records, no API   |

The worker resolves which publisher to use based on `publish_row.platform`,
constructed via a simple registry:

```typescript
const PUBLISHERS: Record<Platform, SocialPublisher> = {
  instagram: metaPublisher,
  facebook:  metaPublisher,
  linkedin:  linkedInPublisher,
  tiktok:    tiktokPublisher,
};
```

When `META_APP_ID` is absent (dev without credentials), the registry
swaps `metaPublisher` for `mockPublisher` with a console warning so dev
without Meta setup still produces something testable.

---

## 5. Meta-specific notes

Instagram Business publishing via the Graph API is a **3-step flow**:

1. `POST /<IG_USER_ID>/media` with `{video_url, media_type: 'REELS', caption}` → returns a `creation_id`
2. Poll `GET /<creation_id>` until `status_code === 'FINISHED'` (Meta downloads + processes the video, takes 10-60s)
3. `POST /<IG_USER_ID>/media_publish` with `{creation_id}` → returns the published `media_id`

`MetaPublisher.publish` orchestrates all three. Step 2 polling lives
inside the publisher; the BullMQ job blocks until success (queue worker
concurrency tuned so this doesn't bottleneck — see queue config).

**Video URL must be publicly reachable** — Meta's servers fetch the MP4
themselves. Options for the URL:

- **Production:** `STORAGE_BACKEND=r2`, video lives at a Cloudflare R2 public URL. Already wired up via the existing render-worker storage abstraction.
- **Dev:** ngrok tunnel pointing at the local nginx frontend, or `cloudflared`. Set `PUBLIC_VIDEO_BASE_URL` env var. The worker substitutes localhost references in the render URL with this.
- **CI/Testing:** mock publisher path — doesn't need a real URL.

Facebook Page publishing reuses the same Meta Graph API and the same
account row (a connected IG Business account always has a managing FB
Page, and the Graph access token works for both). `MetaPublisher` accepts
a target argument indicating whether to publish to the IG account, the
FB page, or both — both is the default and uses two API calls.

---

## 6. Performance / scalability decisions

| Concern | Implementation | Rationale |
|---------|----------------|-----------|
| Token refresh stampede | Single-flight lock per `(agent_id, platform)` via Redis (`SETNX` with 30s TTL) | Without it, 10 publishes for the same agent firing simultaneously trigger 10 refresh calls — Meta rate-limits and locks out the account |
| DB index access pattern | `(agent_id, platform)` and `(post_id)` composite indexes on `social_post_publishes` | Common queries: "what platforms has this post published to?" and "what's pending for this agent?". Both hit indexes. |
| N+1 prevention | Drizzle relational queries with `with: {account: true, post: true}` | One DB round-trip per worker iteration, not three |
| Rate-limit budgeting | Per-platform token bucket in Redis (`platform:<plat>:<account>:tokens`) | Each `publish` decrements a token; refill on a 1hr window. Worker pauses the queue temporarily if exhausted. Meta = 200/hr/account, LinkedIn = 100/day, TikTok = varies. |
| Idempotency | `idempotency_key` column on the publish row (UNIQUE constraint within `(post_id, platform, social_account_id)`) | BullMQ retries can't double-post; the worker checks for an existing `external_post_id` before calling the API |
| Concurrency | Publish-worker BullMQ concurrency = 2 per replica | Network-bound; lower than render-worker. 2 workers × 2 concurrency = 4 simultaneous Meta calls per host. |
| Audit | Every publish attempt logged to existing `audit_log` table with redacted payload | Compliance + debugging. Required for SOC2 path later. |

---

## 7. File layout

```
crm/
├── api/
│   └── src/
│       ├── lib/
│       │   ├── publishers/
│       │   │   ├── SocialPublisher.ts         # interface + error types
│       │   │   ├── MetaPublisher.ts           # real Meta Graph API
│       │   │   ├── MockPublisher.ts           # tests + no-creds dev
│       │   │   └── registry.ts                # platform → publisher map
│       │   ├── oauth-tokens.ts                # AES-256-GCM encrypt/decrypt
│       │   ├── oauth-state.ts                 # CSRF state token helper
│       │   └── social-publish-queue.ts        # BullMQ producer
│       ├── routes/
│       │   ├── oauth.ts                       # /oauth/meta/start + callback
│       │   ├── social-accounts.ts             # GET/DELETE /accounts
│       │   └── social-posts.ts                # extended with /publish
│       └── workers/
│           └── social-publish-worker.ts       # BullMQ consumer
├── js/
│   ├── connected-accounts.jsx                 # new page
│   └── social-marketing.jsx                   # composer extended with chips
└── docs/
    └── SOCIAL_PUBLISHING_ARCHITECTURE.md      # this file
```

---

## 8. Setup for end-to-end testing

For the demo path to produce a real Instagram post:

### 8.1. Meta Developer app (one-time, ~30 min)

1. Go to https://developers.facebook.com → "My Apps" → "Create App"
2. Type: **Business**
3. Add products: **Instagram Graph API** + **Facebook Login**
4. Under "Roles" → add your personal Facebook account as a **Developer** or **Tester**
5. Under "App Settings" → "Basic", copy **App ID** + **App Secret**
6. Drop into `crm/.env`:
   ```
   META_APP_ID=...
   META_APP_SECRET=...
   META_REDIRECT_URI=https://<your-ngrok-or-domain>/oauth/meta/callback
   ```

The app is in **Development Mode** by default. In that mode only roled
users can authorize it, but no review needed — this is what we use for
internal demos.

For production, submit for **App Review** with the `instagram_content_publish`
permission. Review takes 1-2 weeks. The code path is identical; only
the audience expands.

### 8.2. Public-reachable video URL (one-time, ~10 min)

Option A — **ngrok (dev only):**
```bash
ngrok http 8000   # tunnels localhost:8000 → public URL
# Copy the https://....ngrok.io URL into .env as PUBLIC_VIDEO_BASE_URL
```

Option B — **Cloudflare R2 (production):**
```
STORAGE_BACKEND=r2
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET=velocity-renders
R2_PUBLIC_BASE_URL=https://renders.yourdomain.com
```

The render-worker auto-routes uploads to R2 when these are set.

### 8.3. End-to-end test (~5 min)

1. Open the CRM
2. Settings → Connected Accounts → "Connect Instagram"
3. OAuth popup → log in with your test FB account → grant permissions
4. Open the composer for any video listing → click Publish
5. Watch the publish-status badge tick through pending → uploading → posted
6. Open your real Instagram app → the post should be live

---

## 9. Open questions / future work

- **Brokerage-level shared accounts** — `org_social_accounts` table not yet
  defined. Per-agent is the v1; this is additive when needed.
- **Multi-account per platform per agent** — current unique index
  allows multiple `external_account_id` per `(agent, platform)`. The
  UI currently picks the most-recently-connected. A picker can land
  if agents start asking.
- **Analytics polling** — `external_post_id` lets us fetch engagement
  stats from each platform. Out of scope for Phase A.
- **Comment / DM ingestion** — Meta has webhook subscriptions for
  comments. Out of scope; the inbox surface can land later.
- **Custom per-platform caption** — currently one caption fans out
  to all platforms. Future: per-platform overrides + length-aware
  truncation (LinkedIn 3000 chars, X 280, etc.).
