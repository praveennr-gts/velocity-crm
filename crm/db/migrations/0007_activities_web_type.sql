-- 0007_activities_web_type.sql
--
-- Adds a 'Web' activity type and a 'portfolio' source so the Portfolio
-- service can log lead-capture events (and future visitor interactions)
-- against a CRM contact's timeline.
--
-- Why this exists:
--   When a visitor registers on a Portfolio website, the Portfolio API
--   creates a CRM contact via the lead-capture bridge AND wants to log
--   an activity on the contact's timeline so the agent sees a clear
--   "Registered" entry with today's date in their Last Action column.
--   The existing type enum (Call|Tour|Meeting|Email|Text) doesn't cover
--   this kind of system event, so we extend it.
--
-- Future activity events that will use the same 'Web' type:
--   • subtype='Registered'      — visitor signed up
--   • subtype='Saved Listing'   — visitor saved a listing
--   • subtype='Marked Interested' / 'Go Tour' / 'Toured'
--   • subtype='Asked'           — visitor posted a comment on a listing
--
-- The 'portfolio' source is added so we can distinguish portfolio-driven
-- activities from those originating in the CRM, Google, or Outlook.

BEGIN;

ALTER TABLE activities DROP CONSTRAINT ck_activities_type;
ALTER TABLE activities ADD  CONSTRAINT ck_activities_type
  CHECK (type IN ('Call','Tour','Meeting','Email','Text','Web'));

ALTER TABLE activities DROP CONSTRAINT ck_activities_source;
ALTER TABLE activities ADD  CONSTRAINT ck_activities_source
  CHECK (source IN ('crm','google','outlook','portfolio'));

COMMENT ON COLUMN activities.type IS 'Call | Tour | Meeting | Email | Text | Web. Web = system event from a Portfolio website (registration, listing save, etc.).';
COMMENT ON COLUMN activities.source IS 'crm | google | outlook | portfolio. portfolio = inserted via Portfolio API lead-capture bridge.';

INSERT INTO schema_migrations (version, description) VALUES
  ('0007', 'activities_web_type — Web activity type + portfolio source')
ON CONFLICT (version) DO NOTHING;

COMMIT;
