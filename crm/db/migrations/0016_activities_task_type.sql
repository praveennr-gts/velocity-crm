-- 0016_activities_task_type.sql
--
-- Adds 'Task' as an activity type so agents can log tasks directly from
-- the Contacts page QuickActions menu (Call / Tour / Meeting / Text / Task).
-- The type was already accepted by the Fastify/Zod layer after adding it
-- to ACTIVITY_TYPES; this migration aligns the DB check constraint.

BEGIN;

ALTER TABLE activities DROP CONSTRAINT ck_activities_type;
ALTER TABLE activities ADD  CONSTRAINT ck_activities_type
  CHECK (type IN ('Call','Tour','Meeting','Email','Text','Task','Web','Chat'));

COMMENT ON COLUMN activities.type IS
  'Call | Tour | Meeting | Email | Text | Task | Web | Chat. Task = agent to-do item (New or Completed subtype). Web = system event from Portfolio. Chat = visitor↔agent conversation.';

INSERT INTO schema_migrations (version, description) VALUES
  ('0016', 'activities_task_type — add Task to activity type whitelist')
ON CONFLICT (version) DO NOTHING;

COMMIT;
