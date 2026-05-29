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
    { id: 'a_sarah_1', cid: 'c_sarah', n: 'Sarah Mitchell', d: dateFuture(0), dt: dtFuture(0, 15, 0), t: 'Tour', sub: 'Scheduled', status: 'planned', subject: 'Park Ave showing', l: '450 Park Ave, 18C', m: 'Private showing at 3pm.' },
    { id: 'a_sarah_2', cid: 'c_sarah', n: 'Michael Gabriel', d: dOffset(1), dt: dtOffset(1, 11, 15), t: 'Call',    sub: 'Connected', status: 'completed', subject: 'Pre-approval check-in', m: 'Reviewed financing options for the Park Ave listing.' },
    { id: 'a_sarah_3', cid: 'c_sarah', n: 'Michael Gabriel', d: dOffset(3), dt: dtOffset(3, 14, 0),  t: 'Email',   sub: 'Sent',      status: 'completed', subject: 'Listing details for 450 Park Ave', m: 'Attached the spec sheet and recent comps.' },
  ],
  c_james: [
    { id: 'a_james_1', cid: 'c_james', n: 'Michael Gabriel', d: dOffset(5), dt: dtOffset(5, 10, 0), t: 'Meeting', sub: 'Attended',  status: 'completed', subject: 'Listing presentation', m: 'Walked James through the marketing plan for his colonial.' },
    { id: 'a_james_2', cid: 'c_james', n: 'Michael Gabriel', d: dOffset(8), dt: dtOffset(8, 13, 30), t: 'Email',  sub: 'Sent',      status: 'completed', subject: 'CMA report', m: 'Sent the comparative market analysis.' },
  ],
  c_emily: [
    { id: 'a_emily_1', cid: 'c_emily', n: 'Emily Chen',       d: dateFuture(2), dt: dtFuture(2, 10, 0), t: 'Tour',    sub: 'Scheduled', status: 'planned',   subject: 'Condo showing', l: '22 River Terrace, 5A', m: 'Saturday morning showing.' },
    { id: 'a_emily_2', cid: 'c_emily', n: 'Michael Gabriel',  d: dOffset(1), dt: dtOffset(1, 12, 0),  t: 'Call',    sub: 'Connected', status: 'completed', subject: 'Discovery call', m: 'Discussed budget and neighborhood preferences.' },
  ],
  c_david: [
    { id: 'a_david_1', cid: 'c_david', n: 'Michael Gabriel', d: dateFuture(0), dt: dtFuture(0, 16, 30), t: 'Call',  sub: 'Scheduled', status: 'planned',   subject: 'Pricing strategy review', m: '' },
    { id: 'a_david_2', cid: 'c_david', n: 'Michael Gabriel', d: dOffset(8), dt: dtOffset(8, 9, 0),     t: 'Tour',  sub: 'Toured',    status: 'completed', subject: 'Pre-listing walkthrough', l: '1200 Sunset Blvd', m: 'Final walkthrough before listing.' },
  ],
  c_angela: [
    { id: 'a_angela_1', cid: 'c_angela', n: 'Marco Rivera, Angela Rivera', d: dateFuture(3), dt: dtFuture(3, 11, 0), t: 'Meeting', sub: 'Scheduled', status: 'planned',   subject: 'Coral Way condo walkthrough', m: 'Marco and Angela visiting the building together.' },
    { id: 'a_angela_2', cid: 'c_angela', n: 'Michael Gabriel', d: dOffset(20), dt: dtOffset(20, 14, 0), t: 'Email', sub: 'Sent',      status: 'completed', subject: 'Initial outreach', m: 'Sent the welcome packet.' },
  ],
  c_marcus: [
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

// Inbox — incoming emails / texts from existing contacts that
// haven't been responded to yet. Resolved by contactName so the
// section can pair each item with its matched ContactRow.
export const SEED_INBOX: InboxItem[] = [
  { id: 'i_1', dt: dtOffset(0, 10, 30), channel: 'email', subtype: 'Received', contactName: 'Sarah Mitchell', subject: 'Re: Park Ave listing',  snippet: "Great news — we got approved. When can we make the offer?", source: 'gmail', msgId: 'm1' },
  { id: 'i_2', dt: dtOffset(0,  9, 15), channel: 'text',  subtype: 'Received', contactName: 'Emily Chen',     subject: '',                       snippet: 'Saturday at 10 works for the tour — see you then!',         source: 'gmail', msgId: 'm2' },
  { id: 'i_3', dt: dtOffset(1, 14,  0), channel: 'email', subtype: 'Received', contactName: 'David Park',     subject: 'Pricing on the duplex',   snippet: "We're thinking $2.4M. Can we discuss tomorrow morning?",   source: 'gmail', msgId: 'm3' },
  { id: 'i_4', dt: dtOffset(1, 11, 30), channel: 'email', subtype: 'Received', contactName: 'Hannah Lee',     subject: 'Downsizing timeline',     snippet: 'Could we push the listing date to next month?',            source: 'gmail', msgId: 'm4' },
  { id: 'i_5', dt: dtOffset(2, 16, 45), channel: 'text',  subtype: 'Received', contactName: 'Marcus Johnson', subject: '',                       snippet: 'Reviewed the offer. Going to counter — call me when free.', source: 'gmail', msgId: 'm5' },
];
