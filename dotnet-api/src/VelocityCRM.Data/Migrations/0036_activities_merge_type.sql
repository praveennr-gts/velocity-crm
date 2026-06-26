-- 0036_activities_merge_type.sql
--
-- Add 'merge' to the ck_activities_type check constraint so the merge
-- endpoint can log a merge activity on the survivor contact.
-- The existing allowed types are all preserved; 'merge' is appended.

BEGIN;

ALTER TABLE activities DROP CONSTRAINT ck_activities_type;

ALTER TABLE activities ADD CONSTRAINT ck_activities_type
    CHECK (type = ANY (ARRAY[
        'Call', 'Tour', 'Meeting', 'Email', 'Text', 'Task', 'Web', 'Chat',
        'merge'
    ]));

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
    '0036_activities_merge_type',
    now(),
    'Extend ck_activities_type to include merge for contact deduplication activity logging'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
