-- 0003_grant_reader_role.sql
-- Read-only role for the listings DB.
--
-- The CRM API connects to this database as `listings_reader` — a role with
-- ONLY the SELECT privilege on listing tables. This enforces the "Listings
-- are read-only from this project's perspective" contract at the database
-- level: even a bug in our API code can't accidentally insert/update/delete
-- listings rows.
--
-- In production this contract is stronger (separate DB owner, dedicated
-- network path, read replica), but the role boundary is the same.

-- Create role idempotently so re-running migrations is safe.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'listings_reader') THEN
    -- Dev password is intentionally weak — never used outside docker-compose
    -- on the developer's machine. Production uses IAM auth / Secrets Manager
    -- and rotates this password out entirely.
    CREATE ROLE listings_reader LOGIN PASSWORD 'readonly';
  END IF;
END
$$;

GRANT CONNECT ON DATABASE velocity_listings TO listings_reader;
GRANT USAGE ON SCHEMA public TO listings_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO listings_reader;

-- Make the SELECT grant apply to FUTURE tables too — when Jeya adds more
-- tables to this DB, the listings_reader role automatically gets read
-- access without anyone having to remember.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT ON TABLES TO listings_reader;
