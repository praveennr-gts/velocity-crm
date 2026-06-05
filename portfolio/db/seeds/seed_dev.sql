-- Affinity database seed — development only
-- Creates portfolio.* data for all 35 seed contacts in the velocity DB.
-- Run AFTER migrations 0001–0003.
--
-- id_client / id_website = 529 (matches our ES listing ID prefix 529-l-*)
-- agent_association_id   = 82278 (agent legacy ID from agents.account_hierarchy)
-- agent_association_email = jeyamurugank@gabriels.net

BEGIN;

-- ─── portfolio.users (one per contact) ───────────────────────────────────────
-- Ordered to match contacts table insert order so IDs are predictable.

INSERT INTO portfolio.users
    (id_client, id_website, provider, email_alert, alert_format,
     agent_association_id, agent_association_email, enabled, date_created)
VALUES
-- Individual contacts
(529, 529, 'Website',  1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '180 days'), -- 1  Thomas Blake
(529, 529, 'Website',  1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '365 days'), -- 2  James Hartley
(529, 529, 'Google',   1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '320 days'), -- 3  Maria Santos
(529, 529, 'Website',  0, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '90 days'),  -- 4  Michelle Lee
(529, 529, 'Facebook', 1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '200 days'), -- 5  Steven Park
(529, 529, 'Website',  1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '150 days'), -- 6  Jennifer Walsh
(529, 529, 'Google',   1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '240 days'), -- 7  Michael Anderson
(529, 529, 'Website',  1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '60 days'),  -- 8  Rachel Green
(529, 529, 'Website',  0, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '120 days'), -- 9  Wei Chen
(529, 529, 'Google',   1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '400 days'), -- 10 Sarah Mitchell
(529, 529, 'Website',  1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '280 days'), -- 11 Carlos Martinez
(529, 529, 'Website',  1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '45 days'),  -- 12 Patricia Nguyen
(529, 529, 'Facebook', 1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '500 days'), -- 13 Raj Patel
(529, 529, 'Website',  1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '100 days'), -- 14 Emily Rodriguez
(529, 529, 'Google',   1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '350 days'), -- 15 Robert Johnson
(529, 529, 'Website',  0, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '75 days'),  -- 16 Nicole Thompson
(529, 529, 'Website',  1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '220 days'), -- 17 Tom Davis
(529, 529, 'Google',   1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '310 days'), -- 18 Eric Thompson
(529, 529, 'Website',  1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '430 days'), -- 19 Michael Chang
(529, 529, 'Facebook', 1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '55 days'),  -- 20 Brandon Wilson
(529, 529, 'Website',  1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '170 days'), -- 21 Amanda Foster
(529, 529, 'Google',   1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '260 days'), -- 22 James Williams
(529, 529, 'Website',  1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '380 days'), -- 23 Daniel Rivera
(529, 529, 'Website',  0, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '140 days'), -- 24 David Chen
(529, 529, 'Google',   1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '290 days'), -- 25 Sean Morrison
(529, 529, 'Website',  1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '460 days'), -- 26 Christopher Evans
(529, 529, 'Facebook', 0, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '85 days'),  -- 27 Kevin O'Brien
(529, 529, 'Google',   1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '190 days'), -- 28 Roberto Garcia
(529, 529, 'Website',  1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '330 days'), -- 29 Robert Kim
(529, 529, 'Website',  1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '110 days'), -- 30 Lisa Brennan
-- Company contacts
(529, 529, 'Website',  1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '250 days'), -- 31 Sunshine Realty
(529, 529, 'Website',  1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '160 days'), -- 32 Blue Harbor
(529, 529, 'Website',  0, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '420 days'), -- 33 Apex Property
(529, 529, 'Website',  1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '70 days'),  -- 34 Greenfield
(529, 529, 'Website',  1, 1, '82278', 'jeyamurugank@gabriels.net', TRUE, NOW() - INTERVAL '300 days'); -- 35 Summit Capital

-- ─── portfolio.saved_entries — Saved Listings ─────────────────────────────────
-- Real ES listing IDs from our staging index (529-l-* prefix).
-- Each contact gets 2-4 saved listings covering different statuses.

INSERT INTO portfolio.saved_entries
    (id_client, id_website, id_user, entry_type, channel, call_string, title,
     is_alert, status, suggested_by, suggested_at, date_created, last_modified)
VALUES
-- User 1 (Thomas Blake) - Cold → 2 listings
(529,529,1,'Listing','sales','529-l-82278-f1002956394','295 Oak Lane',FALSE,'Interested',NULL,NULL,NOW()-INTERVAL '30 days',NOW()-INTERVAL '30 days'),
(529,529,1,'Listing','sales','529-l-82277-f257738340','Hillside Estate',TRUE,'Suggested','82278',NOW()-INTERVAL '25 days',NOW()-INTERVAL '25 days',NOW()-INTERVAL '25 days'),

-- User 2 (James Hartley) - Hot → 4 listings
(529,529,2,'Listing','sales','529-l-82278-f1043863956','Luxury Penthouse $4.45M',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '60 days',NOW()-INTERVAL '60 days'),
(529,529,2,'Listing','sales','529-l-82277-f832690277','Riverside Manor $3.19M',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '45 days',NOW()-INTERVAL '45 days'),
(529,529,2,'Listing','sales','529-l-82278-f1043911062','Mountain View Property',TRUE,'Suggested','82278',NOW()-INTERVAL '20 days',NOW()-INTERVAL '20 days',NOW()-INTERVAL '20 days'),
(529,529,2,'Listing','sales','529-l-82274-f1027582051','Grand Estate $3M',FALSE,'Not Interested',NULL,NULL,NOW()-INTERVAL '90 days',NOW()-INTERVAL '85 days'),

-- User 3 (Maria Santos) - Hot → 3 listings
(529,529,3,'Listing','sales','529-l-82277-f761007972','Colonial Heights $875K',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '40 days',NOW()-INTERVAL '40 days'),
(529,529,3,'Listing','sales','529-l-82277-f761054820','Westview Cottage $485K',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '35 days',NOW()-INTERVAL '35 days'),
(529,529,3,'Listing','sales','529-l-82278-f1043915668','Garden District Home $325K',FALSE,'Viewing','82278',NOW()-INTERVAL '10 days',NOW()-INTERVAL '10 days',NOW()-INTERVAL '10 days'),

-- User 4 (Michelle Lee) - Cold → 2 listings
(529,529,4,'Listing','sales','529-l-82275-f1688933153','Lake House $149K',FALSE,'Interested',NULL,NULL,NOW()-INTERVAL '15 days',NOW()-INTERVAL '15 days'),
(529,529,4,'Listing','sales','529-l-82276-f1048973156','Country Retreat $40K',FALSE,'Suggested','82278',NOW()-INTERVAL '8 days',NOW()-INTERVAL '8 days',NOW()-INTERVAL '8 days'),

-- User 5 (Steven Park) - Warm → 3 listings
(529,529,5,'Listing','sales','529-l-82278-f1043868564','Downtown Loft $120K',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '50 days',NOW()-INTERVAL '50 days'),
(529,529,5,'Listing','sales','529-l-82278-f1043863956','Luxury Penthouse $4.45M',FALSE,'Suggested','82278',NOW()-INTERVAL '22 days',NOW()-INTERVAL '22 days',NOW()-INTERVAL '22 days'),
(529,529,5,'Listing','sales','529-l-82275-f1638629409','Suburban Home $270K',TRUE,'Not Interested',NULL,NULL,NOW()-INTERVAL '65 days',NOW()-INTERVAL '60 days'),

-- User 6 (Jennifer Walsh) - Warm → 2 listings
(529,529,6,'Listing','sales','529-l-82277-f761007972','Colonial Heights $875K',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '28 days',NOW()-INTERVAL '28 days'),
(529,529,6,'Listing','sales','529-l-82278-f1061043584','Studio Suite $5K',FALSE,'Suggested','82278',NOW()-INTERVAL '5 days',NOW()-INTERVAL '5 days',NOW()-INTERVAL '5 days'),

-- User 7 (Michael Anderson) - Warm → 3 listings
(529,529,7,'Listing','sales','529-l-82278-f1002956394','295 Oak Lane $295K',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '70 days',NOW()-INTERVAL '70 days'),
(529,529,7,'Listing','sales','529-l-82276-f1048973156','Country Retreat $40K',FALSE,'Not Interested',NULL,NULL,NOW()-INTERVAL '80 days',NOW()-INTERVAL '75 days'),
(529,529,7,'Listing','sales','529-l-82275-f1688936737','City View $49.5K',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '18 days',NOW()-INTERVAL '18 days'),

-- User 8 (Rachel Green) - Warm → 2 listings
(529,529,8,'Listing','sales','529-l-82277-f832690277','Riverside Manor $3.19M',FALSE,'Suggested','82278',NOW()-INTERVAL '12 days',NOW()-INTERVAL '12 days',NOW()-INTERVAL '12 days'),
(529,529,8,'Listing','sales','529-l-82278-f1043915668','Garden District Home $325K',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '20 days',NOW()-INTERVAL '20 days'),

-- User 9 (Wei Chen) - Warm → 3 listings
(529,529,9,'Listing','sales','529-l-82274-f1027582051','Grand Estate $3M',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '55 days',NOW()-INTERVAL '55 days'),
(529,529,9,'Listing','sales','529-l-82278-f1043863956','Luxury Penthouse $4.45M',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '40 days',NOW()-INTERVAL '40 days'),
(529,529,9,'Listing','sales','529-l-82278-f1043911062','Mountain View Property',FALSE,'Suggested','82278',NOW()-INTERVAL '3 days',NOW()-INTERVAL '3 days',NOW()-INTERVAL '3 days'),

-- User 10 (Sarah Mitchell) - Hot → 4 listings
(529,529,10,'Listing','sales','529-l-82277-f761007972','Colonial Heights $875K',TRUE,'Viewing','82278',NOW()-INTERVAL '7 days',NOW()-INTERVAL '7 days',NOW()-INTERVAL '7 days'),
(529,529,10,'Listing','sales','529-l-82277-f761054820','Westview Cottage $485K',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '14 days',NOW()-INTERVAL '14 days'),
(529,529,10,'Listing','sales','529-l-82278-f1002956394','295 Oak Lane $295K',FALSE,'Not Interested',NULL,NULL,NOW()-INTERVAL '30 days',NOW()-INTERVAL '28 days'),
(529,529,10,'Listing','sales','529-l-82275-f1638629409','Suburban Home $270K',TRUE,'Suggested','82278',NOW()-INTERVAL '5 days',NOW()-INTERVAL '5 days',NOW()-INTERVAL '5 days'),

-- User 11 (Carlos Martinez) - Warm → 2 listings
(529,529,11,'Listing','sales','529-l-82278-f1043863956','Luxury Penthouse $4.45M',FALSE,'Interested',NULL,NULL,NOW()-INTERVAL '95 days',NOW()-INTERVAL '95 days'),
(529,529,11,'Listing','sales','529-l-82277-f257738340','Hillside Estate $415K',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '48 days',NOW()-INTERVAL '48 days'),

-- User 12 (Patricia Nguyen) - Warm → 3 listings
(529,529,12,'Listing','sales','529-l-82275-f1688933153','Lake House $149K',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '38 days',NOW()-INTERVAL '38 days'),
(529,529,12,'Listing','sales','529-l-82276-f1048973156','Country Retreat $40K',FALSE,'Suggested','82278',NOW()-INTERVAL '16 days',NOW()-INTERVAL '16 days',NOW()-INTERVAL '16 days'),
(529,529,12,'Listing','sales','529-l-82278-f1043868564','Downtown Loft $120K',TRUE,'Viewing','82278',NOW()-INTERVAL '4 days',NOW()-INTERVAL '4 days',NOW()-INTERVAL '4 days'),

-- User 13 (Raj Patel) - Warm → 2 listings
(529,529,13,'Listing','sales','529-l-82277-f832690277','Riverside Manor $3.19M',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '120 days',NOW()-INTERVAL '120 days'),
(529,529,13,'Listing','sales','529-l-82278-f1043911062','Mountain View Property',FALSE,'Not Interested',NULL,NULL,NOW()-INTERVAL '100 days',NOW()-INTERVAL '95 days'),

-- User 14 (Emily Rodriguez) - Warm → 3 listings
(529,529,14,'Listing','sales','529-l-82278-f1043863956','Luxury Penthouse $4.45M',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '33 days',NOW()-INTERVAL '33 days'),
(529,529,14,'Listing','sales','529-l-82275-f1638629409','Suburban Home $270K',TRUE,'Suggested','82278',NOW()-INTERVAL '11 days',NOW()-INTERVAL '11 days',NOW()-INTERVAL '11 days'),
(529,529,14,'Listing','sales','529-l-82278-f1061043584','Studio Suite $5K',FALSE,'Interested',NULL,NULL,NOW()-INTERVAL '42 days',NOW()-INTERVAL '42 days'),

-- User 15 (Robert Johnson) - Hot → 4 listings
(529,529,15,'Listing','sales','529-l-82274-f1027582051','Grand Estate $3M',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '150 days',NOW()-INTERVAL '150 days'),
(529,529,15,'Listing','sales','529-l-82278-f1043863956','Luxury Penthouse $4.45M',TRUE,'Viewing','82278',NOW()-INTERVAL '6 days',NOW()-INTERVAL '6 days',NOW()-INTERVAL '6 days'),
(529,529,15,'Listing','sales','529-l-82277-f832690277','Riverside Manor $3.19M',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '88 days',NOW()-INTERVAL '88 days'),
(529,529,15,'Listing','sales','529-l-82277-f257738340','Hillside Estate $415K',FALSE,'Not Interested',NULL,NULL,NOW()-INTERVAL '120 days',NOW()-INTERVAL '115 days'),

-- User 16 (Nicole Thompson) - Warm → 2 listings
(529,529,16,'Listing','sales','529-l-82275-f1688936737','City View $49.5K',FALSE,'Interested',NULL,NULL,NOW()-INTERVAL '22 days',NOW()-INTERVAL '22 days'),
(529,529,16,'Listing','sales','529-l-82278-f1043915668','Garden District Home $325K',TRUE,'Suggested','82278',NOW()-INTERVAL '9 days',NOW()-INTERVAL '9 days',NOW()-INTERVAL '9 days'),

-- User 17 (Tom Davis) - Hot → 3 listings
(529,529,17,'Listing','sales','529-l-82278-f1002956394','295 Oak Lane $295K',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '77 days',NOW()-INTERVAL '77 days'),
(529,529,17,'Listing','sales','529-l-82277-f761007972','Colonial Heights $875K',TRUE,'Viewing','82278',NOW()-INTERVAL '2 days',NOW()-INTERVAL '2 days',NOW()-INTERVAL '2 days'),
(529,529,17,'Listing','sales','529-l-82278-f1043863956','Luxury Penthouse $4.45M',FALSE,'Interested',NULL,NULL,NOW()-INTERVAL '55 days',NOW()-INTERVAL '55 days'),

-- User 18 (Eric Thompson) - Hot → 3 listings
(529,529,18,'Listing','sales','529-l-82277-f761054820','Westview Cottage $485K',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '66 days',NOW()-INTERVAL '66 days'),
(529,529,18,'Listing','sales','529-l-82278-f1043915668','Garden District Home $325K',TRUE,'Suggested','82278',NOW()-INTERVAL '19 days',NOW()-INTERVAL '19 days',NOW()-INTERVAL '19 days'),
(529,529,18,'Listing','sales','529-l-82275-f1638629409','Suburban Home $270K',FALSE,'Not Interested',NULL,NULL,NOW()-INTERVAL '80 days',NOW()-INTERVAL '75 days'),

-- User 19 (Michael Chang) - Hot → 4 listings
(529,529,19,'Listing','sales','529-l-82278-f1043863956','Luxury Penthouse $4.45M',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '200 days',NOW()-INTERVAL '200 days'),
(529,529,19,'Listing','sales','529-l-82274-f1027582051','Grand Estate $3M',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '180 days',NOW()-INTERVAL '180 days'),
(529,529,19,'Listing','sales','529-l-82277-f832690277','Riverside Manor $3.19M',FALSE,'Not Interested',NULL,NULL,NOW()-INTERVAL '160 days',NOW()-INTERVAL '155 days'),
(529,529,19,'Listing','sales','529-l-82278-f1043911062','Mountain View Property',TRUE,'Viewing','82278',NOW()-INTERVAL '1 day',NOW()-INTERVAL '1 day',NOW()-INTERVAL '1 day'),

-- User 20 (Brandon Wilson) - Hot → 3 listings
(529,529,20,'Listing','sales','529-l-82278-f1002956394','295 Oak Lane $295K',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '44 days',NOW()-INTERVAL '44 days'),
(529,529,20,'Listing','sales','529-l-82277-f761007972','Colonial Heights $875K',FALSE,'Suggested','82278',NOW()-INTERVAL '13 days',NOW()-INTERVAL '13 days',NOW()-INTERVAL '13 days'),
(529,529,20,'Listing','sales','529-l-82275-f1688933153','Lake House $149K',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '27 days',NOW()-INTERVAL '27 days'),

-- User 21 (Amanda Foster) - New → 2 listings
(529,529,21,'Listing','sales','529-l-82275-f1688936737','City View $49.5K',FALSE,'Interested',NULL,NULL,NOW()-INTERVAL '8 days',NOW()-INTERVAL '8 days'),
(529,529,21,'Listing','sales','529-l-82278-f1061043584','Studio Suite $5K',FALSE,'Suggested','82278',NOW()-INTERVAL '3 days',NOW()-INTERVAL '3 days',NOW()-INTERVAL '3 days'),

-- User 22 (James Williams) - Hot → 3 listings
(529,529,22,'Listing','sales','529-l-82278-f1043863956','Luxury Penthouse $4.45M',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '99 days',NOW()-INTERVAL '99 days'),
(529,529,22,'Listing','sales','529-l-82277-f832690277','Riverside Manor $3.19M',TRUE,'Viewing','82278',NOW()-INTERVAL '4 days',NOW()-INTERVAL '4 days',NOW()-INTERVAL '4 days'),
(529,529,22,'Listing','sales','529-l-82278-f1043915668','Garden District Home $325K',FALSE,'Not Interested',NULL,NULL,NOW()-INTERVAL '110 days',NOW()-INTERVAL '105 days'),

-- User 23 (Daniel Rivera) - Hot → 3 listings
(529,529,23,'Listing','sales','529-l-82274-f1027582051','Grand Estate $3M',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '145 days',NOW()-INTERVAL '145 days'),
(529,529,23,'Listing','sales','529-l-82278-f1043868564','Downtown Loft $120K',TRUE,'Suggested','82278',NOW()-INTERVAL '17 days',NOW()-INTERVAL '17 days',NOW()-INTERVAL '17 days'),
(529,529,23,'Listing','sales','529-l-82277-f257738340','Hillside Estate $415K',FALSE,'Interested',NULL,NULL,NOW()-INTERVAL '88 days',NOW()-INTERVAL '88 days'),

-- User 24 (David Chen) - New → 2 listings
(529,529,24,'Listing','sales','529-l-82278-f1043863956','Luxury Penthouse $4.45M',FALSE,'Interested',NULL,NULL,NOW()-INTERVAL '25 days',NOW()-INTERVAL '25 days'),
(529,529,24,'Listing','sales','529-l-82276-f1048973156','Country Retreat $40K',FALSE,'Suggested','82278',NOW()-INTERVAL '10 days',NOW()-INTERVAL '10 days',NOW()-INTERVAL '10 days'),

-- User 25 (Sean Morrison) - Hot → 4 listings
(529,529,25,'Listing','sales','529-l-82278-f1043863956','Luxury Penthouse $4.45M',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '130 days',NOW()-INTERVAL '130 days'),
(529,529,25,'Listing','sales','529-l-82277-f761007972','Colonial Heights $875K',TRUE,'Viewing','82278',NOW()-INTERVAL '8 days',NOW()-INTERVAL '8 days',NOW()-INTERVAL '8 days'),
(529,529,25,'Listing','sales','529-l-82278-f1002956394','295 Oak Lane $295K',FALSE,'Not Interested',NULL,NULL,NOW()-INTERVAL '140 days',NOW()-INTERVAL '135 days'),
(529,529,25,'Listing','sales','529-l-82275-f1688933153','Lake House $149K',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '60 days',NOW()-INTERVAL '60 days'),

-- User 26 (Christopher Evans) - Closed → 2 listings
(529,529,26,'Listing','sales','529-l-82277-f761054820','Westview Cottage $485K',FALSE,'Not Interested',NULL,NULL,NOW()-INTERVAL '300 days',NOW()-INTERVAL '290 days'),
(529,529,26,'Listing','sales','529-l-82278-f1043915668','Garden District Home $325K',FALSE,'Not Interested',NULL,NULL,NOW()-INTERVAL '280 days',NOW()-INTERVAL '270 days'),

-- User 27 (Kevin O'Brien) - Cold → 2 listings
(529,529,27,'Listing','sales','529-l-82275-f1688936737','City View $49.5K',FALSE,'Interested',NULL,NULL,NOW()-INTERVAL '42 days',NOW()-INTERVAL '42 days'),
(529,529,27,'Listing','sales','529-l-82278-f1061043584','Studio Suite $5K',FALSE,'Suggested','82278',NOW()-INTERVAL '30 days',NOW()-INTERVAL '30 days',NOW()-INTERVAL '30 days'),

-- User 28 (Roberto Garcia) - Hot → 3 listings
(529,529,28,'Listing','sales','529-l-82278-f1043863956','Luxury Penthouse $4.45M',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '58 days',NOW()-INTERVAL '58 days'),
(529,529,28,'Listing','sales','529-l-82274-f1027582051','Grand Estate $3M',FALSE,'Not Interested',NULL,NULL,NOW()-INTERVAL '70 days',NOW()-INTERVAL '65 days'),
(529,529,28,'Listing','sales','529-l-82278-f1043911062','Mountain View Property',TRUE,'Viewing','82278',NOW()-INTERVAL '5 days',NOW()-INTERVAL '5 days',NOW()-INTERVAL '5 days'),

-- User 29 (Robert Kim) - New → 2 listings
(529,529,29,'Listing','sales','529-l-82278-f1002956394','295 Oak Lane $295K',FALSE,'Interested',NULL,NULL,NOW()-INTERVAL '18 days',NOW()-INTERVAL '18 days'),
(529,529,29,'Listing','sales','529-l-82277-f257738340','Hillside Estate $415K',FALSE,'Suggested','82278',NOW()-INTERVAL '7 days',NOW()-INTERVAL '7 days',NOW()-INTERVAL '7 days'),

-- User 30 (Lisa Brennan) - New → 2 listings
(529,529,30,'Listing','sales','529-l-82275-f1638629409','Suburban Home $270K',FALSE,'Interested',NULL,NULL,NOW()-INTERVAL '32 days',NOW()-INTERVAL '32 days'),
(529,529,30,'Listing','sales','529-l-82278-f1043868564','Downtown Loft $120K',FALSE,'Suggested','82278',NOW()-INTERVAL '14 days',NOW()-INTERVAL '14 days',NOW()-INTERVAL '14 days'),

-- User 31 (Sunshine Realty) - Warm → 2 listings
(529,529,31,'Listing','sales','529-l-82278-f1043863956','Luxury Penthouse $4.45M',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '75 days',NOW()-INTERVAL '75 days'),
(529,529,31,'Listing','sales','529-l-82277-f832690277','Riverside Manor $3.19M',TRUE,'Suggested','82278',NOW()-INTERVAL '22 days',NOW()-INTERVAL '22 days',NOW()-INTERVAL '22 days'),

-- User 32 (Blue Harbor) - Hot → 3 listings
(529,529,32,'Listing','sales','529-l-82274-f1027582051','Grand Estate $3M',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '85 days',NOW()-INTERVAL '85 days'),
(529,529,32,'Listing','sales','529-l-82278-f1043911062','Mountain View Property',TRUE,'Viewing','82278',NOW()-INTERVAL '6 days',NOW()-INTERVAL '6 days',NOW()-INTERVAL '6 days'),
(529,529,32,'Listing','sales','529-l-82277-f761007972','Colonial Heights $875K',FALSE,'Not Interested',NULL,NULL,NOW()-INTERVAL '95 days',NOW()-INTERVAL '90 days'),

-- User 33 (Apex Property) - Warm → 2 listings
(529,529,33,'Listing','sales','529-l-82278-f1002956394','295 Oak Lane $295K',FALSE,'Interested',NULL,NULL,NOW()-INTERVAL '110 days',NOW()-INTERVAL '110 days'),
(529,529,33,'Listing','sales','529-l-82277-f257738340','Hillside Estate $415K',FALSE,'Suggested','82278',NOW()-INTERVAL '40 days',NOW()-INTERVAL '40 days',NOW()-INTERVAL '40 days'),

-- User 34 (Greenfield) - Warm → 2 listings
(529,529,34,'Listing','sales','529-l-82278-f1043863956','Luxury Penthouse $4.45M',FALSE,'Interested',NULL,NULL,NOW()-INTERVAL '35 days',NOW()-INTERVAL '35 days'),
(529,529,34,'Listing','sales','529-l-82275-f1688933153','Lake House $149K',FALSE,'Suggested','82278',NOW()-INTERVAL '12 days',NOW()-INTERVAL '12 days',NOW()-INTERVAL '12 days'),

-- User 35 (Summit Capital) - Hot → 3 listings
(529,529,35,'Listing','sales','529-l-82278-f1043863956','Luxury Penthouse $4.45M',TRUE,'Interested',NULL,NULL,NOW()-INTERVAL '105 days',NOW()-INTERVAL '105 days'),
(529,529,35,'Listing','sales','529-l-82274-f1027582051','Grand Estate $3M',TRUE,'Suggested','82278',NOW()-INTERVAL '28 days',NOW()-INTERVAL '28 days',NOW()-INTERVAL '28 days'),
(529,529,35,'Listing','sales','529-l-82277-f832690277','Riverside Manor $3.19M',TRUE,'Viewing','82278',NOW()-INTERVAL '3 days',NOW()-INTERVAL '3 days',NOW()-INTERVAL '3 days');

-- ─── portfolio.saved_entries — Saved Searches ────────────────────────────────
-- One search per active buyer contact (Hot/Warm status).

INSERT INTO portfolio.saved_entries
    (id_client, id_website, id_user, entry_type, channel, call_string,
     search_location, title, is_alert, alert_type, date_created, last_modified)
VALUES
(529,529,2, 'Search','sales','/eng/sales/usa/0-5000000-price/3-beds','USA:0','US Luxury Homes',TRUE,5,NOW()-INTERVAL '60 days',NOW()-INTERVAL '60 days'),
(529,529,3, 'Search','sales','/eng/sales/can/0-1000000-price/2-beds','CAN:0','Canadian Properties',TRUE,5,NOW()-INTERVAL '40 days',NOW()-INTERVAL '40 days'),
(529,529,5, 'Search','sales','/eng/sales/usa/new-york-ny-usa/0-500000-price','New York^NY^USA:3','NYC Search',TRUE,1,NOW()-INTERVAL '50 days',NOW()-INTERVAL '50 days'),
(529,529,7, 'Search','sales','/eng/sales/usa/miami-fl-usa/0-750000-price','Miami^FL^USA:3','Miami Properties',TRUE,5,NOW()-INTERVAL '70 days',NOW()-INTERVAL '70 days'),
(529,529,9, 'Search','sales','/eng/sales/usa/0-3000000-price/4-beds','USA:0','Luxury Search 4BR+',TRUE,5,NOW()-INTERVAL '55 days',NOW()-INTERVAL '55 days'),
(529,529,10,'Search','sales','/eng/sales/usa/los-angeles-ca-usa/0-2000000-price','Los Angeles^CA^USA:3','LA Search',TRUE,5,NOW()-INTERVAL '14 days',NOW()-INTERVAL '14 days'),
(529,529,11,'Search','sales','/eng/sales/usa/0-1000000-price/3-beds','USA:0','US 3BD Search',FALSE,0,NOW()-INTERVAL '95 days',NOW()-INTERVAL '95 days'),
(529,529,12,'Search','sales','/eng/rentals/usa/0-5000-price/2-beds','USA:0','Rental Search 2BR',TRUE,5,NOW()-INTERVAL '38 days',NOW()-INTERVAL '38 days'),
(529,529,14,'Search','sales','/eng/sales/gbr/0-2000000-price','GBR:0','UK Properties',TRUE,5,NOW()-INTERVAL '33 days',NOW()-INTERVAL '33 days'),
(529,529,15,'Search','sales','/eng/sales/usa/0-5000000-price/5-beds','USA:0','Luxury 5BD+',TRUE,5,NOW()-INTERVAL '150 days',NOW()-INTERVAL '150 days'),
(529,529,17,'Search','sales','/eng/sales/usa/boston-ma-usa/0-1500000-price','Boston^MA^USA:3','Boston Search',TRUE,1,NOW()-INTERVAL '77 days',NOW()-INTERVAL '77 days'),
(529,529,18,'Search','sales','/eng/sales/usa/0-600000-price/3-beds','USA:0','Mid-range 3BD',TRUE,5,NOW()-INTERVAL '66 days',NOW()-INTERVAL '66 days'),
(529,529,19,'Search','sales','/eng/sales/usa/0-4000000-price/4-beds','USA:0','Premium 4BD+',TRUE,5,NOW()-INTERVAL '200 days',NOW()-INTERVAL '200 days'),
(529,529,20,'Search','sales','/eng/sales/usa/san-francisco-ca-usa/0-2500000-price','San Francisco^CA^USA:3','SF Search',TRUE,5,NOW()-INTERVAL '44 days',NOW()-INTERVAL '44 days'),
(529,529,22,'Search','sales','/eng/sales/usa/0-4500000-price','USA:0','Open Luxury Search',TRUE,5,NOW()-INTERVAL '99 days',NOW()-INTERVAL '99 days'),
(529,529,23,'Search','sales','/eng/sales/usa/chicago-il-usa/0-1000000-price','Chicago^IL^USA:3','Chicago Search',TRUE,5,NOW()-INTERVAL '145 days',NOW()-INTERVAL '145 days'),
(529,529,25,'Search','sales','/eng/sales/usa/0-3500000-price/4-beds','USA:0','Premium Home Search',TRUE,5,NOW()-INTERVAL '130 days',NOW()-INTERVAL '130 days'),
(529,529,28,'Search','sales','/eng/sales/usa/0-5000000-price','USA:0','US Luxury All',TRUE,5,NOW()-INTERVAL '58 days',NOW()-INTERVAL '58 days');

-- ─── portfolio.saved_entry_fields — Notes ────────────────────────────────────
-- User notes on specific saved listings.

INSERT INTO portfolio.saved_entry_fields
    (id_client, id_website, id_user, id_saved_entry, field_name, field_value, date_created)
VALUES
(529,529,2,  2,  'Note','Love the terrace views — need to schedule a viewing',NOW()-INTERVAL '58 days'),
(529,529,2,  3,  'Note','Check HOA fees and parking situation',NOW()-INTERVAL '43 days'),
(529,529,3,  7,  'Note','Great school district nearby',NOW()-INTERVAL '38 days'),
(529,529,5,  12, 'Note','Too far from work. Strike this one.',NOW()-INTERVAL '60 days'),
(529,529,9,  19, 'Note','Family loves this one — price is within budget',NOW()-INTERVAL '52 days'),
(529,529,10, 21, 'Note','Schedule showing for next Saturday morning',NOW()-INTERVAL '13 days'),
(529,529,15, 41, 'Note','Has the private pool we wanted',NOW()-INTERVAL '86 days'),
(529,529,17, 50, 'Note','Confirmed showing at 10am Friday',NOW()-INTERVAL '2 days'),
(529,529,19, 56, 'Note','Need to check the roof — inspector flagged it',NOW()-INTERVAL '175 days'),
(529,529,22, 68, 'Note','Perfect for entertaining — client very interested',NOW()-INTERVAL '97 days'),
(529,529,25, 77, 'Note','Asking for price reduction to 875K',NOW()-INTERVAL '7 days'),
(529,529,28, 86, 'Note','Scheduled tour next week',NOW()-INTERVAL '4 days');

-- ─── portfolio.folder_entries ─────────────────────────────────────────────────
-- Agent folder groupings for key listings.

INSERT INTO portfolio.folder_entries
    (id_saved_entry, source, listing_aff_id, listing_sub_aff_id, date_added)
VALUES
(2,  1, 82278, 82268, NOW()-INTERVAL '25 days'),
(3,  1, 82278, 82268, NOW()-INTERVAL '20 days'),
(4,  1, 82278, 82268, NOW()-INTERVAL '20 days'),
(10, 1, 82278, 82268, NOW()-INTERVAL '7 days'),
(21, 1, 82278, 82268, NOW()-INTERVAL '7 days'),
(22, 1, 82278, 82268, NOW()-INTERVAL '6 days'),
(38, 1, 82278, 82268, NOW()-INTERVAL '6 days'),
(50, 1, 82278, 82268, NOW()-INTERVAL '2 days'),
(56, 1, 82278, 82268, NOW()-INTERVAL '1 day');

-- ─── portfolio.messages ───────────────────────────────────────────────────────
-- Chat messages between visitors and the agent.

INSERT INTO portfolio.messages
    (id_client, id_website, id_user, id_saved_entry, sender_type, sender_id,
     body, read_at, created_at)
VALUES
-- James Hartley thread (User 2)
(529,529,2,2,'visitor','2','Hi, I am very interested in the penthouse listing. Is it still available?',NOW()-INTERVAL '43 days',NOW()-INTERVAL '45 days'),
(529,529,2,2,'agent','82278','Yes it is! I would love to arrange a private viewing for you. When are you free?',NOW()-INTERVAL '44 days',NOW()-INTERVAL '44 days'),
(529,529,2,2,'visitor','2','This Saturday morning works for me.',NOW()-INTERVAL '40 days',NOW()-INTERVAL '42 days'),
(529,529,2,2,'agent','82278','Perfect — confirmed for Saturday 10am. I will send you the details.',NOW()-INTERVAL '41 days',NOW()-INTERVAL '41 days'),

-- Maria Santos thread (User 3)
(529,529,3,7,'visitor','3','Can you tell me more about the neighbourhood and nearby schools?',NOW()-INTERVAL '37 days',NOW()-INTERVAL '38 days'),
(529,529,3,7,'agent','82278','Great area — top-rated school district and 5 min walk to the park. Want me to send a full report?',NOW()-INTERVAL '37 days',NOW()-INTERVAL '37 days'),
(529,529,3,7,'visitor','3','Yes please! Also curious about the basement.',NULL,NOW()-INTERVAL '34 days'),

-- Sarah Mitchell thread (User 10)
(529,529,10,21,'visitor','10','We loved the virtual tour! Can we do an in-person viewing?',NOW()-INTERVAL '12 days',NOW()-INTERVAL '13 days'),
(529,529,10,21,'agent','82278','Absolutely — how does Thursday 2pm work?',NOW()-INTERVAL '12 days',NOW()-INTERVAL '12 days'),
(529,529,10,21,'visitor','10','Thursday works. See you then!',NOW()-INTERVAL '11 days',NOW()-INTERVAL '11 days'),

-- Tom Davis thread (User 17)
(529,529,17,50,'visitor','17','Is the price negotiable on the Colonial Heights property?',NOW()-INTERVAL '1 day',NOW()-INTERVAL '2 days'),
(529,529,17,50,'agent','82278','There is some room. Let me speak with the seller and get back to you today.',NOW()-INTERVAL '1 day',NOW()-INTERVAL '1 day'),

-- Michael Chang thread (User 19)
(529,529,19,56,'visitor','19','The roof inspection report concerned me. Can we get a second opinion?',NOW()-INTERVAL '172 days',NOW()-INTERVAL '175 days'),
(529,529,19,56,'agent','82278','Absolutely — I have a trusted inspector I can arrange. No cost to you.',NOW()-INTERVAL '172 days',NOW()-INTERVAL '172 days'),
(529,529,19,56,'visitor','19','That would be great, thank you.',NOW()-INTERVAL '170 days',NOW()-INTERVAL '170 days'),

-- Sean Morrison thread (User 25)
(529,529,25,77,'visitor','25','We want to make an offer but the price is slightly above our budget.',NULL,NOW()-INTERVAL '8 days'),
(529,529,25,77,'agent','82278','Understood — what number are you comfortable with? I will present it to the seller.',NULL,NOW()-INTERVAL '7 days'),

-- Roberto Garcia thread (User 28)
(529,529,28,86,'visitor','28','Very interested in Mountain View — can we do a tour next week?',NULL,NOW()-INTERVAL '5 days'),

-- Brandon Wilson thread (User 20)
(529,529,20,61,'visitor','20','Just registered on the site — a friend recommended you. Looking for 3BR under $300K.',NOW()-INTERVAL '26 days',NOW()-INTERVAL '27 days'),
(529,529,20,61,'agent','82278','Welcome! I have a few great options that fit that criteria. I will send them over shortly.',NOW()-INTERVAL '26 days',NOW()-INTERVAL '26 days');

COMMIT;
