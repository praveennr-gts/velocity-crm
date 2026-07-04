BEGIN;

-- ── Stripe schema ─────────────────────────────────────────────────────────────

CREATE SCHEMA IF NOT EXISTS stripe;

-- ── stripe.payment_types — mirrors legacy Configuration_PaymentTypes ──────────

CREATE TABLE IF NOT EXISTS stripe.payment_types (
    id              INTEGER       PRIMARY KEY,
    payment_type    TEXT          NOT NULL,
    display_name    TEXT          NOT NULL,
    stripe_price_id TEXT,
    cost            NUMERIC(10,2) NOT NULL DEFAULT 0,
    is_recurring    BOOLEAN       NOT NULL DEFAULT false,
    created_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ   NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS stripe_payment_types_set_updated_at ON stripe.payment_types;
CREATE TRIGGER stripe_payment_types_set_updated_at
    BEFORE UPDATE ON stripe.payment_types
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── stripe.payment_logs — replaces legacy Payments_Logs ───────────────────────

CREATE TABLE IF NOT EXISTS stripe.payment_logs (
    id                    UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
    id_app_user           INTEGER     NOT NULL,
    payment_type_id       INTEGER     REFERENCES stripe.payment_types(id),
    stripe_session_id     TEXT,
    subscription_id       TEXT,
    invoice_id            TEXT,
    invoice_status        TEXT,
    payment_status        TEXT,       -- incomplete | paid | canceled | uncollectible
    id_listing            TEXT,
    id_agent              TEXT,
    stripe_price_id       TEXT,
    additional_info       TEXT,
    subscription_end_date TIMESTAMPTZ,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_logs_id_app_user
    ON stripe.payment_logs (id_app_user);

CREATE INDEX IF NOT EXISTS idx_payment_logs_subscription_id
    ON stripe.payment_logs (subscription_id)
    WHERE subscription_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_payment_logs_stripe_session_id
    ON stripe.payment_logs (stripe_session_id)
    WHERE stripe_session_id IS NOT NULL;

DROP TRIGGER IF EXISTS stripe_payment_logs_set_updated_at ON stripe.payment_logs;
CREATE TRIGGER stripe_payment_logs_set_updated_at
    BEFORE UPDATE ON stripe.payment_logs
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── app_user — add Stripe customer columns ────────────────────────────────────

ALTER TABLE public.app_user
    ADD COLUMN IF NOT EXISTS stripe_customer_id              TEXT,
    ADD COLUMN IF NOT EXISTS stripe_default_payment_method_id TEXT;

CREATE INDEX IF NOT EXISTS idx_app_user_stripe_customer_id
    ON public.app_user (stripe_customer_id)
    WHERE stripe_customer_id IS NOT NULL;

-- ── Seed: 16 payment types from legacy Configuration_PaymentTypes ─────────────

INSERT INTO stripe.payment_types (id, payment_type, display_name, stripe_price_id, cost, is_recurring) VALUES
(1,  'Free',                             'Agent Profile',                 NULL,                               0,   false),
(2,  'MonthlyAgentWebsite',              'Monthly Agent Website',         'price_1Oje2dESdEyRtJkz2OWtkN3C',  50,  true),
(4,  'FullVelocity',                     'Velocity CRM',                  NULL,                               50,  true),
(5,  'MonthlyPropertyWebsite',           'Monthly Property Website',      'price_1P6AapESdEyRtJkzsxlAaFeU',  7,   true),
(6,  'AnnualPropertyWebsite',            'Annual Property Website',       'price_1P6AbaESdEyRtJkzQDzhxaHj',  28,  false),
(7,  'AgentWebsiteCustomDomain',         'Custom Domain',                 'price_1Oje7PESdEyRtJkzMVxSwnVi',  25,  false),
(8,  'PropertyWebsiteSSLCertificate',    'SSL Certificate',               'price_1Oje8JESdEyRtJkzWgS4EE6F',  15,  false),
(9,  'AnnualAgentWebsite',               'Annual Agent Website',          'price_1Oje9DESdEyRtJkzqxSNGQhp',  480, true),
(10, 'PropertyWebsiteCustomDomain',      'Custom Domain',                 'price_1OjeAFESdEyRtJkzkwyziGLe',  15,  false),
(11, 'AgentWebsiteSSLCertificate',       'SSL Certificate',               'price_1OjeB4ESdEyRtJkzgne0kLU8',  15,  false),
(12, 'MonthlyBrokerWebsite',             'Monthly Broker Website',        'price_1POL7oESdEyRtJkzpRWXSSML',  350, true),
(13, 'BrokerWebsiteAgent',               'Broker Website Agent',          'price_1PhunfESdEyRtJkzAPPp3ZD5',  5,   true),
(14, 'BrokerWebsiteMLS',                 'Broker Website MLS',            'price_1PhuqUESdEyRtJkzDhPcA52q',  50,  true),
(15, 'MonthlyBrokerAgentWebsite',        'Monthly Broker Agent Website',  'price_1TAPUXESdEyRtJkzhhV92wrZ',  50,  true),
(16, 'AnnualBrokerAgentWebsite',         'Annual Broker Agent Website',   'price_1TAPYyESdEyRtJkzL4bJ9zMp',  500, true),
(17, 'BrokerAgentWebsiteSSLCertificate', 'SSL Certificate',               'price_1TAPbTESdEyRtJkz0APUvQrL',  15,  true)
ON CONFLICT (id) DO NOTHING;

-- ── schema_migrations ─────────────────────────────────────────────────────────

INSERT INTO schema_migrations (version, description)
VALUES ('0043', 'Create stripe schema: payment_types, payment_logs; add stripe columns to app_user')
ON CONFLICT DO NOTHING;

COMMIT;
