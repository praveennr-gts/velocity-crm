// Sample duplicate contacts for previewing the Duplicates UI without real data
// or a backend (used by the Duplicates overview ?dup=1&demo=1 and the standalone
// comparison page ?demo=1). Covers every match type so all field rows + the
// confidence chips show.
import type { DedupContact } from '@/lib/crm/dedup';

export const DEDUP_DEMO: DedupContact[] = [
  // Group 1 — same email (high confidence); every field differs so the picker shows.
  { id: 'demo-1', name: 'Jonathan Carter', email: 'jcarter@gmail.com', phone1: '(415) 555-0101', phone2: '(415) 555-7777', social: 'linkedin.com/in/jcarter', company: 'Carter Realty', title: 'Owner', address: '12 Oak St', city: 'San Francisco', state: 'CA', zip: '94110', birthday: '1980-05-14', status: 'Warm', source: 'Zillow', types: ['Buyer'], tags: ['VIP'] },
  { id: 'demo-2', name: 'Jon Carter', email: 'jcarter@gmail.com', phone1: '415-555-9988', phone2: '', social: '', company: 'Carter Realty Group', title: 'Principal', address: '12 Oak Street', city: 'San Francisco', state: 'CA', zip: '94110', birthday: '', status: 'Hot', source: 'Referral', types: ['Investor'], tags: ['Sphere'] },
  // Group 2 — same phone (high confidence); birthday matches (no pick), phone2 only on one (auto-fills).
  { id: 'demo-3', name: 'Maria Lopez', email: 'maria.lopez@example.com', phone1: '(212) 555-0144', phone2: '', social: '@marialopez', company: 'Lopez & Co', title: 'Agent', address: '88 5th Ave', city: 'New York', state: 'NY', zip: '10011', birthday: '1990-09-02', status: 'Hot', source: 'Open House', types: ['Seller'], tags: ['Renter'] },
  { id: 'demo-4', name: 'Maria Lopez', email: 'mlopez@lopezgroup.com', phone1: '+1 212 555 0144', phone2: '(212) 555-2222', social: 'linkedin.com/in/marialopez', company: 'Lopez Group', title: 'Broker', address: '88 Fifth Avenue', city: 'New York', state: 'NY', zip: '10011', birthday: '1990-09-02', status: 'Warm', source: 'Website', types: ['Seller', 'Landlord'], tags: ['VIP'] },
  // Group 3 — CROSS-FIELD phone match: demo-5's Phone 1 == demo-6's Phone 2.
  // Different names/emails, so phone is the only signal; BOTH phone rows flag MATCH.
  { id: 'demo-5', name: 'Robert Chen', email: 'rchen@acme.com', phone1: '(305) 555-8800', phone2: '(305) 555-1212', social: 'linkedin.com/in/robertchen', company: 'Acme Holdings', title: 'Director', address: '500 Biscayne Blvd', city: 'Miami', state: 'FL', zip: '33132', birthday: '1975-03-21', status: 'Warm', source: 'Referral', types: ['Buyer'], tags: ['Investor'] },
  { id: 'demo-6', name: 'Bob Chen', email: 'bob@chenco.com', phone1: '', phone2: '305-555-8800', social: '', company: 'Chen & Co', title: 'Managing Partner', address: '500 Biscayne Boulevard', city: 'Miami', state: 'FL', zip: '33132', birthday: '', status: 'Hot', source: 'Cold Call', types: ['Buyer', 'Investor'], tags: ['VIP', 'Sphere'] },
  // Group 4 — NAME + COMPANY only (low confidence → 'Possible duplicate'):
  // same name and employer, but different email and phone.
  { id: 'demo-7', name: 'Sarah Kim', email: 'sarah.kim@pinnacle.com', phone1: '(206) 555-3000', phone2: '', social: '', company: 'Pinnacle Realty', title: 'Agent', address: '700 Pike St', city: 'Seattle', state: 'WA', zip: '98101', birthday: '1988-11-30', status: 'Warm', source: 'Website', types: ['Seller'], tags: ['Sphere'] },
  { id: 'demo-8', name: 'Sarah Kim', email: 'skim@gmail.com', phone1: '(206) 555-9999', phone2: '', social: '@sarahkim', company: 'Pinnacle Realty', title: 'Listing Agent', address: '700 Pike Street', city: 'Seattle', state: 'WA', zip: '98101', birthday: '', status: 'Hot', source: 'Referral', types: ['Seller', 'Buyer'], tags: ['VIP'] },
];
