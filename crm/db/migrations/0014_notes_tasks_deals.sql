-- 0014_notes_tasks_deals.sql
-- Adds per-contact note history, tasks, and deals tables.
-- Previously notes were stored as a single text field on contacts (contacts.notes).
-- This adds a proper notes history table plus tasks and deals for the contact detail tabs.

-- ─── contact_notes ────────────────────────────────────────────────────────────
CREATE TABLE contact_notes (
  id         UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_id   UUID        NOT NULL REFERENCES agents(id)        ON DELETE CASCADE,
  contact_id UUID        NOT NULL REFERENCES contacts(id)      ON DELETE CASCADE,
  body       TEXT        NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX ON contact_notes (org_id, contact_id) WHERE deleted_at IS NULL;

-- ─── tasks ────────────────────────────────────────────────────────────────────
CREATE TABLE tasks (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id       UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_id     UUID        NOT NULL REFERENCES agents(id)        ON DELETE CASCADE,
  contact_id   UUID        REFERENCES contacts(id)               ON DELETE CASCADE,
  title        TEXT        NOT NULL,
  due_at       TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  deleted_at   TIMESTAMPTZ
);

CREATE INDEX ON tasks (org_id, agent_id)  WHERE deleted_at IS NULL;
CREATE INDEX ON tasks (contact_id)        WHERE deleted_at IS NULL AND contact_id IS NOT NULL;

-- ─── deals ────────────────────────────────────────────────────────────────────
CREATE TABLE deals (
  id         UUID           PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     UUID           NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  agent_id   UUID           NOT NULL REFERENCES agents(id)        ON DELETE CASCADE,
  contact_id UUID           REFERENCES contacts(id)               ON DELETE CASCADE,
  title      TEXT           NOT NULL,
  value      NUMERIC(15, 2),
  stage      TEXT           NOT NULL DEFAULT 'Prospect',
  close_date DATE,
  notes      TEXT,
  created_at TIMESTAMPTZ    NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ    NOT NULL DEFAULT now(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX ON deals (org_id, agent_id) WHERE deleted_at IS NULL;
CREATE INDEX ON deals (contact_id)       WHERE deleted_at IS NULL AND contact_id IS NOT NULL;

-- ─── Migration record ─────────────────────────────────────────────────────────
INSERT INTO schema_migrations (version, applied_at, description)
VALUES (
  '0014_notes_tasks_deals',
  now(),
  'Per-contact note history, tasks, and deals tables'
) ON CONFLICT (version) DO NOTHING;
