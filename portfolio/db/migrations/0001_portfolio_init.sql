-- =============================================================================
-- Velocity Portfolio Service — DRAFT SCHEMA (review before promoting to migration)
-- =============================================================================
--
-- Purpose: replaces the 15-year-old MS SQL "Property Portfolio" database with a
-- modern PostgreSQL schema that serves both the Velocity CRM and the public
-- broker / agent websites. Owns:
--   • Visitor identity + authentication metadata (registered website users)
--   • Shared accounts ("households" / search groups)
--   • Saved searches (criteria only — listing data lives in ElasticSearch)
--   • Saved listings (MLS id references — listing data lives in ElasticSearch)
--   • Listing-level chat / comment threads between visitors and agents
--   • Email alert subscriptions tied to saved searches
--
-- Conventions:
--   • UUID primary keys everywhere (no integer auto-increments)
--   • TIMESTAMPTZ (never DATETIME / without timezone)
--   • TEXT (no varchar length cap unless there's a real reason — Postgres doesn't
--     pay for it)
--   • Soft-deletes via `deleted_at TIMESTAMPTZ` on tables where history matters
--   • created_at / updated_at on every domain table
--   • Foreign keys with explicit ON DELETE behavior
--   • CHECK constraints for enum-like columns (preferring CHECK over ENUM type
--     because CHECK is easier to evolve)
--   • Indexes on hot read paths only — add more later as observed
--
-- Decisions baked in (per architectural conversation):
--   • v1 UI is "1 user = 1 account" (matches existing MS SQL behavior)
--   • Schema supports v2 multi-member shared accounts without migration
--   • saved_listings has a status field, not a delete flag — agents see "Not
--     Interested" as a real signal
--   • created_by is split into _user_id and _agent_id (XOR) so we know which
--     side created/suggested each item — drives the bidirectional flow
--   • Each visitor belongs to exactly one source website (`source_site_id`).
--     Multi-site visitors register separately on each.
--
-- This file is a DRAFT for review. Once approved, becomes 0001_portfolio_init.sql
-- in portfolio/db/migrations/.
-- =============================================================================

BEGIN;


-- ─────────────────────────────────────────────────────────────────────────────
-- Schema migrations tracking (mirrors the CRM convention)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS schema_migrations (
  version     TEXT PRIMARY KEY,
  description TEXT NOT NULL,
  applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ─────────────────────────────────────────────────────────────────────────────
-- portfolio_sites — registry of broker / agent websites that use Portfolio
-- ─────────────────────────────────────────────────────────────────────────────
-- Each broker website and each agent website is a row here. Source-of-truth for
-- "where did this visitor register" and "which agent owns the visitors of this
-- site." The CRM agent_id is FK'd here so every site is owned by exactly one
-- agent (in the case of agent sites) or one broker (treated as an agent record
-- in the CRM today).
--
-- For now, agent_id is a UUID with no FK to the CRM agents table because the
-- two databases may live on different Postgres servers. Application logic
-- enforces the link.
CREATE TABLE portfolio_sites (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain          TEXT NOT NULL UNIQUE,           -- e.g. "smith-realty.com"
  display_name    TEXT NOT NULL,                  -- "Smith Realty"
  agent_id        UUID NOT NULL,                  -- CRM agents.id (logical FK)
  site_type       TEXT NOT NULL,                  -- 'broker' | 'agent' | 'property'
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT ck_sites_type CHECK (site_type IN ('broker', 'agent', 'property'))
);
CREATE INDEX idx_portfolio_sites_agent ON portfolio_sites(agent_id);


-- ─────────────────────────────────────────────────────────────────────────────
-- portfolio_users — visitor identities (people who register on a broker site)
-- ─────────────────────────────────────────────────────────────────────────────
-- One row per (email, source_site_id) pair. A person who registers on
-- broker-a.com AND broker-b.com has two rows here — different sites, different
-- registrations. The application can detect dupes by email when needed.
--
-- Auth: supports both email/password and OAuth (Google/Facebook/Apple). The
-- two paths use different columns; both can coexist for the same user (e.g.
-- registered with email/password, later linked their Google account).
CREATE TABLE portfolio_users (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_site_id        UUID NOT NULL REFERENCES portfolio_sites(id) ON DELETE RESTRICT,

  -- Identity
  email                 TEXT NOT NULL,
  email_normalized      TEXT NOT NULL,             -- lowercase + trimmed for unique lookups
  name                  TEXT,
  phone                 TEXT,

  -- Email/password auth
  password_hash         TEXT,                      -- bcrypt or argon2; null if OAuth-only
  email_verified_at     TIMESTAMPTZ,
  email_verify_token    TEXT,                      -- one-time token for verify links
  password_reset_token  TEXT,
  password_reset_expires_at TIMESTAMPTZ,

  -- OAuth auth (mutually compatible with email/password)
  oauth_provider        TEXT,                      -- 'google' | 'facebook' | 'apple' | null
  oauth_subject         TEXT,                      -- provider's stable user id

  -- Preferences / opt-ins
  opt_in_marketing      BOOLEAN NOT NULL DEFAULT FALSE,
  opt_in_alerts         BOOLEAN NOT NULL DEFAULT TRUE,
  preferences           JSONB NOT NULL DEFAULT '{}'::jsonb,
                                                   -- locale, units (sqft/sqm), currency, etc.

  -- Lifecycle
  registered_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_active_at        TIMESTAMPTZ,
  deleted_at            TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT ck_users_oauth_paired CHECK (
    (oauth_provider IS NULL AND oauth_subject IS NULL) OR
    (oauth_provider IS NOT NULL AND oauth_subject IS NOT NULL)
  ),
  CONSTRAINT ck_users_oauth_provider CHECK (
    oauth_provider IS NULL OR oauth_provider IN ('google', 'facebook', 'apple')
  )
);
-- One unique normalized email per site. Allows the same email to register
-- separately on multiple broker sites (per architectural decision).
CREATE UNIQUE INDEX idx_users_site_email
  ON portfolio_users(source_site_id, email_normalized)
  WHERE deleted_at IS NULL;
-- OAuth lookup
CREATE UNIQUE INDEX idx_users_oauth
  ON portfolio_users(oauth_provider, oauth_subject)
  WHERE oauth_provider IS NOT NULL AND deleted_at IS NULL;


-- ─────────────────────────────────────────────────────────────────────────────
-- portfolio_accounts — shared workspace ("household" / search group)
-- ─────────────────────────────────────────────────────────────────────────────
-- v1 ships as 1:1 with users (each registration auto-creates an account with
-- that user as primary member). v2 adds the "invite a co-buyer" flow which
-- inserts more rows into portfolio_account_members without schema changes.
--
-- agent_id mirrors the source site's owning agent — the CRM agent who manages
-- this account's relationship. Stored explicitly here (rather than always
-- joined through portfolio_sites) for fast filtering on the CRM side.
CREATE TABLE portfolio_accounts (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_site_id      UUID NOT NULL REFERENCES portfolio_sites(id) ON DELETE RESTRICT,
  agent_id            UUID NOT NULL,             -- CRM agents.id (logical FK)
  primary_user_id     UUID NOT NULL REFERENCES portfolio_users(id) ON DELETE RESTRICT,
  name                TEXT,                       -- optional: "Smith Family"
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at          TIMESTAMPTZ
);
CREATE INDEX idx_accounts_agent ON portfolio_accounts(agent_id);
CREATE INDEX idx_accounts_primary_user ON portfolio_accounts(primary_user_id);


-- ─────────────────────────────────────────────────────────────────────────────
-- portfolio_account_members — many-to-many: users belong to accounts
-- ─────────────────────────────────────────────────────────────────────────────
-- v1 has exactly one row per account (the primary user). v2 adds more.
--
-- A user CAN belong to multiple accounts (e.g. Sarah is searching with her
-- spouse on her own account, and also helping her parents with their search
-- on their separate account). The application enforces that a user only sees
-- the account context they're currently in.
CREATE TABLE portfolio_account_members (
  account_id    UUID NOT NULL REFERENCES portfolio_accounts(id) ON DELETE CASCADE,
  user_id       UUID NOT NULL REFERENCES portfolio_users(id)    ON DELETE CASCADE,
  role          TEXT NOT NULL DEFAULT 'member',  -- 'primary' | 'member'
  added_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  removed_at    TIMESTAMPTZ,                     -- soft-leave (vs hard delete)
  PRIMARY KEY (account_id, user_id),
  CONSTRAINT ck_members_role CHECK (role IN ('primary', 'member'))
);
CREATE INDEX idx_members_user ON portfolio_account_members(user_id);


-- ─────────────────────────────────────────────────────────────────────────────
-- saved_searches — visitor- or agent-created search criteria
-- ─────────────────────────────────────────────────────────────────────────────
-- Criteria stored as JSONB (free-form filter object: price range, beds, baths,
-- locations, property types, sqft, etc.). The Portfolio API doesn't interpret
-- the criteria — it just stores them. Execution happens by sending the criteria
-- to ElasticSearch when the visitor opens the search or when alerts fire.
--
-- created_by is split into _user_id and _agent_id with an XOR check —
-- exactly one is non-null. This preserves the bidirectional source signal:
--   • Visitor saved it      → created_by_user_id set,  source = 'visitor'
--   • Agent suggested it    → created_by_agent_id set, source = 'agent_suggestion'
CREATE TABLE saved_searches (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id            UUID NOT NULL REFERENCES portfolio_accounts(id) ON DELETE CASCADE,
  name                  TEXT NOT NULL,            -- "Brooklyn 3BR under $1.5M"
  criteria              JSONB NOT NULL,           -- the filter object
  alert_frequency       TEXT NOT NULL DEFAULT 'off', -- 'instant' | 'daily' | 'weekly' | 'off'

  -- Source attribution (XOR)
  created_by_user_id    UUID REFERENCES portfolio_users(id),
  created_by_agent_id   UUID,                     -- CRM agents.id (logical FK)
  source                TEXT NOT NULL,            -- 'visitor' | 'agent_suggestion'

  -- Lifecycle
  last_run_at           TIMESTAMPTZ,              -- last time alert pipeline executed it
  last_match_count      INTEGER,                  -- count from last_run_at
  archived_at           TIMESTAMPTZ,              -- visitor archived (no more alerts)
  deleted_at            TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT ck_searches_creator_xor CHECK (
    (created_by_user_id IS NULL) <> (created_by_agent_id IS NULL)
  ),
  CONSTRAINT ck_searches_alert_freq CHECK (
    alert_frequency IN ('instant', 'daily', 'weekly', 'off')
  ),
  CONSTRAINT ck_searches_source CHECK (
    source IN ('visitor', 'agent_suggestion')
  )
);
CREATE INDEX idx_searches_account ON saved_searches(account_id) WHERE deleted_at IS NULL;
CREATE INDEX idx_searches_alerts_active
  ON saved_searches(alert_frequency, last_run_at)
  WHERE deleted_at IS NULL AND archived_at IS NULL AND alert_frequency <> 'off';


-- ─────────────────────────────────────────────────────────────────────────────
-- saved_listings — visitor- or agent-saved listing references
-- ─────────────────────────────────────────────────────────────────────────────
-- Stores ONLY a listing_id (MLS-side reference). The actual listing details
-- (price, photos, address, beds/baths) live in ElasticSearch — fetched on
-- display. If the listing comes off-market, ElasticSearch returns nothing and
-- the UI shows "no longer available" gracefully.
--
-- status drives the agent's view in the CRM Portfolio tab. PFLIO_CFG in the
-- existing CRM has 5 values; we add 'Not Interested' for explicit dismissal.
-- A status change (e.g. from 'Interested' → 'Not Interested') updates this row;
-- no separate dismissed_at column needed.
CREATE TABLE saved_listings (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id            UUID NOT NULL REFERENCES portfolio_accounts(id) ON DELETE CASCADE,
  listing_id            TEXT NOT NULL,            -- MLS provider id
  status                TEXT NOT NULL,            -- see CHECK below
  notes                 TEXT,                     -- free-text note (visitor-side)

  -- Source attribution (XOR)
  created_by_user_id    UUID REFERENCES portfolio_users(id),
  created_by_agent_id   UUID,                     -- CRM agents.id (logical FK)
  source                TEXT NOT NULL,            -- 'visitor' | 'agent_suggestion'

  -- Status transitions (audit trail)
  status_changed_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  status_changed_by_user_id  UUID REFERENCES portfolio_users(id),
  status_changed_by_agent_id UUID,                -- CRM agents.id

  deleted_at            TIMESTAMPTZ,              -- hard remove (rare; usually status='Not Interested')
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT ck_listings_creator_xor CHECK (
    (created_by_user_id IS NULL) <> (created_by_agent_id IS NULL)
  ),
  CONSTRAINT ck_listings_source CHECK (
    source IN ('visitor', 'agent_suggestion')
  ),
  CONSTRAINT ck_listings_status CHECK (
    status IN ('Suggested', 'Interested', 'Go Tour', 'Toured', 'Contracted', 'Not Interested')
  )
);
-- One row per (account, listing) at most — re-saving toggles status, doesn't dupe.
CREATE UNIQUE INDEX idx_listings_account_listing
  ON saved_listings(account_id, listing_id)
  WHERE deleted_at IS NULL;
CREATE INDEX idx_listings_account_status
  ON saved_listings(account_id, status)
  WHERE deleted_at IS NULL;


-- ─────────────────────────────────────────────────────────────────────────────
-- listing_messages — per-listing comment threads (visitor ↔ agent)
-- ─────────────────────────────────────────────────────────────────────────────
-- One thread per (account, listing). The visitor adds comments on a listing;
-- the agent sees them in CRM and replies; the visitor sees the reply on next
-- site visit (or via email notification).
--
-- author_user_id / author_agent_id is XOR — exactly one is set. read_at
-- tracks when the OTHER party read this message.
CREATE TABLE listing_messages (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id            UUID NOT NULL REFERENCES portfolio_accounts(id) ON DELETE CASCADE,
  listing_id            TEXT NOT NULL,            -- MLS id; same value used in saved_listings

  body                  TEXT NOT NULL,
  author_user_id        UUID REFERENCES portfolio_users(id),
  author_agent_id       UUID,                     -- CRM agents.id

  read_at               TIMESTAMPTZ,              -- when other party saw it
  deleted_at            TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT ck_messages_author_xor CHECK (
    (author_user_id IS NULL) <> (author_agent_id IS NULL)
  )
);
CREATE INDEX idx_messages_thread
  ON listing_messages(account_id, listing_id, created_at)
  WHERE deleted_at IS NULL;


-- ─────────────────────────────────────────────────────────────────────────────
-- alert_deliveries — log of email alerts sent (idempotency + audit)
-- ─────────────────────────────────────────────────────────────────────────────
-- Tracks each alert email we send. Prevents duplicate sends if the alert job
-- re-runs. Also lets the agent see "I sent Sarah 12 listing alerts last month."
CREATE TABLE alert_deliveries (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  saved_search_id       UUID NOT NULL REFERENCES saved_searches(id) ON DELETE CASCADE,
  recipient_user_id     UUID NOT NULL REFERENCES portfolio_users(id) ON DELETE CASCADE,
  listing_ids           TEXT[] NOT NULL,          -- MLS ids included in this alert
  email_subject         TEXT NOT NULL,
  sendgrid_message_id   TEXT,                     -- SendGrid's tracking id
  status                TEXT NOT NULL DEFAULT 'sent', -- 'sent' | 'failed' | 'bounced' | 'spam'
  error                 TEXT,                     -- if status='failed'
  sent_at               TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT ck_alerts_status CHECK (
    status IN ('sent', 'failed', 'bounced', 'spam')
  )
);
CREATE INDEX idx_alerts_search_recent
  ON alert_deliveries(saved_search_id, sent_at DESC);
CREATE INDEX idx_alerts_user_recent
  ON alert_deliveries(recipient_user_id, sent_at DESC);


-- ─────────────────────────────────────────────────────────────────────────────
-- notifications — in-app notifications (visitor and agent)
-- ─────────────────────────────────────────────────────────────────────────────
-- Powers the "X new from your agent" badge on the website and similar agent-
-- side indicators in the CRM. Optional in v1 (email-only is fine to start),
-- but cheap to define now and useful when added.
CREATE TABLE notifications (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Recipient (XOR — visitor or agent)
  recipient_user_id     UUID REFERENCES portfolio_users(id) ON DELETE CASCADE,
  recipient_agent_id    UUID,                     -- CRM agents.id

  kind                  TEXT NOT NULL,            -- 'agent_suggested_listing' | 'agent_suggested_search' | 'visitor_saved_listing' | 'visitor_message' | 'agent_message'
  payload               JSONB NOT NULL DEFAULT '{}'::jsonb, -- whatever the kind needs

  read_at               TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),

  CONSTRAINT ck_notif_recipient_xor CHECK (
    (recipient_user_id IS NULL) <> (recipient_agent_id IS NULL)
  )
);
CREATE INDEX idx_notif_user_unread
  ON notifications(recipient_user_id, created_at DESC)
  WHERE recipient_user_id IS NOT NULL AND read_at IS NULL;
CREATE INDEX idx_notif_agent_unread
  ON notifications(recipient_agent_id, created_at DESC)
  WHERE recipient_agent_id IS NOT NULL AND read_at IS NULL;


-- ─────────────────────────────────────────────────────────────────────────────
-- Done. Mark the migration applied.
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO schema_migrations (version, description) VALUES
  ('0001_portfolio_init',
   'Portfolio service initial schema: sites, users, accounts, members, saved searches/listings, listing messages, alert deliveries, notifications.');

COMMIT;
