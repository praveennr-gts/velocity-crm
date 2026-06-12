// Dev seed data — ported subset of crm/js/data.js IC[] + SEED_LEADS +
// the activity seeder. Used by the api-client as a FALLBACK only when
// the real /api/contacts call returns an empty list (i.e. before the
// backend has data, or when running standalone for demo).
//
// Why a subset (12 contacts instead of the original's 35): the goal
// here is "make the migration target visually testable", not full
// fidelity with the original's seed. 12 contacts covers every status
// (New/Warm/Hot/Cold/Closed), every type, multi-person households,
// and gives enough rows to populate the dashboard sections + the
// contacts page list.

import type { ContactRow, ActivityMap } from '../components/dashboard/ScheduleSection';
import type { InboxItem } from '../components/dashboard/InboxSection';
import type { Lead } from '../components/dashboard/WebsiteLeadsSection';
import type { SyncContact } from '../components/SyncBoard';

// Generate dates relative to today so the dashboard's "today" / overdue
// indicators behave like a fresh install. Returns YYYY-MM-DD.
function dOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}
// Same idea but with a time component (ISO with hours/minutes set).
function dtOffset(days: number, hour = 9, min = 30): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, min, 0, 0);
  // Format as YYYY-MM-DDTHH:MM:SS in local time (no Z).
  const pad = (n: number) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
    + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':00';
}
// Future-day offset (positive = days from today) — for the Schedule section.
function dtFuture(days: number, hour = 14, min = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, min, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
    + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':00';
}
function dateFuture(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// 12 contacts — covers every status and a multi-person household
// (Tom Morgan / Matt Baren / Tan Chan from the original seed).
export const SEED_CONTACTS: ContactRow[] = [
  {
    id: 'c_tom', name: 'Tom Morgan', displayAs: 'individual',
    status: 'Warm', source: 'Referral', types: ['Buyer'],
    phone1: '(555) 100-0001', phone1Type: 'mobile',
    email: 'tmorgan@gabriels.net',
    lastContact: dOffset(2),
    people: [
      { id: 'p_tom',  name: 'Tom Morgan',  role: 'Primary' },
      { id: 'p_matt', name: 'Matt Baren',  role: 'Friend' },
      { id: 'p_tan',  name: 'Tan Chan',    role: 'Friend' },
    ],
  } as ContactRow,
  {
    id: 'c_sarah', name: 'Sarah Mitchell', displayAs: 'individual',
    status: 'Hot', source: 'Zillow', types: ['Buyer'],
    phone1: '(555) 123-4567', phone1Type: 'mobile',
    email: 'sarah@example.com',
    lastContact: dOffset(1),
  } as ContactRow,
  {
    id: 'c_james', name: 'James Rodriguez', displayAs: 'individual',
    status: 'Warm', source: 'Referral', types: ['Seller'],
    phone1: '(555) 234-5678', phone1Type: 'mobile',
    email: 'james.r@example.com',
    lastContact: dOffset(5),
  } as ContactRow,
  {
    id: 'c_emily', name: 'Emily Chen', displayAs: 'individual',
    status: 'Hot', source: 'Website', types: ['Buyer'],
    phone1: '(555) 345-6789', phone1Type: 'mobile',
    email: 'emily.c@example.com',
    lastContact: dOffset(1),
  } as ContactRow,
  {
    id: 'c_michael', name: 'Michael Brooks', displayAs: 'individual',
    status: 'Cold', source: 'LinkedIn', types: ['Buyer', 'Landlord'],
    phone1: '(555) 456-7890', phone1Type: 'office',
    email: 'mbrooks@example.com',
    lastContact: dOffset(45),
  } as ContactRow,
  {
    id: 'c_lisa', name: 'Lisa Thompson', displayAs: 'individual',
    status: 'New', source: 'Open House', types: ['Buyer'],
    phone1: '(555) 567-8901', phone1Type: 'mobile',
    email: 'lisa.t@example.com',
    lastContact: dOffset(0),
  } as ContactRow,
  {
    id: 'c_david', name: 'David Park', displayAs: 'individual',
    status: 'Hot', source: 'Referral', types: ['Seller'],
    phone1: '(555) 678-9012', phone1Type: 'mobile',
    email: 'dpark@example.com',
    lastContact: dOffset(8),  // overdue (Hot threshold is 7)
  } as ContactRow,
  {
    id: 'c_angela', name: 'Angela Rivera', displayAs: 'company',
    company: 'Rivera Education Group',
    status: 'Warm', source: 'Realtor.com', types: ['Buyer'],
    phone1: '(555) 711-2233', phone1Type: 'mobile',
    email: 'a.rivera@example.com',
    lastContact: dOffset(20),  // overdue (Warm threshold is 15)
    people: [
      { id: 'p_angela', name: 'Angela Rivera', role: 'Primary' },
      { id: 'p_marco',  name: 'Marco Rivera',  role: 'Spouse' },
      { id: 'p_sofia',  name: 'Sofia Rivera',  role: 'Family Member' },
    ],
  } as ContactRow,
  {
    id: 'c_marcus', name: 'Marcus Johnson', displayAs: 'individual',
    status: 'Hot', source: 'Referral', types: ['Seller', 'Landlord'],
    phone1: '(555) 266-7788', phone1Type: 'mobile',
    email: 'm.johnson@example.com',
    lastContact: dOffset(3),
  } as ContactRow,
  {
    id: 'c_hannah', name: 'Hannah Lee', displayAs: 'individual',
    status: 'Warm', source: 'Social Media', types: ['Seller'],
    phone1: '(555) 599-0011', phone1Type: 'office',
    email: 'hannah.l@example.com',
    lastContact: dOffset(10),
  } as ContactRow,
  {
    id: 'c_omar', name: 'Omar Hassan', displayAs: 'individual',
    status: 'Hot', source: 'Referral', types: ['Buyer', 'Landlord'],
    phone1: '(555) 600-1122', phone1Type: 'mobile',
    email: 'o.hassan@example.com',
    lastContact: dOffset(2),
  } as ContactRow,
  {
    id: 'c_natasha', name: 'Natasha Volkov', displayAs: 'individual',
    status: 'Hot', source: 'Social Media', types: ['Buyer'],
    phone1: '(555) 933-4455', phone1Type: 'mobile',
    email: 'n.volkov@example.com',
    lastContact: dOffset(4),
  } as ContactRow,
];

// Activities — generate a small history per contact + a few future
// scheduled items (so Schedule section has content). Email is OK to
// include in the activity history but Schedule filters them out.
export const SEED_ACTIVITIES: ActivityMap = {
  c_tom: [
    // Schedule (future)
    { id: 'a_tom_1', cid: 'c_tom', n: 'Tom Morgan', d: dateFuture(0), dt: dtFuture(0, 11, 0),  t: 'Meeting', sub: 'Scheduled', status: 'planned', subject: 'Strategy meeting', m: 'Discuss Q2 marketing budget and listing performance.' },
    { id: 'a_tom_2', cid: 'c_tom', n: 'Matt Baren', d: dateFuture(1), dt: dtFuture(1, 14, 30), t: 'Call',    sub: 'Scheduled', status: 'planned', subject: 'Product demo follow-up', m: 'Walk Matt through the new listing portal.' },
    // History
    { id: 'a_tom_3', cid: 'c_tom', n: 'Michael Gabriel', d: dOffset(2), dt: dtOffset(2, 10, 30), t: 'Call',    sub: 'Connected', status: 'completed', subject: 'Q2 budget review', m: 'Discussed Q2 marketing budget and upcoming campaign launch.' },
    { id: 'a_tom_4', cid: 'c_tom', n: 'Michael Gabriel', d: dOffset(4), dt: dtOffset(4, 16, 20), t: 'Tour',    sub: 'Toured',    status: 'completed', l: '250 Collins Ave 25C', m: 'Walked the unit with Tom — very interested in the layout.' },
    { id: 'a_tom_5', cid: 'c_tom', n: 'Michael Gabriel', d: dOffset(7), dt: dtOffset(7,  9, 0),  t: 'Email',   sub: 'Sent',      status: 'completed', subject: 'Listing comparison report', m: 'Sent the comparison report Tom asked for.' },
  ],
  c_sarah: [
    // Inbound (Received) — paired with SEED_INBOX i_2 (msgId m1) so the
    // Inbox page renders this via activities with the correct Email icon.
    { id: 'in_sarah', cid: 'c_sarah', n: 'Sarah Mitchell', d: dOffset(0), dt: dtOffset(0, 10, 30), t: 'Email', sub: 'Received', status: 'completed', msgId: 'm1', subject: 'Re: Park Ave listing', m: 'Saturday at 2pm works perfectly. Should I bring the pre-approval letter?' },
    { id: 'a_sarah_1', cid: 'c_sarah', n: 'Sarah Mitchell', d: dateFuture(0), dt: dtFuture(0, 15, 0), t: 'Tour', sub: 'Scheduled', status: 'planned', subject: 'Park Ave showing', l: '450 Park Ave, 18C', m: 'Private showing at 3pm.' },
    { id: 'a_sarah_2', cid: 'c_sarah', n: 'Michael Gabriel', d: dOffset(1), dt: dtOffset(1, 11, 15), t: 'Call',    sub: 'Connected', status: 'completed', subject: 'Pre-approval check-in', m: 'Reviewed financing options for the Park Ave listing.' },
    { id: 'a_sarah_3', cid: 'c_sarah', n: 'Michael Gabriel', d: dOffset(3), dt: dtOffset(3, 14, 0),  t: 'Email',   sub: 'Sent',      status: 'completed', subject: 'Listing details for 450 Park Ave', m: 'Attached the spec sheet and recent comps.' },
  ],
  c_james: [
    { id: 'a_james_1', cid: 'c_james', n: 'Michael Gabriel', d: dOffset(5), dt: dtOffset(5, 10, 0), t: 'Meeting', sub: 'Attended',  status: 'completed', subject: 'Listing presentation', m: 'Walked James through the marketing plan for his colonial.' },
    { id: 'a_james_2', cid: 'c_james', n: 'Michael Gabriel', d: dOffset(8), dt: dtOffset(8, 13, 30), t: 'Email',  sub: 'Sent',      status: 'completed', subject: 'CMA report', m: 'Sent the comparative market analysis.' },
  ],
  c_emily: [
    { id: 'in_emily', cid: 'c_emily', n: 'Emily Chen', d: dOffset(0), dt: dtOffset(0, 9, 15), t: 'Text', sub: 'Received', status: 'completed', msgId: 'm2', subject: '', m: 'Hey — can you send me the disclosures for the River Terrace condo?' },
    { id: 'a_emily_1', cid: 'c_emily', n: 'Emily Chen',       d: dateFuture(2), dt: dtFuture(2, 10, 0), t: 'Tour',    sub: 'Scheduled', status: 'planned',   subject: 'Condo showing', l: '22 River Terrace, 5A', m: 'Saturday morning showing.' },
    { id: 'a_emily_2', cid: 'c_emily', n: 'Michael Gabriel',  d: dOffset(1), dt: dtOffset(1, 12, 0),  t: 'Call',    sub: 'Connected', status: 'completed', subject: 'Discovery call', m: 'Discussed budget and neighborhood preferences.' },
  ],
  c_david: [
    { id: 'in_david', cid: 'c_david', n: 'David Park', d: dOffset(1), dt: dtOffset(1, 14, 0), t: 'Email', sub: 'Received', status: 'completed', msgId: 'm4', subject: 'Pricing on the duplex', m: "We're thinking $2.4M. Can we discuss tomorrow morning?" },
    { id: 'a_david_1', cid: 'c_david', n: 'Michael Gabriel', d: dateFuture(0), dt: dtFuture(0, 16, 30), t: 'Call',  sub: 'Scheduled', status: 'planned',   subject: 'Pricing strategy review', m: '' },
    { id: 'a_david_2', cid: 'c_david', n: 'Michael Gabriel', d: dOffset(8), dt: dtOffset(8, 9, 0),     t: 'Tour',  sub: 'Toured',    status: 'completed', subject: 'Pre-listing walkthrough', l: '1200 Sunset Blvd', m: 'Final walkthrough before listing.' },
  ],
  c_angela: [
    { id: 'a_angela_1', cid: 'c_angela', n: 'Marco Rivera, Angela Rivera', d: dateFuture(3), dt: dtFuture(3, 11, 0), t: 'Meeting', sub: 'Scheduled', status: 'planned',   subject: 'Coral Way condo walkthrough', m: 'Marco and Angela visiting the building together.' },
    { id: 'a_angela_2', cid: 'c_angela', n: 'Michael Gabriel', d: dOffset(20), dt: dtOffset(20, 14, 0), t: 'Email', sub: 'Sent',      status: 'completed', subject: 'Initial outreach', m: 'Sent the welcome packet.' },
  ],
  c_marcus: [
    { id: 'in_marcus', cid: 'c_marcus', n: 'Marcus Johnson', d: dOffset(1), dt: dtOffset(1, 22, 48), t: 'Email', sub: 'Received', status: 'completed', msgId: 'm3', subject: 'Question on offer terms', m: 'Wanted to circle back on the contingency window before we counter.' },
    { id: 'a_marcus_1', cid: 'c_marcus', n: 'Michael Gabriel', d: dOffset(3), dt: dtOffset(3, 15, 0), t: 'Call', sub: 'Connected', status: 'completed', subject: 'Portfolio review', m: 'Discussed the luxury portfolio strategy.' },
  ],
  c_omar: [
    { id: 'a_omar_1', cid: 'c_omar', n: 'Michael Gabriel', d: dOffset(2), dt: dtOffset(2, 11, 0), t: 'Meeting', sub: 'Attended', status: 'completed', subject: 'Investment property review', m: '6+ unit building analysis.' },
  ],
  c_natasha: [
    { id: 'a_natasha_1', cid: 'c_natasha', n: 'Natasha Volkov', d: dateFuture(1), dt: dtFuture(1, 9, 30), t: 'Tour', sub: 'Scheduled', status: 'planned', subject: 'Relocation tour', m: 'Three properties to view back-to-back.' },
    { id: 'a_natasha_2', cid: 'c_natasha', n: 'Michael Gabriel', d: dOffset(4), dt: dtOffset(4, 16, 0),    t: 'Call', sub: 'Connected', status: 'completed', subject: 'Discovery call', m: 'Relocation budget + timeline.' },
  ],
  c_hannah: [
    { id: 'in_hannah', cid: 'c_hannah', n: 'Hannah Lee', d: dOffset(2), dt: dtOffset(2, 18, 2), t: 'Text', sub: 'Received', status: 'completed', msgId: 'm5', subject: '', m: "Thanks for sending those over. I'll review tonight and call you in the morning." },
    { id: 'a_hannah_1', cid: 'c_hannah', n: 'Michael Gabriel', d: dOffset(10), dt: dtOffset(10, 13, 0), t: 'Tour', sub: 'Toured', status: 'completed', subject: 'Maple Ct showing', l: '88 Maple Ct, Portland', m: 'Hannah considering downsizing.' },
  ],
  c_lisa: [
    { id: 'a_lisa_1', cid: 'c_lisa', n: 'Michael Gabriel', d: dOffset(0), dt: dtOffset(0, 10, 0), t: 'Email', sub: 'Sent', status: 'completed', subject: 'Welcome packet', m: 'First-time buyer info.' },
  ],
  c_michael: [
    { id: 'a_michael_1', cid: 'c_michael', n: 'Michael Gabriel', d: dOffset(45), dt: dtOffset(45, 14, 0), t: 'Call', sub: 'Voicemail', status: 'completed', subject: 'Multi-family check-in', m: 'Left voicemail about the new investment opportunities.' },
  ],
};

// New leads — unmatched (not in SEED_CONTACTS by email). These show
// up in the New Leads section pinned to the top of the dashboard.
// Includes a multi-inquiry group (Jennifer Adams) to demonstrate the
// rollup popup overlay.
export const SEED_LEADS: Lead[] = [
  { id: 'l_1',  name: 'Jennifer Adams',  date: dOffset(1), receivedAt: dtOffset(1, 10, 15), source: 'Broker Website',   message: 'Looking for a 3BR/2BA home in the Riverside area. Budget around $750k. Can we schedule a showing?', phone: '(555) 234-1187', email: 'j.adams@example.com', listing: '' },
  { id: 'l_1b', name: 'Jennifer Adams',  date: dOffset(1), receivedAt: dtOffset(1,  9,  0), source: 'Property Website', message: 'Is the listing at 240 Maple Ave still available? Would love to see it this weekend.',           phone: '(555) 234-1187', email: 'j.adams@example.com', listing: '240 Maple Ave, Boston, MA' },
  { id: 'l_1c', name: 'Jennifer Adams',  date: dOffset(2), receivedAt: dtOffset(2, 14, 30), source: 'Property Website', message: 'Quick question on 88 Oak Lane — what are the property taxes?',                                  phone: '(555) 234-1187', email: 'j.adams@example.com', listing: '88 Oak Lane, Boston, MA' },
  { id: 'l_2',  name: 'Robert Chen',     date: dOffset(2), receivedAt: dtOffset(2, 11,  0), source: 'Agent Website',    message: 'Interested in selling my condo. Need a market analysis.',                                       phone: '(555) 891-3344', email: 'rchen@example.com' },
  { id: 'l_3',  name: 'Maria Lopez',     date: dOffset(3), receivedAt: dtOffset(3, 15, 45), source: 'Property Website', message: "Is this property still available? I'd like to schedule a tour this weekend.",                  phone: '',                email: 'm.lopez@example.com', listing: '125 Riverside Dr, Miami, FL' },
  { id: 'l_4',  name: 'Thomas Wright',   date: dOffset(4), receivedAt: dtOffset(4,  9, 30), source: 'Broker Website',   message: "Investment property inquiry — what's the cap rate on this listing?",                          phone: '(555) 663-2218', email: 't.wright@example.com', listing: '77 Beacon Ave, Austin, TX' },
  { id: 'l_5',  name: 'Sarah Khan',      date: dOffset(6), receivedAt: dtOffset(6, 16,  0), source: 'Agent Website',    message: 'First-time buyer looking for guidance on the home buying process.',                            phone: '',                email: 'skhan@example.com' },
  { id: 'l_6',  name: 'Daniel Park',     date: dOffset(8), receivedAt: dtOffset(8, 12,  0), source: 'Property Website', message: 'What are the HOA fees for this development?',                                                   phone: '(555) 778-4421', email: 'dpark.lead@example.com' },
  { id: 'l_7',  name: 'Olivia Martinez', date: dOffset(10), receivedAt: dtOffset(10, 10, 0), source: 'Broker Website',  message: 'Need to relocate for work — looking for rentals near downtown.',                               phone: '',                email: 'o.martinez@example.com' },
  { id: 'l_8',  name: "Kevin O'Brien",   date: dOffset(13), receivedAt: dtOffset(13, 13, 0), source: 'Agent Website',   message: 'Saw your listing on the open house tour. Interested in making an offer.',                      phone: '(555) 514-8807', email: 'kobrien@example.com' },
];

// Inbox — incoming leads / emails / texts that haven't been responded
// to yet, shown in the dashboard's "Unread Inbox" section and the
// Contacts › Inbox page. Resolved by contactName so each row pairs with
// its matched ContactRow (all names below exist in SEED_CONTACTS). The
// Lead / Email / Text mix mirrors the original app's demo inbox so the
// migration target's section looks the same side-by-side.
// `email` mirrors each contact's SEED_CONTACTS email so BOTH inbox
// surfaces resolve the row: the dashboard InboxSection matches by
// contactName, while the legacy Contacts › Inbox page (inbox-page.tsx)
// matches by contactId/email.
export const SEED_INBOX: InboxItem[] = [
  { id: 'i_1', dt: dtOffset(0, 14, 47), channel: 'lead',  subtype: 'Lead',     contactName: 'James Rodriguez', email: 'james.r@example.com', subject: '',                      listing: '412 Elm Ridge Rd, Austin, TX', snippet: 'Following up on our discussion last week — are we still on to list this spring?', source: 'website' },
  { id: 'i_2', dt: dtOffset(0, 10, 30), channel: 'email', subtype: 'Received', contactName: 'Sarah Mitchell',  email: 'sarah@example.com',   subject: 'Re: Park Ave listing',  snippet: 'Saturday at 2pm works perfectly. Should I bring the pre-approval letter?',     source: 'gmail',   msgId: 'm1' },
  { id: 'i_3', dt: dtOffset(0,  9, 15), channel: 'text',  subtype: 'Received', contactName: 'Emily Chen',      email: 'emily.c@example.com', subject: '',                      snippet: 'Hey — can you send me the disclosures for the River Terrace condo?',          source: 'gmail',   msgId: 'm2' },
  { id: 'i_4', dt: dtOffset(1, 22, 48), channel: 'email', subtype: 'Received', contactName: 'Marcus Johnson',  email: 'm.johnson@example.com', subject: 'Question on offer terms', snippet: 'Wanted to circle back on the contingency window before we counter.',          source: 'gmail',   msgId: 'm3' },
  { id: 'i_5', dt: dtOffset(1, 14,  0), channel: 'email', subtype: 'Received', contactName: 'David Park',      email: 'dpark@example.com',   subject: 'Pricing on the duplex',  snippet: "We're thinking $2.4M. Can we discuss tomorrow morning?",                       source: 'gmail',   msgId: 'm4' },
  { id: 'i_6', dt: dtOffset(2, 18,  2), channel: 'text',  subtype: 'Received', contactName: 'Hannah Lee',      email: 'hannah.l@example.com', subject: '',                     snippet: "Thanks for sending those over. I'll review tonight and call you in the morning.", source: 'gmail',   msgId: 'm5' },
  { id: 'i_7', dt: dtOffset(2,  9, 30), channel: 'lead',  subtype: 'Lead',     contactName: 'Omar Hassan',     email: 'o.hassan@example.com', subject: '',                     listing: '77 Beacon Ave, Austin, TX', snippet: "Investment property inquiry — what's the cap rate on this one?",               source: 'website' },
];

// Sync — provider contacts (e.g. Google / Outlook records) that have
// NOT yet been imported into the CRM. These populate the "Synced" rail
// in the Sync Contacts view; the user drags them into the status columns
// to import. `updatedAt` is an ISO timestamp (provider last-modified)
// used by the card's relative-date label. A couple have `people[]` so
// the multi-person import path is testable too.
export const SEED_SYNC_CONTACTS: SyncContact[] = [
  { id: 's_1',  name: 'Gregory Sutton',  company: 'Sutton & Vale Architects', phone1: '(555) 201-3344', updatedAt: dtOffset(0, 9, 12) },
  { id: 's_2',  name: 'Priya Nair',      company: '',                          phone1: '(555) 202-7781', updatedAt: dtOffset(0, 14, 5) },
  { id: 's_3',  name: 'Daniel Foster',   company: 'Foster Holdings LLC',       phone1: '(555) 203-1190', updatedAt: dtOffset(1, 11, 40) },
  { id: 's_4',  name: 'Aisha Rahman',    company: '',                          phone1: '(555) 204-6620', updatedAt: dtOffset(2, 16, 25) },
  { id: 's_5',  name: 'Carlos Mendez',   company: 'Mendez Construction',       phone1: '(555) 205-8852', updatedAt: dtOffset(3, 8, 50) },
  { id: 's_6',  name: 'Rebecca Stone',   company: '',                          phone1: '(555) 206-3315', updatedAt: dtOffset(4, 13, 10) },
  { id: 's_7',  name: 'Victor Cho',      company: 'Cho Capital Partners',      phone1: '(555) 207-9924', updatedAt: dtOffset(6, 10, 0) },
  { id: 's_8',  name: 'Linda Park',      company: '',                          phone1: '(555) 208-4471', updatedAt: dtOffset(8, 15, 35) },
  {
    id: 's_9', name: 'Frank Delgado', company: 'Delgado Family Trust', phone1: '(555) 209-7700', updatedAt: dtOffset(10, 9, 45),
    people: [
      { id: 'sp_frank', name: 'Frank Delgado', role: 'Primary' },
      { id: 'sp_rosa',  name: 'Rosa Delgado',  role: 'Spouse' },
    ],
  },
  { id: 's_10', name: 'Yuki Tanaka',     company: '',                          phone1: '(555) 210-2218', updatedAt: dtOffset(13, 12, 20) },
];

// Dismissed — provider contacts the user has explicitly skipped. They
// live in the Dismissed view (toggled from the Sync toolbar) and can be
// restored back to the Synced rail.
export const SEED_DISMISSED_CONTACTS: SyncContact[] = [
  { id: 's_d1', name: 'Marvin Pratt',  company: 'Pratt & Sons Plumbing', phone1: '(555) 301-1102', updatedAt: dtOffset(5, 11, 0) },
  { id: 's_d2', name: 'Theresa Quinn', company: '',                       phone1: '(555) 302-6647', updatedAt: dtOffset(9, 16, 30) },
];

// Demo mode — when on, the dashboard + inbox loaders return the full
// seed dataset above instead of the live backend, so the demo sections
// (Unread Inbox especially) are populated for visual parity with the
// original app even when the real API has data. Sticky: `?demo=1` turns
// it on and persists in localStorage; `?demo=0` turns it off. Read on
// every loader call so toggling takes effect on the next query.
// Merge two activity maps (keyed by contact id): primary's rows are
// prepended to secondary's per contact. Used in demo mode to lay the
// seed activities on top of the live backend's.
export function mergeActivityMaps<T>(primary: Record<string, T[]>, secondary: Record<string, T[]>): Record<string, T[]> {
  const out: Record<string, T[]> = { ...secondary };
  for (const cid in primary) out[cid] = [...(primary[cid] || []), ...(out[cid] || [])];
  return out;
}

export function isDemoMode(): boolean {
  try {
    const p = new URLSearchParams(window.location.search);
    if (p.has('demo')) {
      const on = p.get('demo') !== '0' && p.get('demo') !== 'false';
      // sessionStorage: demo mode resets on tab close so it can't
      // accidentally persist into a production session.
      sessionStorage.setItem('velocity:demo', on ? '1' : '0');
      return on;
    }
    return sessionStorage.getItem('velocity:demo') === '1';
  } catch {
    return false;
  }
}
