-- 0011_platform_users.sql
-- Platform user identity tables — faithful PostgreSQL mirror of the legacy SQL Server schema.
-- Source tables: CRM_Staging.dbo.AppUser (54 cols), AppUser_Contexts, AppUser_Context_Roles,
--                AppUser_Features, Roles
--
-- Naming conventions applied:
--   PascalCase  → snake_case       (AppUser → app_users)
--   char(1) Y/N → boolean
--   datetime    → timestamptz
--   nvarchar    → text
--   int PK      → UUID PK  (external_id stores the legacy int as text for data migration)
--   varchar(MAX)→ jsonb     (AppUser_Features.Features)
--
-- Password and AuthenticationToken are intentionally omitted:
--   Passwords   → auth.credentials  (bcrypt $2b$, migration 0012)
--   Tokens      → auth.refresh_tokens (migration 0012)

-- ─── 1. roles (was: dbo.Roles) ───────────────────────────────────────────────
-- Kept as INTEGER PK to match legacy IdRole exactly — simplifies data migration.

CREATE TABLE IF NOT EXISTS roles (
  id          INTEGER      PRIMARY KEY,   -- legacy IdRole kept verbatim
  name        VARCHAR(255),
  id_website  INTEGER      NOT NULL DEFAULT 0,  -- 0 = global/platform-wide
  role_level  INTEGER,
  created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

COMMENT ON TABLE  roles            IS 'Mirror of legacy dbo.Roles. id_website=0 = platform-wide role.';
COMMENT ON COLUMN roles.id_website IS '0 = global role; non-zero = website/org-specific role matching legacy IdWebsite.';
COMMENT ON COLUMN roles.role_level IS 'Hierarchy level within a website (e.g. 10=top, 6=office). NULL for most global roles.';


-- ─── 2. app_users (was: dbo.AppUser, 54 columns) ────────────────────────────

CREATE TABLE IF NOT EXISTS app_users (

  -- ── Primary key & legacy mapping ──────────────────────────────────────────
  id              UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id     TEXT         UNIQUE,           -- legacy AppUser.IdAppUser (int → text)

  -- ── Authentication ────────────────────────────────────────────────────────
  -- password omitted — lives in auth.credentials (bcrypt)
  -- authentication_token omitted — replaced by auth.refresh_tokens
  is_password_updated                     BOOLEAN      NOT NULL DEFAULT false,
  active                                  BOOLEAN      NOT NULL DEFAULT true,   -- was char(1) 'Y'/'N'
  authorize_login_as                      BOOLEAN      NOT NULL DEFAULT false,
  deactivated_at                          TIMESTAMPTZ,

  -- ── Identity ──────────────────────────────────────────────────────────────
  email                                   TEXT         NOT NULL,
  first_name                              VARCHAR(100) NOT NULL DEFAULT '',
  last_name                               VARCHAR(100) NOT NULL DEFAULT '',

  -- ── Contact ───────────────────────────────────────────────────────────────
  primary_phone                           VARCHAR(500),
  primary_phone_type                      INTEGER,
  secondary_phone                         VARCHAR(500),
  secondary_phone_type                    INTEGER,
  contact_mobile                          VARCHAR(500),
  contact_email                           VARCHAR(500),
  contact_website                         VARCHAR(500),
  secondary_email                         TEXT,
  reply_to_email                          VARCHAR(500),

  -- ── Agent profile ─────────────────────────────────────────────────────────
  agent_title                             TEXT,
  agent_logo                              TEXT,
  bio                                     TEXT,
  domain_name                             VARCHAR(500),
  agent_website_url                       VARCHAR(500),
  agent_website_last_published_at         TIMESTAMPTZ,   -- was AgentWebsiteLastPublishedDate
  realtor_profile_url                     VARCHAR(500),

  -- ── Social URLs ───────────────────────────────────────────────────────────
  facebook_url                            VARCHAR(500),
  twitter_url                             VARCHAR(500),
  linkedin_url                            VARCHAR(500),
  instagram_url                           VARCHAR(500),
  youtube_url                             TEXT,
  vimeo_url                               TEXT,
  pinterest_url                           TEXT,

  -- ── Platform / feature flags ──────────────────────────────────────────────
  is_data_link_completed                  BOOLEAN      NOT NULL DEFAULT false,
  lead_routing_enabled                    BOOLEAN      NOT NULL DEFAULT false,   -- was char(1)
  follow_up_sms                           BOOLEAN      NOT NULL DEFAULT false,
  follow_up_email                         BOOLEAN      NOT NULL DEFAULT false,
  follow_up_calendar                      BOOLEAN      NOT NULL DEFAULT false,
  include_my_listing_in_daily_look        BOOLEAN      NOT NULL DEFAULT false,
  include_my_listing_in_daily_quick_look  BOOLEAN      NOT NULL DEFAULT false,
  do_not_resend_verification_email        BOOLEAN      NOT NULL DEFAULT false,
  do_not_show_primary_service_area_model  BOOLEAN      NOT NULL DEFAULT false,
  confluence_help_enabled                 BOOLEAN      NOT NULL DEFAULT false,

  -- ── Email / SES verification ──────────────────────────────────────────────
  is_email_ses_verified                   BOOLEAN      NOT NULL DEFAULT false,
  existing_ses_verified_email             VARCHAR(500),

  -- ── Goals (agent performance targets) ────────────────────────────────────
  sales_goal                              DECIMAL,
  rentals_goal                            DECIMAL,
  sales_commission_goal                   FLOAT,
  rentals_commission_goal                 FLOAT,

  -- ── Billing ───────────────────────────────────────────────────────────────
  stripe_customer_id                      VARCHAR(200),
  stripe_default_payment_method_id        VARCHAR(200),

  -- ── Notification preference ───────────────────────────────────────────────
  id_notification_preference              INTEGER,

  -- ── Audit ─────────────────────────────────────────────────────────────────
  created_at                              TIMESTAMPTZ  NOT NULL DEFAULT now(),   -- was DateCreated
  updated_at                              TIMESTAMPTZ  NOT NULL DEFAULT now()    -- was DateUpdated
);

-- Case-insensitive email lookup (matches legacy Email uniqueness)
CREATE UNIQUE INDEX IF NOT EXISTS uq_app_users_email
  ON app_users (lower(email));

CREATE INDEX IF NOT EXISTS idx_app_users_external_id
  ON app_users (external_id);

CREATE TRIGGER app_users_set_updated_at
  BEFORE UPDATE ON app_users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE  app_users IS 'Platform user accounts. Full mirror of legacy dbo.AppUser (54 cols). Passwords live in auth.credentials.';
COMMENT ON COLUMN app_users.external_id IS 'Legacy AppUser.IdAppUser (int) stored as text. Used only for initial data migration mapping.';
COMMENT ON COLUMN app_users.active      IS 'Was char(1) Y/N in legacy. false = account deactivated.';
COMMENT ON COLUMN app_users.authorize_login_as IS 'Allows support/admin to impersonate this user. Was AppUser.AuthorizeLoginAs.';


-- ─── 3. app_user_contexts (was: dbo.AppUser_Contexts, 11 columns) ────────────

CREATE TABLE IF NOT EXISTS app_user_contexts (

  id                UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  external_id       TEXT         UNIQUE,          -- legacy IdAppUserContext (int → text)

  user_id           UUID         NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,

  -- Legacy account references (ints from SQL Server — resolve via organizations.external_id / agents.external_id)
  id_account_group  INTEGER      NOT NULL,         -- legacy IdAccountGroup (office/group)
  id_account        INTEGER      NOT NULL,         -- legacy IdAccount → maps to organizations.external_id
  id_agent          VARCHAR(50),                   -- legacy IdAgent → maps to agents.external_id

  -- Context metadata
  name              VARCHAR(50)  NOT NULL,          -- e.g. "Default Agent", "Master Admin", "PMP – Agent"
  is_default        BOOLEAN      NOT NULL DEFAULT false,
  is_active         BOOLEAN      NOT NULL DEFAULT true,
  dashboard         VARCHAR(50),
  account_hierarchy TEXT,                           -- slash-delimited path e.g. "526/526/1/777/12"
  record_type       SMALLINT,                       -- 2=Agent  3=Admin/Broker  4=Virtual

  created_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_app_user_contexts_user_id    ON app_user_contexts (user_id);
CREATE INDEX IF NOT EXISTS idx_app_user_contexts_id_account ON app_user_contexts (id_account);
CREATE INDEX IF NOT EXISTS idx_app_user_contexts_id_agent   ON app_user_contexts (id_agent) WHERE id_agent IS NOT NULL;
-- Fast lookup of the default context at login time
CREATE UNIQUE INDEX IF NOT EXISTS uq_app_user_contexts_default
  ON app_user_contexts (user_id) WHERE is_default = true;

CREATE TRIGGER app_user_contexts_set_updated_at
  BEFORE UPDATE ON app_user_contexts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMENT ON TABLE  app_user_contexts IS 'One row per user per org/role. Mirror of legacy dbo.AppUser_Contexts. Drives multi-tenancy.';
COMMENT ON COLUMN app_user_contexts.id_account        IS 'Legacy IdAccount (int). Join with organizations.external_id to get Velocity org UUID.';
COMMENT ON COLUMN app_user_contexts.id_agent          IS 'Legacy IdAgent (varchar). Join with agents.external_id to get Velocity agent UUID.';
COMMENT ON COLUMN app_user_contexts.record_type       IS '2=Agent, 3=Admin/Broker, 4=Virtual. Matches legacy AppUser_Contexts.RecordType.';
COMMENT ON COLUMN app_user_contexts.account_hierarchy IS 'Slash-delimited ancestor org IDs e.g. "526/526/1/777/12". Used for hierarchical reporting.';


-- ─── 4. app_user_context_roles (was: dbo.AppUser_Context_Roles) ──────────────

CREATE TABLE IF NOT EXISTS app_user_context_roles (
  user_context_id   UUID     NOT NULL REFERENCES app_user_contexts(id) ON DELETE CASCADE,
  role_id           INTEGER  NOT NULL REFERENCES roles(id),
  PRIMARY KEY (user_context_id, role_id)
);

CREATE INDEX IF NOT EXISTS idx_app_user_context_roles_context ON app_user_context_roles (user_context_id);
CREATE INDEX IF NOT EXISTS idx_app_user_context_roles_role    ON app_user_context_roles (role_id);

COMMENT ON TABLE app_user_context_roles IS 'Junction: context → roles. Mirror of legacy dbo.AppUser_Context_Roles.';


-- ─── 5. app_user_features (was: dbo.AppUser_Features) ───────────────────────

CREATE TABLE IF NOT EXISTS app_user_features (
  user_id             UUID         PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
  features            JSONB        NOT NULL DEFAULT '{}',  -- was varchar(MAX) JSON
  utc_offset_minutes  INTEGER,
  updated_at          TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Partial index for fast CRM entitlement check
CREATE INDEX IF NOT EXISTS idx_app_user_features_crm_enabled
  ON app_user_features ((features->>'enableVelocityCRM'))
  WHERE features->>'enableVelocityCRM' = 'true';

COMMENT ON TABLE  app_user_features IS 'Per-user JSON feature flags. Mirror of legacy dbo.AppUser_Features. Was varchar(MAX), now JSONB.';
COMMENT ON COLUMN app_user_features.features IS 'Key entitlement flag: {"enableVelocityCRM": true} gates Dashboard/Contacts/Marketing nav.';


-- ─── 6. Link auth.credentials → app_users ────────────────────────────────────
-- Add user_id alongside existing agent_id.
-- agent_id is kept during transition; once app_users is populated it becomes the preferred FK.

ALTER TABLE auth.credentials
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES app_users(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_auth_credentials_user_id
  ON auth.credentials (user_id)
  WHERE user_id IS NOT NULL;

COMMENT ON COLUMN auth.credentials.user_id IS 'FK → app_users. Preferred over agent_id once platform users are populated.';


-- ─── 7. Seed global roles (id_website = 0) ───────────────────────────────────
-- Only global roles seeded here. Website-specific roles migrated via data migration script.

INSERT INTO roles (id, name, id_website) VALUES
  (0,   'Master Admin',                        0),
  (1,   'Default Agent',                       0),
  (2,   'PMP - Designer',                      0),
  (3,   'PMP - Agent',                         0),
  (4,   'AOD - Assistant',                     0),
  (5,   'AQ - Approval person',                0),
  (6,   'Admin - General Manager',             0),
  (7,   'Assistant Administrator',             0),
  (8,   'Marketing Manager',                   0),
  (9,   'Lead Manager',                        0),
  (34,  'Reassign Lead',                       0),
  (49,  'Route Lead',                          0),
  (71,  'View Followup Lead',                  0),
  (382, 'BW Free Subscription',                0),
  (383, 'AgentWebsiteSubscriptionAgent',       0),
  (386, 'BW Master',                           0),
  (387, 'BW Admin',                            0),
  (392, 'BW Free Subscription Without Teams',  0)
ON CONFLICT (id) DO NOTHING;


-- ─── 8. Migration record ─────────────────────────────────────────────────────

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
  '0011_platform_users',
  now(),
  'Platform user tables: app_users, app_user_contexts, app_user_context_roles, app_user_features, roles — mirror of legacy dbo.AppUser schema'
)
ON CONFLICT (version) DO NOTHING;
