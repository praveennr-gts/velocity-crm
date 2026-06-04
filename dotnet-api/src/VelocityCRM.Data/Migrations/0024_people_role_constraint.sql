-- 0024_people_role_constraint.sql
-- Expand the people.role CHECK constraint to include all canonical roles
-- used by the application UI (PersonGroupCard, ContactForm, ContactDetail).
--
-- Previous constraint: Primary | Spouse | Family Member | Friend | Other
-- New constraint adds: Partner | Co-Signer | Attorney
--
-- The canonical list is the single source of truth and must stay in sync with:
--   crm/api/src/routes/people.ts          → PERSON_ROLES enum (Zod validation)
--   crm/app/src/pages/ContactDetail.tsx   → DEFAULT_RELATIONSHIPS constant
--   crm/app/src/components/modals/ContactForm.tsx → CF_RELATIONSHIPS constant

BEGIN;

ALTER TABLE public.people
  DROP CONSTRAINT IF EXISTS ck_people_role;

ALTER TABLE public.people
  ADD CONSTRAINT ck_people_role CHECK (
    role IS NULL OR role = ANY (ARRAY[
      'Primary',
      'Spouse',
      'Partner',
      'Co-Signer',
      'Attorney',
      'Family Member',
      'Friend',
      'Other'
    ])
  );

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
  '0024_people_role_constraint',
  now(),
  'Expand people.role CHECK constraint to include Partner, Co-Signer, Attorney'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
