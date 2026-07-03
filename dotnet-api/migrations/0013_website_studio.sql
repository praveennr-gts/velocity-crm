-- 0013_website_studio.sql
-- Website Studio schema: broker and agent website builder.
-- 43 tables replacing 101 legacy MSSQL BrokerWebsite_* / AgentWebsite_* tables.
-- Schema fully derived from SP audit of all 11 legacy sections.

BEGIN;

-- ─── Schema ───────────────────────────────────────────────────────────────────

CREATE SCHEMA IF NOT EXISTS website_studio;

-- ─── updated_at trigger function ──────────────────────────────────────────────

CREATE OR REPLACE FUNCTION website_studio.set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ─── Enums ────────────────────────────────────────────────────────────────────

DO $$ BEGIN
  CREATE TYPE website_studio.website_type AS ENUM ('broker', 'agent');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE website_studio.ssl_process_status AS ENUM ('pending', 'processing', 'completed', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;


-- ─── 1. Template categories ───────────────────────────────────────────────────
-- FK target for homepage_templates.category_id.
-- Broker and agent have separate category tables in legacy.
-- org_id IS NULL = global system categories.

CREATE TABLE IF NOT EXISTS website_studio.template_categories (
  id           uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type website_studio.website_type NOT NULL,
  org_id       uuid,
  name         text                        NOT NULL,
  sort_order   integer                     NOT NULL DEFAULT 0,
  CONSTRAINT fk_template_categories_org FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT uq_template_categories UNIQUE (website_type, org_id, name)
);
CREATE INDEX IF NOT EXISTS idx_template_categories_type_org
  ON website_studio.template_categories (website_type, org_id);


-- ─── 2. Color collections ─────────────────────────────────────────────────────
-- Broker and agent have separate collection tables in legacy.
-- org_id IS NULL = global; set = org-specific override.

CREATE TABLE IF NOT EXISTS website_studio.color_collections (
  id           uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type website_studio.website_type NOT NULL,
  org_id       uuid,
  name         text                        NOT NULL,
  created_at   timestamptz                 NOT NULL DEFAULT now(),
  CONSTRAINT fk_color_collections_org FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT uq_color_collections UNIQUE (website_type, org_id, name)
);
CREATE INDEX IF NOT EXISTS idx_color_collections_type_org
  ON website_studio.color_collections (website_type, org_id);


-- ─── 3. Header styles ─────────────────────────────────────────────────────────
-- Always global — SPs always query IdWebsite=0. No org override.

CREATE TABLE IF NOT EXISTS website_studio.header_styles (
  id           uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type website_studio.website_type NOT NULL,
  name         text                        NOT NULL,
  created_at   timestamptz                 NOT NULL DEFAULT now(),
  CONSTRAINT uq_header_styles UNIQUE (website_type, name)
);


-- ─── 4. Preset colors ─────────────────────────────────────────────────────────
-- Matrix of collection × header style.
-- color_set: { primary, secondary, background_accent, section_title, header_text, header_background }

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


-- ─── 5. Video regions + slides ────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS website_studio.video_regions (
  id               uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  name             text                        NOT NULL,
  website_type     website_studio.website_type NOT NULL,
  account_group_id integer,
  created_at       timestamptz                 NOT NULL DEFAULT now()
);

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


-- ─── 6. Font catalog ──────────────────────────────────────────────────────────
-- Configuration lookup (not user selections). Broker and agent have separate tables in legacy.
-- org_id IS NULL = global; set = org-specific override.

CREATE TABLE IF NOT EXISTS website_studio.fonts (
  id           uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type website_studio.website_type NOT NULL,
  org_id       uuid,
  name         text                        NOT NULL,
  url          text,
  font_type    text,
  created_at   timestamptz                 NOT NULL DEFAULT now(),
  CONSTRAINT fk_fonts_org FOREIGN KEY (org_id) REFERENCES public.organizations (id)
);
CREATE INDEX IF NOT EXISTS idx_fonts_type_org ON website_studio.fonts (website_type, org_id);


-- ─── 7. Agent default payload ─────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS website_studio.agent_default_payload (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  payload    jsonb       NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_agent_default_payload_updated_at
  BEFORE UPDATE ON website_studio.agent_default_payload
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 8. Change log ────────────────────────────────────────────────────────────
-- Every mutating SP writes here. Drives the publish button state:
--   HasWebsiteChangedSincePublish = EXISTS(is_published=false) OR NOT EXISTS(any row)

CREATE TABLE IF NOT EXISTS website_studio.change_log (
  id           uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type website_studio.website_type NOT NULL,
  org_id       uuid,
  app_user_id  uuid,
  changed_at   timestamptz                 NOT NULL DEFAULT now(),
  is_published boolean                     NOT NULL DEFAULT false,
  CONSTRAINT fk_change_log_org      FOREIGN KEY (org_id)      REFERENCES public.organizations (id),
  CONSTRAINT fk_change_log_app_user FOREIGN KEY (app_user_id) REFERENCES public.app_users (id),
  CONSTRAINT chk_change_log_owner CHECK (
    (org_id IS NOT NULL AND app_user_id IS NULL     AND website_type = 'broker') OR
    (org_id IS NULL     AND app_user_id IS NOT NULL AND website_type = 'agent')
  )
);
CREATE INDEX IF NOT EXISTS idx_change_log_broker_unpublished
  ON website_studio.change_log (org_id, is_published)
  WHERE website_type = 'broker' AND is_published = false;
CREATE INDEX IF NOT EXISTS idx_change_log_agent_unpublished
  ON website_studio.change_log (app_user_id, is_published)
  WHERE website_type = 'agent' AND is_published = false;


-- ─── 9. Homepage templates ────────────────────────────────────────────────────
-- Global (org_id IS NULL, app_user_id IS NULL), broker, or agent-owned.
-- is_user_theme: always true on user-created templates (legacy hardcodes UserTheme=1).
-- Three-tier agent resolution logic lives in the repository, not SQL.

CREATE TABLE IF NOT EXISTS website_studio.homepage_templates (
  id              uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type    website_studio.website_type NOT NULL,
  org_id          uuid,
  app_user_id     uuid,
  title           text                        NOT NULL,
  category_id     uuid,
  primary_color   text,
  secondary_color text,
  tertiary_color  text,
  accent_color    text,
  primary_font    text,
  secondary_font  text,
  sections        jsonb,
  preview_image   text,
  is_user_theme   boolean                     NOT NULL DEFAULT true,
  is_active       boolean                     NOT NULL DEFAULT false,
  is_deleted      boolean                     NOT NULL DEFAULT false,
  created_at      timestamptz                 NOT NULL DEFAULT now(),
  updated_at      timestamptz                 NOT NULL DEFAULT now(),
  activated_at    timestamptz,
  CONSTRAINT fk_homepage_templates_org
    FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT fk_homepage_templates_app_user
    FOREIGN KEY (app_user_id) REFERENCES public.app_users (id),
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
CREATE TRIGGER trg_homepage_templates_updated_at
  BEFORE UPDATE ON website_studio.homepage_templates
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 10. Broker style guide ───────────────────────────────────────────────────
-- BrokerWebsite_StyleGuide: brand palette (4 colors + 2 fonts).
-- Distinct from style_settings (preset selection + 6 custom color overrides).
-- SetStyleGuide does DELETE+INSERT in legacy; in Velocity use ON CONFLICT DO UPDATE.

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
  CONSTRAINT fk_broker_style_guide_org FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT uq_broker_style_guide_org UNIQUE (org_id)
);
CREATE TRIGGER trg_broker_style_guide_updated_at
  BEFORE UPDATE ON website_studio.broker_style_guide
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 11. Style settings ───────────────────────────────────────────────────────
-- BrokerWebsite_StyleManagement / AgentWebsite_StyleManagement.
-- Stores selected preset name + 6 individual color overrides + font selection.

CREATE TABLE IF NOT EXISTS website_studio.style_settings (
  id                uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type      website_studio.website_type NOT NULL,
  org_id            uuid,
  app_user_id       uuid,
  color_set         text,
  primary_color     text,
  secondary_color   text,
  background_accent text,
  section_title     text,
  header_text       text,
  header_background text,
  fonts             text,
  updated_at        timestamptz                 NOT NULL DEFAULT now(),
  CONSTRAINT fk_style_settings_org
    FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT fk_style_settings_app_user
    FOREIGN KEY (app_user_id) REFERENCES public.app_users (id),
  CONSTRAINT chk_style_settings_owner CHECK (
    (org_id IS NOT NULL AND app_user_id IS NULL     AND website_type = 'broker') OR
    (org_id IS NOT NULL AND app_user_id IS NOT NULL AND website_type = 'agent')
  ),
  CONSTRAINT uq_style_settings_broker UNIQUE (org_id),
  CONSTRAINT uq_style_settings_agent  UNIQUE (app_user_id)
);
CREATE INDEX IF NOT EXISTS idx_style_settings_org      ON website_studio.style_settings (org_id);
CREATE INDEX IF NOT EXISTS idx_style_settings_app_user ON website_studio.style_settings (app_user_id);
CREATE TRIGGER trg_style_settings_updated_at
  BEFORE UPDATE ON website_studio.style_settings
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 12. Style sections ───────────────────────────────────────────────────────
-- Page-builder visual config stored as a JSON blob.
-- Agent: falls back to global row (app_user_id IS NULL) if no agent-specific row exists.

CREATE TABLE IF NOT EXISTS website_studio.style_sections (
  id            uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type  website_studio.website_type NOT NULL,
  org_id        uuid,
  app_user_id   uuid,
  style_section jsonb,
  updated_at    timestamptz                 NOT NULL DEFAULT now(),
  CONSTRAINT fk_style_sections_org
    FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT fk_style_sections_app_user
    FOREIGN KEY (app_user_id) REFERENCES public.app_users (id),
  CONSTRAINT chk_style_sections_owner CHECK (
    (org_id IS NOT NULL AND app_user_id IS NULL     AND website_type = 'broker') OR
    (org_id IS NULL     AND app_user_id IS NOT NULL AND website_type = 'agent')  OR
    (org_id IS NULL     AND app_user_id IS NULL     AND website_type = 'agent')
  ),
  CONSTRAINT uq_style_sections_broker UNIQUE (org_id),
  CONSTRAINT uq_style_sections_agent  UNIQUE (app_user_id)
);
CREATE INDEX IF NOT EXISTS idx_style_sections_org      ON website_studio.style_sections (org_id);
CREATE INDEX IF NOT EXISTS idx_style_sections_app_user ON website_studio.style_sections (app_user_id);
CREATE TRIGGER trg_style_sections_updated_at
  BEFORE UPDATE ON website_studio.style_sections
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 13. Broker SEO settings ──────────────────────────────────────────────────
-- 7 page types: home, search, listing, agent-results, agent-profile, office-results, office-profile.
-- GetDefaultSEO substitutes "MAIN LOCATION" and "Company Name" at query time (API concern).

CREATE TABLE IF NOT EXISTS website_studio.broker_seo_settings (
  id                          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                      uuid        NOT NULL,
  home_page_title             text,
  home_page_description       text,
  search_results_title        text,
  search_results_description  text,
  listing_details_title       text,
  listing_details_description text,
  agent_results_title         text,
  agent_results_description   text,
  agent_profile_title         text,
  agent_profile_description   text,
  office_results_title        text,
  office_results_description  text,
  office_profile_title        text,
  office_profile_description  text,
  updated_at                  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_broker_seo_org FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT uq_broker_seo_org UNIQUE (org_id)
);
CREATE TRIGGER trg_broker_seo_updated_at
  BEFORE UPDATE ON website_studio.broker_seo_settings
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();

CREATE TABLE IF NOT EXISTS website_studio.broker_seo_defaults (
  id                          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  home_page_title             text,
  home_page_description       text,
  search_results_title        text,
  search_results_description  text,
  listing_details_title       text,
  listing_details_description text,
  agent_results_title         text,
  agent_results_description   text,
  agent_profile_title         text,
  agent_profile_description   text,
  office_results_title        text,
  office_results_description  text,
  office_profile_title        text,
  office_profile_description  text,
  updated_at                  timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_broker_seo_defaults_updated_at
  BEFORE UPDATE ON website_studio.broker_seo_defaults
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 14. Agent SEO settings ───────────────────────────────────────────────────
-- 4 page types: home, search, listing, agent-profile (no office pages).

CREATE TABLE IF NOT EXISTS website_studio.agent_seo_settings (
  id                          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  app_user_id                 uuid        NOT NULL,
  home_page_title             text,
  home_page_description       text,
  search_results_title        text,
  search_results_description  text,
  listing_details_title       text,
  listing_details_description text,
  agent_profile_title         text,
  agent_profile_description   text,
  updated_at                  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_agent_seo_app_user FOREIGN KEY (app_user_id) REFERENCES public.app_users (id),
  CONSTRAINT uq_agent_seo_app_user UNIQUE (app_user_id)
);
CREATE TRIGGER trg_agent_seo_updated_at
  BEFORE UPDATE ON website_studio.agent_seo_settings
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();

CREATE TABLE IF NOT EXISTS website_studio.agent_seo_defaults (
  id                          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  home_page_title             text,
  home_page_description       text,
  search_results_title        text,
  search_results_description  text,
  listing_details_title       text,
  listing_details_description text,
  agent_profile_title         text,
  agent_profile_description   text,
  updated_at                  timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER trg_agent_seo_defaults_updated_at
  BEFORE UPDATE ON website_studio.agent_seo_defaults
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 15. Google settings (broker only) ───────────────────────────────────────
-- Three separate Get/Save SPs in legacy but one table.
-- Google changes intentionally do NOT write to change_log.

CREATE TABLE IF NOT EXISTS website_studio.google_settings (
  id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id           uuid        NOT NULL,
  analytics_tag_id text,
  tag_manager_id   text,
  maps_api_key     text,
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_google_settings_org FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT uq_google_settings_org UNIQUE (org_id)
);
CREATE TRIGGER trg_google_settings_updated_at
  BEFORE UPDATE ON website_studio.google_settings
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 16. Broker domain settings ───────────────────────────────────────────────
-- ssl_cert_filename / ssl_cert_filepath confirmed from usp_CRM_BrokerWebsite_GetDomain.
-- Domain changes do NOT write to change_log.

CREATE TABLE IF NOT EXISTS website_studio.broker_domain_settings (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id            uuid        NOT NULL,
  domain_name       text,
  is_own_domain     boolean     NOT NULL DEFAULT false,
  is_ssl_enabled    boolean     NOT NULL DEFAULT false,
  ssl_cert_filename text,
  ssl_cert_filepath text,
  is_ssl_added      boolean     NOT NULL DEFAULT false,
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_broker_domain_org FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT uq_broker_domain_org UNIQUE (org_id)
);
CREATE TRIGGER trg_broker_domain_updated_at
  BEFORE UPDATE ON website_studio.broker_domain_settings
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 17. Broker SSL requests ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS website_studio.broker_ssl_requests (
  id                uuid                              PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id            uuid                              NOT NULL,
  app_user_id       uuid                              NOT NULL,
  domain_name       text                              NOT NULL,
  has_ssl_cert      boolean                           NOT NULL DEFAULT false,
  is_own_domain     boolean                           NOT NULL DEFAULT false,
  stripe_session_id text,
  subscription_id   text,
  process_status    website_studio.ssl_process_status NOT NULL DEFAULT 'pending',
  requested_at      timestamptz                       NOT NULL DEFAULT now(),
  CONSTRAINT fk_broker_ssl_org      FOREIGN KEY (org_id)      REFERENCES public.organizations (id),
  CONSTRAINT fk_broker_ssl_app_user FOREIGN KEY (app_user_id) REFERENCES public.app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_broker_ssl_org      ON website_studio.broker_ssl_requests (org_id);
CREATE INDEX IF NOT EXISTS idx_broker_ssl_app_user ON website_studio.broker_ssl_requests (app_user_id);


-- ─── 18. Agent domain requests ────────────────────────────────────────────────
-- SaveDomain also writes AppUser.DomainName and triggers email via mailer.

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
  CONSTRAINT fk_agent_domain_app_user FOREIGN KEY (app_user_id) REFERENCES public.app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_domain_app_user ON website_studio.agent_domain_requests (app_user_id);


-- ─── 19. Agent SSL requests ───────────────────────────────────────────────────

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
  CONSTRAINT fk_agent_ssl_app_user FOREIGN KEY (app_user_id) REFERENCES public.app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_ssl_app_user ON website_studio.agent_ssl_requests (app_user_id);


-- ─── 20. Agent domain renewals ────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS website_studio.agent_domain_renewals (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  app_user_id uuid        NOT NULL,
  domain_name text        NOT NULL,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_agent_renewals_app_user FOREIGN KEY (app_user_id) REFERENCES public.app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_renewals_app_user ON website_studio.agent_domain_renewals (app_user_id);


-- ─── 21. Broker address ───────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS website_studio.broker_address (
  id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     uuid        NOT NULL,
  address    text,
  city       text,
  state      text,
  zipcode    text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_broker_address_org FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT uq_broker_address_org UNIQUE (org_id)
);
CREATE TRIGGER trg_broker_address_updated_at
  BEFORE UPDATE ON website_studio.broker_address
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 22. Broker footer ────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS website_studio.broker_footer (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid        NOT NULL,
  footer_text text,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_broker_footer_org FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT uq_broker_footer_org UNIQUE (org_id)
);
CREATE TRIGGER trg_broker_footer_updated_at
  BEFORE UPDATE ON website_studio.broker_footer
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 23. Broker setup status ──────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS website_studio.broker_setup_status (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid        NOT NULL,
  is_completed boolean     NOT NULL DEFAULT false,
  completed_at timestamptz,
  CONSTRAINT fk_broker_setup_org FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT uq_broker_setup_org UNIQUE (org_id)
);


-- ─── 24. Broker trial periods ─────────────────────────────────────────────────
-- IsWebsiteLaunched returns true if EXISTS(launch_log) OR has active unpaid trial.

CREATE TABLE IF NOT EXISTS website_studio.broker_trial_periods (
  id                   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id               uuid        NOT NULL,
  app_user_id          uuid        NOT NULL,
  trial_start_at       timestamptz NOT NULL,
  trial_end_at         timestamptz NOT NULL,
  is_payment_completed boolean     NOT NULL DEFAULT false,
  is_website_visited   boolean     NOT NULL DEFAULT false,
  created_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_trial_org      FOREIGN KEY (org_id)      REFERENCES public.organizations (id),
  CONSTRAINT fk_trial_app_user FOREIGN KEY (app_user_id) REFERENCES public.app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_trial_periods_org      ON website_studio.broker_trial_periods (org_id);
CREATE INDEX IF NOT EXISTS idx_trial_periods_app_user ON website_studio.broker_trial_periods (app_user_id);


-- ─── 25. Navigation ───────────────────────────────────────────────────────────
-- Both broker and agent use AgentWebsite_PageManager in legacy.
-- Agent: global default row allowed (app_user_id IS NULL, IdAppUser=0 in legacy).

CREATE TABLE IF NOT EXISTS website_studio.navigation (
  id                      uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type            website_studio.website_type NOT NULL,
  org_id                  uuid,
  app_user_id             uuid,
  current_pages           jsonb,
  are_service_areas_valid boolean                     NOT NULL DEFAULT true,
  updated_at              timestamptz                 NOT NULL DEFAULT now(),
  CONSTRAINT fk_navigation_org
    FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT fk_navigation_app_user
    FOREIGN KEY (app_user_id) REFERENCES public.app_users (id),
  CONSTRAINT chk_navigation_owner CHECK (
    (org_id IS NOT NULL AND app_user_id IS NULL     AND website_type = 'broker') OR
    (org_id IS NULL     AND app_user_id IS NOT NULL AND website_type = 'agent')  OR
    (org_id IS NULL     AND app_user_id IS NULL     AND website_type = 'agent')
  ),
  CONSTRAINT uq_navigation_broker UNIQUE (org_id),
  CONSTRAINT uq_navigation_agent  UNIQUE (app_user_id)
);
CREATE INDEX IF NOT EXISTS idx_navigation_org      ON website_studio.navigation (org_id);
CREATE INDEX IF NOT EXISTS idx_navigation_app_user ON website_studio.navigation (app_user_id);
CREATE TRIGGER trg_navigation_updated_at
  BEFORE UPDATE ON website_studio.navigation
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 26. Custom pages ─────────────────────────────────────────────────────────
-- Hard delete (no is_deleted). Both broker and agent deletes write to change_log.
-- Legacy has a Uuid string field; in Velocity the UUID PK serves that role.

CREATE TABLE IF NOT EXISTS website_studio.custom_pages (
  id               uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type     website_studio.website_type NOT NULL,
  org_id           uuid,
  app_user_id      uuid,
  title            text,
  content          text,
  is_enabled       boolean                     NOT NULL DEFAULT true,
  preview_url      text,
  meta             jsonb,
  slug             text,
  sort_order       integer,
  is_placeholder   boolean,
  is_fixed_section boolean,
  original_order   integer,
  created_at       timestamptz                 NOT NULL DEFAULT now(),
  updated_at       timestamptz                 NOT NULL DEFAULT now(),
  CONSTRAINT fk_custom_pages_org
    FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT fk_custom_pages_app_user
    FOREIGN KEY (app_user_id) REFERENCES public.app_users (id),
  CONSTRAINT chk_custom_pages_owner CHECK (
    (org_id IS NOT NULL AND app_user_id IS NULL     AND website_type = 'broker') OR
    (org_id IS NOT NULL AND app_user_id IS NOT NULL AND website_type = 'agent')
  )
);
CREATE INDEX IF NOT EXISTS idx_custom_pages_org      ON website_studio.custom_pages (org_id);
CREATE INDEX IF NOT EXISTS idx_custom_pages_app_user ON website_studio.custom_pages (app_user_id);
CREATE TRIGGER trg_custom_pages_updated_at
  BEFORE UPDATE ON website_studio.custom_pages
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 27. Carousel slides ──────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS website_studio.carousel_slides (
  id                uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type      website_studio.website_type NOT NULL,
  org_id            uuid,
  app_user_id       uuid,
  listing_id        text,
  title             text,
  slide_type        text                        NOT NULL,
  image_url         text,
  click_through_url text,
  video_url         text,
  location          text,
  is_active         boolean                     NOT NULL DEFAULT true,
  sort_order        integer                     NOT NULL DEFAULT 0,
  created_at        timestamptz                 NOT NULL DEFAULT now(),
  updated_at        timestamptz                 NOT NULL DEFAULT now(),
  CONSTRAINT fk_carousel_slides_org
    FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT fk_carousel_slides_app_user
    FOREIGN KEY (app_user_id) REFERENCES public.app_users (id),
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
CREATE TRIGGER trg_carousel_slides_updated_at
  BEFORE UPDATE ON website_studio.carousel_slides
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 28. Carousel display options ────────────────────────────────────────────
-- AutoActivate merged from BrokerWebsiteMediaCarousel_Settings into this table.
-- org_id IS NULL = global default row (IdWebsite=0 in legacy).

CREATE TABLE IF NOT EXISTS website_studio.carousel_display_options (
  id                       uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type             website_studio.website_type NOT NULL,
  org_id                   uuid,
  app_user_id              uuid,
  active_media             text,
  show_listing_slides      text,
  show_neighborhood_slides text,
  show_custom_slides       text,
  auto_activate            boolean                     NOT NULL DEFAULT false,
  auto_update_listings     boolean                     NOT NULL DEFAULT false,
  randomize_order          boolean                     NOT NULL DEFAULT false,
  updated_at               timestamptz                 NOT NULL DEFAULT now(),
  CONSTRAINT fk_carousel_display_org
    FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT fk_carousel_display_app_user
    FOREIGN KEY (app_user_id) REFERENCES public.app_users (id),
  CONSTRAINT chk_carousel_display_owner CHECK (
    (org_id IS NOT NULL AND app_user_id IS NULL     AND website_type = 'broker') OR
    (org_id IS NOT NULL AND app_user_id IS NOT NULL AND website_type = 'agent')  OR
    (org_id IS NULL     AND app_user_id IS NULL)
  ),
  CONSTRAINT uq_carousel_display_broker UNIQUE (org_id),
  CONSTRAINT uq_carousel_display_agent  UNIQUE (app_user_id)
);
CREATE INDEX IF NOT EXISTS idx_carousel_display_org      ON website_studio.carousel_display_options (org_id);
CREATE INDEX IF NOT EXISTS idx_carousel_display_app_user ON website_studio.carousel_display_options (app_user_id);
CREATE TRIGGER trg_carousel_display_updated_at
  BEFORE UPDATE ON website_studio.carousel_display_options
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 29. Carousel settings (feed/auto-listing tracking) ───────────────────────

CREATE TABLE IF NOT EXISTS website_studio.carousel_settings (
  id               uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type     website_studio.website_type NOT NULL,
  org_id           uuid,
  app_user_id      uuid,
  feed_listing_ids jsonb,
  has_new_listings boolean                     NOT NULL DEFAULT false,
  listings_added   boolean,
  listings_removed boolean,
  updated_at       timestamptz                 NOT NULL DEFAULT now(),
  CONSTRAINT fk_carousel_settings_org
    FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT fk_carousel_settings_app_user
    FOREIGN KEY (app_user_id) REFERENCES public.app_users (id),
  CONSTRAINT chk_carousel_settings_owner CHECK (
    (org_id IS NOT NULL AND app_user_id IS NULL     AND website_type = 'broker') OR
    (org_id IS NOT NULL AND app_user_id IS NOT NULL AND website_type = 'agent')
  ),
  CONSTRAINT uq_carousel_settings_broker UNIQUE (org_id),
  CONSTRAINT uq_carousel_settings_agent  UNIQUE (app_user_id)
);
CREATE INDEX IF NOT EXISTS idx_carousel_settings_org      ON website_studio.carousel_settings (org_id);
CREATE INDEX IF NOT EXISTS idx_carousel_settings_app_user ON website_studio.carousel_settings (app_user_id);
CREATE TRIGGER trg_carousel_settings_updated_at
  BEFORE UPDATE ON website_studio.carousel_settings
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 30. Testimonials ─────────────────────────────────────────────────────────
-- Hard delete. Deletes write to change_log.

CREATE TABLE IF NOT EXISTS website_studio.testimonials (
  id           uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type website_studio.website_type NOT NULL,
  org_id       uuid,
  app_user_id  uuid                        NOT NULL,
  name         text                        NOT NULL,
  comment      text                        NOT NULL,
  created_at   timestamptz                 NOT NULL DEFAULT now(),
  updated_at   timestamptz                 NOT NULL DEFAULT now(),
  CONSTRAINT fk_testimonials_org
    FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT fk_testimonials_app_user
    FOREIGN KEY (app_user_id) REFERENCES public.app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_testimonials_org      ON website_studio.testimonials (org_id);
CREATE INDEX IF NOT EXISTS idx_testimonials_app_user ON website_studio.testimonials (app_user_id);
CREATE TRIGGER trg_testimonials_updated_at
  BEFORE UPDATE ON website_studio.testimonials
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 31. Press ────────────────────────────────────────────────────────────────
-- Hard delete. Deletes write to change_log.

CREATE TABLE IF NOT EXISTS website_studio.press (
  id           uuid                        PRIMARY KEY DEFAULT gen_random_uuid(),
  website_type website_studio.website_type NOT NULL,
  org_id       uuid,
  app_user_id  uuid                        NOT NULL,
  title        text                        NOT NULL,
  image_url    text,
  description  text                        NOT NULL,
  source       text,
  url          text,
  created_at   timestamptz                 NOT NULL DEFAULT now(),
  updated_at   timestamptz                 NOT NULL DEFAULT now(),
  CONSTRAINT fk_press_org
    FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT fk_press_app_user
    FOREIGN KEY (app_user_id) REFERENCES public.app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_press_org      ON website_studio.press (org_id);
CREATE INDEX IF NOT EXISTS idx_press_app_user ON website_studio.press (app_user_id);
CREATE TRIGGER trg_press_updated_at
  BEFORE UPDATE ON website_studio.press
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 32. Broker publish log ───────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS website_studio.broker_publish_log (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       uuid        NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_broker_publish_org FOREIGN KEY (org_id) REFERENCES public.organizations (id)
);
CREATE INDEX IF NOT EXISTS idx_broker_publish_org ON website_studio.broker_publish_log (org_id);


-- ─── 33. Broker launch log ────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS website_studio.broker_launch_log (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      uuid        NOT NULL,
  launched_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_broker_launch_org FOREIGN KEY (org_id) REFERENCES public.organizations (id)
);
CREATE INDEX IF NOT EXISTS idx_broker_launch_org ON website_studio.broker_launch_log (org_id);


-- ─── 34. Agent activations ────────────────────────────────────────────────────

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
    FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT fk_agent_activations_app_user
    FOREIGN KEY (app_user_id) REFERENCES public.app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_activations_org      ON website_studio.agent_activations (org_id);
CREATE INDEX IF NOT EXISTS idx_agent_activations_app_user ON website_studio.agent_activations (app_user_id);


-- ─── 35. Agent publish log ────────────────────────────────────────────────────
-- Replaces AppUser.AgentWebsiteLastPublishedDate denormalization in legacy.

CREATE TABLE IF NOT EXISTS website_studio.agent_publish_log (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id            uuid        NOT NULL,
  app_user_id       uuid        NOT NULL,
  agent_external_id text,
  is_synced         boolean     NOT NULL DEFAULT false,
  published_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_agent_publish_org
    FOREIGN KEY (org_id) REFERENCES public.organizations (id),
  CONSTRAINT fk_agent_publish_app_user
    FOREIGN KEY (app_user_id) REFERENCES public.app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_publish_org      ON website_studio.agent_publish_log (org_id);
CREATE INDEX IF NOT EXISTS idx_agent_publish_app_user ON website_studio.agent_publish_log (app_user_id);


-- ─── 36. Agent content display ───────────────────────────────────────────────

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
    FOREIGN KEY (app_user_id) REFERENCES public.app_users (id),
  CONSTRAINT uq_agent_content_display_app_user UNIQUE (app_user_id)
);
CREATE TRIGGER trg_agent_content_display_updated_at
  BEFORE UPDATE ON website_studio.agent_content_display
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 37. Agent content sections ──────────────────────────────────────────────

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
    FOREIGN KEY (app_user_id) REFERENCES public.app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_content_sections_app_user
  ON website_studio.agent_content_sections (app_user_id);
CREATE TRIGGER trg_agent_content_sections_updated_at
  BEFORE UPDATE ON website_studio.agent_content_sections
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 38. Agent content format sections ───────────────────────────────────────

CREATE TABLE IF NOT EXISTS website_studio.agent_content_format_sections (
  id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  app_user_id       uuid        NOT NULL,
  default_widget_id integer,
  is_active         boolean     NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT fk_agent_format_sections_app_user
    FOREIGN KEY (app_user_id) REFERENCES public.app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_format_sections_app_user
  ON website_studio.agent_content_format_sections (app_user_id);


-- ─── 39. Agent custom tiles ───────────────────────────────────────────────────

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
    FOREIGN KEY (app_user_id) REFERENCES public.app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_custom_tiles_app_user
  ON website_studio.agent_custom_tiles (app_user_id);
CREATE TRIGGER trg_agent_custom_tiles_updated_at
  BEFORE UPDATE ON website_studio.agent_custom_tiles
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 40. Agent property widgets ──────────────────────────────────────────────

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
    FOREIGN KEY (app_user_id) REFERENCES public.app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_property_widgets_app_user
  ON website_studio.agent_property_widgets (app_user_id);
CREATE TRIGGER trg_agent_property_widgets_updated_at
  BEFORE UPDATE ON website_studio.agent_property_widgets
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── 41. Agent custom content ────────────────────────────────────────────────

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
    FOREIGN KEY (app_user_id) REFERENCES public.app_users (id)
);
CREATE INDEX IF NOT EXISTS idx_agent_custom_content_app_user
  ON website_studio.agent_custom_content (app_user_id);
CREATE TRIGGER trg_agent_custom_content_updated_at
  BEFORE UPDATE ON website_studio.agent_custom_content
  FOR EACH ROW EXECUTE FUNCTION website_studio.set_updated_at();


-- ─── Schema migrations record ─────────────────────────────────────────────────

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
  '0013_website_studio',
  now(),
  'Website studio schema: broker and agent website builder, 41 tables'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
