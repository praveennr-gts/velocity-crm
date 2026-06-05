-- Seed update: link portfolio.users to velocity CRM contact IDs
-- Run AFTER migration 0004_crm_contact_id.sql
-- Maps each portfolio user (id_user 1–35) to the corresponding contacts.id in velocity DB.

BEGIN;

UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000005' WHERE id_user = 1;  -- Thomas Blake
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000001' WHERE id_user = 2;  -- James Hartley
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000002' WHERE id_user = 3;  -- Maria Santos
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000016' WHERE id_user = 4;  -- Michelle Lee
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000011' WHERE id_user = 5;  -- Steven Park
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000008' WHERE id_user = 6;  -- Jennifer Walsh
UPDATE portfolio.users SET crm_contact_id = '10000002-0000-0000-0000-000000000004' WHERE id_user = 7;  -- Michael Anderson
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000020' WHERE id_user = 8;  -- Rachel Green
UPDATE portfolio.users SET crm_contact_id = '10000002-0000-0000-0000-000000000008' WHERE id_user = 9;  -- Wei Chen
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000004' WHERE id_user = 10; -- Sarah Mitchell
UPDATE portfolio.users SET crm_contact_id = '10000002-0000-0000-0000-000000000002' WHERE id_user = 11; -- Carlos Martinez
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000018' WHERE id_user = 12; -- Patricia Nguyen
UPDATE portfolio.users SET crm_contact_id = '10000002-0000-0000-0000-000000000006' WHERE id_user = 13; -- Raj Patel
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000006' WHERE id_user = 14; -- Emily Rodriguez
UPDATE portfolio.users SET crm_contact_id = '10000002-0000-0000-0000-000000000001' WHERE id_user = 15; -- Robert Johnson
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000014' WHERE id_user = 16; -- Nicole Thompson
UPDATE portfolio.users SET crm_contact_id = '10000002-0000-0000-0000-000000000009' WHERE id_user = 17; -- Tom Davis
UPDATE portfolio.users SET crm_contact_id = '10000002-0000-0000-0000-000000000005' WHERE id_user = 18; -- Eric Thompson
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000007' WHERE id_user = 19; -- Michael Chang
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000019' WHERE id_user = 20; -- Brandon Wilson
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000010' WHERE id_user = 21; -- Amanda Foster
UPDATE portfolio.users SET crm_contact_id = '10000002-0000-0000-0000-000000000003' WHERE id_user = 22; -- James Williams
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000015' WHERE id_user = 23; -- Daniel Rivera
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000003' WHERE id_user = 24; -- David Chen
UPDATE portfolio.users SET crm_contact_id = '10000002-0000-0000-0000-000000000007' WHERE id_user = 25; -- Sean Morrison
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000013' WHERE id_user = 26; -- Christopher Evans
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000017' WHERE id_user = 27; -- Kevin O'Brien
UPDATE portfolio.users SET crm_contact_id = '10000002-0000-0000-0000-000000000010' WHERE id_user = 28; -- Roberto Garcia
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000009' WHERE id_user = 29; -- Robert Kim
UPDATE portfolio.users SET crm_contact_id = '10000001-0000-0000-0000-000000000012' WHERE id_user = 30; -- Lisa Brennan
UPDATE portfolio.users SET crm_contact_id = '10000003-0000-0000-0000-000000000001' WHERE id_user = 31; -- Sunshine Realty
UPDATE portfolio.users SET crm_contact_id = '10000003-0000-0000-0000-000000000002' WHERE id_user = 32; -- Blue Harbor
UPDATE portfolio.users SET crm_contact_id = '10000003-0000-0000-0000-000000000003' WHERE id_user = 33; -- Apex Property
UPDATE portfolio.users SET crm_contact_id = '10000003-0000-0000-0000-000000000005' WHERE id_user = 34; -- Greenfield
UPDATE portfolio.users SET crm_contact_id = '10000003-0000-0000-0000-000000000004' WHERE id_user = 35; -- Summit Capital

COMMIT;
