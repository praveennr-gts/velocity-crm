-- CLM-19766: Add user_type column to app_user_contexts
-- Discriminates broker vs agent at the context level so user_type flows into the JWT.
-- Backfill: contexts with id_agent (MLS agent ID) → 'agent'; all others → 'broker'.

BEGIN;

ALTER TABLE public.app_user_contexts
    ADD COLUMN IF NOT EXISTS user_type VARCHAR(10);

UPDATE public.app_user_contexts
SET user_type = CASE
    WHEN id_agent IS NOT NULL THEN 'agent'
    ELSE 'broker'
END;

ALTER TABLE public.app_user_contexts
    ALTER COLUMN user_type SET NOT NULL,
    ALTER COLUMN user_type SET DEFAULT 'agent',
    ADD CONSTRAINT chk_app_user_contexts_user_type
        CHECK (user_type IN ('broker', 'agent'));

INSERT INTO public.schema_migrations (version, description)
VALUES ('0040_user_type_app_user_contexts', 'Add user_type column to app_user_contexts');

COMMIT;
