BEGIN;

INSERT INTO public.permissions (key, description)
VALUES (
    'manage-users',
    'Access to the user management page — list, invite, edit, deactivate, and change roles for org users'
)
ON CONFLICT DO NOTHING;

INSERT INTO public.role_permissions (role, permission_id)
SELECT 'owner', id FROM public.permissions WHERE key = 'manage-users'
ON CONFLICT ON CONSTRAINT uq_role_permissions_role_perm DO NOTHING;

INSERT INTO public.role_permissions (role, permission_id)
SELECT 'admin', id FROM public.permissions WHERE key = 'manage-users'
ON CONFLICT ON CONSTRAINT uq_role_permissions_role_perm DO NOTHING;

INSERT INTO public.schema_migrations (version, description)
VALUES ('0045', 'Seed manage-users permission for owner and admin roles')
ON CONFLICT DO NOTHING;

COMMIT;
