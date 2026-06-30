"use client";
// Contact de-duplication — pure, dependency-free matching.
//
// Groups CRM contacts that are very likely the same person so the UI can offer
// to merge them (à la Google Contacts' "Merge & fix"). This module is DETECTION
// ONLY — the actual merge (reassigning activities/notes/tags/deals to the
// survivor and soft-deleting the dupes) is a backend operation
// (POST /contacts/:id/merge — see docs/features/contact-dedup.md).
//
// Matching is deliberately conservative to avoid false merges:
//   • EMAIL — same normalized email (trim/lowercase)            → HIGH confidence
//   • PHONE — same normalized phone (digits, last 10; pooled)   → HIGH confidence
//   • NAME + COMPANY — same name AND same company (both)        → LOW confidence
// Matches union transitively (A~B by email, B~C by phone → one group {A,B,C}).
// Name and company must BOTH match — name alone (or company alone) is too common
// to trust (two different "John Smith", or many people at one employer).
//
// normPhone mirrors lib/crm/contactSync.ts so the dedup grouping and the sync's
// provider-matching agree on what counts as "the same number".

export type DedupContact = {
  id: string;
  name?: string | null;
  email?: string | null;
  phone1?: string | null;
  phone2?: string | null;
  company?: string | null;
  title?: string | null;
  birthday?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  country?: string | null;
  status?: string | null;
  source?: string | null;
  types?: string[];
  tags?: string[];
  people?: unknown[]; // member rows; narrowed at the use site (PersonLike here, PersonObj in the modal)
  // Index signature retained for dynamic access (e.g. address parts by key) → typed as unknown.
} & Record<string, unknown>;

export type MatchReason = 'email' | 'phone' | 'name';

// How aggressively to group. Email + phone are ALWAYS on (high confidence); the
// mode only widens what else counts as a match:
//   strict   → email / phone only                         (default — safest)
//   balanced → + name AND company together                (low confidence)
//   loose    → + name alone                               (lowest — two different
//              "John Smith" can collide; opt-in power mode)
export type MatchMode = 'strict' | 'balanced' | 'loose';

const MODE_OPTS: Record<MatchMode, { nameCompany: boolean; nameOnly: boolean }> = {
  strict:   { nameCompany: false, nameOnly: false },
  balanced: { nameCompany: true,  nameOnly: false },
  loose:    { nameCompany: true,  nameOnly: true  },
};

export type DuplicateGroup = {
  key: string;                // stable id for the group (sorted member ids)
  reasons: MatchReason[];     // why these were grouped
  confidence: 'high' | 'low'; // high = email/phone match; low = name+company only
  contacts: DedupContact[];   // 2+ likely-duplicate contacts
  matchedFields: string[];    // exact field keys whose values collided (UI accents these)
  matchValues: string[];      // normalized values shared across records (UI paints these purple)
};

export function normEmail(v: unknown): string | null {
  if (!v) return null;
  const s = String(v).trim().toLowerCase();
  return s.includes('@') ? s : null;
}

// Digits only, last 10 (drops a leading country code); ignores fragments too
// short to trust. Same rule as contactSync's provider matcher.
export function normPhone(v: unknown): string | null {
  if (!v) return null;
  const d = String(v).replace(/\D/g, '');
  if (d.length < 7) return null;
  return d.length >= 10 ? d.slice(-10) : d;
}

export function normName(v: unknown): string | null {
  if (!v) return null;
  const s = String(v).trim().toLowerCase().replace(/\s+/g, ' ');
  return s.length >= 2 ? s : null;
}

export function normCompany(v: unknown): string {
  return v ? String(v).trim().toLowerCase().replace(/\s+/g, ' ') : '';
}

// A contact's members (households / multi-person contacts). Individuals → [].
type PersonLike = { name?: string | null; email?: string | null; phone1?: string | null; phone2?: string | null };
function peopleOf(c: DedupContact): PersonLike[] {
  const p = c.people;
  return Array.isArray(p) ? (p as PersonLike[]) : [];
}
// Every normalized email a contact can match on — its own PLUS its members'
// (so a household collides with a standalone copy of one of its people).
export function emailsOf(c: DedupContact): Set<string> {
  const s = new Set<string>();
  const own = normEmail(c.email); if (own) s.add(own);
  for (const p of peopleOf(c)) { const e = normEmail(p.email); if (e) s.add(e); }
  return s;
}
export function phonesOf(c: DedupContact): Set<string> {
  const s = new Set<string>();
  for (const v of [normPhone(c.phone1), normPhone(c.phone2)]) if (v) s.add(v);
  for (const p of peopleOf(c)) for (const v of [normPhone(p.phone1), normPhone(p.phone2)]) if (v) s.add(v);
  return s;
}

// Count of non-empty "substance" fields — used to suggest which contact in a
// group should survive a merge (the most complete record).
function richness(c: DedupContact): number {
  let n = 0;
  for (const k of ['name', 'email', 'phone1', 'phone2', 'company', 'title', 'address', 'birthday']) {
    if (c[k]) n++;
  }
  if (c.resourceName) n++;                 // already linked to a provider — prefer keeping
  const people = c.people;
  if (Array.isArray(people)) n += people.length; // a household/group is richer
  return n;
}

/**
 * Find groups of likely-duplicate contacts. Returns groups of 2+, high
 * confidence (email/phone) first, then by size. Pure — safe to run anywhere.
 */
export function findDuplicateGroups(contacts: DedupContact[], mode: MatchMode = 'balanced'): DuplicateGroup[] {
  const { nameCompany, nameOnly } = MODE_OPTS[mode];
  const n = contacts.length;
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (x: number): number => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const union = (a: number, b: number) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; };

  const byEmail = new Map<string, number>();
  const byPhone = new Map<string, number>();
  const byNameCo = new Map<string, number>();
  const byName = new Map<string, number>();

  contacts.forEach((c, i) => {
    // Pool own + members' contact points so a household matches a standalone copy
    // of one of its people (and two households that share a person).
    emailsOf(c).forEach((em) => { const j = byEmail.get(em); if (j !== undefined) union(i, j); else byEmail.set(em, i); });
    phonesOf(c).forEach((ph) => { const j = byPhone.get(ph); if (j !== undefined) union(i, j); else byPhone.set(ph, i); });
    const nm = normName(c.name); const co = normCompany(c.company);
    if (nameCompany && nm && co) { const k = nm + '@@' + co; const j = byNameCo.get(k); if (j !== undefined) union(i, j); else byNameCo.set(k, i); }
    if (nameOnly && nm) { const j = byName.get(nm); if (j !== undefined) union(i, j); else byName.set(nm, i); }
  });

  const comps = new Map<number, number[]>();
  for (let i = 0; i < n; i++) { const r = find(i); const arr = comps.get(r); if (arr) arr.push(i); else comps.set(r, [i]); }

  const groups: DuplicateGroup[] = [];
  Array.from(comps.values()).forEach((idxs: number[]) => {
    if (idxs.length < 2) return;
    const members: DedupContact[] = idxs.map((i: number) => contacts[i]);

    // Count shared values (deduped within each contact) — drives the reasons,
    // the per-field match cue, and the exact values the UI highlights. Matching
    // is email/phone only: shared names/companies are too common to trust
    // (two different people can share either).
    const ec = new Map<string, number>();
    members.forEach((m: DedupContact) => { emailsOf(m).forEach((e) => ec.set(e, (ec.get(e) || 0) + 1)); });
    const pc = new Map<string, number>();
    members.forEach((m: DedupContact) => { phonesOf(m).forEach((p) => pc.set(p, (pc.get(p) || 0) + 1)); });
    // Name+Company pair (BOTH required) — keyed nm@@co; '@@' keeps these keys
    // distinct from emails/phones in the shared-value set.
    const ncc = new Map<string, number>();
    if (nameCompany) members.forEach((m: DedupContact) => { const nm = normName(m.name); const co = normCompany(m.company); if (nm && co) { const k = nm + '@@' + co; ncc.set(k, (ncc.get(k) || 0) + 1); } });
    // Name alone (loose mode only) — keyed plainly so it can't collide with the
    // nm@@co keys above.
    const nc = new Map<string, number>();
    if (nameOnly) members.forEach((m: DedupContact) => { const nm = normName(m.name); if (nm) nc.set(nm, (nc.get(nm) || 0) + 1); });

    // The normalized values shared by 2+ records — the UI paints these purple.
    const matchValues = new Set<string>();
    ec.forEach((cnt: number, e: string) => { if (cnt > 1) matchValues.add(e); });
    pc.forEach((cnt: number, p: string) => { if (cnt > 1) matchValues.add(p); });
    ncc.forEach((cnt: number, k: string) => { if (cnt > 1) matchValues.add(k); });
    nc.forEach((cnt: number, nm: string) => { if (cnt > 1) matchValues.add(nm); });

    const reasons = new Set<MatchReason>();
    // Field keys that collided — phone is per-field, so an empty Phone 2 never
    // shows a false match, and a phone1↔phone2 cross-match lights up both rows.
    const matchedFields = new Set<string>();
    if (Array.from(ec.values()).some((c: number) => c > 1)) { reasons.add('email'); matchedFields.add('email'); }
    if (Array.from(pc.values()).some((c: number) => c > 1)) {
      reasons.add('phone');
      if (members.some((m: DedupContact) => { const p = normPhone(m.phone1); return !!p && (pc.get(p) || 0) > 1; })) matchedFields.add('phone1');
      if (members.some((m: DedupContact) => { const p = normPhone(m.phone2); return !!p && (pc.get(p) || 0) > 1; })) matchedFields.add('phone2');
    }
    if (Array.from(ncc.values()).some((c: number) => c > 1)) { reasons.add('name'); matchedFields.add('name'); matchedFields.add('company'); }
    if (Array.from(nc.values()).some((c: number) => c > 1)) { reasons.add('name'); matchedFields.add('name'); }

    const confidence: 'high' | 'low' = (reasons.has('email') || reasons.has('phone')) ? 'high' : 'low';
    const key = idxs.map((i: number) => contacts[i].id).sort().join('|');
    // Most-complete record first within the group (the merge survivor default).
    members.sort((a: DedupContact, b: DedupContact) => richness(b) - richness(a));
    groups.push({ key, reasons: Array.from(reasons), confidence, contacts: members, matchedFields: Array.from(matchedFields), matchValues: Array.from(matchValues) });
  });

  groups.sort((a, b) => (a.confidence === b.confidence ? b.contacts.length - a.contacts.length : a.confidence === 'high' ? -1 : 1));
  return groups;
}

// The contact a merge should keep by default: the most complete record in the
// group (richness desc — already the first member after findDuplicateGroups).
export function suggestSurvivor(group: DuplicateGroup): DedupContact {
  if (!group.contacts.length) throw new Error('suggestSurvivor: duplicate group has no contacts');
  return group.contacts[0];
}

export function reasonLabel(r: MatchReason): string {
  return r === 'email' ? 'Same email' : r === 'phone' ? 'Same phone' : 'Same name & company';
}
