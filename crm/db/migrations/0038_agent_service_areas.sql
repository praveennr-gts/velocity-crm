BEGIN;

ALTER TABLE public.app_user
    DROP COLUMN IF EXISTS primary_service_area;

CREATE TABLE IF NOT EXISTS public.agent_service_areas (
    id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    app_user_id   UUID        NOT NULL,
    location_id   TEXT        NOT NULL,
    location_name TEXT        NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT fk_agent_service_areas_app_user
        FOREIGN KEY (app_user_id) REFERENCES public.app_user (id) ON DELETE CASCADE,
    CONSTRAINT uq_agent_service_area
        UNIQUE (app_user_id, location_id)
);

CREATE INDEX IF NOT EXISTS idx_agent_service_areas_app_user_id
    ON public.agent_service_areas (app_user_id);

INSERT INTO schema_migrations (version, description) VALUES
    ('0038_agent_service_areas',
     'Create agent_service_areas; drop primary_service_area from app_user');

COMMIT;
