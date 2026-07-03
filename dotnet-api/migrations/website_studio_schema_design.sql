-- ============================================================
-- Website Studio — Modern PostgreSQL Schema
-- Replaces 101 legacy MSSQL tables (BrokerWebsite_* + AgentWebsite_*)
-- Single schema covers both Broker and Agent website studio
--
-- Design decisions:
--   - UUID PKs everywhere (gen_random_uuid())
--   - timestamptz for all timestamps
--   - jsonb for all JSON blobs (Sections, ColorSet, CurrentPages, Meta)
--   - boolean replaces char(1) 'Y'/'N' and bit
--   - org_id (broker) + app_user_id (agent) ownership columns
--   - NULL org_id / app_user_id = global/system template (visible to all)
--   - Proper named FK constraints + indexes on every FK
--   - set_updated_at trigger on all mutable tables
--   - website_type enum eliminates parallel duplicate tables
--   - 43 clean tables replaces 101 legacy tables
--
-- SP Audit findings applied (all 11 sections):
--   - change_log: critical for HasWebsiteChangedSincePublish logic
--   - template_categories: separate broker/agent lookup tables in legacy
--   - broker_style_guide: distinct from StyleManagement (different color slots)
--   - color_collections/preset_colors: need website_type + org-specific overrides
--   - broker_domain_settings: SSL cert file columns from BrokerWebsite_Domain SP
--   - navigation: agent global default row (IdAppUser=0 → app_user_id IS NULL)
-- ============================================================

BEGIN;

-- ── Schema ────────────────────────────────────────────────────

CREATE SCHEMA IF NOT EXISTS website_studio;

-- ── Shared updated_at trigger ─────────────────────────────────

CREATE OR REPLACE FUNCTION website_studio.set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ── Enums ─────────────────────────────────────────────────────

DO $$ BEGIN
  CREATE TYPE website_studio.website_type AS ENUM ('broker', 'agent');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE website_studio.ssl_process_status AS ENUM ('pending', 'processing', 'completed', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;


-- ============================================================
-- SECTION 1: SHARED REFERENCE DATA (system-managed, no org owner)
-- ============================================================

-- Template categories (separate lookup tables per website_type in legacy)
-- org_id IS NULL → global system categories; org_id set → org-specific override
CREATE TABLE IF NOT EXISTS website_studio.template_categories (
  id           uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type website_studio.website_type NOT NULL,
  org_id       uuid,
  name         text                        NOT NULL,
  sort_order   integer                     NOT NULL DEFAULT 0,
  CONSTRAINT fk_template_categories_org FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT uq_template_categories UNIQUE (website_type, org_id, name)
);
CREATE INDEX IF NOT EXISTS idx_template_categories_type_org
  ON website_studio.template_categories (website_type, org_id);

-- Color collections (e.g. "SIR Blue & Gray")
-- website_type: broker and agent have separate tables in legacy
-- org_id IS NULL → global; org_id set → org-specific override
CREATE TABLE IF NOT EXISTS website_studio.color_collections (
  id           uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type website_studio.website_type NOT NULL,
  org_id       uuid,
  name         text                        NOT NULL,
  created_at   timestamptz                 NOT NULL DEFAULT now(),
  CONSTRAINT fk_color_collections_org FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT uq_color_collections UNIQUE (website_type, org_id, name)
);
CREATE INDEX IF NOT EXISTS idx_color_collections_type_org
  ON website_studio.color_collections (website_type, org_id);

-- Header style variants (always global — SPs always query IdWebsite=0)
CREATE TABLE IF NOT EXISTS website_studio.header_styles (
  id           uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type website_studio.website_type NOT NULL,
  name         text                        NOT NULL,
  created_at   timestamptz                 NOT NULL DEFAULT now(),
  CONSTRAINT uq_header_styles UNIQUE (website_type, name)
);

-- Preset color combinations (matrix of collection × header style)
-- color_set: JSON object with 6 named color slots
--   { primary, secondary, background_accent, section_title, header_text, header_background }
-- website_type: broker and agent have separate preset tables in legacy
CREATE TABLE IF NOT EXISTS website_studio.preset_colors (
  id                  uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type        website_studio.website_type NOT NULL,
  color_collection_id uuid                        NOT NULL,
  header_style_id     uuid                        NOT NULL,
  color_set           jsonb                       NOT NULL,
  is_top_pick         boolean                     NOT NULL DEFAULT false,
  created_at          timestamptz                 NOT NULL DEFAULT now(),
  CONSTRAINT fk_preset_colors_collection
    FOREIGN KEY (color_collection_id) REFERENCES website_studio.color_collections (id),
  CONSTRAINT fk_preset_colors_header_style
    FOREIGN KEY (header_style_id) REFERENCES website_studio.header_styles (id)
);
CREATE INDEX IF NOT EXISTS idx_preset_colors_collection   ON website_studio.preset_colors (color_collection_id);
CREATE INDEX IF NOT EXISTS idx_preset_colors_header_style ON website_studio.preset_colors (header_style_id);
CREATE INDEX IF NOT EXISTS idx_preset_colors_type         ON website_studio.preset_colors (website_type);

-- GTS location video regions (shared between broker + agent)
CREATE TABLE IF NOT EXISTS website_studio.video_regions (
  id               uuid                       PRIMARY KEY DEFAULT gen_random_uuid(),
  name             text                       NOT NULL,
  website_type     website_studio.website_type NOT NULL,
  account_group_id integer,
  created_at       timestamptz                NOT NULL DEFAULT now()
);

-- GTS location video slides
CREATE TABLE IF NOT EXISTS website_studio.video_slides (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  region_id         uuid        NOT NULL,
  title             text,
  image_url         text,
  video_url         text,
  region_name       text,
  seo_path          text,
  click_through_url text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_video_slides_region
    FOREIGN KEY (region_id) REFERENCES website_studio.video_regions (id)
);
CREATE INDEX IF NOT EXISTS idx_video_slides_region ON website_studio.video_slides (region_id);

-- Font catalog (configuration lookup — not user selections)
-- website_type: broker and agent have separate Configuration_*Website_Fonts tables in legacy
-- org_id IS NULL → global; org_id set → org-specific override
CREATE TABLE IF NOT EXISTS website_studio.fonts (
  id           uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type website_studio.website_type NOT NULL,
  org_id       uuid,
  name         text                        NOT NULL,
  url          text,
  font_type    text,
  created_at   timestamptz                 NOT NULL DEFAULT now(),
  CONSTRAINT fk_fonts_org FOREIGN KEY (org_id) REFERENCES organizations (id)
);
CREATE INDEX IF NOT EXISTS idx_fonts_type_org ON website_studio.fonts (website_type, org_id);

-- Single-row default agent website payload
CREATE TABLE IF NOT EXISTS website_studio.agent_default_payload (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  payload    jsonb       NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER set_agent_default_payload_updated_at
  BEFORE UPDATE ON website_studio.agent_default_payload
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ============================================================
-- SECTION 2: CHANGE LOG
-- Critical for publish button state. Every mutating SP writes here.
-- HasWebsiteChangedSincePublish logic:
--   EXISTS(is_published=false) OR NOT EXISTS(any row) → returns true (changed)
--   Otherwise → false (all published)
-- ============================================================

CREATE TABLE IF NOT EXISTS website_studio.change_log (
  id           uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type website_studio.website_type NOT NULL,
  org_id       uuid,         -- set when website_type = 'broker'
  app_user_id  uuid,         -- set when website_type = 'agent'
  changed_at   timestamptz   NOT NULL DEFAULT now(),
  is_published boolean       NOT NULL DEFAULT false,
  CONSTRAINT fk_change_log_org      FOREIGN KEY (org_id)      REFERENCES organizations (id),
  CONSTRAINT fk_change_log_app_user FOREIGN KEY (app_user_id) REFERENCES app_users (id),
  CONSTRAINT chk_change_log_owner CHECK (
    (org_id IS NOT NULL AND app_user_id IS NULL     AND website_type = 'broker') OR
    (org_id IS NULL     AND app_user_id IS NOT NULL AND website_type = 'agent')
  )
);
-- Partial indexes tuned for the HasWebsiteChangedSincePublish EXISTS query
CREATE INDEX IF NOT EXISTS idx_change_log_broker_unpublished
  ON website_studio.change_log (org_id, is_published)
  WHERE website_type = 'broker' AND is_published = false;
CREATE INDEX IF NOT EXISTS idx_change_log_agent_unpublished
  ON website_studio.change_log (app_user_id, is_published)
  WHERE website_type = 'agent' AND is_published = false;


-- ============================================================
-- SECTION 3: HOMEPAGE TEMPLATES
-- Unified for broker and agent.
-- Ownership rules:
--   global template   → org_id IS NULL  AND app_user_id IS NULL
--   broker template   → org_id NOT NULL AND app_user_id IS NULL  AND website_type='broker'
--   agent template    → org_id NOT NULL AND app_user_id NOT NULL AND website_type='agent'
--
-- Three-tier template resolution for agents (implemented in repository):
--   agent-own active → show own + global
--   agent-own non-active → show own + org-active + global
--   agent has nothing → show org-level + global
-- ============================================================

CREATE TABLE IF NOT EXISTS website_studio.homepage_templates (
  id               uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type     website_studio.website_type NOT NULL,
  org_id           uuid,
  app_user_id      uuid,
  -- Content
  title            text                        NOT NULL,
  category_id      uuid,                      -- FK → template_categories.id
  primary_color    text,
  secondary_color  text,
  tertiary_color   text,
  accent_color     text,
  primary_font     text,
  secondary_font   text,
  sections         jsonb,                     -- full page-builder JSON (~20KB)
  preview_image    text,                      -- S3 URL
  -- State
  is_user_theme    boolean     NOT NULL DEFAULT true,  -- always true on user-created templates (UserTheme=1 hardcoded in legacy)
  is_active        boolean     NOT NULL DEFAULT false,
  is_deleted       boolean     NOT NULL DEFAULT false,
  -- Timestamps
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  activated_at     timestamptz,
  CONSTRAINT fk_homepage_templates_org
    FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT fk_homepage_templates_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id),
  CONSTRAINT fk_homepage_templates_category
    FOREIGN KEY (category_id) REFERENCES website_studio.template_categories (id),
  CONSTRAINT chk_homepage_templates_owner CHECK (
    (org_id IS NULL     AND app_user_id IS NULL)                                                OR
    (org_id IS NOT NULL AND app_user_id IS NULL     AND website_type = 'broker')                OR
    (org_id IS NOT NULL AND app_user_id IS NOT NULL AND website_type = 'agent')
  )
);
CREATE INDEX IF NOT EXISTS idx_homepage_templates_org
  ON website_studio.homepage_templates (org_id) WHERE org_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_homepage_templates_app_user
  ON website_studio.homepage_templates (app_user_id) WHERE app_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_homepage_templates_active
  ON website_studio.homepage_templates (org_id, app_user_id, is_active) WHERE is_active = true;
CREATE INDEX IF NOT EXISTS idx_homepage_templates_type
  ON website_studio.homepage_templates (website_type, org_id);

CREATE TRIGGER set_homepage_templates_updated_at
  BEFORE UPDATE ON website_studio.homepage_templates
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ============================================================
-- SECTION 4: STYLE MANAGEMENT
-- Two distinct tables from legacy:
--   BrokerWebsite_StyleGuide     → broker_style_guide (brand palette: 4 colors + 2 fonts)
--   BrokerWebsite_StyleManagement / AgentWebsite_StyleManagement
--                                → style_settings (selected preset + 6 custom colors + font)
-- ============================================================

-- Broker brand guide (4 brand colors + 2 fonts — distinct from preset selection)
-- SetStyleGuide in legacy does DELETE + INSERT; in Velocity use ON CONFLICT DO UPDATE
CREATE TABLE IF NOT EXISTS website_studio.broker_style_guide (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id          uuid        NOT NULL,
  primary_color   text,
  secondary_color text,
  tertiary_color  text,
  accent_color    text,
  primary_font    text,
  secondary_font  text,
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_broker_style_guide_org FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT uq_broker_style_guide_org UNIQUE (org_id)
);
CREATE TRIGGER set_broker_style_guide_updated_at
  BEFORE UPDATE ON website_studio.broker_style_guide
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();

-- Color + font selection (one row per org/user)
-- color_set: name of the active preset (e.g. "SIR Blue & Gray - Modern")
-- 6 individual color overrides let user deviate from the preset
CREATE TABLE IF NOT EXISTS website_studio.style_settings (
  id                uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type      website_studio.website_type NOT NULL,
  org_id            uuid,
  app_user_id       uuid,
  -- Active preset identifier
  color_set         text,
  -- 6 individual color overrides
  primary_color     text,
  secondary_color   text,
  background_accent text,
  section_title     text,
  header_text       text,
  header_background text,
  -- Font selection (comma-separated font names from font catalog)
  fonts             text,
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_style_settings_org
    FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT fk_style_settings_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id),
  CONSTRAINT chk_style_settings_owner CHECK (
    (org_id IS NOT NULL AND app_user_id IS NULL     AND website_type = 'broker') OR
    (org_id IS NOT NULL AND app_user_id IS NOT NULL AND website_type = 'agent')
  ),
  CONSTRAINT uq_style_settings_broker UNIQUE (org_id),
  CONSTRAINT uq_style_settings_agent  UNIQUE (app_user_id)
);
CREATE INDEX IF NOT EXISTS idx_style_settings_org      ON website_studio.style_settings (org_id);
CREATE INDEX IF NOT EXISTS idx_style_settings_app_user ON website_studio.style_settings (app_user_id);

CREATE TRIGGER set_style_settings_updated_at
  BEFORE UPDATE ON website_studio.style_settings
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();

-- Style section designer state (page-builder visual config JSON blob)
-- Agent: falls back to global row (app_user_id IS NULL) if no agent-specific row
CREATE TABLE IF NOT EXISTS website_studio.style_sections (
  id            uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type  website_studio.website_type NOT NULL,
  org_id        uuid,
  app_user_id   uuid,
  style_section jsonb,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_style_sections_org
    FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT fk_style_sections_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id),
  CONSTRAINT chk_style_sections_owner CHECK (
    (org_id IS NOT NULL AND app_user_id IS NULL     AND website_type = 'broker') OR
    (org_id IS NOT NULL AND app_user_id IS NOT NULL AND website_type = 'agent')  OR
    (org_id IS NULL     AND app_user_id IS NULL     AND website_type = 'agent')  -- global default (IdAppUser=0)
  ),
  CONSTRAINT uq_style_sections_broker UNIQUE (org_id),
  CONSTRAINT uq_style_sections_agent  UNIQUE (app_user_id)
);
CREATE INDEX IF NOT EXISTS idx_style_sections_org      ON website_studio.style_sections (org_id);
CREATE INDEX IF NOT EXISTS idx_style_sections_app_user ON website_studio.style_sections (app_user_id);

CREATE TRIGGER set_style_sections_updated_at
  BEFORE UPDATE ON website_studio.style_sections
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ============================================================
-- SECTION 5: SEO SETTINGS
-- Broker: 7 page types (home, search, listing, agent-results, agent-profile, office-results, office-profile)
-- Agent: 4 page types (home, search, listing, agent-profile)
-- GetDefaultSEO injects org name + state into placeholder templates at query time (API concern).
-- SaveSEO writes to change_log for agents; broker also writes to change_log.
-- ============================================================

CREATE TABLE IF NOT EXISTS website_studio.broker_seo_settings (
  id                           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                       uuid        NOT NULL,
  home_page_title              text,
  home_page_description        text,
  search_results_title         text,
  search_results_description   text,
  listing_details_title        text,
  listing_details_description  text,
  agent_results_title          text,
  agent_results_description    text,
  agent_profile_title          text,
  agent_profile_description    text,
  office_results_title         text,
  office_results_description   text,
  office_profile_title         text,
  office_profile_description   text,
  updated_at                   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_broker_seo_org FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT uq_broker_seo_org UNIQUE (org_id)
);
CREATE TRIGGER set_broker_seo_updated_at
  BEFORE UPDATE ON website_studio.broker_seo_settings
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();

-- System-wide SEO defaults with placeholder tokens (no owner, single global row per IdWebsite=0)
CREATE TABLE IF NOT EXISTS website_studio.broker_seo_defaults (
  id                           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  home_page_title              text,
  home_page_description        text,
  search_results_title         text,
  search_results_description   text,
  listing_details_title        text,
  listing_details_description  text,
  agent_results_title          text,
  agent_results_description    text,
  agent_profile_title          text,
  agent_profile_description    text,
  office_results_title         text,
  office_results_description   text,
  office_profile_title         text,
  office_profile_description   text,
  updated_at                   timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER set_broker_seo_defaults_updated_at
  BEFORE UPDATE ON website_studio.broker_seo_defaults
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();

CREATE TABLE IF NOT EXISTS website_studio.agent_seo_settings (
  id                           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  app_user_id                  uuid        NOT NULL,
  home_page_title              text,
  home_page_description        text,
  search_results_title         text,
  search_results_description   text,
  listing_details_title        text,
  listing_details_description  text,
  agent_profile_title          text,
  agent_profile_description    text,
  updated_at                   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_agent_seo_app_user FOREIGN KEY (app_user_id) REFERENCES app_users (id),
  CONSTRAINT uq_agent_seo_app_user UNIQUE (app_user_id)
);
CREATE TRIGGER set_agent_seo_updated_at
  BEFORE UPDATE ON website_studio.agent_seo_settings
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();

-- Agent SEO global defaults (IdAppUser=0 row in legacy)
CREATE TABLE IF NOT EXISTS website_studio.agent_seo_defaults (
  id                           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  home_page_title              text,
  home_page_description        text,
  search_results_title         text,
  search_results_description   text,
  listing_details_title        text,
  listing_details_description  text,
  agent_profile_title          text,
  agent_profile_description    text,
  updated_at                   timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER set_agent_seo_defaults_updated_at
  BEFORE UPDATE ON website_studio.agent_seo_defaults
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ============================================================
-- SECTION 6: GOOGLE SETTINGS (broker only)
-- Three separate Get/Save SPs in legacy but all read from one table.
-- Google setting changes do NOT write to change_log (intentional in legacy —
-- analytics/tracking IDs are not "website design" changes).
-- ============================================================

CREATE TABLE IF NOT EXISTS website_studio.google_settings (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id           uuid        NOT NULL,
  analytics_tag_id text,
  tag_manager_id   text,
  maps_api_key     text,
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_google_settings_org FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT uq_google_settings_org UNIQUE (org_id)
);
CREATE TRIGGER set_google_settings_updated_at
  BEFORE UPDATE ON website_studio.google_settings
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ============================================================
-- SECTION 7: DOMAIN & SSL
-- ============================================================

-- Broker domain config (one row per org)
-- ssl_cert_filename / ssl_cert_filepath: confirmed from usp_CRM_BrokerWebsite_GetDomain SP
CREATE TABLE IF NOT EXISTS website_studio.broker_domain_settings (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id             uuid        NOT NULL,
  domain_name        text,
  is_own_domain      boolean     NOT NULL DEFAULT false,
  is_ssl_enabled     boolean     NOT NULL DEFAULT false,
  ssl_cert_filename  text,
  ssl_cert_filepath  text,
  is_ssl_added       boolean     NOT NULL DEFAULT false,
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_broker_domain_org FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT uq_broker_domain_org UNIQUE (org_id)
);
CREATE TRIGGER set_broker_domain_updated_at
  BEFORE UPDATE ON website_studio.broker_domain_settings
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();

-- Broker SSL certificate requests
CREATE TABLE IF NOT EXISTS website_studio.broker_ssl_requests (
  id                uuid                             PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id            uuid                             NOT NULL,
  app_user_id       uuid                             NOT NULL,
  domain_name       text                             NOT NULL,
  has_ssl_cert      boolean                          NOT NULL DEFAULT false,
  is_own_domain     boolean                          NOT NULL DEFAULT false,
  stripe_session_id text,
  subscription_id   text,
  process_status    website_studio.ssl_process_status NOT NULL DEFAULT 'pending',
  requested_at      timestamptz                      NOT NULL DEFAULT now(),
  CONSTRAINT fk_broker_ssl_org
    FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT fk_broker_ssl_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_broker_ssl_org      ON website_studio.broker_ssl_requests (org_id);
CREATE INDEX IF NOT EXISTS idx_broker_ssl_app_user ON website_studio.broker_ssl_requests (app_user_id);

-- Agent domain purchase requests (AgentWebsite_Domain_Request in legacy)
-- SaveDomain also writes AppUser.DomainName and triggers email notifications via mailer
CREATE TABLE IF NOT EXISTS website_studio.agent_domain_requests (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  app_user_id       uuid        NOT NULL,
  domain_name       text,
  has_ssl_cert      boolean     NOT NULL DEFAULT false,
  is_own_domain     boolean     NOT NULL DEFAULT false,
  stripe_session_id text,
  subscription_id   text,
  process_status    integer     NOT NULL DEFAULT 0,
  requested_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_agent_domain_app_user FOREIGN KEY (app_user_id) REFERENCES app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_domain_app_user ON website_studio.agent_domain_requests (app_user_id);

-- Agent SSL certificate requests
CREATE TABLE IF NOT EXISTS website_studio.agent_ssl_requests (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_request_id uuid,
  app_user_id       uuid        NOT NULL,
  domain_name       text        NOT NULL,
  subscription_id   text,
  process_status    integer     NOT NULL DEFAULT 0,
  retry_status      boolean     NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now(),
  completed_at      timestamptz,
  CONSTRAINT fk_agent_ssl_domain_request
    FOREIGN KEY (domain_request_id) REFERENCES website_studio.agent_domain_requests (id),
  CONSTRAINT fk_agent_ssl_app_user FOREIGN KEY (app_user_id) REFERENCES app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_ssl_app_user ON website_studio.agent_ssl_requests (app_user_id);

-- Agent domain renewals
CREATE TABLE IF NOT EXISTS website_studio.agent_domain_renewals (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  app_user_id uuid        NOT NULL,
  domain_name text        NOT NULL,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_agent_renewals_app_user FOREIGN KEY (app_user_id) REFERENCES app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_renewals_app_user ON website_studio.agent_domain_renewals (app_user_id);


-- ============================================================
-- SECTION 8: BROKER-SPECIFIC SETTINGS (singleton per org)
-- ============================================================

CREATE TABLE IF NOT EXISTS website_studio.broker_address (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid        NOT NULL,
  address    text,
  city       text,
  state      text,
  zipcode    text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_broker_address_org FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT uq_broker_address_org UNIQUE (org_id)
);
CREATE TRIGGER set_broker_address_updated_at
  BEFORE UPDATE ON website_studio.broker_address
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();

CREATE TABLE IF NOT EXISTS website_studio.broker_footer (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid        NOT NULL,
  footer_text text,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_broker_footer_org FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT uq_broker_footer_org UNIQUE (org_id)
);
CREATE TRIGGER set_broker_footer_updated_at
  BEFORE UPDATE ON website_studio.broker_footer
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();

CREATE TABLE IF NOT EXISTS website_studio.broker_setup_status (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id           uuid        NOT NULL,
  is_completed     boolean     NOT NULL DEFAULT false,
  completed_at     timestamptz,
  CONSTRAINT fk_broker_setup_org FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT uq_broker_setup_org UNIQUE (org_id)
);

CREATE TABLE IF NOT EXISTS website_studio.broker_trial_periods (
  id                    uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                uuid        NOT NULL,
  app_user_id           uuid        NOT NULL,
  trial_start_at        timestamptz NOT NULL,
  trial_end_at          timestamptz NOT NULL,
  is_payment_completed  boolean     NOT NULL DEFAULT false,
  is_website_visited    boolean     NOT NULL DEFAULT false,
  created_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_trial_org      FOREIGN KEY (org_id)      REFERENCES organizations (id),
  CONSTRAINT fk_trial_app_user FOREIGN KEY (app_user_id) REFERENCES app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_trial_periods_org      ON website_studio.broker_trial_periods (org_id);
CREATE INDEX IF NOT EXISTS idx_trial_periods_app_user ON website_studio.broker_trial_periods (app_user_id);


-- ============================================================
-- SECTION 9: NAVIGATION / PAGE MANAGER
-- Both broker and agent navigation is stored in AgentWebsite_PageManager in legacy
-- (broker uses the admin user's IdAppUser as the key).
-- In Velocity: org_id for broker, app_user_id for agent.
-- Agent: global default row exists (IdAppUser=0 → app_user_id IS NULL).
-- ============================================================

CREATE TABLE IF NOT EXISTS website_studio.navigation (
  id                      uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type            website_studio.website_type NOT NULL,
  org_id                  uuid,
  app_user_id             uuid,
  current_pages           jsonb,                     -- page tree JSON
  are_service_areas_valid boolean                    NOT NULL DEFAULT true,
  updated_at              timestamptz                NOT NULL DEFAULT now(),
  CONSTRAINT fk_navigation_org
    FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT fk_navigation_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id),
  CONSTRAINT chk_navigation_owner CHECK (
    (org_id IS NOT NULL AND app_user_id IS NULL     AND website_type = 'broker') OR
    (org_id IS NULL     AND app_user_id IS NOT NULL AND website_type = 'agent')  OR
    (org_id IS NULL     AND app_user_id IS NULL     AND website_type = 'agent')  -- global default (IdAppUser=0)
  ),
  CONSTRAINT uq_navigation_broker UNIQUE (org_id),
  CONSTRAINT uq_navigation_agent  UNIQUE (app_user_id)
);
CREATE INDEX IF NOT EXISTS idx_navigation_org      ON website_studio.navigation (org_id);
CREATE INDEX IF NOT EXISTS idx_navigation_app_user ON website_studio.navigation (app_user_id);

CREATE TRIGGER set_navigation_updated_at
  BEFORE UPDATE ON website_studio.navigation
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ============================================================
-- SECTION 10: CUSTOM PAGES
-- Hard delete in legacy (both broker and agent). No is_deleted column.
-- Both have a Uuid field (NVARCHAR) in legacy — in Velocity, our UUID PK IS the uuid.
-- Broker delete writes to change_log; agent content mutations all write to change_log.
-- ============================================================

CREATE TABLE IF NOT EXISTS website_studio.custom_pages (
  id               uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type     website_studio.website_type NOT NULL,
  org_id           uuid,
  app_user_id      uuid,
  -- Common
  title            text,
  content          text,                       -- HTML body
  is_enabled       boolean                     NOT NULL DEFAULT true,
  preview_url      text,
  meta             jsonb,
  -- Agent-specific
  slug             text,
  sort_order       integer,
  is_placeholder   boolean,
  is_fixed_section boolean,
  original_order   integer,
  -- Timestamps
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_custom_pages_org
    FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT fk_custom_pages_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id),
  CONSTRAINT chk_custom_pages_owner CHECK (
    (org_id IS NOT NULL AND app_user_id IS NULL     AND website_type = 'broker') OR
    (org_id IS NOT NULL AND app_user_id IS NOT NULL AND website_type = 'agent')
  )
);
CREATE INDEX IF NOT EXISTS idx_custom_pages_org      ON website_studio.custom_pages (org_id);
CREATE INDEX IF NOT EXISTS idx_custom_pages_app_user ON website_studio.custom_pages (app_user_id);

CREATE TRIGGER set_custom_pages_updated_at
  BEFORE UPDATE ON website_studio.custom_pages
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ============================================================
-- SECTION 11: CAROUSEL
-- DisplayOption and Settings are separate tables in legacy;
-- unified here into carousel_display_options (AutoActivate merged in).
-- Global fallback: DisplayOption uses IdWebsite=0 if no org row exists.
-- GetSlides has a side-effect in legacy (sets TrialPeriod.IsVisited) —
-- that side effect is NOT reproduced here; track via a separate API event.
-- ============================================================

CREATE TABLE IF NOT EXISTS website_studio.carousel_slides (
  id                uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type      website_studio.website_type NOT NULL,
  org_id            uuid,
  app_user_id       uuid,
  listing_id        text,                       -- composite key e.g. "815-l-815-43_hlm169299"
  title             text,
  slide_type        text        NOT NULL,       -- 'listing'|'neighborhood'|'custom'|'video'|'plisting'
  image_url         text,
  click_through_url text,
  video_url         text,
  location          text,
  is_active         boolean     NOT NULL DEFAULT true,
  sort_order        integer     NOT NULL DEFAULT 0,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_carousel_slides_org
    FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT fk_carousel_slides_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id),
  CONSTRAINT chk_carousel_slides_owner CHECK (
    (org_id IS NOT NULL AND app_user_id IS NULL     AND website_type = 'broker') OR
    (org_id IS NOT NULL AND app_user_id IS NOT NULL AND website_type = 'agent')
  )
);
CREATE INDEX IF NOT EXISTS idx_carousel_slides_org
  ON website_studio.carousel_slides (org_id);
CREATE INDEX IF NOT EXISTS idx_carousel_slides_app_user
  ON website_studio.carousel_slides (app_user_id);
CREATE INDEX IF NOT EXISTS idx_carousel_slides_active
  ON website_studio.carousel_slides (org_id, app_user_id, is_active);
CREATE INDEX IF NOT EXISTS idx_carousel_slides_order
  ON website_studio.carousel_slides (org_id, app_user_id, sort_order);

CREATE TRIGGER set_carousel_slides_updated_at
  BEFORE UPDATE ON website_studio.carousel_slides
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();

-- Carousel display options + AutoActivate (merged from two legacy tables)
-- org_id IS NULL = global system default row (IdWebsite=0 in legacy)
CREATE TABLE IF NOT EXISTS website_studio.carousel_display_options (
  id                       uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type             website_studio.website_type NOT NULL,
  org_id                   uuid,
  app_user_id              uuid,
  active_media             text,
  show_listing_slides      text,
  show_neighborhood_slides text,
  show_custom_slides       text,
  auto_activate            boolean     NOT NULL DEFAULT false,
  auto_update_listings     boolean     NOT NULL DEFAULT false,
  randomize_order          boolean     NOT NULL DEFAULT false,
  updated_at               timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_carousel_display_org
    FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT fk_carousel_display_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id),
  CONSTRAINT chk_carousel_display_owner CHECK (
    (org_id IS NOT NULL AND app_user_id IS NULL     AND website_type = 'broker') OR
    (org_id IS NOT NULL AND app_user_id IS NOT NULL AND website_type = 'agent')  OR
    (org_id IS NULL     AND app_user_id IS NULL)                                  -- global default
  ),
  CONSTRAINT uq_carousel_display_broker UNIQUE (org_id),
  CONSTRAINT uq_carousel_display_agent  UNIQUE (app_user_id)
);
CREATE INDEX IF NOT EXISTS idx_carousel_display_org      ON website_studio.carousel_display_options (org_id);
CREATE INDEX IF NOT EXISTS idx_carousel_display_app_user ON website_studio.carousel_display_options (app_user_id);

CREATE TRIGGER set_carousel_display_updated_at
  BEFORE UPDATE ON website_studio.carousel_display_options
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();

-- Carousel feed settings (auto-listing tracking)
CREATE TABLE IF NOT EXISTS website_studio.carousel_settings (
  id                uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type      website_studio.website_type NOT NULL,
  org_id            uuid,
  app_user_id       uuid,
  auto_activate     boolean     NOT NULL DEFAULT false,
  feed_listing_ids  jsonb,                      -- array of listing ID strings
  has_new_listings  boolean     NOT NULL DEFAULT false,
  listings_added    boolean,                    -- agent only
  listings_removed  boolean,                    -- agent only
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_carousel_settings_org
    FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT fk_carousel_settings_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id),
  CONSTRAINT chk_carousel_settings_owner CHECK (
    (org_id IS NOT NULL AND app_user_id IS NULL     AND website_type = 'broker') OR
    (org_id IS NOT NULL AND app_user_id IS NOT NULL AND website_type = 'agent')
  ),
  CONSTRAINT uq_carousel_settings_broker UNIQUE (org_id),
  CONSTRAINT uq_carousel_settings_agent  UNIQUE (app_user_id)
);
CREATE INDEX IF NOT EXISTS idx_carousel_settings_org      ON website_studio.carousel_settings (org_id);
CREATE INDEX IF NOT EXISTS idx_carousel_settings_app_user ON website_studio.carousel_settings (app_user_id);

CREATE TRIGGER set_carousel_settings_updated_at
  BEFORE UPDATE ON website_studio.carousel_settings
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ============================================================
-- SECTION 12: TESTIMONIALS
-- Hard delete (no is_deleted). Deletes write to change_log.
-- ============================================================

CREATE TABLE IF NOT EXISTS website_studio.testimonials (
  id           uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type website_studio.website_type NOT NULL,
  org_id       uuid,
  app_user_id  uuid        NOT NULL,
  name         text        NOT NULL,
  comment      text        NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_testimonials_org
    FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT fk_testimonials_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_testimonials_org      ON website_studio.testimonials (org_id);
CREATE INDEX IF NOT EXISTS idx_testimonials_app_user ON website_studio.testimonials (app_user_id);

CREATE TRIGGER set_testimonials_updated_at
  BEFORE UPDATE ON website_studio.testimonials
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ============================================================
-- SECTION 13: PRESS
-- Hard delete (no is_deleted). Deletes write to change_log.
-- ============================================================

CREATE TABLE IF NOT EXISTS website_studio.press (
  id           uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type website_studio.website_type NOT NULL,
  org_id       uuid,
  app_user_id  uuid        NOT NULL,
  title        text        NOT NULL,
  image_url    text,
  description  text        NOT NULL,
  source       text,
  url          text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_press_org
    FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT fk_press_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_press_org      ON website_studio.press (org_id);
CREATE INDEX IF NOT EXISTS idx_press_app_user ON website_studio.press (app_user_id);

CREATE TRIGGER set_press_updated_at
  BEFORE UPDATE ON website_studio.press
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ============================================================
-- SECTION 14: PUBLISHING & LIFECYCLE
-- Broker: BrokerWebsite_Publish_Log (PublishDate) + BrokerWebsite_Launch_Log
-- Agent: AppUser.AgentWebsiteLastPublishedDate (denormalized) — in Velocity use agent_publish_log.published_at
-- IsWebsiteLaunched: EXISTS(launch_log) OR has active trial period
-- ============================================================

CREATE TABLE IF NOT EXISTS website_studio.broker_publish_log (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid        NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_broker_publish_org FOREIGN KEY (org_id) REFERENCES organizations (id)
);
CREATE INDEX IF NOT EXISTS idx_broker_publish_org ON website_studio.broker_publish_log (org_id);

CREATE TABLE IF NOT EXISTS website_studio.broker_launch_log (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid        NOT NULL,
  launched_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_broker_launch_org FOREIGN KEY (org_id) REFERENCES organizations (id)
);
CREATE INDEX IF NOT EXISTS idx_broker_launch_org ON website_studio.broker_launch_log (org_id);

-- Agent website activations
CREATE TABLE IF NOT EXISTS website_studio.agent_activations (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id            uuid        NOT NULL,
  app_user_id       uuid        NOT NULL,
  agent_external_id text,
  is_active         boolean     NOT NULL DEFAULT true,
  is_team           boolean     NOT NULL DEFAULT false,
  activated_at      timestamptz NOT NULL DEFAULT now(),
  deactivated_at    timestamptz,
  CONSTRAINT fk_agent_activations_org
    FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT fk_agent_activations_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_activations_org      ON website_studio.agent_activations (org_id);
CREATE INDEX IF NOT EXISTS idx_agent_activations_app_user ON website_studio.agent_activations (app_user_id);

-- Agent publish log (replaces AppUser.AgentWebsiteLastPublishedDate denormalization)
CREATE TABLE IF NOT EXISTS website_studio.agent_publish_log (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id            uuid        NOT NULL,
  app_user_id       uuid        NOT NULL,
  agent_external_id text,
  is_synced         boolean     NOT NULL DEFAULT false,
  published_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_agent_publish_org
    FOREIGN KEY (org_id) REFERENCES organizations (id),
  CONSTRAINT fk_agent_publish_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_publish_org      ON website_studio.agent_publish_log (org_id);
CREATE INDEX IF NOT EXISTS idx_agent_publish_app_user ON website_studio.agent_publish_log (app_user_id);


-- ============================================================
-- SECTION 15: AGENT-ONLY CONTENT (no broker equivalent)
-- ============================================================

-- Content display format options (which widgets to show + layout)
CREATE TABLE IF NOT EXISTS website_studio.agent_content_display (
  id                    uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  app_user_id           uuid        NOT NULL,
  content_format        text,
  show_agent_profile    text,
  show_custom_tiles     text,
  show_property_widgets text,
  show_custom_content   text,
  updated_at            timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_agent_content_display_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id),
  CONSTRAINT uq_agent_content_display_app_user UNIQUE (app_user_id)
);
CREATE TRIGGER set_agent_content_display_updated_at
  BEFORE UPDATE ON website_studio.agent_content_display
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();

-- Content sections (page layout sections: enabled/disabled/ordered)
CREATE TABLE IF NOT EXISTS website_studio.agent_content_sections (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  app_user_id    uuid        NOT NULL,
  title          text,
  slug           text,
  preview_image  text,
  sort_order     integer,
  original_order integer,
  is_placeholder boolean     NOT NULL DEFAULT false,
  is_fixed       boolean     NOT NULL DEFAULT false,
  is_enabled     boolean     NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_agent_content_sections_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_content_sections_app_user
  ON website_studio.agent_content_sections (app_user_id);

CREATE TRIGGER set_agent_content_sections_updated_at
  BEFORE UPDATE ON website_studio.agent_content_sections
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();

-- Content format sections (widget→section active mapping)
CREATE TABLE IF NOT EXISTS website_studio.agent_content_format_sections (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  app_user_id       uuid        NOT NULL,
  default_widget_id integer,
  is_active         boolean     NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_agent_format_sections_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_format_sections_app_user
  ON website_studio.agent_content_format_sections (app_user_id);

-- Custom clickable image tiles
CREATE TABLE IF NOT EXISTS website_studio.agent_custom_tiles (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  app_user_id uuid        NOT NULL,
  title       text,
  url         text,
  image_url   text,
  sort_order  integer,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_agent_custom_tiles_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_custom_tiles_app_user
  ON website_studio.agent_custom_tiles (app_user_id);

CREATE TRIGGER set_agent_custom_tiles_updated_at
  BEFORE UPDATE ON website_studio.agent_custom_tiles
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();

-- Property listing widgets
CREATE TABLE IF NOT EXISTS website_studio.agent_property_widgets (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  app_user_id      uuid        NOT NULL,
  title            text,
  widget_title     text,
  rows             integer,
  sort_order_type  text        NOT NULL DEFAULT 'priceHigh',
  display_listings text        NOT NULL DEFAULT 'allListings',
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_agent_property_widgets_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_property_widgets_app_user
  ON website_studio.agent_property_widgets (app_user_id);

CREATE TRIGGER set_agent_property_widgets_updated_at
  BEFORE UPDATE ON website_studio.agent_property_widgets
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();

-- Custom HTML content blocks
CREATE TABLE IF NOT EXISTS website_studio.agent_custom_content (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  app_user_id  uuid        NOT NULL,
  title        text,
  content      text,
  preview_text text,
  sort_index   integer,
  is_enabled   boolean     NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_agent_custom_content_app_user
    FOREIGN KEY (app_user_id) REFERENCES app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_custom_content_app_user
  ON website_studio.agent_custom_content (app_user_id);

CREATE TRIGGER set_agent_custom_content_updated_at
  BEFORE UPDATE ON website_studio.agent_custom_content
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ============================================================
-- SCHEMA MIGRATIONS
-- ============================================================

INSERT INTO schema_migrations (version, applied_at)
VALUES ('website_studio_v1_initial_schema', now())
ON CONFLICT (version) DO NOTHING;

COMMIT;
