-- 0037_organizations_legacy_id_website.sql
--
-- Add legacy_id_website to organizations so Velocity can resolve the
-- integer IdWebsite used as the tenant key in all legacy MSSQL
-- BrokerWebsite_* and AgentWebsite_* tables.
--
-- After applying this migration, populate the column for each org:
--   UPDATE organizations SET legacy_id_website = <IdWebsite> WHERE id = '<org_uuid>';
--
-- For the staging org (Gabriels/Affinity), IdWebsite is the broker's
-- IdAccountGroup from Configuration_Website_Settings in CRM_Staging.

BEGIN;

ALTER TABLE organizations
    ADD COLUMN IF NOT EXISTS legacy_id_website INTEGER;

COMMENT ON COLUMN organizations.legacy_id_website IS
    'Maps this Velocity org to the corresponding IdWebsite integer in the legacy CRM MSSQL database. Used by the WebsiteStudio module to scope all BrokerWebsite_* queries.';

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
    '0037_organizations_legacy_id_website',
    now(),
    'Add legacy_id_website to organizations for WebsiteStudio legacy MSSQL bridge'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
