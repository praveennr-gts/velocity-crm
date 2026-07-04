-- add_agent_context.sql
-- Admin runbook: add an agent-type context to an existing Velocity CRM user.
-- The user keeps their existing broker/admin context and gains an agent view
-- that can be toggled via PUT /api/users/{id}/contexts/{contextId}/activate.
--
-- Usage: fill in @user_email and @context_name, then run on the RDS target
-- (staging or production) with a PGPASSWORD env var or .pgpass file.
--
-- Example run (staging):
--   PGPASSWORD='...' psql -h velocity.cluster-cf3osgkny1ce.us-east-1.rds.amazonaws.com \
--                         -U crm -d velocity -f add_agent_context.sql
--
-- Required: you must know the user's email address in the Velocity system.
-- If unsure, run the DIAGNOSTIC section first (set :action = 'diagnose').

-- ─── Configuration ────────────────────────────────────────────────────────────

\set action      'diagnose'   -- 'diagnose' to inspect only, 'insert' to create

-- Target users (edit as needed)
\set user_email_1  'jolie@jolieluxuryhomes.com'
\set user_email_2  'gustaf.hernqvist@jolieluxuryhomes.com'

-- Context to add
\set new_context_name  'Agent'
\set new_user_type     'agent'

-- Legacy IDs — leave 0 if the user is not an MLS agent.
-- Can be looked up via GET /api/users in the CRM admin panel.
\set id_account_group  0
\set id_account        0
\set id_website        0
\set id_agent          ''
\set account_hierarchy ''

-- ─── Diagnostic section ───────────────────────────────────────────────────────

SELECT
    u.id            AS "app_user_id (UUID)",
    u.email,
    u.first_name || ' ' || u.last_name AS "name",
    ctx.id          AS "context_id (UUID)",
    ctx.name        AS "context_name",
    ctx.user_type,
    ctx.is_default,
    ctx.is_active,
    ctx.id_agent,
    ctx.id_account_group,
    ctx.id_website
FROM public.app_user u
LEFT JOIN public.app_user_contexts ctx ON ctx.app_user_id = u.id
WHERE u.email IN (:'user_email_1', :'user_email_2')
  AND u.deleted_at IS NULL
ORDER BY u.email, ctx.is_default DESC, ctx.created_at;

-- ─── Insert section (only runs when :action = 'insert') ───────────────────────
-- Wrapped in DO so the \set variable controls execution.

DO $$
DECLARE
    v_action          TEXT := 'diagnose';   -- change to 'insert' above
    v_email_1         TEXT := 'jolie@jolieluxuryhomes.com';
    v_email_2         TEXT := 'gustaf.hernqvist@jolieluxuryhomes.com';
    v_context_name    TEXT := 'Agent';
    v_user_type       TEXT := 'agent';
    v_id_account_group INTEGER := 0;
    v_id_account       INTEGER := 0;
    v_id_website       INTEGER := 0;
    v_id_agent         TEXT := NULL;
    v_account_hierarchy TEXT := NULL;

    rec RECORD;
    new_ctx_id UUID;
BEGIN
    IF v_action <> 'insert' THEN
        RAISE NOTICE 'Diagnose mode — no changes made. Set v_action = ''insert'' to create contexts.';
        RETURN;
    END IF;

    FOR rec IN
        SELECT id AS app_user_id
        FROM public.app_user
        WHERE email IN (v_email_1, v_email_2)
          AND deleted_at IS NULL
    LOOP
        -- Skip if an agent context already exists for this user
        IF EXISTS (
            SELECT 1 FROM public.app_user_contexts
            WHERE app_user_id = rec.app_user_id
              AND user_type = 'agent'
        ) THEN
            RAISE NOTICE 'User % already has an agent context — skipped.', rec.app_user_id;
            CONTINUE;
        END IF;

        INSERT INTO public.app_user_contexts
            (app_user_id, name, user_type, is_default, is_active,
             id_account_group, id_account, id_website, id_agent, account_hierarchy)
        VALUES
            (rec.app_user_id, v_context_name, v_user_type, false, true,
             v_id_account_group, v_id_account, v_id_website,
             NULLIF(v_id_agent, ''), NULLIF(v_account_hierarchy, ''))
        RETURNING id INTO new_ctx_id;

        RAISE NOTICE 'Created agent context % for user %', new_ctx_id, rec.app_user_id;
    END LOOP;
END $$;
