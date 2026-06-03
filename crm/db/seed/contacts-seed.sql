-- contacts-seed.sql
-- 35 test contacts for dev: 20 single-person, 10 multi-person households, 5 companies.
-- Apply via: psql -U postgres -d velocity -f contacts-seed.sql
--
-- Uses fixed UUIDs so re-running is idempotent (ON CONFLICT DO NOTHING).

DO $$
DECLARE
  v_org   UUID := '5c274a55-c486-4427-91f8-10daefce9021';
  v_agent UUID := '41b102b3-2799-42af-9661-963dbc5d8108';
BEGIN

-- ── Wipe existing seed contacts (safe for dev only) ───────────────────────────
DELETE FROM people          WHERE contact_id IN (SELECT id FROM contacts WHERE org_id = v_org AND agent_id = v_agent);
DELETE FROM contact_emails  WHERE contact_id IN (SELECT id FROM contacts WHERE org_id = v_org AND agent_id = v_agent);
DELETE FROM contact_phones  WHERE contact_id IN (SELECT id FROM contacts WHERE org_id = v_org AND agent_id = v_agent);
DELETE FROM tasks           WHERE org_id = v_org AND agent_id = v_agent;
DELETE FROM deals           WHERE org_id = v_org AND agent_id = v_agent;
DELETE FROM contacts        WHERE org_id = v_org AND agent_id = v_agent;

-- ─────────────────────────────────────────────────────────────────────────────
-- SECTION 1 — Single-person contacts (20)
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO contacts (id, org_id, agent_id, display_as, name, first_name, last_name, email, phone1, phone1_type, company, status, source, score, types, tag_labels, address, city, state, zip, created_at, updated_at) VALUES
  ('10000001-0000-0000-0000-000000000001', v_org, v_agent, 'person', 'James Hartley',      'James',      'Hartley',    'james.hartley@email.com',    '(212) 555-0101', 'Mobile',  NULL,                    'Hot',  'Zillow',      85, ARRAY['Buyer'],              ARRAY['VIP','Pre-Approved'],  '142 West 72nd St',        'New York',     'NY', '10023', now()-'180 days'::interval, now()),
  ('10000001-0000-0000-0000-000000000002', v_org, v_agent, 'person', 'Maria Santos',       'Maria',      'Santos',     'maria.santos@email.com',     '(212) 555-0102', 'Mobile',  NULL,                    'Warm', 'Referral',    70, ARRAY['Seller'],             ARRAY['Motivated'],           '88 Riverside Dr',         'New York',     'NY', '10024', now()-'150 days'::interval, now()),
  ('10000001-0000-0000-0000-000000000003', v_org, v_agent, 'person', 'David Chen',         'David',      'Chen',       'david.chen@email.com',       '(917) 555-0103', 'Mobile',  'Chen Tech LLC',         'New',  'Website',     50, ARRAY['Buyer','Renter'],     ARRAY[]::text[],                      '55 Water St Apt 12C',     'New York',     'NY', '10041', now()-'10 days'::interval,  now()),
  ('10000001-0000-0000-0000-000000000004', v_org, v_agent, 'person', 'Sarah Mitchell',     'Sarah',      'Mitchell',   'sarah.mitchell@email.com',   '(646) 555-0104', 'Mobile',  NULL,                    'Hot',  'Realtor.com', 90, ARRAY['Seller'],             ARRAY['Hot Lead','VIP'],      '320 E 86th St',           'New York',     'NY', '10028', now()-'45 days'::interval,  now()),
  ('10000001-0000-0000-0000-000000000005', v_org, v_agent, 'person', 'Thomas Blake',       'Thomas',     'Blake',      'thomas.blake@email.com',     '(212) 555-0105', 'Office',  'Blake Capital',         'Cold', 'LinkedIn',    30, ARRAY['Buyer'],              ARRAY[]::text[],                      '1 World Trade Ctr',       'New York',     'NY', '10007', now()-'200 days'::interval, now()),
  ('10000001-0000-0000-0000-000000000006', v_org, v_agent, 'person', 'Emily Rodriguez',    'Emily',      'Rodriguez',  'emily.r@email.com',          '(718) 555-0106', 'Mobile',  NULL,                    'Warm', 'Open House',  65, ARRAY['Renter'],             ARRAY['Budget: $3K/mo'],      '400 E 67th St Apt 5B',    'New York',     'NY', '10065', now()-'30 days'::interval,  now()),
  ('10000001-0000-0000-0000-000000000007', v_org, v_agent, 'person', 'Michael Chang',      'Michael',    'Chang',      'michael.chang@email.com',    '(212) 555-0107', 'Mobile',  NULL,                    'Hot',  'Referral',    88, ARRAY['Buyer'],              ARRAY['Pre-Approved','VIP'],  '200 Central Park S',      'New York',     'NY', '10019', now()-'20 days'::interval,  now()),
  ('10000001-0000-0000-0000-000000000008', v_org, v_agent, 'person', 'Jennifer Walsh',     'Jennifer',   'Walsh',      'jennifer.walsh@email.com',   '(917) 555-0108', 'Mobile',  NULL,                    'Warm', 'Zillow',      72, ARRAY['Seller','Landlord'],  ARRAY['Portfolio Owner'],     '110 Riverside Blvd',      'New York',     'NY', '10069', now()-'60 days'::interval,  now()),
  ('10000001-0000-0000-0000-000000000009', v_org, v_agent, 'person', 'Robert Kim',         'Robert',     'Kim',        'robert.kim@email.com',       '(646) 555-0109', 'Mobile',  NULL,                    'New',  'Website',     50, ARRAY['Buyer'],              ARRAY[]::text[],                      '350 W 42nd St',           'New York',     'NY', '10036', now()-'5 days'::interval,   now()),
  ('10000001-0000-0000-0000-000000000010', v_org, v_agent, 'person', 'Amanda Foster',      'Amanda',     'Foster',     'amanda.foster@email.com',    '(212) 555-0110', 'Mobile',  NULL,                    'Hot',  'Social Media',82, ARRAY['Renter'],             ARRAY['Urgent','$4K/mo'],     '520 W 28th St',           'New York',     'NY', '10001', now()-'15 days'::interval,  now()),
  ('10000001-0000-0000-0000-000000000011', v_org, v_agent, 'person', 'Steven Park',        'Steven',     'Park',       'steven.park@email.com',      '(917) 555-0111', 'Mobile',  'Park Industries',       'Warm', 'Referral',    68, ARRAY['Buyer','Investor'],   ARRAY['Commercial'],          '1440 Broadway Ste 2200',  'New York',     'NY', '10018', now()-'90 days'::interval,  now()),
  ('10000001-0000-0000-0000-000000000012', v_org, v_agent, 'person', 'Lisa Brennan',       'Lisa',       'Brennan',    'lisa.brennan@email.com',     '(212) 555-0112', 'Mobile',  NULL,                    'New',  'Cold Call',   45, ARRAY['Seller'],             ARRAY[]::text[],                      '75 Bank St',              'New York',     'NY', '10014', now()-'3 days'::interval,   now()),
  ('10000001-0000-0000-0000-000000000013', v_org, v_agent, 'person', 'Christopher Evans',  'Christopher','Evans',      'chris.evans@email.com',      '(646) 555-0113', 'Mobile',  NULL,                    'Hot',  'Zillow',      92, ARRAY['Buyer'],              ARRAY['VIP','Pre-Approved'],  '15 Central Park W',       'New York',     'NY', '10023', now()-'8 days'::interval,   now()),
  ('10000001-0000-0000-0000-000000000014', v_org, v_agent, 'person', 'Nicole Thompson',    'Nicole',     'Thompson',   'nicole.t@email.com',         '(718) 555-0114', 'Mobile',  NULL,                    'Warm', 'Open House',  60, ARRAY['Renter'],             ARRAY['Flexible Timeline'],   '180 Water St',            'New York',     'NY', '10038', now()-'25 days'::interval,  now()),
  ('10000001-0000-0000-0000-000000000015', v_org, v_agent, 'person', 'Daniel Rivera',      'Daniel',     'Rivera',     'daniel.rivera@email.com',    '(917) 555-0115', 'Mobile',  'Rivera Capital LLC',    'Hot',  'Referral',    95, ARRAY['Buyer','Investor'],   ARRAY['VIP','High Budget'],   '432 Park Ave',            'New York',     'NY', '10022', now()-'12 days'::interval,  now()),
  ('10000001-0000-0000-0000-000000000016', v_org, v_agent, 'person', 'Michelle Lee',       'Michelle',   'Lee',        'michelle.lee@email.com',     '(212) 555-0116', 'Mobile',  NULL,                    'Cold', 'Website',     25, ARRAY['Seller'],             ARRAY[]::text[],                      '245 E 63rd St',           'New York',     'NY', '10065', now()-'120 days'::interval, now()),
  ('10000001-0000-0000-0000-000000000017', v_org, v_agent, 'person', 'Kevin O''Brien',     'Kevin',      'O''Brien',   'kevin.obrien@email.com',     '(646) 555-0117', 'Mobile',  NULL,                    'New',  'Realtor.com', 55, ARRAY['Buyer'],              ARRAY[]::text[],                      '300 Mercer St',           'New York',     'NY', '10003', now()-'7 days'::interval,   now()),
  ('10000001-0000-0000-0000-000000000018', v_org, v_agent, 'person', 'Patricia Nguyen',    'Patricia',   'Nguyen',     'patricia.n@email.com',       '(917) 555-0118', 'Mobile',  NULL,                    'Warm', 'Social Media',63, ARRAY['Renter'],             ARRAY['Moving Soon'],         '100 Barclay St',          'New York',     'NY', '10007', now()-'40 days'::interval,  now()),
  ('10000001-0000-0000-0000-000000000019', v_org, v_agent, 'person', 'Brandon Wilson',     'Brandon',    'Wilson',     'brandon.wilson@email.com',   '(212) 555-0119', 'Mobile',  NULL,                    'Hot',  'LinkedIn',    87, ARRAY['Buyer'],              ARRAY['Pre-Approved'],        '56 Leonard St',           'New York',     'NY', '10013', now()-'18 days'::interval,  now()),
  ('10000001-0000-0000-0000-000000000020', v_org, v_agent, 'person', 'Rachel Green',       'Rachel',     'Green',      'rachel.green@email.com',     '(718) 555-0120', 'Mobile',  NULL,                    'Warm', 'Zillow',      74, ARRAY['Seller'],             ARRAY['Motivated Seller'],    '420 E 80th St',           'New York',     'NY', '10075', now()-'55 days'::interval,  now())
ON CONFLICT (id) DO NOTHING;

-- ─────────────────────────────────────────────────────────────────────────────
-- SECTION 2 — Multi-person household contacts (10)
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO contacts (id, org_id, agent_id, display_as, name, first_name, last_name, email, phone1, phone1_type, status, source, score, types, tag_labels, address, city, state, zip, created_at, updated_at) VALUES
  ('10000002-0000-0000-0000-000000000001', v_org, v_agent, 'person', 'Robert & Linda Johnson',  'Robert',  'Johnson',   'robert.johnson@email.com',   '(212) 555-0201', 'Mobile', 'Hot',  'Referral',   88, ARRAY['Buyer'],          ARRAY['VIP','Pre-Approved'], '740 Park Ave',           'New York', 'NY', '10021', now()-'30 days'::interval,  now()),
  ('10000002-0000-0000-0000-000000000002', v_org, v_agent, 'person', 'The Martinez Family',     'Carlos',  'Martinez',  'carlos.martinez@email.com',  '(917) 555-0202', 'Mobile', 'Warm', 'Zillow',     75, ARRAY['Buyer'],          ARRAY['Family','Schools'],   '88 Morningside Dr',      'New York', 'NY', '10027', now()-'45 days'::interval,  now()),
  ('10000002-0000-0000-0000-000000000003', v_org, v_agent, 'person', 'Williams Household',      'James',   'Williams',  'james.williams@email.com',   '(646) 555-0203', 'Mobile', 'Hot',  'Open House', 91, ARRAY['Buyer'],          ARRAY['VIP','Upsizing'],     '25 Columbus Circle',     'New York', 'NY', '10023', now()-'15 days'::interval,  now()),
  ('10000002-0000-0000-0000-000000000004', v_org, v_agent, 'person', 'Anderson Family',         'Michael', 'Anderson',  'michael.a@email.com',        '(212) 555-0204', 'Mobile', 'Warm', 'Realtor.com',70, ARRAY['Seller'],         ARRAY['Downsizing'],         '150 E 72nd St',          'New York', 'NY', '10021', now()-'60 days'::interval,  now()),
  ('10000002-0000-0000-0000-000000000005', v_org, v_agent, 'person', 'Thompson & Partners',     'Eric',    'Thompson',  'eric.thompson@email.com',    '(917) 555-0205', 'Mobile', 'Hot',  'Referral',   93, ARRAY['Buyer','Investor'],ARRAY['Commercial','VIP'],   '30 Hudson Yards',        'New York', 'NY', '10001', now()-'20 days'::interval,  now()),
  ('10000002-0000-0000-0000-000000000006', v_org, v_agent, 'person', 'The Patel Family',        'Raj',     'Patel',     'raj.patel@email.com',        '(646) 555-0206', 'Mobile', 'Warm', 'Website',    67, ARRAY['Buyer'],          ARRAY['First-Time Buyer'],   '101 Clark St',           'Brooklyn', 'NY', '11201', now()-'35 days'::interval,  now()),
  ('10000002-0000-0000-0000-000000000007', v_org, v_agent, 'person', 'Morrison Household',      'Sean',    'Morrison',  'sean.morrison@email.com',    '(212) 555-0207', 'Mobile', 'Hot',  'Zillow',     84, ARRAY['Buyer'],          ARRAY['Pre-Approved'],       '220 Riverside Dr',       'New York', 'NY', '10025', now()-'10 days'::interval,  now()),
  ('10000002-0000-0000-0000-000000000008', v_org, v_agent, 'person', 'Chen Business Group',     'Wei',     'Chen',      'wei.chen@email.com',         '(917) 555-0208', 'Mobile', 'Warm', 'LinkedIn',   78, ARRAY['Investor'],       ARRAY['Commercial','LLC'],   '399 Park Ave',           'New York', 'NY', '10022', now()-'50 days'::interval,  now()),
  ('10000002-0000-0000-0000-000000000009', v_org, v_agent, 'person', 'Davis Family',            'Tom',     'Davis',     'tom.davis@email.com',        '(646) 555-0209', 'Mobile', 'Hot',  'Referral',   86, ARRAY['Seller'],         ARRAY['Motivated'],          '565 Park Ave',           'New York', 'NY', '10065', now()-'25 days'::interval,  now()),
  ('10000002-0000-0000-0000-000000000010', v_org, v_agent, 'person', 'Garcia & Associates',     'Roberto', 'Garcia',    'roberto.garcia@email.com',   '(212) 555-0210', 'Mobile', 'Hot',  'Referral',   89, ARRAY['Buyer'],          ARRAY['VIP','Co-Buyer'],     'One57 157 W 57th St',    'New York', 'NY', '10019', now()-'5 days'::interval,   now())
ON CONFLICT (id) DO NOTHING;

-- Sub-people for household contacts
INSERT INTO people (id, contact_id, role, name, email, phone1, phone1_type, sort_order, created_at, updated_at) VALUES
  -- Johnson household
  ('20000001-0000-0000-0000-000000000001','10000002-0000-0000-0000-000000000001','Primary',       'Robert Johnson',  'robert.johnson@email.com', '(212) 555-0201','Mobile',  0, now(), now()),
  ('20000001-0000-0000-0000-000000000002','10000002-0000-0000-0000-000000000001','Spouse',         'Linda Johnson',   'linda.j@email.com',        '(212) 555-0211','Mobile',  1, now(), now()),
  -- Martinez Family
  ('20000002-0000-0000-0000-000000000001','10000002-0000-0000-0000-000000000002','Primary',       'Carlos Martinez', 'carlos.martinez@email.com','(917) 555-0202','Mobile',  0, now(), now()),
  ('20000002-0000-0000-0000-000000000002','10000002-0000-0000-0000-000000000002','Spouse',         'Ana Martinez',    'ana.martinez@email.com',   '(917) 555-0212','Mobile',  1, now(), now()),
  ('20000002-0000-0000-0000-000000000003','10000002-0000-0000-0000-000000000002','Family Member',  'Sofia Martinez',  NULL,                       NULL,             NULL,      2, now(), now()),
  -- Williams Household
  ('20000003-0000-0000-0000-000000000001','10000002-0000-0000-0000-000000000003','Primary',       'James Williams',  'james.williams@email.com', '(646) 555-0203','Mobile',  0, now(), now()),
  ('20000003-0000-0000-0000-000000000002','10000002-0000-0000-0000-000000000003','Spouse',         'Catherine Williams','cath.w@email.com',       '(646) 555-0213','Mobile',  1, now(), now()),
  ('20000003-0000-0000-0000-000000000003','10000002-0000-0000-0000-000000000003','Family Member',  'Henry Williams',  NULL,                       NULL,             NULL,      2, now(), now()),
  ('20000003-0000-0000-0000-000000000004','10000002-0000-0000-0000-000000000003','Family Member',  'Grace Williams',  NULL,                       NULL,             NULL,      3, now(), now()),
  -- Anderson Family
  ('20000004-0000-0000-0000-000000000001','10000002-0000-0000-0000-000000000004','Primary',       'Michael Anderson','michael.a@email.com',      '(212) 555-0204','Mobile',  0, now(), now()),
  ('20000004-0000-0000-0000-000000000002','10000002-0000-0000-0000-000000000004','Spouse',         'Susan Anderson',  'susan.a@email.com',        '(212) 555-0214','Mobile',  1, now(), now()),
  ('20000004-0000-0000-0000-000000000003','10000002-0000-0000-0000-000000000004','Family Member',  'Tyler Anderson',  NULL,                       NULL,             NULL,      2, now(), now()),
  -- Thompson & Partners
  ('20000005-0000-0000-0000-000000000001','10000002-0000-0000-0000-000000000005','Primary',       'Eric Thompson',   'eric.thompson@email.com',  '(917) 555-0205','Mobile',  0, now(), now()),
  ('20000005-0000-0000-0000-000000000002','10000002-0000-0000-0000-000000000005','Other',          'Diane Cooper',    'diane.c@email.com',        '(917) 555-0215','Mobile',  1, now(), now()),
  -- Patel Family
  ('20000006-0000-0000-0000-000000000001','10000002-0000-0000-0000-000000000006','Primary',       'Raj Patel',       'raj.patel@email.com',      '(646) 555-0206','Mobile',  0, now(), now()),
  ('20000006-0000-0000-0000-000000000002','10000002-0000-0000-0000-000000000006','Spouse',         'Priya Patel',     'priya.p@email.com',        '(646) 555-0216','Mobile',  1, now(), now()),
  ('20000006-0000-0000-0000-000000000003','10000002-0000-0000-0000-000000000006','Family Member',  'Arjun Patel',     NULL,                       NULL,             NULL,      2, now(), now()),
  -- Morrison Household
  ('20000007-0000-0000-0000-000000000001','10000002-0000-0000-0000-000000000007','Primary',       'Sean Morrison',   'sean.morrison@email.com',  '(212) 555-0207','Mobile',  0, now(), now()),
  ('20000007-0000-0000-0000-000000000002','10000002-0000-0000-0000-000000000007','Spouse',         'Fiona Morrison',  'fiona.m@email.com',        '(212) 555-0217','Mobile',  1, now(), now()),
  -- Chen Business Group
  ('20000008-0000-0000-0000-000000000001','10000002-0000-0000-0000-000000000008','Primary',       'Wei Chen',        'wei.chen@email.com',       '(917) 555-0208','Mobile',  0, now(), now()),
  ('20000008-0000-0000-0000-000000000002','10000002-0000-0000-0000-000000000008','Other',          'Lucy Zhang',      'lucy.z@email.com',         '(917) 555-0218','Mobile',  1, now(), now()),
  ('20000008-0000-0000-0000-000000000003','10000002-0000-0000-0000-000000000008','Other',          'Marcus Lee',      'marcus.l@email.com',       '(917) 555-0228','Mobile',  2, now(), now()),
  -- Davis Family
  ('20000009-0000-0000-0000-000000000001','10000002-0000-0000-0000-000000000009','Primary',       'Tom Davis',       'tom.davis@email.com',      '(646) 555-0209','Mobile',  0, now(), now()),
  ('20000009-0000-0000-0000-000000000002','10000002-0000-0000-0000-000000000009','Spouse',         'Barbara Davis',   'barbara.d@email.com',      '(646) 555-0219','Mobile',  1, now(), now()),
  ('20000009-0000-0000-0000-000000000003','10000002-0000-0000-0000-000000000009','Family Member',  'Jack Davis',      NULL,                       NULL,             NULL,      2, now(), now()),
  ('20000009-0000-0000-0000-000000000004','10000002-0000-0000-0000-000000000009','Family Member',  'Emma Davis',      NULL,                       NULL,             NULL,      3, now(), now()),
  -- Garcia & Associates
  ('20000010-0000-0000-0000-000000000001','10000002-0000-0000-0000-000000000010','Primary',       'Roberto Garcia',  'roberto.garcia@email.com', '(212) 555-0210','Mobile',  0, now(), now()),
  ('20000010-0000-0000-0000-000000000002','10000002-0000-0000-0000-000000000010','Spouse',         'Elena Garcia',    'elena.g@email.com',        '(212) 555-0220','Mobile',  1, now(), now()),
  ('20000010-0000-0000-0000-000000000003','10000002-0000-0000-0000-000000000010','Other',          'Maria Reyes',     'maria.r@email.com',        '(212) 555-0230','Mobile',  2, now(), now())
ON CONFLICT (id) DO NOTHING;

-- ─────────────────────────────────────────────────────────────────────────────
-- SECTION 3 — Company contacts (5)
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO contacts (id, org_id, agent_id, display_as, name, company, email, phone1, phone1_type, status, source, score, types, tag_labels, address, city, state, zip, created_at, updated_at) VALUES
  ('10000003-0000-0000-0000-000000000001', v_org, v_agent, 'company', 'Sunshine Realty LLC',       'Sunshine Realty LLC',       'info@sunshine-realty.com',   '(212) 555-0301', 'Office', 'Warm', 'Referral',  70, ARRAY['Buyer','Investor'],  ARRAY['Commercial'],         '551 Fifth Ave',           'New York', 'NY', '10176', now()-'90 days'::interval,  now()),
  ('10000003-0000-0000-0000-000000000002', v_org, v_agent, 'company', 'Blue Harbor Investments',   'Blue Harbor Investments',   'contact@blueharbor.com',     '(212) 555-0302', 'Office', 'Hot',  'LinkedIn',  85, ARRAY['Investor'],          ARRAY['Commercial','VIP'],   '1290 Sixth Ave',          'New York', 'NY', '10104', now()-'40 days'::interval,  now()),
  ('10000003-0000-0000-0000-000000000003', v_org, v_agent, 'company', 'Apex Property Group',       'Apex Property Group',       'info@apexproperty.com',      '(646) 555-0303', 'Office', 'Warm', 'Referral',  68, ARRAY['Investor','Buyer'],  ARRAY['Commercial'],         '575 Lexington Ave',       'New York', 'NY', '10022', now()-'70 days'::interval,  now()),
  ('10000003-0000-0000-0000-000000000004', v_org, v_agent, 'company', 'Summit Capital Partners',   'Summit Capital Partners',   'info@summitcap.com',         '(917) 555-0304', 'Office', 'Hot',  'Referral',  91, ARRAY['Investor'],          ARRAY['VIP','Commercial'],   '383 Madison Ave',         'New York', 'NY', '10017', now()-'20 days'::interval,  now()),
  ('10000003-0000-0000-0000-000000000005', v_org, v_agent, 'company', 'Greenfield Developers',     'Greenfield Developers',     'hello@greenfield.com',       '(212) 555-0305', 'Office', 'Warm', 'Website',   65, ARRAY['Investor'],          ARRAY['Development'],        '220 E 42nd St',           'New York', 'NY', '10017', now()-'55 days'::interval,  now())
ON CONFLICT (id) DO NOTHING;

-- Sub-people for company contacts (primary contacts)
INSERT INTO people (id, contact_id, role, name, email, phone1, phone1_type, title, sort_order, created_at, updated_at) VALUES
  ('30000001-0000-0000-0000-000000000001','10000003-0000-0000-0000-000000000001','Primary',  'Steve Morton',  'steve@sunshine-realty.com', '(212) 555-0311','Mobile','Managing Broker',  0, now(), now()),
  ('30000002-0000-0000-0000-000000000001','10000003-0000-0000-0000-000000000002','Primary',  'Jessica Waters','jessica@blueharbor.com',    '(212) 555-0312','Mobile','CEO',              0, now(), now()),
  ('30000002-0000-0000-0000-000000000002','10000003-0000-0000-0000-000000000002','Other',    'Paul Chen',     'paul@blueharbor.com',       '(212) 555-0322','Mobile','VP Acquisitions',  1, now(), now()),
  ('30000003-0000-0000-0000-000000000001','10000003-0000-0000-0000-000000000003','Primary',  'Ryan Torres',   'ryan@apexproperty.com',     '(646) 555-0313','Mobile','Principal',        0, now(), now()),
  ('30000004-0000-0000-0000-000000000001','10000003-0000-0000-0000-000000000004','Primary',  'Nicole Chen',   'nicole@summitcap.com',      '(917) 555-0314','Mobile','Managing Partner', 0, now(), now()),
  ('30000004-0000-0000-0000-000000000002','10000003-0000-0000-0000-000000000004','Other',    'David Kim',     'david@summitcap.com',       '(917) 555-0324','Mobile','Partner',          1, now(), now()),
  ('30000005-0000-0000-0000-000000000001','10000003-0000-0000-0000-000000000005','Primary',  'Andrew Park',   'andrew@greenfield.com',     '(212) 555-0315','Mobile','Director',         0, now(), now())
ON CONFLICT (id) DO NOTHING;

END $$;
