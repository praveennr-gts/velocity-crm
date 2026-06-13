-- 0018_contact_provider_removed.sql
-- Adds a "removed at provider" marker to contacts and people.
--
-- Spec: SYNC_HELP_NOTES.md §9 — a contact deleted in the provider (externally)
-- does NOT delete the CRM contact. Instead, the next incremental sync (People
-- API syncToken returns deleted connections with metadata.deleted=true) flags
-- the linked CRM row so the agent sees "removed at provider" and decides what
-- to do. Nullable timestamp: NULL = present at provider, set = when we first
-- observed the provider-side deletion.

ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS provider_removed_at TIMESTAMPTZ;

ALTER TABLE public.people
  ADD COLUMN IF NOT EXISTS provider_removed_at TIMESTAMPTZ;

COMMENT ON COLUMN public.contacts.provider_removed_at IS
  'Set when an incremental sync observed this contact''s provider record was deleted. The CRM row is kept and flagged, not deleted.';
COMMENT ON COLUMN public.people.provider_removed_at IS
  'Set when an incremental sync observed this sub-person''s provider record was deleted.';

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
  '0018_contact_provider_removed',
  now(),
  'Add provider_removed_at flag to contacts + people (removed-at-provider, §9)'
)
ON CONFLICT (version) DO NOTHING;
