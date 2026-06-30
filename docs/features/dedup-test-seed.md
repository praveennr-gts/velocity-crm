# Dedup test seed — duplicate contacts for the Duplicates page

Purpose: seed real duplicate contacts so **Contacts → Duplicates** (`/contacts?dup=1`)
shows live groups without the frontend sample data.

**How to use (Jeya):**
- Create these under **Mike's org/agent** (the account he logs in with) so they appear for him.
- They're **plain CRM contacts** — do **not** set `resourceName`/`syncId` (not provider-linked) and do **not** soft-delete them.
- Flatten the `contacts` arrays below and insert each contact. The `group`/`match`/`confidence`
  keys are documentation only — ignore/strip them.
- Every field is populated **and differs within each group**, so the merge comparison shows every
  row with values + a real choice to make (tests all field types: pick, Type set, Tags union).

**Matching rules (why each group forms):**
- **Email** — same email, normalized (trim + lowercase) → HIGH confidence ("Duplicate")
- **Phone** — same phone, normalized to digits/last-10; **phone1 and phone2 are pooled**, so one
  contact's phone1 can match another's phone2 → HIGH confidence ("Duplicate")
- **Name + Company** — same name **and** same company (both required) → LOW confidence ("Possible duplicate")

Expected result: **8 groups** (17 contacts) — 3 email (incl. a 3-member transitive group),
2 phone (one cross-field phone1↔phone2), 2 name+company.

Field reference: `name, email, phone1, phone1Type, phone2, phone2Type, social, socialType,
company, title, address, city, state, zip, country, birthday, status, source, types[], tags[]`.
(`phone*Type` = `mobile|office`; `socialType` = `website|linkedin|instagram|facebook`.)

```json
[
  {
    "group": "A", "match": "email", "confidence": "high",
    "contacts": [
      { "name": "Jonathan Carter", "email": "jcarter@gmail.com", "phone1": "(415) 555-0101", "phone1Type": "mobile", "phone2": "(415) 555-7777", "phone2Type": "office", "social": "linkedin.com/in/jcarter", "socialType": "linkedin", "company": "Carter Realty", "title": "Owner", "address": "12 Oak St", "city": "San Francisco", "state": "CA", "zip": "94110", "country": "USA", "birthday": "1980-05-14", "status": "Warm", "source": "Zillow", "types": ["Buyer"], "tags": ["VIP"] },
      { "name": "Jon Carter", "email": "jcarter@gmail.com", "phone1": "(415) 555-9988", "phone1Type": "mobile", "phone2": "(415) 555-3030", "phone2Type": "office", "social": "@joncarter", "socialType": "instagram", "company": "Carter Realty Group", "title": "Principal", "address": "12 Oak Street", "city": "San Francisco", "state": "CA", "zip": "94110", "country": "USA", "birthday": "1979-11-02", "status": "Hot", "source": "Referral", "types": ["Investor"], "tags": ["Sphere"] }
    ]
  },
  {
    "group": "B", "match": "phone", "confidence": "high",
    "contacts": [
      { "name": "Maria Lopez", "email": "maria.lopez@example.com", "phone1": "(212) 555-0144", "phone1Type": "mobile", "phone2": "(212) 555-1000", "phone2Type": "office", "social": "facebook.com/marialopez", "socialType": "facebook", "company": "Lopez & Co", "title": "Agent", "address": "88 5th Ave", "city": "New York", "state": "NY", "zip": "10011", "country": "USA", "birthday": "1990-09-02", "status": "Hot", "source": "Open House", "types": ["Seller"], "tags": ["Renter"] },
      { "name": "Maria Lopez", "email": "mlopez@lopezgroup.com", "phone1": "+1 212 555 0144", "phone1Type": "mobile", "phone2": "(212) 555-2222", "phone2Type": "office", "social": "linkedin.com/in/marialopez", "socialType": "linkedin", "company": "Lopez Group", "title": "Broker", "address": "88 Fifth Avenue", "city": "New York", "state": "NY", "zip": "10011", "country": "USA", "birthday": "1991-02-18", "status": "Warm", "source": "Website", "types": ["Seller", "Landlord"], "tags": ["VIP"] }
    ]
  },
  {
    "group": "C", "match": "phone (cross-field: Robert.phone1 == Bob.phone2)", "confidence": "high",
    "contacts": [
      { "name": "Robert Chen", "email": "rchen@acme.com", "phone1": "(305) 555-8800", "phone1Type": "mobile", "phone2": "(305) 555-1212", "phone2Type": "office", "social": "linkedin.com/in/robertchen", "socialType": "linkedin", "company": "Acme Holdings", "title": "Director", "address": "500 Biscayne Blvd", "city": "Miami", "state": "FL", "zip": "33132", "country": "USA", "birthday": "1975-03-21", "status": "Warm", "source": "Referral", "types": ["Buyer"], "tags": ["Investor"] },
      { "name": "Bob Chen", "email": "bob@chenco.com", "phone1": "(305) 555-6464", "phone1Type": "mobile", "phone2": "305-555-8800", "phone2Type": "office", "social": "@bobchen", "socialType": "instagram", "company": "Chen & Co", "title": "Managing Partner", "address": "500 Biscayne Boulevard", "city": "Miami", "state": "FL", "zip": "33132", "country": "USA", "birthday": "1974-08-09", "status": "Hot", "source": "Cold Call", "types": ["Buyer", "Investor"], "tags": ["VIP", "Sphere"] }
    ]
  },
  {
    "group": "D", "match": "name + company", "confidence": "low",
    "contacts": [
      { "name": "Sarah Kim", "email": "sarah.kim@pinnacle.com", "phone1": "(206) 555-3000", "phone1Type": "mobile", "phone2": "(206) 555-3001", "phone2Type": "office", "social": "linkedin.com/in/sarahkim", "socialType": "linkedin", "company": "Pinnacle Realty", "title": "Agent", "address": "700 Pike St", "city": "Seattle", "state": "WA", "zip": "98101", "country": "USA", "birthday": "1988-11-30", "status": "Warm", "source": "Website", "types": ["Seller"], "tags": ["Sphere"] },
      { "name": "Sarah Kim", "email": "skim@gmail.com", "phone1": "(206) 555-9999", "phone1Type": "mobile", "phone2": "(206) 555-8888", "phone2Type": "office", "social": "@sarahkim", "socialType": "instagram", "company": "Pinnacle Realty", "title": "Listing Agent", "address": "700 Pike Street", "city": "Seattle", "state": "WA", "zip": "98101", "country": "USA", "birthday": "1986-06-15", "status": "Hot", "source": "Referral", "types": ["Seller", "Buyer"], "tags": ["VIP"] }
    ]
  },
  {
    "group": "E", "match": "email (9~10) + phone (10~11) → 3-member transitive", "confidence": "high",
    "contacts": [
      { "name": "Thomas Becker", "email": "tbecker@gmail.com", "phone1": "(617) 555-2001", "phone1Type": "mobile", "phone2": "(617) 555-2002", "phone2Type": "office", "social": "linkedin.com/in/thomasbecker", "socialType": "linkedin", "company": "Becker Group", "title": "Principal", "address": "5 Beacon St", "city": "Boston", "state": "MA", "zip": "02108", "country": "USA", "birthday": "1972-07-19", "status": "Hot", "source": "Referral", "types": ["Buyer"], "tags": ["VIP"] },
      { "name": "Tom Becker", "email": "tbecker@gmail.com", "phone1": "(617) 555-7788", "phone1Type": "mobile", "phone2": "(617) 555-9000", "phone2Type": "office", "social": "@tombecker", "socialType": "instagram", "company": "Becker & Associates", "title": "Owner", "address": "5 Beacon Street", "city": "Boston", "state": "MA", "zip": "02108", "country": "USA", "birthday": "1973-03-04", "status": "Warm", "source": "Website", "types": ["Investor"], "tags": ["Sphere"] },
      { "name": "T. Becker", "email": "tom@beckergroup.com", "phone1": "617-555-7788", "phone1Type": "mobile", "phone2": "(617) 555-4545", "phone2Type": "office", "social": "facebook.com/tbecker", "socialType": "facebook", "company": "Becker Group", "title": "Founder", "address": "5 Beacon St., Ste 200", "city": "Boston", "state": "MA", "zip": "02108", "country": "USA", "birthday": "1971-02-28", "status": "Cold", "source": "Cold Call", "types": ["Buyer", "Investor"], "tags": ["Past Client"] }
    ]
  },
  {
    "group": "F", "match": "email", "confidence": "high",
    "contacts": [
      { "name": "Priya Nair", "email": "priya@nairhomes.com", "phone1": "(469) 555-3300", "phone1Type": "mobile", "phone2": "(469) 555-3301", "phone2Type": "office", "social": "linkedin.com/in/priyanair", "socialType": "linkedin", "company": "Nair Homes", "title": "Broker", "address": "300 Main St", "city": "Dallas", "state": "TX", "zip": "75201", "country": "USA", "birthday": "1985-01-08", "status": "Warm", "source": "Zillow", "types": ["Seller"], "tags": ["VIP"] },
      { "name": "Priya Nair", "email": "priya@nairhomes.com", "phone1": "(469) 555-9001", "phone1Type": "mobile", "phone2": "(469) 555-9002", "phone2Type": "office", "social": "@priyanair", "socialType": "instagram", "company": "Nair Homes LLC", "title": "Managing Broker", "address": "300 Main Street", "city": "Dallas", "state": "TX", "zip": "75201", "country": "USA", "birthday": "1984-10-19", "status": "Hot", "source": "Open House", "types": ["Seller", "Buyer"], "tags": ["Sphere"] }
    ]
  },
  {
    "group": "G", "match": "phone", "confidence": "high",
    "contacts": [
      { "name": "Greg Olsen", "email": "golsen@example.com", "phone1": "(720) 555-4040", "phone1Type": "mobile", "phone2": "(720) 555-1111", "phone2Type": "office", "social": "linkedin.com/in/gregolsen", "socialType": "linkedin", "company": "Summit Realty", "title": "Agent", "address": "90 Larimer", "city": "Denver", "state": "CO", "zip": "80202", "country": "USA", "birthday": "1990-12-12", "status": "New", "source": "Website", "types": ["Buyer"], "tags": ["Renter"] },
      { "name": "Gregory Olsen", "email": "greg.o@summit.co", "phone1": "(720) 555-4040", "phone1Type": "mobile", "phone2": "(720) 555-2323", "phone2Type": "office", "social": "@gregolsen", "socialType": "instagram", "company": "Summit Realty Co", "title": "Senior Agent", "address": "90 Larimer St", "city": "Denver", "state": "CO", "zip": "80202", "country": "USA", "birthday": "1989-05-09", "status": "Warm", "source": "Referral", "types": ["Buyer", "Investor"], "tags": ["VIP"] }
    ]
  },
  {
    "group": "H", "match": "name + company", "confidence": "low",
    "contacts": [
      { "name": "Linda Park", "email": "lpark@bayrealty.com", "phone1": "(415) 555-6611", "phone1Type": "mobile", "phone2": "(415) 555-6612", "phone2Type": "office", "social": "linkedin.com/in/lindapark", "socialType": "linkedin", "company": "Bay Realty", "title": "Agent", "address": "1 Market St", "city": "San Francisco", "state": "CA", "zip": "94105", "country": "USA", "birthday": "1979-04-23", "status": "Warm", "source": "Zillow", "types": ["Seller"], "tags": ["Sphere"] },
      { "name": "Linda Park", "email": "linda.park99@gmail.com", "phone1": "(415) 555-2244", "phone1Type": "mobile", "phone2": "(415) 555-2245", "phone2Type": "office", "social": "@lindapark", "socialType": "instagram", "company": "Bay Realty", "title": "Realtor", "address": "1 Market Street", "city": "San Francisco", "state": "CA", "zip": "94105", "country": "USA", "birthday": "1982-08-17", "status": "Hot", "source": "Open House", "types": ["Buyer"], "tags": ["VIP"] }
    ]
  }
]
```

## Sample activities (to test timeline consolidation on merge)

Attach these to a couple of the contacts above so we can verify that, after a merge,
**all activities consolidate onto the survivor** (sorted chronologically) and the **"Merged"**
marker appears. They're on two groups: **A (Carter)** and **E (Becker)**.

- `contactRef` = which contact to attach to (match by name + email from the groups above; map to
  the inserted contact id).
- Field names follow the activities feed: `t` = type (`Call|Email|Meeting|Tour|Note|Task`),
  `status` = `completed|planned`, `d` = date (YYYY-MM-DD), `dt` = ISO datetime, `subject`, `m` = notes,
  `l` = location (tours). Adjust to the activities schema as needed — we just need them returned in
  the activities feed keyed to the contact.
- Today is 2026-06-22 for reference (some are past/completed, some future/planned).

After merging **group A** into one survivor, that contact should show **all 4** of these in its
timeline; **group E** → **3**, plus the "Merged" entry the endpoint logs.

```json
[
  { "contactRef": { "name": "Jonathan Carter", "email": "jcarter@gmail.com" }, "t": "Call",    "status": "completed", "d": "2026-06-10", "dt": "2026-06-10T10:30:00", "sub": "Connected", "subject": "Intro call",            "m": "Discussed buying timeline and budget." },
  { "contactRef": { "name": "Jonathan Carter", "email": "jcarter@gmail.com" }, "t": "Email",   "status": "completed", "d": "2026-06-14", "dt": "2026-06-14T09:00:00", "sub": "Sent",      "subject": "Sent listing shortlist", "m": "Three listings matching the criteria." },
  { "contactRef": { "name": "Jon Carter",      "email": "jcarter@gmail.com" }, "t": "Meeting", "status": "completed", "d": "2026-06-12", "dt": "2026-06-12T15:00:00", "sub": "Met",       "subject": "Coffee meeting",         "m": "Reviewed neighborhoods of interest." },
  { "contactRef": { "name": "Jon Carter",      "email": "jcarter@gmail.com" }, "t": "Tour",    "status": "planned",   "d": "2026-06-24", "dt": "2026-06-24T13:00:00", "sub": "Scheduled", "subject": "Property tour",          "m": "Two units lined up.", "l": "12 Oak St & 40 Pine St" },

  { "contactRef": { "name": "Thomas Becker", "email": "tbecker@gmail.com" },    "t": "Call",  "status": "completed", "d": "2026-06-09", "dt": "2026-06-09T11:15:00", "sub": "Connected", "subject": "Budget review",   "m": "Confirmed investment range." },
  { "contactRef": { "name": "Tom Becker",    "email": "tbecker@gmail.com" },    "t": "Email", "status": "completed", "d": "2026-06-15", "dt": "2026-06-15T08:45:00", "sub": "Sent",      "subject": "Proposal sent",   "m": "Sent the partnership proposal." },
  { "contactRef": { "name": "T. Becker",     "email": "tom@beckergroup.com" },  "t": "Task",  "status": "planned",   "d": "2026-06-25", "dt": "2026-06-25T09:00:00", "sub": "To do",     "subject": "Follow up on proposal", "m": "Check whether he reviewed the terms." }
]
```

## Contact Group scenarios (multi-person contacts — `people` table)

These exercise the **Contact Group** dedup added in this PR. A Contact Group is a
multi-person contact (household / company team): one `contacts` row **plus** rows in
`people` (exactly one `role='Primary'`, the rest members). Detection pools each
contact's OWN email/phone **and** its members' (`emailsOf`/`phonesOf` in
`lib/crm/dedup.ts`), so a group collides with a standalone copy of one of its people.

**How to insert (Jeya):**
- Each object below = one `contacts` row; its `people` array = rows in the `people`
  table (`contact_id` = the new contact's id, `sort_order` 0..n).
- Member `role` must be in `ck_people_role` (`Primary | Spouse | Family Member | Friend | Other`).
- `displayAs` → `display_as` (`person`/`company`). `social` is omitted (no column).

Expected result (in addition to the 8 groups above): **2 more groups** —
**I** = a 5-record group on `linda@hayes.com` (member-match + primary-match reconcile),
**J** = a group↔group overlap on `greg@pratt.com`.

```json
[
  {
    "group": "I", "match": "email — Contact Group member ↔ standalones", "confidence": "high",
    "note": "5 records share linda@hayes.com: a 2+ person GROUP headed by Robert (Linda is a MEMBER), three Linda standalones, and Linda heading her OWN group. Tests member-match (member Linda vs standalone) + primary-match (pick a Linda column → she heads the merge).",
    "contacts": [
      { "displayAs": "person", "name": "Robert Hayes", "email": "robert@hayes.com", "phone1": "(512) 555-0101", "phone1Type": "mobile", "status": "Warm", "source": "Referral", "types": ["Past Client"], "tags": ["VIP","Investor"], "address": "88 Maple Dr", "city": "Austin", "state": "TX", "zip": "78702",
        "people": [
          { "role": "Primary",       "name": "Robert Hayes", "email": "robert@hayes.com", "phone1": "(512) 555-0101" },
          { "role": "Spouse",        "name": "Linda Hayes",  "email": "linda@hayes.com",  "phone1": "(512) 555-0188", "phone2": "(512) 555-0190", "company": "Hayes Interiors", "title": "Lead Designer", "birthday": "1990-07-04", "address": "88 Maple Dr", "city": "Austin", "state": "TX", "zip": "78702" },
          { "role": "Family Member", "name": "Mark Hayes",   "email": "mark@hayes.com",   "phone1": "(512) 555-0202" },
          { "role": "Family Member", "name": "Susan Hayes",  "email": "susan@hayes.com",  "phone1": "(512) 555-0203" },
          { "role": "Family Member", "name": "Tom Vale",     "email": "tom.vale@example.com", "phone1": "(512) 555-0204" },
          { "role": "Family Member", "name": "Priya Shah",   "email": "priya.shah@example.com", "phone1": "(512) 555-0205" },
          { "role": "Family Member", "name": "Carl Hayes",   "email": "carl@hayes.com",   "phone1": "(512) 555-0206" }
        ]
      },
      { "displayAs": "person", "name": "Linda Hayes", "email": "linda@hayes.com", "phone1": "(512) 555-0188", "phone1Type": "mobile", "phone2": "(512) 555-0191", "company": "Birch Lane Studio", "title": "Interior Designer", "birthday": "1990-07-04", "status": "New", "source": "Open House", "types": ["Buyer"], "tags": ["Buyer Lead","Newsletter"], "address": "12 Birch Ln", "city": "Austin", "state": "TX", "zip": "78703" },
      { "displayAs": "person", "name": "Linda Hayes", "email": "linda@hayes.com", "phone1": "(512) 555-0188", "phone1Type": "mobile", "phone2": "(512) 555-0193", "company": "Hayes Interiors", "title": "Principal Designer", "birthday": "1990-07-04", "status": "Warm", "source": "Past Client", "types": ["Seller"], "tags": ["Sphere"], "address": "88 Maple Dr", "city": "Austin", "state": "TX", "zip": "78702",
        "people": [
          { "role": "Primary", "name": "Linda Hayes", "email": "linda@hayes.com",       "phone1": "(512) 555-0188" },
          { "role": "Other",   "name": "Jen Park",    "email": "jen.park@example.com",  "phone1": "(512) 555-0210" },
          { "role": "Other",   "name": "Beth Cole",   "email": "beth.cole@example.com", "phone1": "(512) 555-0211" }
        ]
      },
      { "displayAs": "person", "name": "Linda Hayes", "email": "linda@hayes.com", "phone1": "(512) 555-0188", "phone1Type": "office", "phone2": "(512) 555-0194", "company": "Maple Realty Group", "title": "Senior Agent", "birthday": "1990-07-04", "status": "Hot", "source": "Zillow", "types": ["Seller"], "tags": ["Top Producer"], "address": "410 Congress Ave", "city": "Austin", "state": "TX", "zip": "78701" },
      { "displayAs": "person", "name": "Linda Hayes", "email": "linda@hayes.com", "phone1": "(512) 555-0188", "phone1Type": "mobile", "phone2": "(512) 555-0195", "company": "Linda Hayes Design", "title": "Owner", "birthday": "1990-07-04", "status": "Cold", "source": "Walk-in", "types": ["Buyer"], "tags": ["Newsletter","VIP"], "address": "5 Lakeshore Blvd", "city": "Austin", "state": "TX", "zip": "78746" }
    ]
  },
  {
    "group": "J", "match": "email — Contact Group ↔ Contact Group (overlap on Greg)", "confidence": "high",
    "note": "Two separate groups share Greg Pratt (a MEMBER of the Summit company contact, and the PRIMARY of his own group). Tests group↔group overlap — combining is manual (Review).",
    "contacts": [
      { "displayAs": "company", "name": "Dana Cole", "company": "Summit Realty Partners", "phone1": "(512) 555-0301", "phone1Type": "office", "status": "Hot", "source": "Website", "types": ["Buyer"], "address": "5 Sunset Blvd", "city": "Austin", "state": "TX", "zip": "78705",
        "people": [
          { "role": "Primary", "name": "Dana Cole",  "email": "dana@summitrealty.com", "phone1": "(512) 555-0301" },
          { "role": "Other",   "name": "Greg Pratt", "email": "greg@pratt.com",        "phone1": "(512) 555-0322" }
        ]
      },
      { "displayAs": "person", "name": "Greg Pratt", "email": "greg@pratt.com", "phone1": "(512) 555-0322", "phone1Type": "mobile", "status": "Warm", "source": "Referral", "types": ["Seller"], "address": "9 River Rd", "city": "Austin", "state": "TX", "zip": "78708",
        "people": [
          { "role": "Primary", "name": "Greg Pratt",  "email": "greg@pratt.com",  "phone1": "(512) 555-0322" },
          { "role": "Other",   "name": "Carmen Diaz", "email": "carmen@diaz.com", "phone1": "(512) 555-0345" }
        ]
      }
    ]
  }
]
```
