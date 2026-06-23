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
