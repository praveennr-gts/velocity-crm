BEGIN;

-- Soft-delete support on lead_referrals (legacy uses Active=0, we use deleted_at)
ALTER TABLE lead_referrals ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS lead_referrals_active_idx
  ON lead_referrals (lead_id) WHERE deleted_at IS NULL;

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES ('0020_service_layer_support', now(),
        'Soft-delete on lead_referrals')
ON CONFLICT (version) DO NOTHING;

COMMIT;
