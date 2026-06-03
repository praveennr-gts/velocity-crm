-- activities-seed.sql
-- Seed activities for the 35 test contacts so the "Last Action" column
-- in the contacts list shows realistically.
-- Apply via: psql -U postgres -d velocity -f activities-seed.sql

DO $$
DECLARE
  v_org   UUID := '5c274a55-c486-4427-91f8-10daefce9021';
  v_agent UUID := '41b102b3-2799-42af-9661-963dbc5d8108';
BEGIN

DELETE FROM activities
WHERE org_id = v_org AND agent_id = v_agent
  AND contact_id LIKE '1000000%' OR contact_id LIKE '2000000%';

-- ── Single-person contacts ─────────────────────────────────────────────────
INSERT INTO activities (id, org_id, agent_id, contact_id, type, subtype, status, d, dt, message) VALUES
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000001', 'Call',    'Connected',  'completed', CURRENT_DATE - 2,  (CURRENT_TIMESTAMP - INTERVAL '2 days')::timestamptz,  'Discussed budget and timeline'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000001', 'Email',   'Sent',       'completed', CURRENT_DATE - 8,  (CURRENT_TIMESTAMP - INTERVAL '8 days')::timestamptz,  'Sent pre-approval checklist'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000002', 'Email',   'Received',   'completed', CURRENT_DATE - 1,  (CURRENT_TIMESTAMP - INTERVAL '1 day')::timestamptz,   'Confirmed interest in Park Ave listing'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000002', 'Call',    'Voicemail',  'completed', CURRENT_DATE - 5,  (CURRENT_TIMESTAMP - INTERVAL '5 days')::timestamptz,  'Left voicemail re: showing'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000003', 'Meeting', 'Attended',   'completed', CURRENT_DATE - 3,  (CURRENT_TIMESTAMP - INTERVAL '3 days')::timestamptz,  'Initial buyer consultation'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000004', 'Tour',    'Attended',   'completed', CURRENT_DATE - 1,  (CURRENT_TIMESTAMP - INTERVAL '1 day')::timestamptz,   'Toured 3 listings on E 86th St'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000004', 'Call',    'Connected',  'completed', CURRENT_DATE - 7,  (CURRENT_TIMESTAMP - INTERVAL '7 days')::timestamptz,  'Discussed pricing strategy'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000005', 'Email',   'Sent',       'completed', CURRENT_DATE - 14, (CURRENT_TIMESTAMP - INTERVAL '14 days')::timestamptz, 'Followed up on market report'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000006', 'Text',    'Sent',       'completed', CURRENT_DATE - 2,  (CURRENT_TIMESTAMP - INTERVAL '2 days')::timestamptz,  'Confirmed appointment time'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000007', 'Call',    'Connected',  'completed', CURRENT_DATE - 1,  (CURRENT_TIMESTAMP - INTERVAL '1 day')::timestamptz,   'Pre-approval confirmed'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000007', 'Tour',    'Attended',   'completed', CURRENT_DATE - 4,  (CURRENT_TIMESTAMP - INTERVAL '4 days')::timestamptz,  'Toured Columbus Circle penthouse'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000008', 'Email',   'Received',   'completed', CURRENT_DATE - 3,  (CURRENT_TIMESTAMP - INTERVAL '3 days')::timestamptz,  'Requested CMA for Riverside Blvd unit'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000009', 'Call',    'No Answer',  'completed', CURRENT_DATE - 1,  (CURRENT_TIMESTAMP - INTERVAL '1 day')::timestamptz,   'No answer, left message'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000010', 'Text',    'Received',   'completed', CURRENT_DATE,      CURRENT_TIMESTAMP::timestamptz,                        'Asking about availability this weekend'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000011', 'Meeting', 'Attended',   'completed', CURRENT_DATE - 6,  (CURRENT_TIMESTAMP - INTERVAL '6 days')::timestamptz,  'Investment strategy session'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000012', 'Call',    'Connected',  'completed', CURRENT_DATE - 3,  (CURRENT_TIMESTAMP - INTERVAL '3 days')::timestamptz,  'Intro call, gauging timeline'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000013', 'Tour',    'Attended',   'completed', CURRENT_DATE - 1,  (CURRENT_TIMESTAMP - INTERVAL '1 day')::timestamptz,   'Toured 15 Central Park West'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000013', 'Call',    'Connected',  'completed', CURRENT_DATE - 5,  (CURRENT_TIMESTAMP - INTERVAL '5 days')::timestamptz,  'Offer discussion'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000014', 'Email',   'Sent',       'completed', CURRENT_DATE - 4,  (CURRENT_TIMESTAMP - INTERVAL '4 days')::timestamptz,  'Sent available rentals list'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000015', 'Call',    'Connected',  'completed', CURRENT_DATE,      CURRENT_TIMESTAMP::timestamptz,                        'Discussed 432 Park offer strategy'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000016', 'Email',   'Sent',       'completed', CURRENT_DATE - 20, (CURRENT_TIMESTAMP - INTERVAL '20 days')::timestamptz, 'Market update for their area'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000017', 'Text',    'Received',   'completed', CURRENT_DATE - 2,  (CURRENT_TIMESTAMP - INTERVAL '2 days')::timestamptz,  'Asking about open houses this week'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000018', 'Call',    'Connected',  'completed', CURRENT_DATE - 5,  (CURRENT_TIMESTAMP - INTERVAL '5 days')::timestamptz,  'Discussed move-in timeline'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000019', 'Tour',    'Attended',   'completed', CURRENT_DATE - 2,  (CURRENT_TIMESTAMP - INTERVAL '2 days')::timestamptz,  'Toured Leonard St unit'),
  (gen_random_uuid(), v_org, v_agent, '10000001-0000-0000-0000-000000000020', 'Email',   'Received',   'completed', CURRENT_DATE - 6,  (CURRENT_TIMESTAMP - INTERVAL '6 days')::timestamptz,  'Accepted showing request'),

-- ── Multi-person household contacts ────────────────────────────────────────
  (gen_random_uuid(), v_org, v_agent, '10000002-0000-0000-0000-000000000001', 'Meeting', 'Attended',   'completed', CURRENT_DATE - 3,  (CURRENT_TIMESTAMP - INTERVAL '3 days')::timestamptz,  'Buyer consultation with Robert & Linda'),
  (gen_random_uuid(), v_org, v_agent, '10000002-0000-0000-0000-000000000002', 'Tour',    'Attended',   'completed', CURRENT_DATE - 5,  (CURRENT_TIMESTAMP - INTERVAL '5 days')::timestamptz,  'Family toured 3 Morningside properties'),
  (gen_random_uuid(), v_org, v_agent, '10000002-0000-0000-0000-000000000003', 'Call',    'Connected',  'completed', CURRENT_DATE - 1,  (CURRENT_TIMESTAMP - INTERVAL '1 day')::timestamptz,   'Williams family - offer accepted'),
  (gen_random_uuid(), v_org, v_agent, '10000002-0000-0000-0000-000000000004', 'Email',   'Sent',       'completed', CURRENT_DATE - 8,  (CURRENT_TIMESTAMP - INTERVAL '8 days')::timestamptz,  'Sent downsizing options'),
  (gen_random_uuid(), v_org, v_agent, '10000002-0000-0000-0000-000000000005', 'Meeting', 'Attended',   'completed', CURRENT_DATE - 2,  (CURRENT_TIMESTAMP - INTERVAL '2 days')::timestamptz,  'Investment review with Thompson partners'),
  (gen_random_uuid(), v_org, v_agent, '10000002-0000-0000-0000-000000000007', 'Call',    'Connected',  'completed', CURRENT_DATE - 1,  (CURRENT_TIMESTAMP - INTERVAL '1 day')::timestamptz,   'Morrison offer discussion'),
  (gen_random_uuid(), v_org, v_agent, '10000002-0000-0000-0000-000000000009', 'Tour',    'Attended',   'completed', CURRENT_DATE - 3,  (CURRENT_TIMESTAMP - INTERVAL '3 days')::timestamptz,  'Davis family toured Park Ave unit'),

-- ── Company contacts ────────────────────────────────────────────────────────
  (gen_random_uuid(), v_org, v_agent, '10000003-0000-0000-0000-000000000001', 'Email',   'Received',   'completed', CURRENT_DATE - 4,  (CURRENT_TIMESTAMP - INTERVAL '4 days')::timestamptz,  'Sunshine Realty LOI received'),
  (gen_random_uuid(), v_org, v_agent, '10000003-0000-0000-0000-000000000002', 'Meeting', 'Attended',   'completed', CURRENT_DATE - 2,  (CURRENT_TIMESTAMP - INTERVAL '2 days')::timestamptz,  'Blue Harbor portfolio review'),
  (gen_random_uuid(), v_org, v_agent, '10000003-0000-0000-0000-000000000004', 'Call',    'Connected',  'completed', CURRENT_DATE - 1,  (CURRENT_TIMESTAMP - INTERVAL '1 day')::timestamptz,   'Summit Capital - closing details')
;

END $$;
