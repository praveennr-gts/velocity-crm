-- 0044_agent_activations_subscription_columns.sql
-- Add subscription tracking columns to website_studio.agent_activations.
-- broker_trial_periods, stripe.payment_logs, and app_user Stripe fields already cover
-- all other purchase/subscription data. Only these two columns were missing.

BEGIN;

ALTER TABLE website_studio.agent_activations
  ADD COLUMN IF NOT EXISTS subscription_plan_type TEXT,
  ADD COLUMN IF NOT EXISTS is_live                 BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN website_studio.agent_activations.subscription_plan_type
  IS 'Stripe plan identifier purchased by the agent (e.g. monthly, annual, trial)';

COMMENT ON COLUMN website_studio.agent_activations.is_live
  IS 'True once the agent website has been published and is publicly accessible';

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
  '0044_agent_activations_subscription_columns',
  now(),
  'Add subscription_plan_type and is_live to website_studio.agent_activations'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
