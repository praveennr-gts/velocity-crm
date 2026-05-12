-- ============================================================================
-- 0009_social_marketing.sql
-- Tables for the Social Marketing surface — replaces the dev-only
-- `velocity:social-posts` localStorage record with real persistence.
--
-- Three tables, all multi-tenant (org_id + agent_id):
--
--   social_accounts        ← Platform OAuth connections (one per
--                            agent × platform × external account).
--                            Holds the access token + refresh token +
--                            expiry. Tokens are stored at-rest in
--                            plaintext in dev; production will encrypt
--                            via KMS or pgsodium — wrap at write/read
--                            time in the API layer.
--
--   social_posts           ← The post record itself. Captures every
--                            field the agent customized in the post
--                            composer: caption, narration, aspect,
--                            speed, voice, music, photo ordering,
--                            overlay text, hide-toggles, platforms,
--                            schedule. One row per post draft;
--                            updates on every save.
--
--   social_post_publishes  ← Per-platform publish attempts. A single
--                            `social_post` row fans out to N rows
--                            here (one per selected platform). Each
--                            tracks the platform's external post id,
--                            current status, last error, retry count.
--                            Lets us retry a failed Facebook publish
--                            without re-running the Instagram one
--                            that already succeeded.
--
-- This migration runs against the CRM DB (`velocity`) because the
-- social_posts and the publish records are owned by the agent, even
-- though the platforms themselves are external. The Portfolio DB is
-- not involved — Social Marketing has no visitor-facing surface.
-- ============================================================================

BEGIN;

INSERT INTO schema_migrations (version, description) VALUES
  ('0009_social_marketing', 'social_accounts, social_posts, social_post_publishes tables for the Social Marketing surface');

-- ── social_accounts ──────────────────────────────────────────────────────────
-- One row per (agent, platform, external_account_id). An agent may
-- legitimately connect multiple accounts on the same platform — e.g.,
-- their personal Instagram + their team's brokerage Instagram. The
-- composite unique index below allows that while preventing accidental
-- duplicates of the same external account.
--
-- Token storage: dev keeps tokens in plaintext TEXT. Production wraps
-- writes/reads through a KMS-backed envelope (Postgres pgsodium or
-- app-layer with AWS KMS). The column type stays TEXT — encryption
-- happens at the application boundary, not in the DB schema.
CREATE TABLE social_accounts (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                 UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_id               UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,

  platform               TEXT NOT NULL,        -- 'instagram' | 'facebook' | 'tiktok' | 'linkedin' | 'youtube'
  external_account_id    TEXT NOT NULL,        -- platform's stable user/page id
  account_label          TEXT NOT NULL,        -- display name shown in the CRM ('@smith_realty')
  account_avatar_url     TEXT,                 -- profile picture URL for the chips

  -- OAuth credentials. access_token + refresh_token stored as TEXT
  -- (encrypted at the app layer in production).
  access_token           TEXT NOT NULL,
  refresh_token          TEXT,                 -- some platforms (Instagram Basic Display) don't issue refresh tokens
  token_expires_at       TIMESTAMPTZ,          -- NULL = non-expiring (some long-lived tokens)
  scopes                 JSONB NOT NULL DEFAULT '[]'::jsonb,

  -- Lifecycle
  connected_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at           TIMESTAMPTZ,
  disconnected_at        TIMESTAMPTZ,          -- agent disconnected (soft); row preserved for audit
  -- Provider-specific extras. Examples:
  --   IG: { ig_user_id, page_id, page_access_token }  (IG Business uses Page token)
  --   FB: { page_id, page_token }
  --   TikTok: { open_id, union_id }
  metadata               JSONB NOT NULL DEFAULT '{}'::jsonb,

  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at             TIMESTAMPTZ,

  CONSTRAINT ck_social_accounts_platform CHECK (
    platform IN ('instagram', 'facebook', 'tiktok', 'linkedin', 'youtube')
  )
);

-- Same external account can't be linked twice (e.g., the same IG account
-- to the same agent twice). When disconnected_at is set we still keep
-- the row but the unique index excludes it so the agent can reconnect.
CREATE UNIQUE INDEX idx_social_accounts_unique
  ON social_accounts(agent_id, platform, external_account_id)
  WHERE disconnected_at IS NULL AND deleted_at IS NULL;

CREATE INDEX idx_social_accounts_agent_active
  ON social_accounts(agent_id, platform)
  WHERE disconnected_at IS NULL AND deleted_at IS NULL;

CREATE TRIGGER social_accounts_set_updated_at
  BEFORE UPDATE ON social_accounts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE social_accounts IS
  'Platform OAuth connections per agent. Tokens encrypted at app layer in production.';

-- ── social_posts ─────────────────────────────────────────────────────────────
-- The post draft / published record. Mirrors the localStorage shape from
-- crm/js/social-marketing.jsx's handleSave():
--   { listingId, listingAddr, listingCity, primaryPhoto, caption,
--     aspectRatio, customHeadline, customSubhead, customStatus,
--     customPrice, tone, music, voice, narrationScript, hidePrice,
--     hideStats, hideStatus, hideHeadline, hideSubhead, hideEnd,
--     photoOrder, platforms, postType, scheduledAt, createdAt }
--
-- listing snapshot fields (listing_addr, listing_city, primary_photo) are
-- denormalized intentionally — if the listing is later removed or its
-- address changes, the social post still shows what it was when posted.
CREATE TABLE social_posts (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                 UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_id               UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,

  -- Listing reference. TEXT (not UUID) because listings live in their
  -- own DB and ids are managed there. Logical FK only.
  listing_id             TEXT NOT NULL,
  listing_addr           TEXT,                 -- snapshot at post time
  listing_city           TEXT,
  primary_photo          TEXT,                 -- snapshot of the first included photo's URL

  -- Content
  caption                TEXT NOT NULL DEFAULT '',
  narration_script       TEXT NOT NULL DEFAULT '',

  -- Post composition
  post_type              TEXT NOT NULL,        -- 'video' | 'carousel' | 'photo'
  aspect_ratio           TEXT NOT NULL,        -- '9:16' | '1:1' | '16:9'
  tone                   TEXT NOT NULL,        -- 'energetic' | 'cinematic' | 'luxury' (speed)
  voice                  TEXT NOT NULL DEFAULT 'none',
  music                  TEXT NOT NULL DEFAULT 'none',

  -- Overlay overrides (NULL = use the listing's default)
  custom_headline        TEXT,
  custom_subhead         TEXT,
  custom_status          JSONB,                -- { label, color }
  custom_price           TEXT,

  -- Visibility toggles
  hide_price             BOOLEAN NOT NULL DEFAULT FALSE,
  hide_stats             BOOLEAN NOT NULL DEFAULT FALSE,
  hide_status            BOOLEAN NOT NULL DEFAULT FALSE,
  hide_headline          BOOLEAN NOT NULL DEFAULT FALSE,
  hide_subhead           BOOLEAN NOT NULL DEFAULT FALSE,
  hide_end               BOOLEAN NOT NULL DEFAULT FALSE,

  -- Photo state — JSONB array of { idx, included } preserving the
  -- agent's reorder + selection. idx is the position in the listing's
  -- original photos[] array.
  photo_order            JSONB NOT NULL DEFAULT '[]'::jsonb,

  -- Target platforms — JSONB array of strings, e.g., ['instagram','facebook'].
  -- Each entry must correspond to a connected social_account at publish time.
  platforms              JSONB NOT NULL DEFAULT '[]'::jsonb,

  -- Lifecycle status. The state machine:
  --   draft       → agent saved the composer; nothing scheduled yet
  --   scheduled   → scheduled_at set in the future; cron picks it up
  --   publishing  → publish flow active (rendering / uploading / posting)
  --   published   → at least one platform succeeded
  --   failed      → all selected platforms failed (terminal — agent must retry)
  --   archived    → agent dismissed / soft-deleted
  status                 TEXT NOT NULL DEFAULT 'draft',
  scheduled_at           TIMESTAMPTZ,          -- NULL = post-now (or draft)
  first_published_at     TIMESTAMPTZ,          -- set when first platform succeeds

  -- Generated assets. URLs to the rendered MP4 / audio files. Filled
  -- in by the publish pipeline. Kept on the post row (not per-publish)
  -- because the same render is reused across platforms.
  rendered_video_url     TEXT,
  rendered_video_duration_ms INTEGER,
  narration_audio_url    TEXT,                 -- the TTS audio mixed into the render

  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at             TIMESTAMPTZ,

  CONSTRAINT ck_social_posts_post_type CHECK (
    post_type IN ('video', 'carousel', 'photo')
  ),
  CONSTRAINT ck_social_posts_aspect_ratio CHECK (
    aspect_ratio IN ('9:16', '1:1', '16:9')
  ),
  CONSTRAINT ck_social_posts_tone CHECK (
    tone IN ('energetic', 'cinematic', 'luxury')
  ),
  CONSTRAINT ck_social_posts_status CHECK (
    status IN ('draft', 'scheduled', 'publishing', 'published', 'failed', 'archived')
  )
);

-- Most common query: list this agent's recent posts (Recent Posts grid).
-- Partial index excludes soft-deleted rows.
CREATE INDEX idx_social_posts_agent_recent
  ON social_posts(agent_id, created_at DESC)
  WHERE deleted_at IS NULL;

-- Scheduler query: find posts due to publish. Tight, partial index.
CREATE INDEX idx_social_posts_due
  ON social_posts(scheduled_at)
  WHERE status = 'scheduled' AND deleted_at IS NULL;

-- Listing-scoped query: which posts exist for a given listing.
CREATE INDEX idx_social_posts_listing
  ON social_posts(agent_id, listing_id)
  WHERE deleted_at IS NULL;

CREATE TRIGGER social_posts_set_updated_at
  BEFORE UPDATE ON social_posts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE social_posts IS
  'Social media post drafts + published records per agent. Mirrors composer state.';

-- ── social_post_publishes ───────────────────────────────────────────────────
-- Per-platform publish attempts. One social_post fans out to N rows
-- here (one per selected platform). Each row tracks its own status so
-- a failed Facebook post can be retried without re-running Instagram.
--
-- The publish state machine:
--   pending     → row created; queued for the publisher worker
--   rendering   → video render in progress (the post's MP4 isn't ready yet)
--   uploading   → uploading rendered video to the platform
--   posted      → platform accepted the post; external_post_id captured
--   failed      → terminal for this attempt; retry_count increments to
--                 allow a future retry (driven by a separate operator action)
CREATE TABLE social_post_publishes (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                 UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  post_id                UUID NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
  agent_id               UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,

  platform               TEXT NOT NULL,        -- mirrors social_posts.platforms entries
  social_account_id      UUID REFERENCES social_accounts(id) ON DELETE SET NULL,

  -- After successful post, the platform's own id (e.g., IG media id).
  -- Used later for analytics polling and the "open in Instagram" deep link.
  external_post_id       TEXT,
  external_permalink     TEXT,                 -- public URL of the published post

  status                 TEXT NOT NULL DEFAULT 'pending',
  error_code             TEXT,                 -- platform error code if status='failed'
  error_message          TEXT,                 -- human-readable error
  retry_count            INTEGER NOT NULL DEFAULT 0,
  next_retry_at          TIMESTAMPTZ,          -- when the retry worker should pick this back up

  -- Timing
  queued_at              TIMESTAMPTZ NOT NULL DEFAULT now(),
  attempted_at           TIMESTAMPTZ,          -- last attempt timestamp
  posted_at              TIMESTAMPTZ,          -- success timestamp

  created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT ck_post_publishes_platform CHECK (
    platform IN ('instagram', 'facebook', 'tiktok', 'linkedin', 'youtube')
  ),
  CONSTRAINT ck_post_publishes_status CHECK (
    status IN ('pending', 'rendering', 'uploading', 'posted', 'failed')
  )
);

-- Lookups: get all publish attempts for a post (most common — the
-- composer reopens and needs to show "Posted to IG ✓ FB ✓ TikTok ✗").
CREATE INDEX idx_post_publishes_post
  ON social_post_publishes(post_id);

-- Retry worker: find rows due to be retried.
CREATE INDEX idx_post_publishes_retry_queue
  ON social_post_publishes(next_retry_at, status)
  WHERE status IN ('pending', 'failed') AND next_retry_at IS NOT NULL;

CREATE TRIGGER social_post_publishes_set_updated_at
  BEFORE UPDATE ON social_post_publishes
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE social_post_publishes IS
  'Per-platform publish attempts. One social_post produces N of these (one per platform).';

COMMIT;
