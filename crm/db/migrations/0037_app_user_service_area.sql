-- 0037_app_user_service_area.sql
-- Adds primary_service_area to public.app_user for the self-registration flow.
-- Captured at registration from the Service Area field in the signup form.
-- Nullable — existing rows and admin-invited users never supply this field.
--
-- CLM-19633 — User & Account Structure epic (registration sub-track).

BEGIN;

ALTER TABLE public.app_user
    ADD COLUMN IF NOT EXISTS primary_service_area TEXT NULL;

COMMENT ON COLUMN public.app_user.primary_service_area IS
    'Free-text county/region the agent primarily serves. Captured at self-registration; NULL for invited/legacy users.';

INSERT INTO schema_migrations (version, description) VALUES
    ('0037_app_user_service_area', 'Add primary_service_area TEXT to public.app_user for self-registration flow.');

COMMIT;
