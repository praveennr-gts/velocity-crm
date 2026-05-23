-- 0015_contacts_normalization.sql
-- Normalize contacts sub-data and add missing legacy fields.
--
-- Extends the existing contacts table WITHOUT breaking current columns
-- (email, phone1/phone2, address, notes, types[], tag_labels[] all stay).
-- New normalized tables sit alongside for proper relational queries.
--
-- Sources: CRM_Staging.dbo.Contact, ContactEmails, ContactPhones,
--          ContactAddresses, Contact_Note, Contact_ContactTypes (54 types),
--          Configuration_ContactStatus (global statuses).

BEGIN;

-- ─── 1. Extend contacts table ─────────────────────────────────────────────────
-- first_name / last_name alongside the existing denormalized 'name' column.
-- parent_contact_id supports household hierarchies (child contact → parent).
-- website_id carries the legacy IdWebsite for data migration and multi-tenant context.

ALTER TABLE contacts
  ADD COLUMN IF NOT EXISTS first_name        TEXT,
  ADD COLUMN IF NOT EXISTS last_name         TEXT,
  ADD COLUMN IF NOT EXISTS parent_contact_id UUID REFERENCES contacts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS website_id        TEXT;   -- legacy IdWebsite (int stored as text)

CREATE INDEX IF NOT EXISTS idx_contacts_parent
  ON contacts (parent_contact_id) WHERE parent_contact_id IS NOT NULL;

-- ─── 2. contact_status_definitions ────────────────────────────────────────────
-- Replaces the hardcoded CHECK on contacts.status for flexible status management.
-- org_id NULL = global/platform default; non-null = org-specific override.

CREATE TABLE IF NOT EXISTS contact_status_definitions (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        REFERENCES organizations(id) ON DELETE CASCADE,
  key         TEXT        NOT NULL,
  name        TEXT        NOT NULL,
  description TEXT,
  sort_order  INTEGER     NOT NULL DEFAULT 0,
  is_active   BOOLEAN     NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_contact_status_org_key UNIQUE (org_id, key)
);

CREATE INDEX IF NOT EXISTS idx_contact_status_defs_org
  ON contact_status_definitions (org_id) WHERE org_id IS NOT NULL;

-- Seed global statuses (from CRM_Staging.dbo.Configuration_ContactStatus WHERE IdWebsite=0)
INSERT INTO contact_status_definitions (org_id, key, name, description, sort_order) VALUES
  (NULL, 'new',              'New',             'Never contacted. Contact right away.',                               10),
  (NULL, 'engaged',          'Engaged',         'Contacted, not yet qualified.',                                      20),
  (NULL, 'hot',              'Hot',             'Active lead, purchase within 3 months.',                             30),
  (NULL, 'warm',             'Warm',            'Lead, purchase within 3–6 months.',                                  40),
  (NULL, 'cold',             'Cold',            'Lead, purchase in 6+ months.',                                       50),
  (NULL, 'closed',           'Closed',          'Closed lead.',                                                       60),
  (NULL, 'general',          'General',         'General contact not actively searching.',                            70),
  (NULL, 'inactive',         'Inactive',        'No recent activity.',                                                80),
  (NULL, 'listing',          'Listing',         'Contact has active listing.',                                        90),
  (NULL, 'pending-listing',  'Pending Listing', 'Contact has a pending listing.',                                    100)
ON CONFLICT (org_id, key) DO NOTHING;

-- ─── 3. contact_emails ────────────────────────────────────────────────────────
-- Multiple emails per contact. The legacy contacts.email column stays for compat.

CREATE TABLE IF NOT EXISTS contact_emails (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  contact_id  UUID        NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  email       TEXT        NOT NULL,
  type        TEXT        NOT NULL DEFAULT 'Primary',  -- Primary, Secondary, Work, Other
  is_primary  BOOLEAN     NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contact_emails_contact
  ON contact_emails (contact_id);
CREATE INDEX IF NOT EXISTS idx_contact_emails_lookup
  ON contact_emails (org_id, lower(email));

CREATE TRIGGER contact_emails_set_updated_at
  BEFORE UPDATE ON contact_emails
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─── 4. contact_phones ────────────────────────────────────────────────────────
-- Multiple phones per contact. Legacy phone1/phone2 columns stay for compat.

CREATE TABLE IF NOT EXISTS contact_phones (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  contact_id  UUID        NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  phone       TEXT        NOT NULL,
  type        TEXT        NOT NULL DEFAULT 'Mobile',   -- Mobile, Home, Work
  is_primary  BOOLEAN     NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contact_phones_contact
  ON contact_phones (contact_id);

CREATE TRIGGER contact_phones_set_updated_at
  BEFORE UPDATE ON contact_phones
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─── 5. contact_addresses ─────────────────────────────────────────────────────
-- Multiple addresses per contact. Legacy address/city/state/zip stay for compat.

CREATE TABLE IF NOT EXISTS contact_addresses (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  contact_id  UUID        NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  type        TEXT        NOT NULL DEFAULT 'Home',  -- Home, Work, Mailing, Investment, Other
  address1    TEXT,
  address2    TEXT,
  city        TEXT,
  state       TEXT,
  zip         TEXT,
  country     TEXT,
  is_primary  BOOLEAN     NOT NULL DEFAULT false,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contact_addresses_contact
  ON contact_addresses (contact_id);

CREATE TRIGGER contact_addresses_set_updated_at
  BEFORE UPDATE ON contact_addresses
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─── 6. contact_notes ─────────────────────────────────────────────────────────
-- Structured note history per contact. Legacy contacts.notes TEXT stays for compat.

CREATE TABLE IF NOT EXISTS contact_notes (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  contact_id  UUID        NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  agent_id    UUID        REFERENCES agents(id) ON DELETE SET NULL,
  content     TEXT        NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contact_notes_contact
  ON contact_notes (contact_id, created_at DESC);

CREATE TRIGGER contact_notes_set_updated_at
  BEFORE UPDATE ON contact_notes
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─── 7. contact_type_definitions ──────────────────────────────────────────────
-- Global catalog of contact type labels. Not org-scoped — shared platform-wide.
-- Replaces the denormalized types[] TEXT array for proper many-to-many.

CREATE TABLE IF NOT EXISTS contact_type_definitions (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  key         TEXT        UNIQUE NOT NULL,
  name        TEXT        NOT NULL,
  lead_type   TEXT,        -- maps to legacy LeadType field for routing logic
  sort_order  INTEGER     NOT NULL DEFAULT 0,
  is_active   BOOLEAN     NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Seed all 54 types from CRM_Staging.dbo.Contact_ContactTypes
INSERT INTO contact_type_definitions (key, name, lead_type, sort_order) VALUES
  ('account-company',       'Account/Company',         NULL,                    1),
  ('agent',                 'Agent',                   'Agent',                 2),
  ('broker',                'Broker',                  NULL,                    3),
  ('building',              'Building',                NULL,                    4),
  ('residential-buyer',     'Residential Buyer',       'Residential',           5),
  ('home-services',         'Home Services',           NULL,                    6),
  ('landlord',              'Landlord',                'Landlord',              7),
  ('other',                 'Other',                   NULL,                    8),
  ('seller',                'Seller',                  'Seller',                9),
  ('team',                  'Team',                    NULL,                   10),
  ('commercial-buyer',      'Commercial Buyer',        'Commercial',           11),
  ('customer',              'Customer',                'Standard',             12),
  ('international-buyer',   'International Buyer',     'Standard',             13),
  ('investor',              'Investor',                'Investor',             14),
  ('parents-buying',        'Parents Buying',          'Standard',             15),
  ('renter',                'Renter',                  'Renter',               16),
  ('lead',                  'Lead',                    'Standard',             17),
  ('vendor',                'Vendor',                  NULL,                   18),
  ('company',               'Company',                 NULL,                   19),
  ('tenant',                'Tenant',                  'Tenant',               20),
  ('showing-agent',         'Showing Agent',           NULL,                   21),
  ('client',                'Client',                  NULL,                   22),
  ('legal-services',        'Legal Services',          NULL,                   23),
  ('mortgage-services',     'Mortgage Services',       NULL,                   24),
  ('title-services',        'Title Services',          NULL,                   25),
  ('agent-broker',          'Agent/Broker',            'Agent/Broker',         26),
  ('buyer',                 'Buyer',                   'Buyer',                27),
  ('sphere-of-influence',   'Sphere of Influence',     'Sphere of Influence',  28),
  ('vendors-homes-services','Vendors/Homes Services',  'Vendors/Homes Services',29),
  ('steamboat-others',      'SteamBoat Others',        'SteamBoat Others',     30),
  ('new-lead',              'New Lead',                'New Lead',             31),
  ('my-elliman',            'My Elliman',              'My Elliman',           32),
  ('undefined',             'Undefined',               'Undefined',            33),
  ('services',              'Services',                NULL,                   34),
  ('past-client',           'Past Client',             NULL,                   35),
  ('prospect',              'Prospect',                NULL,                   36),
  ('broker-owner',          'Broker/Owner',            'Broker/Owner',         37),
  ('marketing',             'Marketing',               'Marketing',            38),
  ('sales',                 'Sales',                   'Sales',                39),
  ('technology',            'Technology',              'Technology',           40),
  ('lessor',                'Lessor',                  NULL,                   41),
  ('lessee',                'Lessee',                  NULL,                   42),
  ('referral-contact',      'Referral Contact',        NULL,                   43),
  ('real-estate-broker',    'Real Estate Broker',      'Real Estate Broker',   44),
  ('commercial-seller',     'Commercial Seller',       'Commercial Seller',    45),
  ('act-60',                'Act 60',                  'Act 60',               46),
  ('owner',                 'Owner',                   'Owner',                47),
  ('referral',              'Referral',                'Referral',             48),
  ('ambassador',            'Ambassador',              'Ambassador',           49),
  ('family-and-friends',    'Family and Friends',      'Family and friends',   50),
  ('business',              'Business',                'Business',             51),
  ('unassigned-lead',       'Unassigned Lead',         'Unassigned Lead',      52),
  ('golf',                  'Golf',                    'Golf',                 53),
  ('restaurant',            'Restaurant',              'Restaurant',           54)
ON CONFLICT (key) DO NOTHING;

-- ─── 8. contact_contact_types ─────────────────────────────────────────────────
-- Many-to-many bridge: contact ↔ type_definitions.
-- Sits alongside the denormalized types[] array; both can coexist during transition.

CREATE TABLE IF NOT EXISTS contact_contact_types (
  contact_id      UUID        NOT NULL REFERENCES contacts(id)                  ON DELETE CASCADE,
  contact_type_id UUID        NOT NULL REFERENCES contact_type_definitions(id)  ON DELETE CASCADE,
  org_id          UUID        NOT NULL REFERENCES organizations(id)              ON DELETE CASCADE,
  assigned_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (contact_id, contact_type_id)
);

CREATE INDEX IF NOT EXISTS idx_contact_contact_types_contact
  ON contact_contact_types (contact_id);
CREATE INDEX IF NOT EXISTS idx_contact_contact_types_type
  ON contact_contact_types (contact_type_id);
CREATE INDEX IF NOT EXISTS idx_contact_contact_types_org
  ON contact_contact_types (org_id, contact_type_id);

-- ─── 9. contact_relationship_types ───────────────────────────────────────────
-- Lookup table for how two contacts relate (e.g. Spouse, Child, Business Partner).
-- Mirrors CRM_Staging.dbo.ContactRelationshipTypes.

CREATE TABLE IF NOT EXISTS contact_relationship_types (
  id          UUID    PRIMARY KEY DEFAULT gen_random_uuid(),
  key         TEXT    UNIQUE NOT NULL,
  name        TEXT    NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0
);

INSERT INTO contact_relationship_types (key, name, sort_order) VALUES
  ('spouse',            'Spouse',             1),
  ('child',             'Child',              2),
  ('parent',            'Parent',             3),
  ('sibling',           'Sibling',            4),
  ('business-partner',  'Business Partner',   5),
  ('colleague',         'Colleague',          6),
  ('friend',            'Friend',             7),
  ('referral-source',   'Referral Source',    8),
  ('co-buyer',          'Co-Buyer',           9),
  ('co-seller',         'Co-Seller',         10),
  ('co-renter',         'Co-Renter',         11),
  ('guarantor',         'Guarantor',         12),
  ('attorney',          'Attorney',          13),
  ('accountant',        'Accountant',        14),
  ('contractor',        'Contractor',        15),
  ('property-manager',  'Property Manager',  16),
  ('other',             'Other',             17)
ON CONFLICT (key) DO NOTHING;

-- ─── 10. contact_relationships ────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS contact_relationships (
  id                       UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id                   UUID        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  contact_id               UUID        NOT NULL REFERENCES contacts(id)      ON DELETE CASCADE,
  related_contact_id       UUID        NOT NULL REFERENCES contacts(id)      ON DELETE CASCADE,
  relationship_type_id     UUID        NOT NULL REFERENCES contact_relationship_types(id),
  notes                    TEXT,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_contact_relationship UNIQUE (contact_id, related_contact_id, relationship_type_id),
  CONSTRAINT ck_not_self_relation    CHECK (contact_id <> related_contact_id)
);

CREATE INDEX IF NOT EXISTS idx_contact_relationships_contact
  ON contact_relationships (contact_id);
CREATE INDEX IF NOT EXISTS idx_contact_relationships_related
  ON contact_relationships (related_contact_id);

-- ─── Migration record ─────────────────────────────────────────────────────────

INSERT INTO public.schema_migrations (version, applied_at, description)
VALUES (
  '0015_contacts_normalization',
  now(),
  'Contacts: first_name/last_name/parent, contact_emails, contact_phones, contact_addresses, contact_notes, contact_type_definitions (54 seeded), contact_contact_types, contact_status_definitions, contact_relationships'
)
ON CONFLICT (version) DO NOTHING;

COMMIT;
