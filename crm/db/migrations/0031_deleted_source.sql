-- 0031_deleted_source.sql
--
-- Adds deleted_source to contacts so the Recycle Bin can distinguish
-- between contacts deleted within the CRM ('crm') and contacts whose
-- provider record was deleted ('provider', via incremental syncToken delta).
-- Existing soft-deleted rows are backfilled as 'crm'.

BEGIN;

ALTER TABLE contacts ADD COLUMN IF NOT EXISTS deleted_source text;

UPDATE contacts
   SET deleted_source = 'crm'
 WHERE deleted_at IS NOT NULL
   AND deleted_source IS NULL;

INSERT INTO schema_migrations (version, description)
  VALUES ('0031', 'contacts_deleted_source — Recycle Bin delete origin column')
ON CONFLICT (version) DO NOTHING;

COMMIT;
