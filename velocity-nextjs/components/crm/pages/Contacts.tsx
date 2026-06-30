"use client";
// Contacts page — PORTED from crm/js/contacts-page.jsx (list view only).
//
// What's preserved verbatim:
//  • Column layout (40px checkbox + Name + Phone + Status + Type +
//    Source + Last Action + actions). COL_NAME 18% / COL_REST 13.67%
//    byte-identical from data.js.
//  • TH / TD style tokens (TH 12px padding; TD 12.5px padding) —
//    list-view rhythm vs the dashboard's denser DB_TH/DB_TD.
//  • Sortable headers with chevron-arrow state (Name / Phone / Status /
//    Type / Source / Last Action).
//  • StatusCell + MultiCell + SourceCell inline editors with the
//    "None" sentinel pattern and flip-on-overflow dropdowns.
//  • Last Action cell with ActIc + fmtD(date) + sub label and the
//    same hover color animation as Active Clients.
//  • Pagination strip at the bottom (Prev / 1 2 3 4 5 / Next) with
//    `.pbtn`/`.pbtn.on` classes from global.css.
//  • View-switcher pill row (List / Grid / Pipeline / Sync) — only
//    "List" is implemented in this commit; others route here for now.
//  • Search box (top of list area) — filters by name/email/phone1.
//  • Top counter "N Contacts" — same position/styling as the original.
//
// What's DEFERRED (clearly stubbed):
//  • Grid view + Pipeline (kanban) view + Sync view — each is its own
//    multi-hundred-line port (sync-board.jsx alone is huge).
//  • Multi-person sub-rows under group avatars (the original's
//    expandable secondary-people inline display).
//  • PresenceDot / UnreadDot — need vRealtime port.
//  • QuickActions + TagIconBtn + ContactForm + DeleteContactModal —
//    the same modals stubbed across the dashboard. Same TODO.
//  • Bulk-select bar (the dark footer that appears when 1+ rows are
//    checked). Selection works internally; just no action footer yet.
//  • Filter row above the table (Status / Type / Source / Group / Tag
//    filters as separate dropdowns). For now: search-only.
//  • "Manage" footer on MultiCell/SourceCell (would open ManageListModal).
//  • Sync orchestration (`doSyncContacts`, dismissed-cache, etc.).
//
// IMPORTANT: Sync (Google/Outlook/iPhone) continues to work on the
// ORIGINAL app at port 8000 — none of that code has been moved or
// touched. This page is a new view; it does NOT remove or replace
// any of the sync surface elsewhere.

import { useState, useMemo, useEffect, useLayoutEffect, useRef, Fragment } from 'react';
import { useRouter } from "next/navigation";
import { useUrlState } from '@/lib/crm/useUrlState';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ic, ActIc } from '@/components/crm/Ic';
import Tip from '@/components/crm/Tip';
import AV from '@/components/crm/AV';
import SDot from '@/components/crm/SDot';
import PhI from '@/components/crm/PhI';
import Toast from '@/components/crm/Toast';
import QuickActions from '@/components/crm/QuickActions';
import ProviderGlyph, { providerName } from '@/components/crm/ProviderGlyph';
import { recordLocalTrash, recordLocalTrashPerson, getLocalTrash, removeLocalTrash } from '@/lib/crm/localTrash';
import TagIconBtn from '@/components/crm/TagIconBtn';
import ClientBoard from '@/components/crm/ClientBoard';
import GridView from '@/components/crm/GridView';
import SortMenu from '@/components/crm/SortMenu';
import { StatusCell, MultiCell, SourceCell } from '@/components/crm/cells';
import { StatusFilter, MultiFilter, SearchBox, type SbContact, type SearchResult } from '@/components/crm/filters';
import ActivityModal from '@/components/crm/modals/ActivityModal';
import ContactForm, { type ContactFormResult } from '@/components/crm/modals/ContactForm';
import EmailComposer from '@/components/crm/modals/EmailComposer';
import SyncBoard, { SYNC_MODES, type SyncContact } from '@/components/crm/SyncBoard';
import DeleteContactModal, { type DeleteResult, type DcContact } from '@/components/crm/modals/DeleteContactModal';
import ContactsBulkBar from '@/components/crm/ContactsBulkBar';
import ManageTypeSourceModals from '@/components/crm/modals/ManageTypeSourceModals';
import DuplicateCompare from '@/components/crm/DuplicateCompare';
import { findDuplicateGroups, normEmail, normPhone, normName, normCompany, type DuplicateGroup, type DedupContact, type MatchMode } from '@/lib/crm/dedup';
import { getDedupDismissed, addDedupDismissed, removeDedupDismissed } from '@/lib/crm/dedupDismissed';
import { TXT, TXTSUB, TXTNAME, STATUSES, ACTIVE_STATUSES, TYPES, COL_PAD, ACT_TYPE_TO_KEY } from '@/lib/crm/constants';
import { fmtD, daysSince, snapScore, sColor, fmtPhone } from '@/lib/crm/helpers';
import { useDrop } from '@/lib/crm/useDrop';
import { vApi, vDotnetApi } from '@/lib/crm/client';
import { pushActivityCreate, type CalActivityish } from '@/lib/crm/calendarSync';
import { runContactSync, getContactPushOptIn, CONTACT_SYNC_EVENT } from '@/lib/crm/contactSync';
import { useProvider, SPIN_MS } from '@/store/provider';
import type { ContactRow, ActivityMap, ActivityRow } from '@/components/crm/dashboard/ScheduleSection';

type ActionKey = 'call' | 'tour' | 'meeting' | 'sms' | 'task';

// Sub-person record inside a multi-person ("group") contact. Mirrors the
// shape the original at port 8000 walks when rendering the inline group popup.
type GroupPerson = { id: string; name?: string; company?: string; role?: string; phone1?: string; phone1Type?: string };

// ── Style tokens (list-view rhythm — looser than dashboard) ────────
const BC = '#d5d9e2';
const ROW_PAD = 14;
const COL_NAME = '18%';
const COL_REST = '13.67%';
// Type is widened (and the trailing actions column trimmed to compensate, so
// the table still sums to 100%) so two type selections show before "+N".
const COL_TYPE = '17.5%';
const COL_ACT = '9.84%';
const TH: React.CSSProperties = {
  textAlign: 'left', padding: `12px ${COL_PAD}px`,
  fontSize: 11, fontWeight: 600, color: TXTSUB,
  textTransform: 'uppercase', letterSpacing: .5,
  background: '#eef1f6', position: 'sticky', top: 0, zIndex: 10,
  boxShadow: `inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}`,
};
const TD: React.CSSProperties = {
  // Left padding 16 (not COL_PAD/12) so the plain columns line up with the
  // interactive Status/Type/Source cells, which sit at ~16 via .st-cell. Right stays COL_PAD.
  padding: `12.5px ${COL_PAD}px 12.5px 16px`,
  fontSize: 13, color: TXT,
  boxShadow: 'inset 0 -1px 0 #e5e7eb',
};

const PAGE_SIZE = 20;
const DUP_PAGE_SIZE = 12; // duplicate GROUPS per page (a group never splits across pages)
// Match-strictness presets for the Duplicates toolbar. Email + phone always match;
// each step widens what else counts (see findDuplicateGroups / MatchMode).
const DUP_MATCH_MODES: { key: MatchMode; label: string; fields: string[]; tip: string }[] = [
  { key: 'strict',   label: 'Strict',   fields: ['Email', 'Phone'],                   tip: 'Email or phone match only — highest confidence.' },
  { key: 'balanced', label: 'Balanced', fields: ['Email', 'Phone', 'Name & Company'], tip: 'Also matches contacts with the same name and company.' },
  { key: 'loose',    label: 'Broad',    fields: ['Email', 'Phone', 'Name'],           tip: 'Also matches on name alone — may group different people.' },
];
const TRASH_RETENTION_DAYS = 30; // Recycle Bin retention before auto-purge (see docs/RECYCLE_BIN.md)

// Helper: most-recent completed activity for a contact. Mirrors
// crm/js/data.js getLastAction. Returns null when empty.
function getLastAction(cid: string, activities: ActivityMap): ActivityRow | null {
  const ca = activities[cid]; if (!ca || !ca.length) return null;
  return [...ca]
    .filter((a) => a.status !== 'planned')
    .sort((a, b) => {
      const at = a.dt || a.d || '';
      const bt = b.dt || b.d || '';
      return bt.localeCompare(at);
    })[0] || null;
}

export function useContactsData() {
  return useQuery({
    queryKey: ['contacts', 'list'],
    queryFn: async (): Promise<{ contacts: ContactRow[]; activities: ActivityMap; source: 'api' | 'empty' | 'error' }> => {
      try {
        // Load the agent's FULL contact set so client-side sort / filter /
        // pagination operate on everything, not just the first page. The API
        // pages by ABSOLUTE offsets: getContacts({ from, to }) returns rows
        // [from, to), i.e. a page size of (to - from) — so each request must be
        // a 500-row window (from=offset, to=offset+500), NOT a fixed to=500.
        // Walk windows until we have them all (typical spheres of <500 take a
        // single request). MAX_PAGES is a safety ceiling (~20k); beyond that
        // we'd move to true server-side pagination — which also needs backend
        // Type/Tags/Source filter support (client-side today).
        const LIMIT = 500;
        const MAX_PAGES = 40;
        const [firstRes, activitiesRes] = await Promise.all([
          vApi.getContacts({ from: 0, to: LIMIT }),
          vApi.getActivities({ limit: 1000 }),
        ]);
        const total = (firstRes as unknown as { total?: number }).total ?? 0;
        const contacts = [...(((firstRes as unknown as { items?: ContactRow[] }).items) ?? [])];
        for (let offset = LIMIT, page = 1; contacts.length < total && page < MAX_PAGES; offset += LIMIT, page++) {
          const res = await vApi.getContacts({ from: offset, to: offset + LIMIT });
          const items = ((res as unknown as { items?: ContactRow[] }).items) ?? [];
          if (!items.length) break;
          contacts.push(...items);
        }
        const flat = (activitiesRes as { data?: Array<Record<string, unknown>> }).data ?? [];
        const activities: ActivityMap = {};
        for (const raw of flat) {
          const a = raw as { cid?: string; contactId?: string } & Record<string, unknown>;
          const cid = (a.cid || a.contactId) as string | undefined;
          if (!cid) continue;
          (activities[cid] ||= []).push(a as never);
        }
        // Real backend only — NO seed fallback (dev standard: staging always
        // connects to the real API; never show fake contacts). Empty = genuine
        // empty state; the catch surfaces an error + retry (banners below).
        if (contacts.length === 0) return { contacts: [], activities: {}, source: 'empty' };
        return { contacts, activities, source: 'api' };
      } catch {
        // API unreachable (tunnel down / error). Show an error + retry, not data.
        return { contacts: [], activities: {}, source: 'error' };
      }
    },
  });
}

type SortKey = 'name' | 'phone' | 'status' | 'type' | 'source' | 'lastContact';

// TEMP visual test (remove after Contact Groups review): three demo duplicate
// groups, one per scenario, each carrying a __demoNote shown above the group so
// the three cases can be compared live. Records are richly populated so the merge
// modal shows the full field set (incl. split address). Flagged SHOW_DUP_DEMO.
const SHOW_DUP_DEMO = false; // demo dups disabled for prod; real test data via docs/features/dedup-test-seed.md
const DUP_DEMO_CONTACTS: ContactRow[] = [
  // ── Scenario 1 — Individual ↔ Contact Group (merge the standalone into the group) ──
  // The group is a 2-person contact named after its PRIMARY (Robert Hayes); Linda is
  // an additional person. A separate standalone "Linda Hayes" duplicates that member.
  {
    id: 'c_demo_grp1', name: 'Robert Hayes', displayAs: 'individual',
    __demoNote: 'Scenario 1 · Individual ↔ Contact Group — standalone "Linda Hayes" matches Linda, the ADDITIONAL person inside the "Robert Hayes" contact (Robert = primary). Merge folds the standalone in; the group is kept.',
    status: 'Warm', source: 'Referral', types: ['Past Client'], tags: ['VIP', 'Investor'],
    phone1: '(512) 555-0101', phone1Type: 'mobile', email: 'robert@hayes.com',
    address: '88 Maple Dr', city: 'Austin', state: 'TX', zip: '78702',
    people: [
      { id: 'p_robert', name: 'Robert Hayes', role: 'Primary', email: 'robert@hayes.com', phone1: '(512) 555-0101' },
      { id: 'p_linda_m', name: 'Linda Hayes', role: 'Spouse', email: 'linda@hayes.com', phone1: '(512) 555-0188', phone2: '(512) 555-0190', birthday: '1990-07-04', company: 'Hayes Interiors', title: 'Lead Designer', social: 'linkedin.com/in/lindahayes', address: '88 Maple Dr', city: 'Austin', state: 'TX', zip: '78702' },
      { id: 'p_mark', name: 'Mark Hayes', role: 'Child', email: 'mark@hayes.com', phone1: '(512) 555-0202' },
      { id: 'p_susan', name: 'Susan Hayes', role: 'Child', email: 'susan@hayes.com', phone1: '(512) 555-0203' },
      { id: 'p_tomv', name: 'Tom Vale', role: 'Family Member', email: 'tom.vale@example.com', phone1: '(512) 555-0204' },
      { id: 'p_priya', name: 'Priya Shah', role: 'Family Member', email: 'priya.shah@example.com', phone1: '(512) 555-0205' },
      { id: 'p_carl', name: 'Carl Hayes', role: 'Family Member', email: 'carl@hayes.com', phone1: '(512) 555-0206' },
    ],
  } as unknown as ContactRow,
  {
    id: 'c_demo_solo', name: 'Linda Hayes', displayAs: 'individual',
    birthday: '1990-07-04',
    status: 'New', source: 'Open House', types: ['Buyer'], tags: ['Buyer Lead', 'Newsletter'],
    company: 'Birch Lane Studio', title: 'Interior Designer', social: 'instagram.com/linda.hayes',
    phone1: '(512) 555-0188', phone1Type: 'mobile', phone2: '(512) 555-0191', email: 'linda@hayes.com',
    address: '12 Birch Ln', city: 'Austin', state: 'TX', zip: '78703',
  } as unknown as ContactRow,
  // ── Scenario 1 · 3rd record — Linda is ALSO the PRIMARY of her own group ──
  // Same person as the member Linda in Robert's group and the standalone, but here she
  // heads her OWN contact group (members: Jen, Beth). All three share linda@hayes.com, so
  // they form ONE dup group of three. Whichever you pick as primary heads the merged
  // result; the field grid reconciles Linda across all three columns. Picking THIS column
  // makes Linda the primary (a PRIMARY match) and folds Robert's group in under her.
  {
    id: 'c_demo_grp1c', name: 'Linda Hayes', displayAs: 'individual',
    status: 'Warm', source: 'Past Client', types: ['Seller'], tags: ['Sphere'],
    company: 'Hayes Interiors', title: 'Principal Designer', social: 'linkedin.com/in/lindahayes', birthday: '1990-07-04',
    phone1: '(512) 555-0188', phone1Type: 'mobile', phone2: '(512) 555-0193', email: 'linda@hayes.com',
    address: '88 Maple Dr', city: 'Austin', state: 'TX', zip: '78702',
    people: [
      { id: 'p_linda_p', name: 'Linda Hayes', role: 'Primary', email: 'linda@hayes.com', phone1: '(512) 555-0188' },
      { id: 'p_jen', name: 'Jen Park', role: 'Assistant', email: 'jen.park@example.com', phone1: '(512) 555-0210' },
      { id: 'p_beth', name: 'Beth Cole', role: 'Partner', email: 'beth.cole@example.com', phone1: '(512) 555-0211' },
    ],
  } as unknown as ContactRow,
  // 4th & 5th records (TEMP) — two more "Linda Hayes" duplicates so the first group has FIVE
  // contacts, to exercise the modal's horizontal scroll with many columns.
  {
    id: 'c_demo_grp1d', name: 'Linda Hayes', displayAs: 'individual',
    status: 'Hot', source: 'Zillow', types: ['Seller'], tags: ['Top Producer'],
    company: 'Maple Realty Group', title: 'Senior Agent', social: 'facebook.com/lindahayesrealty', birthday: '1990-07-04',
    phone1: '(512) 555-0188', phone1Type: 'office', phone2: '(512) 555-0194', email: 'linda@hayes.com',
    address: '410 Congress Ave', city: 'Austin', state: 'TX', zip: '78701',
  } as unknown as ContactRow,
  {
    id: 'c_demo_grp1e', name: 'Linda Hayes', displayAs: 'individual',
    status: 'Cold', source: 'Walk-in', types: ['Buyer'], tags: ['Newsletter', 'VIP'],
    company: 'Linda Hayes Design', title: 'Owner', social: 'lindahayesdesign.com', birthday: '1990-07-04',
    phone1: '(512) 555-0188', phone1Type: 'mobile', phone2: '(512) 555-0195', email: 'linda@hayes.com',
    address: '5 Lakeshore Blvd', city: 'Austin', state: 'TX', zip: '78746',
  } as unknown as ContactRow,
  // ── Scenario 2 — Contact Group ↔ Contact Group (flagged Review, no auto-merge) ──
  // Group A is a COMPANY contact (Display As = Company → shows the company name) with two
  // people; Group B is an individual-named group. They share Greg Pratt (additional in A,
  // primary in B) — two SEPARATE groups overlap on one person.
  {
    id: 'c_demo_grp2a', name: 'Dana Cole', displayAs: 'company', company: 'Summit Realty Partners',
    __demoNote: 'Scenario 2 · Contact Group ↔ Contact Group — Greg Pratt is an ADDITIONAL person in the company contact "Summit Realty Partners" (primary: Dana Cole) AND the PRIMARY of his own separate contact. Two separate groups share him → Review; combining groups is manual.',
    status: 'Hot', source: 'Website', types: ['Buyer'],
    phone1: '(512) 555-0301', phone1Type: 'office',
    address: '5 Sunset Blvd', city: 'Austin', state: 'TX', zip: '78705',
    people: [
      { id: 'p_dana', name: 'Dana Cole', role: 'Primary', email: 'dana@summitrealty.com', phone1: '(512) 555-0301' },
      { id: 'p_greg_a', name: 'Greg Pratt', role: 'Associate', email: 'greg@pratt.com', phone1: '(512) 555-0322' },
    ],
  } as unknown as ContactRow,
  {
    id: 'c_demo_grp2b', name: 'Greg Pratt', displayAs: 'individual',
    status: 'Warm', source: 'Referral', types: ['Seller'],
    phone1: '(512) 555-0322', phone1Type: 'mobile', email: 'greg@pratt.com',
    address: '9 River Rd', city: 'Austin', state: 'TX', zip: '78708',
    people: [
      { id: 'p_greg_b', name: 'Greg Pratt', role: 'Primary', email: 'greg@pratt.com', phone1: '(512) 555-0322' },
      { id: 'p_carmen', name: 'Carmen Diaz', role: 'Partner', email: 'carmen@diaz.com', phone1: '(512) 555-0345' },
    ],
  } as unknown as ContactRow,
];

export default function Contacts() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['contacts', 'list'] });
  const { data } = useContactsData();
  const { data: sourceDefs } = useQuery({
    queryKey: ['contacts', 'sources'],
    queryFn: () => vApi.getSources(),
    staleTime: 5 * 60 * 1000,
    // GET /api/contacts/lookup/sources is a .NET endpoint that isn't built
    // yet (see docs/api/BACKEND_BRIEF.md — marked ❌). Until it ships we
    // fall back to SOURCE_OPTIONS below; don't retry the 404 three times
    // and spam the console — one expected miss is enough.
    retry: false,
  });
  const sourceOptions = sourceDefs?.map(s => s.key) ?? SOURCE_OPTIONS;
  // Local overlay state — until vApi.updateContact / deleteContact ship.
  const [contactsOverlay, setContactsOverlay] = useState<Record<string, Partial<ContactRow>>>({});
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set());
  // Smooth row-removal animation (FLIP) — same 350ms translateY pattern as
  // InboxSection/ScheduleSection. `flipPendingRef` gates it so ONLY delete /
  // restore / purge animate (set in those handlers); sort/filter/page never do.
  const flipPrevRef = useRef<Record<string, number>>({});
  const flipPrevIdsRef = useRef<string[]>([]);
  const flipPendingRef = useRef(false);
  useLayoutEffect(() => {
    const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-row-id]'));
    const next: Record<string, number> = {};
    const ids: string[] = [];
    rows.forEach((el) => { const id = el.getAttribute('data-row-id'); if (id) { next[id] = el.offsetTop; ids.push(id); } });
    const idsChanged = ids.length !== flipPrevIdsRef.current.length || ids.some((id, i) => flipPrevIdsRef.current[i] !== id);
    if (flipPendingRef.current && idsChanged) {
      const prev = flipPrevRef.current;
      rows.forEach((el) => {
        const id = el.getAttribute('data-row-id'); if (!id) return;
        const oldTop = prev[id]; if (oldTop == null) return; // newly-present row — nothing to slide from
        const dy = oldTop - next[id];
        if (Math.abs(dy) < 2) return;
        el.style.transform = `translateY(${dy}px)`;
        el.style.transition = 'none';
        requestAnimationFrame(() => requestAnimationFrame(() => {
          el.style.transition = 'transform .35s cubic-bezier(.4,0,.2,1)';
          el.style.transform = '';
        }));
      });
      flipPendingRef.current = false;
    }
    flipPrevRef.current = next;
    flipPrevIdsRef.current = ids;
  });
  const [extraActivities, setExtraActivities] = useState<ActivityRow[]>([]);
  const [addedContacts, setAddedContacts] = useState<ContactRow[]>([]);
  const [extraTags, setExtraTags] = useState<string[]>([]);
  const dataSource = data?.source;
  const rawContacts = data?.contacts ?? [];
  const contacts = [
    ...(SHOW_DUP_DEMO ? DUP_DEMO_CONTACTS : []), // TEMP demo pair (remove after review)
    ...addedContacts,
    ...rawContacts
      .filter((c) => !deletedIds.has(c.id))
      .map((c) => (contactsOverlay[c.id] ? { ...c, ...contactsOverlay[c.id] } : c)),
  ];
  const activities: ActivityMap = { ...(data?.activities ?? {}) };
  for (const rec of extraActivities) {
    (activities[rec.cid] ||= []).unshift(rec);
  }

  // ── URL-backed list state (PROJECT STANDARD — see useUrlState /
  // docs/URL_STATE_CONVENTION.md). The URL is the source of truth for
  // view / search / filters / sort / page, so refresh, shareable links,
  // deep links, and back/forward all reflect the current view. Defaults are
  // omitted from the URL. Setters keep the old useState signatures so call
  // sites are unchanged; filter/search setters also reset page in the same
  // (single) write to avoid a second racy history entry.
  type ViewKey = 'list' | 'grid' | 'active-clients' | 'sync';
  const { sp, update } = useUrlState();
  const VIEW_KEYS: readonly ViewKey[] = ['list', 'grid', 'active-clients', 'sync'];
  const view: ViewKey = VIEW_KEYS.includes((sp.get('view') || '') as ViewKey) ? (sp.get('view') as ViewKey) : 'list';
  const setView = (v: ViewKey) => update({ view: v === 'list' ? null : v, bin: null, dup: null, sample: null });
  // Recycle Bin — soft-deleted contacts (own data source, inert). Full takeover
  // of the page body via an early return below; toggled by the toolbar bin button.
  const binMode = sp.get('bin') === '1';
  const enterBin = () => update({ bin: '1', removed: null, dup: null });
  const exitBin = () => update({ bin: null });
  // Duplicates — a LENS over this same list page (like the bin): finds duplicate
  // GROUPS in the active contacts and shows them grouped, with full inline edit.
  // The field-by-field merge opens <DuplicateCompare/> in a modal. Merge runs
  // once POST /contacts/:id/merge is live (MERGE_ENABLED below).
  const dupMode = sp.get('dup') === '1';
  const exitDup = () => update({ dup: null, page: null });
  const enterDup = () => update({ dup: '1', bin: null, page: null });
  // Recycle Bin DATA — soft-deleted contacts. The bin is a LENS over this same
  // list page (not a separate screen): in bin mode the table is fed from here
  // instead of the active contacts. Real source = GET /contacts/trash (enabled
  // only in bin mode); falls back to the local PREVIEW (lib/crm/localTrash) until
  // the backend ships it. See docs/RECYCLE_BIN.md.
  const trashQ = useQuery<{ items: ContactRow[]; total: number }>({
    queryKey: ['contacts', 'trash'],
    queryFn: () => vApi.getTrash() as unknown as Promise<{ items: ContactRow[]; total: number }>,
    retry: false,
    // Always enabled (not just in bin mode) so the toolbar bin-button badge shows
    // the REAL backend trash count app-wide — not just the local preview count.
    enabled: true,
    staleTime: 30_000,
  });
  const [previewTrash, setPreviewTrash] = useState<ContactRow[]>([]);
  useEffect(() => { if (binMode) setPreviewTrash(getLocalTrash() as unknown as ContactRow[]); }, [binMode]);
  const trashIsPreview = (trashQ.data?.items?.length ?? 0) === 0;
  const binRows: ContactRow[] = useMemo(() => {
    if (!binMode) return [];
    const backend = (trashQ.data?.items ?? []) as ContactRow[];
    return backend.length ? backend : previewTrash;
  }, [binMode, trashQ.data, previewTrash]);
  // Count for the toolbar bin button's state (disabled-when-empty vs amber). In
  // bin mode it's the live rows; otherwise the local PREVIEW count (the backend
  // trash count gets wired here once GET /contacts/trash exists). `bumpBinCount`
  // is called after delete/restore/purge so the button reflects changes live.
  const [previewBinCount, setPreviewBinCount] = useState(0);
  const bumpBinCount = () => setPreviewBinCount(getLocalTrash().length);
  useEffect(() => { setPreviewBinCount(getLocalTrash().length); }, [view, binMode]);
  const binCount = binMode ? binRows.length : ((trashQ.data?.total ?? trashQ.data?.items?.length) ?? previewBinCount);
  // Selections don't carry across the bin boundary — a results selection isn't
  // valid in the bin (and vice versa), so clear it on enter/leave to drop the
  // bulk toolbar.
  useEffect(() => { setSel(new Set()); }, [binMode]);
  // ── Duplicates lens ──────────────────────────────────────────────────
  const DUP_MERGE_ENABLED = true; // POST /api/contacts/:id/merge is live (.NET)
  const [dupDismissed, setDupDismissed] = useState<Set<string>>(new Set());
  const [compareGroup, setCompareGroup] = useState<DuplicateGroup | null>(null);
  const [dupBusy, setDupBusy] = useState<string | null>(null);
  const [dupNotice, setDupNotice] = useState('');
  const [dupUndo, setDupUndo] = useState<string | null>(null); // last "not a duplicate" prune → Undo toast
  // Match strictness — drives findDuplicateGroups. Default 'strict' (email/phone
  // only); the toolbar lets the user widen to name+company / name-alone.
  const [dupMatchMode, setDupMatchMode] = useState<MatchMode>('strict');
  const [mergeAllConfirm, setMergeAllConfirm] = useState(false); // bulk "Merge All exact" confirm modal
  const dupMatchRef = useRef<HTMLDivElement | null>(null);
  const [dupMatchOpen, setDupMatchOpen] = useDrop(dupMatchRef); // Match-strictness dropdown (filter-field styling)
  // Declared here (above dupGroups) because the dup-view search scopes that memo;
  // `update` is referenced lazily inside setSearch so its later declaration is fine.
  const search = sp.get('q') || '';
  const setSearch = (v: string) => update({ q: v || null, page: null });
  useEffect(() => { setDupDismissed(getDedupDismissed()); }, [dupMode]); // load on mount + on mode change (drives the toolbar badge too)
  useEffect(() => { setSel(new Set()); }, [dupMode]);
  // Computed in ALL views (not just dup mode) so the toolbar Duplicates button
  // can show a live count. Households included — matched on their members'
  // emails/phones too; minus "not duplicates" decisions.
  const dupGroups = useMemo(() => {
    const candidates = contacts as DedupContact[];
    // Search scopes the dup view only — the toolbar count (computed in every view)
    // must reflect ALL duplicates, so the query filter is gated on dupMode.
    const q = dupMode ? search.trim().toLowerCase() : '';
    const hit = (c: DedupContact) => {
      const name = String((c.displayAs === 'company' && c.company ? c.company : c.name) || '').toLowerCase();
      return name.includes(q)
        || String(c.company || '').toLowerCase().includes(q)
        || String(c.email || '').toLowerCase().includes(q)
        || String(c.phone1 || '').toLowerCase().includes(q);
    };
    return findDuplicateGroups(candidates, dupMatchMode)
      .filter((g) => !dupDismissed.has(g.key))                                   // whole-group dismiss (compare modal)
      .map((g) => {                                                             // per-record "not a duplicate" prune
        const kept = g.contacts.filter((c) => !dupDismissed.has(g.key + '::' + c.id));
        return kept.length === g.contacts.length ? g : { ...g, contacts: kept };
      })
      .filter((g) => g.contacts.length >= 2)                                    // group dissolves once < 2 remain
      .filter((g) => !q || g.contacts.some(hit))                                // dup-view search (any member matches)
      .sort((a, b) => Number(b.contacts.some((c) => (c as { __demoNote?: string }).__demoNote)) - Number(a.contacts.some((c) => (c as { __demoNote?: string }).__demoNote))); // TEMP: float demo scenarios to top (no-op without demo data)
  }, [contacts, dupDismissed, dupMatchMode, dupMode, search]);
  const dupCount = dupGroups.length;
  // Broadest detection (loose), independent of the in-view match mode + search, so the
  // toolbar button surfaces/enables whenever ANY duplicates exist. Without this, a Strict
  // default that finds 0 (e.g. only name-based dups remain) would grey out the button and
  // lock the user out of opening the view to widen the match.
  const dupAnyCount = useMemo(() => {
    return findDuplicateGroups(contacts as DedupContact[], 'loose')
      .filter((g) => !dupDismissed.has(g.key))
      .map((g) => { const kept = g.contacts.filter((c) => !dupDismissed.has(g.key + '::' + c.id)); return kept.length === g.contacts.length ? g : { ...g, contacts: kept }; })
      .filter((g) => g.contacts.length >= 2).length;
  }, [contacts, dupDismissed]);
  // Paginate by GROUPS (12/page) so a large duplicate set stays manageable and a
  // group never splits across a page boundary. Reuses the shared `page` URL param.
  const dupPageCount = Math.max(1, Math.ceil(dupGroups.length / DUP_PAGE_SIZE));
  const dupPage = Math.min(Math.max(1, parseInt(sp.get('page') || '1', 10) || 1), dupPageCount);
  // Flatten the page's groups into list rows (members adjacent), with per-row group
  // metadata so the list table can space groups + swap the right-side buttons.
  const dupRows = useMemo(() => {
    const meta = new Map<string, { gKey: string; first: boolean; last: boolean; g: DuplicateGroup }>();
    const order: ContactRow[] = [];
    if (!dupMode) return { meta, order };
    const pageGroups = dupGroups.slice((dupPage - 1) * DUP_PAGE_SIZE, dupPage * DUP_PAGE_SIZE);
    pageGroups.forEach((g) => g.contacts.forEach((dc, idx) => {
      const c = dc as unknown as ContactRow;
      meta.set(c.id, { gKey: g.key, first: idx === 0, last: idx === g.contacts.length - 1, g });
      order.push(c);
    }));
    return { meta, order };
  }, [dupMode, dupGroups, dupPage]);
  // Which row is the survivor (KEEP) per group — defaults to the most-complete
  // record (groups come sorted richest-first), turns that row blue.
  const [dupSurvivor, setDupSurvivor] = useState<Record<string, string>>({});
  // Default survivor = richest record (g.contacts[0]); a manual pick wins UNLESS it
  // was just deleted (no longer in the group) — then fall back so the keeper auto-promotes.
  const dupSurvivorOf = (g: DuplicateGroup) => {
    const sel = dupSurvivor[g.key];
    // Any record can be the survivor (the merge modal handles an individual primary, a
    // primary-match, or a member-match alike). Default to the most-complete record
    // (g.contacts[0] — richest after the dedup sort); honour an explicit pick.
    return (sel && g.contacts.some((c) => c.id === sel)) ? sel : g.contacts[0].id;
  };
  // Per-record prune: "not a duplicate" for ONE member — keep it as its own
  // contact, remove it from this group (remembered, keyed group::id). Goes through
  // dedupDismissed so swapping localStorage → backend later covers this case too.
  const dupDismissOne = (g: DuplicateGroup, id: string) => {
    const k = g.key + '::' + id;
    flipPendingRef.current = true;             // slide the row out (same FLIP as list/bin delete)
    addDedupDismissed(k);
    setDupDismissed((p) => new Set(p).add(k));
    setDupUndo(k);                             // surface the Undo toast
  };
  const dupUndoDismiss = (k: string) => {
    flipPendingRef.current = true;             // slide it back in
    removeDedupDismissed(k);
    setDupDismissed((p) => { const n = new Set(p); n.delete(k); return n; });
    setDupUndo(null);
  };
  // Drop a contact from the OPEN merge modal (the per-column "not a duplicate" / delete): remove
  // it from compareGroup, closing the modal if fewer than two remain (nothing left to merge).
  const removeFromCompareGroup = (id: string) => {
    setCompareGroup((g) => {
      if (!g) return g;
      const remaining = g.contacts.filter((c) => c.id !== id);
      return remaining.length >= 2 ? { ...g, contacts: remaining } : null;
    });
  };
  // Merge the rest of a group into the chosen survivor. `fields` carries the
  // per-field resolution from the compare modal; the quick (list) merge sends {}.
  const dupMerge = async (g: DuplicateGroup, survivorId: string, fields: Record<string, unknown> = {}) => {
    const mergeIds = g.contacts.map((c) => c.id).filter((id) => id !== survivorId);
    if (!mergeIds.length) return;
    if (!DUP_MERGE_ENABLED) {
      setDupNotice('Merge runs once the backend endpoint (POST /contacts/:id/merge) is live — detection and the field-level review are ready now.');
      setTimeout(() => setDupNotice(''), 4500);
      return;
    }
    setDupBusy(g.key);
    try {
      await vApi.mergeContacts(survivorId, mergeIds, fields);
      setDupDismissed((p) => new Set(p).add(g.key));
      setCompareGroup(null);
      refresh();
    } catch {
      // Fail loudly: keep the modal open and tell the agent it didn't merge (matches dupMergeAll).
      setDupNotice('Merge failed — check your connection and retry.');
      setTimeout(() => setDupNotice(''), 5000);
    } finally { setDupBusy(null); }
  };
  // Bulk merge — only HIGH-confidence (exact email/phone) groups, each into its
  // current survivor. Deliberately skips name-based (low-confidence) groups: a
  // blind bulk-merge of fuzzy matches is how you destroy data. Low-confidence
  // groups stay for manual one-by-one review. Continues past per-group failures
  // and reports the tally (no silent partial success).
  const dupMergeAll = async () => {
    const groups = dupGroups.filter((g) => g.confidence === 'high');
    setMergeAllConfirm(false);
    if (!groups.length) return;
    if (!DUP_MERGE_ENABLED) {
      setDupNotice('Merge runs once the backend endpoint (POST /contacts/:id/merge) is live — detection and the field-level review are ready now.');
      setTimeout(() => setDupNotice(''), 4500);
      return;
    }
    setDupBusy('__all__');
    let ok = 0, fail = 0;
    try {
      for (const g of groups) {
        const survivorId = dupSurvivorOf(g);
        const mergeIds = g.contacts.map((c) => c.id).filter((id) => id !== survivorId);
        if (!mergeIds.length) continue;
        // Union tags across the group so no categorization is lost on a bulk merge.
        // Types/other fields keep the survivor's — the modal is where you curate those.
        const tags = Array.from(new Set(g.contacts.flatMap((c) => ((c as { tags?: string[] }).tags) || []))).filter(Boolean);
        try {
          await vApi.mergeContacts(survivorId, mergeIds, tags.length ? { tags } : {});
          setDupDismissed((p) => new Set(p).add(g.key)); // hide immediately; refresh confirms
          ok++;
        } catch { fail++; }
      }
      refresh();
      if (fail) {
        setDupNotice(`Merged ${ok} group${ok !== 1 ? 's' : ''}; ${fail} failed — check the connection and retry.`);
        setTimeout(() => setDupNotice(''), 5000);
      }
    } finally { setDupBusy(null); }
  };
  // Persist the last-used BROWSE view so the top-nav "Contacts" item reopens it
  // (List / Grid / Active Clients). Sync Contacts is a separate function, so it's
  // excluded — clicking "Contacts" never lands in Sync; it returns to the most
  // recent of the other three. Inbox/Calendar are separate routes too.
  useEffect(() => { if (view === 'sync') return; try { localStorage.setItem('velocity:contactsLastView', view); } catch { /* ignore */ } }, [view]);
  const SORT_KEYS: readonly SortKey[] = ['name', 'phone', 'status', 'type', 'source', 'lastContact'];
  const sortKey: SortKey = SORT_KEYS.includes((sp.get('sort') || '') as SortKey) ? (sp.get('sort') as SortKey) : 'name';
  const sortDir: 'asc' | 'desc' = sp.get('dir') === 'desc' ? 'desc' : 'asc';
  const page = Math.max(1, parseInt(sp.get('page') || '1', 10) || 1);
  const setPage = (p: number) => update({ page: p <= 1 ? null : p });
  // Filter axes — Status / Type / Tags / Source. Multi-select; comma-joined in
  // the URL (?status=Hot,Warm). Empty = no filter. Memoized on the raw string
  // so the arrays keep a stable identity between renders (so `fl` doesn't
  // recompute every render). 'None' is a sentinel matching empty fields.
  const statusStr = sp.get('status') || ''; const typeStr = sp.get('type') || '';
  const tagsStr = sp.get('tags') || '';     const sourceStr = sp.get('source') || '';
  const statusFilter = useMemo(() => (statusStr ? statusStr.split(',').filter(Boolean) : []), [statusStr]);
  const typeFilter   = useMemo(() => (typeStr ? typeStr.split(',').filter(Boolean) : []), [typeStr]);
  const tagsFilter   = useMemo(() => (tagsStr ? tagsStr.split(',').filter(Boolean) : []), [tagsStr]);
  const sourceFilter = useMemo(() => (sourceStr ? sourceStr.split(',').filter(Boolean) : []), [sourceStr]);
  const setStatusFilter = (v: string[]) => update({ status: v, page: null });
  // Client Pipeline defaults to "Active Clients" (the 4 active stages) when no
  // status is set — shown selected in the field and as the 4 lanes — WITHOUT
  // writing it to the URL, so List/Grid keep showing all by default. Any
  // explicit change writes the real param and is then shared across views.
  const pipelineStatusSel = statusFilter.length ? statusFilter : [...ACTIVE_STATUSES];
  const setTypeFilter   = (v: string[]) => update({ type: v, page: null });
  const setTagsFilter   = (v: string[]) => update({ tags: v, page: null });
  const setSourceFilter = (v: string[]) => update({ source: v, page: null });
  const [sel, setSel] = useState<Set<string>>(new Set());
  // Modal state
  const [actModal, setActModal] = useState<{ contact: ContactRow; action: ActionKey } | null>(null);
  const [delContact, setDelContact] = useState<ContactRow | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [formModal, setFormModal] = useState<{ mode: 'edit'; contact: ContactRow } | { mode: 'create' } | null>(null);
  const [emailModal, setEmailModal] = useState<{ contact: ContactRow } | null>(null);
  // Inline group popup state — PORTED from contacts-page.jsx. `peopleOpen`
  // holds {cid, mode, personId?}: 'click' mode (user clicked the group avatar)
  // shows all secondary people; 'search' mode (a search matched a secondary
  // person) shows only that one person, highlighted. `subNameW` is the measured
  // width of the sub-name column so the popup aligns under the row's phone cell.
  const [peopleOpen, setPeopleOpen] = useState<{ cid: string; mode: 'click' | 'search'; personId?: string } | null>(null);
  const [subNameW, setSubNameW] = useState(120);
  const peopleRef = useRef<HTMLDivElement | null>(null);

  // Close the inline group popup on any outside click — except when the click
  // landed on a `.grp-trig` toggle (that toggles its own popup). Adapted from
  // contacts-page.jsx line 390 (which keyed on `.grp-av`, the old avatar toggle).
  useEffect(() => {
    const h = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (peopleRef.current && !peopleRef.current.contains(t)) {
        const nav = t.closest && t.closest('.grp-trig, .grp-av-toggle');
        if (!nav) setPeopleOpen(null);
      }
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  // Measure the sub-name column width so the popup's name column lines up with
  // the row's Name→Phone span. Mirrors contacts-page.jsx line 391.
  // useLayoutEffect (not useEffect+rAF): measure synchronously before the
  // browser paints so the correct name-column width is applied on the same
  // frame the popup opens. With rAF the popup painted once at the stale width
  // and then visibly jumped a frame later. The measured row (.trow) is always
  // present, so the geometry is valid immediately on open.
  useLayoutEffect(() => {
    if (!peopleOpen) return;
    const row = document.querySelector('.trow');
    if (!row) return;
    const nameCell = row.querySelector('.name-cell');
    const phoneCell = row.querySelectorAll('td')[2];
    if (nameCell && phoneCell) {
      const phoneTxt = phoneCell.querySelector('span');
      if (phoneTxt) {
        const w = (phoneTxt as HTMLElement).getBoundingClientRect().left - (nameCell as HTMLElement).getBoundingClientRect().left - 48;
        if (w > 50) setSubNameW(Math.round(w));
      }
    }
  }, [peopleOpen]);

  // A search-suggest selection. Set the filter to the matched name; if the match
  // was a SECONDARY (sub-)person, open the inline group popup focused on that
  // person so it's immediately visible. Mirrors contacts-page.jsx line 392.
  const handleSearchSelect = (contact: SbContact, result: SearchResult) => {
    setSearch(result.matchedName); // setSearch also resets page (single URL write)
    const ppl = (contact.people || []);
    if (result && result.matchType === 'secondary' && result.person && ppl.length > 1) {
      setPeopleOpen({ cid: contact.id, mode: 'search', personId: result.person.id });
    }
  };

  // ── Outbound provider writes (Velocity → provider) ─────────────────────
  // Mirror CRM contact create/edit/delete out to the connected provider so the
  // two stay in sync. Best-effort + async — a provider failure never blocks the
  // CRM op. Gmail only today (the Outlook facade has no contact-write); a 403
  // means the OAuth app lacks the Contacts write scope.
  const pushNewContactToProvider = async (crmId: string, person: Record<string, unknown>) => {
    if (!emailUser || emailUser.provider !== 'gmail' || !crmId) return;
    // Creating a contact in the user's Google needs their consent. Until they
    // opt in we never push silently — prompt the first time (undecided), and
    // respect a prior "Not now". Once on, this pushes instantly as before.
    const optIn = getContactPushOptIn();
    if (optIn !== 'yes') {
      if (optIn === null) {
        const pending = (contacts as Array<{ resourceName?: string }>).filter((c) => !c.resourceName).length;
        promptContactSync(Math.max(1, pending));
      }
      return;
    }
    const ep = (window as unknown as { emailProvider?: { createContact?: (o: Record<string, unknown>) => Promise<{ resourceName?: string; id?: string }> } }).emailProvider;
    if (!ep?.createContact) return;
    try {
      const res = await ep.createContact({ ...person });
      if (res?.resourceName) { await vApi.updateContact(crmId, { resourceName: res.resourceName, syncId: res.id ?? null }); refresh(); }
    } catch (e) {
      const status = (e as { status?: number })?.status;
      if (status === 403) setToastMsg('Saved — Google sync needs Contacts write access');
      else console.error('[sync] provider create failed', e);
    }
  };
  const pushEditByResourceName = async (rn: string | undefined, person: Record<string, unknown>) => {
    if (!rn || !emailUser || emailUser.provider !== 'gmail') return;
    const ep = (window as unknown as { emailProvider?: { updateContact?: (rn: string, o: Record<string, unknown>) => Promise<unknown> } }).emailProvider;
    if (!ep?.updateContact) return;
    try { await ep.updateContact(rn, { ...person }); }
    catch (e) { const status = (e as { status?: number })?.status; if (status === 403) setToastMsg('Saved — Google sync needs Contacts write access'); else console.error('[sync] provider edit push failed', e); }
  };
  const pushContactEditToProvider = async (crmId: string, person: Record<string, unknown>) => {
    const linked = (contacts as Array<Record<string, unknown>>).find((c) => c.id === crmId);
    await pushEditByResourceName(linked?.resourceName as string | undefined, person);
  };
  const deleteFromProvider = (rn: string | undefined) => {
    if (!rn || !emailUser || emailUser.provider !== 'gmail') return;
    const ep = (window as unknown as { emailProvider?: { deleteContact?: (rn: string) => Promise<unknown> } }).emailProvider;
    ep?.deleteContact?.(rn).catch((e: unknown) => { console.error('[sync] delete from provider failed', e); setToastMsg('Delete from provider failed — it may reappear on next sync'); });
  };

  const handleFormSave = async (r: ContactFormResult) => {
    if (r.action === 'update') {
      setContactsOverlay((p) => ({
        ...p, [r.contactId]: { ...(p[r.contactId] || {}), ...r.person, status: r.status, types: r.types, source: r.source } as Partial<ContactRow>,
      }));
      setToastMsg('Contact saved');
      setFormModal(null);
      try {
        await vApi.updateContact(r.contactId, {
          ...r.person, status: r.status, types: r.types, source: r.source, displayAs: r.displayAs,
        });
        refresh();
        // Mirror the primary's field edits out to the linked provider record.
        pushContactEditToProvider(r.contactId, r.person as unknown as Record<string, unknown>);
        // Persist + push sub-person edits (peopleUpdates were previously dropped).
        if (r.peopleUpdates) {
          const parentPeople = ((((contacts as Array<Record<string, unknown>>).find((c) => c.id === r.contactId))?.people as Array<Record<string, unknown>>) || []);
          for (const u of r.peopleUpdates) {
            try {
              await vApi.updatePerson(u.personId, { ...u.p });
              const rn = parentPeople.find((pp) => pp.id === u.personId)?.resourceName as string | undefined;
              if (rn) await pushEditByResourceName(rn, u.p as unknown as Record<string, unknown>);
            } catch (e) { console.error('[sync] sub-person edit failed', e); }
          }
          refresh();
        }
      } catch (e) { setToastMsg('Save failed: ' + (e instanceof Error ? e.message : '')); }
    } else if (r.action === 'create') {
      const newId = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : ('c_' + Math.random().toString(36).slice(2));
      setAddedContacts((p) => [{
        id: newId, displayAs: r.displayAs, ...r.person,
        status: r.status, types: r.types, source: r.source,
        lastContact: new Date().toISOString().slice(0, 10),
      } as ContactRow, ...p]);
      setToastMsg('Contact created');
      setFormModal(null);
      try {
        const created = (await vApi.createContact({
          id: newId, ...r.person,
          status: r.status, types: r.types, source: r.source, displayAs: r.displayAs,
        })) as { id?: string } | null;
        setAddedContacts((p) => p.filter((x) => x.id !== newId));
        refresh();
        // Mirror the new contact out to the connected provider (best-effort).
        if (created?.id) pushNewContactToProvider(created.id, r.person as unknown as Record<string, unknown>);
        // Added FROM the Sync view → also surface it on the board (in its status
        // lane / Contacts) using the real server id, so a contact you add shows
        // up alongside the cards you're importing — not only in List/Grid. The
        // board reads `importedSync`; the row is already persisted above, so we
        // just push it for display (no extra create).
        if (view === 'sync' && created?.id) {
          const st = r.status || '';
          if (r.tags?.length) r.tags.forEach((t) => addTag(t));
          const boardContact = {
            id: created.id, ...r.person, status: st, types: r.types, source: r.source,
            displayAs: r.displayAs, score: snapScore(st || 'General', 0),
            // fromSync gates which contacts the board's status columns render
            // (SyncBoard filters `contacts.filter(c => c.fromSync)`); without it
            // the new contact is filtered out. lastContact drives the column sort.
            fromSync: true, lastContact: new Date().toISOString().slice(0, 10),
            ...(r.tags?.length ? { tags: r.tags } : {}),
          } as unknown as SyncContact;
          setImportedSync((p) => [...p, boardContact]);
        }
      } catch (e) { setToastMsg('Create failed: ' + (e instanceof Error ? e.message : '')); }
    }
  };

  const changeStatus = async (id: string, next: string) => {
    setContactsOverlay((p) => ({ ...p, [id]: { ...(p[id] || {}), status: next } as Partial<ContactRow> }));
    try { await vApi.updateContact(id, { status: next }); refresh(); } catch (e) { setToastMsg('Status save failed: ' + (e instanceof Error ? e.message : '')); }
  };
  const updateTypes = async (id: string, t: string[]) => {
    setContactsOverlay((p) => ({ ...p, [id]: { ...(p[id] || {}), types: t } as Partial<ContactRow> }));
    try { await vApi.updateContact(id, { types: t }); refresh(); } catch (e) { setToastMsg('Types save failed: ' + (e instanceof Error ? e.message : '')); }
  };
  const updateSource = async (id: string, src: string) => {
    setContactsOverlay((p) => ({ ...p, [id]: { ...(p[id] || {}), source: src } as Partial<ContactRow> }));
    try { await vApi.updateContact(id, { source: src }); refresh(); } catch (e) { setToastMsg('Source save failed: ' + (e instanceof Error ? e.message : '')); }
  };
  // ── Manage Types / Sources (list-level) ──────────────────────────────
  // Opened from the inline Type/Source dropdowns' "Manage" footer. Edits the
  // global option list AND cascades rename/delete across every contact (with
  // an optional reassign target on delete) — the full :8000 ManageListModal
  // reassign flow (crm/js/cells.jsx line 373). countAffected in the modal
  // counts against `contacts`; these handlers do the matching cascade.
  const [manageField, setManageField] = useState<'types' | 'sources' | null>(null);
  const [listTypes, setListTypes] = useState<string[]>([...TYPES]);
  const [listSources, setListSources] = useState<string[]>([]);
  useEffect(() => { setListSources((prev) => (prev.length ? prev : sourceOptions)); }, [sourceOptions]);
  // Option lists for the dropdowns + manage modal: the editable base list ∪
  // any value already present on a contact (so existing data stays selectable),
  // sorted alphabetically (case-insensitive).
  const alpha = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' });
  const typeItems = useMemo(() => Array.from(new Set([
    ...listTypes, ...contacts.flatMap((c) => ((c as { types?: string[] }).types) || []),
  ])).sort(alpha), [listTypes, contacts]);
  const sourceItems = useMemo(() => Array.from(new Set([
    ...listSources, ...contacts.map((c) => (c as { source?: string }).source || '').filter(Boolean),
  ])).sort(alpha), [listSources, contacts]);
  const addType = (v: string) => setListTypes((p) => (p.includes(v) ? p : [...p, v]));
  const renameType = (oldV: string, newV: string) => {
    setListTypes((p) => p.map((t) => (t === oldV ? newV : t)));
    contacts.forEach((c) => { const ts = ((c as { types?: string[] }).types) || []; if (ts.includes(oldV)) updateTypes(c.id, ts.map((t) => (t === oldV ? newV : t))); });
  };
  const deleteType = (v: string, reassignTo?: string) => {
    setListTypes((p) => p.filter((t) => t !== v));
    contacts.forEach((c) => { const ts = ((c as { types?: string[] }).types) || []; if (ts.includes(v)) { let next = ts.filter((t) => t !== v); if (reassignTo && !next.includes(reassignTo)) next = [...next, reassignTo]; updateTypes(c.id, next); } });
  };
  const addSource = (v: string) => setListSources((p) => (p.includes(v) ? p : [...p, v]));
  const renameSource = (oldV: string, newV: string) => {
    setListSources((p) => p.map((s) => (s === oldV ? newV : s)));
    contacts.forEach((c) => { if (((c as { source?: string }).source) === oldV) updateSource(c.id, newV); });
  };
  const deleteSource = (v: string, reassignTo?: string) => {
    setListSources((p) => p.filter((s) => s !== v));
    contacts.forEach((c) => { if (((c as { source?: string }).source) === v) updateSource(c.id, reassignTo || ''); });
  };

  const updateTagsForContact = async (id: string, tags: string[]) => {
    setContactsOverlay((p) => ({ ...p, [id]: { ...(p[id] || {}), tags } as Partial<ContactRow> }));
    try { await vApi.updateContact(id, { tags }); refresh(); } catch (e) { setToastMsg('Tags save failed: ' + (e instanceof Error ? e.message : '')); }
  };
  const addTag = (t: string) => { setExtraTags((p) => (p.includes(t) ? p : [...p, t])); };
  const allTags = Array.from(new Set([
    ...extraTags,
    ...contacts.flatMap((c) => ((c as { tags?: string[] }).tags) || []),
  ])).sort();

  // ── Bulk actions (selection toolbar) ────────────────────────────────
  // Fan the single-row handlers out across the selected set, persisting
  // each via vApi then refreshing once. Ported in spirit from
  // crm/js/contacts-page.jsx bulkSetStatus/Type/ApplyTags/ReplaceTags/Del
  // (lines 395-416) — adapted to the new app's overlay + vApi layer.
  const bulkSetStatus = async (s: string) => {
    const v = s === 'None' ? '' : s;
    const ids = [...sel];
    setContactsOverlay((p) => { const n = { ...p }; ids.forEach((id) => { n[id] = { ...(n[id] || {}), status: v } as Partial<ContactRow>; }); return n; });
    clearSel();
    try { await Promise.all(ids.map((id) => vApi.updateContact(id, { status: v }))); refresh(); }
    catch (e) { setToastMsg('Bulk status failed: ' + (e instanceof Error ? e.message : '')); }
  };
  // Type is multi-value: bulk Append (union) or Replace across the set.
  const bulkSetTypesList = async (ids: string[], compute: (cur: string[]) => string[]) => {
    const next: Record<string, string[]> = {};
    ids.forEach((id) => { const c = contacts.find((x) => x.id === id); const cur = ((c as { types?: string[] })?.types) || []; next[id] = compute(cur); });
    setContactsOverlay((p) => { const n = { ...p }; ids.forEach((id) => { n[id] = { ...(n[id] || {}), types: next[id] } as Partial<ContactRow>; }); return n; });
    clearSel();
    try { await Promise.all(ids.map((id) => vApi.updateContact(id, { types: next[id] }))); refresh(); }
    catch (e) { setToastMsg('Bulk types failed: ' + (e instanceof Error ? e.message : '')); }
  };
  const bulkApplyTypes = (ts: string[]) => bulkSetTypesList([...sel], (cur) => [...new Set([...cur, ...ts])]);
  const bulkReplaceTypes = (ts: string[]) => bulkSetTypesList([...sel], () => [...ts]);
  const bulkSetTagsList = async (ids: string[], compute: (cur: string[]) => string[]) => {
    const next: Record<string, string[]> = {};
    ids.forEach((id) => { const c = contacts.find((x) => x.id === id); const cur = ((c as { tags?: string[] })?.tags) || []; next[id] = compute(cur); });
    setContactsOverlay((p) => { const n = { ...p }; ids.forEach((id) => { n[id] = { ...(n[id] || {}), tags: next[id] } as Partial<ContactRow>; }); return n; });
    clearSel();
    try { await Promise.all(ids.map((id) => vApi.updateContact(id, { tags: next[id] }))); refresh(); }
    catch (e) { setToastMsg('Bulk tags failed: ' + (e instanceof Error ? e.message : '')); }
  };
  const bulkApplyTags = (ts: string[]) => bulkSetTagsList([...sel], (cur) => [...new Set([...cur, ...ts])]);
  const bulkReplaceTags = (ts: string[]) => bulkSetTagsList([...sel], () => [...ts]);
  // Bulk delete is split by category (plain contacts vs multi-person
  // groups) so each is a deliberate, separate confirmation — deleting a
  // group also removes its people. Each handler removes ONLY its ids from
  // the selection, so the delete modal re-renders to the remaining
  // category (or the bar unmounts when the selection empties).
  const isGroupRow = (c: ContactRow) => (((c as { people?: unknown[] }).people) || []).length > 1;
  const bulkDelIds = async (ids: string[], noun: string) => {
    if (!ids.length) return;
    flipPendingRef.current = true; // animate the rows sliding up as these leave
    // PREVIEW: record locally so the Recycle Bin can show them before the backend
    // /contacts/trash endpoint exists (see lib/crm/localTrash).
    { const now = new Date().toISOString(); ids.forEach((id) => { const c = contacts.find((x) => x.id === id) as { id: string; name?: string; email?: string; company?: string; displayAs?: string } | undefined; if (c) recordLocalTrash(c, now); }); bumpBinCount(); }
    setDeletedIds((p) => { const n = new Set(p); ids.forEach((id) => n.add(id)); return n; });
    setSel((p) => { const n = new Set(p); ids.forEach((id) => n.delete(id)); return n; });
    setToastMsg(ids.length + ' ' + noun + (ids.length !== 1 ? 's' : '') + ' Deleted');
    try { await Promise.all(ids.map((id) => vApi.deleteContact(id))); refresh(); queryClient.invalidateQueries({ queryKey: ['contacts', 'trash'] }); }
    catch (e) { setToastMsg('Bulk delete failed: ' + (e instanceof Error ? e.message : '')); }
  };
  const bulkDelContacts = () => bulkDelIds(contacts.filter((c) => sel.has(c.id) && !isGroupRow(c)).map((c) => c.id), 'Contact');
  const bulkDelGroups = () => bulkDelIds(contacts.filter((c) => sel.has(c.id) && isGroupRow(c)).map((c) => c.id), 'Contact Group');
  const delTag = async (t: string) => {
    setExtraTags((p) => p.filter((x) => x !== t));
    const affected = contacts.filter((c) => (((c as { tags?: string[] }).tags) || []).includes(t));
    if (!affected.length) return;
    setContactsOverlay((p) => { const n = { ...p }; affected.forEach((c) => { const cur = ((n[c.id]?.tags as string[] | undefined) ?? ((c as { tags?: string[] }).tags) ?? []); n[c.id] = { ...(n[c.id] || {}), tags: cur.filter((x) => x !== t) } as Partial<ContactRow>; }); return n; });
    try { await Promise.all(affected.map((c) => vApi.updateContact(c.id, { tags: (((c as { tags?: string[] }).tags) || []).filter((x) => x !== t) }))); refresh(); }
    catch (e) { setToastMsg('Delete tag failed: ' + (e instanceof Error ? e.message : '')); }
  };
  const onQuickAction = (c: ContactRow, action: 'email' | 'call' | 'tour' | 'meeting' | 'sms' | 'task') => {
    if (action === 'email') { setEmailModal({ contact: c }); return; }
    setActModal({ contact: c, action });
  };
  const handleActivitySaved = async (rec: ActivityRow & { cid: string }) => {
    setExtraActivities((p) => [rec, ...p]);
    setToastMsg(`${rec.t} ${(rec.sub || '').toLowerCase()} — logged`);
    try {
      const created = await vApi.createActivity(rec);
      setExtraActivities((p) => p.filter((a) => a.id !== rec.id));
      // Best-effort calendar push (planned Call/Tour/Meeting/Task).
      void pushActivityCreate(
        { ...rec, id: (created as { id?: string })?.id ?? rec.id } as CalActivityish,
        contacts.find((cc) => cc.id === rec.cid) ?? null,
      ).then((note) => { if (note) setToastMsg(note); });
      // When a Task activity is logged from the contacts page, also write it
      // to the .NET tasks table so it appears in the Tasks tab on contact detail.
      if (rec.t === 'Task' && rec.cid) {
        vDotnetApi.createTask({
          contactId: rec.cid,
          title: rec.subject || rec.m || 'Task',
          dueAt: rec.dt || (rec.d ? rec.d + 'T00:00:00Z' : null),
          completedAt: rec.sub === 'Completed' ? new Date().toISOString() : null,
          message: rec.m || null,
        }).then(() => queryClient.invalidateQueries({ queryKey: ['tasks', rec.cid] })).catch(() => {});
      }
      refresh();
    } catch (e) { setToastMsg('Save failed: ' + (e instanceof Error ? e.message : '')); }
  };
  // Dispatch the verbatim DeleteContactModal's result (matches the old
  // cells.jsx delete modal): whole-contact delete, sub-person removal, or
  // promote-new-primary-then-delete-old.
  const handleDeleteResult = async (r: DeleteResult) => {
    setDelContact(null);
    try {
      if (r.action === 'deleteContact') {
        flipPendingRef.current = true; // animate the rows sliding up as this leaves
        setDeletedIds((p) => new Set(p).add(r.contactId));
        setToastMsg('Contact Deleted');
        // If the delete was triggered from the open merge modal, slide that column out of it too.
        if (compareGroup && compareGroup.contacts.some((cc) => cc.id === r.contactId)) removeFromCompareGroup(r.contactId);
        const dc = (contacts as Array<Record<string, unknown>>).find((c) => c.id === r.contactId);
        // PREVIEW: record locally (full row) so it shows in the Recycle Bin pre-backend.
        if (dc) { recordLocalTrash({ ...(dc as Record<string, unknown>), id: r.contactId } as { id: string } & Record<string, unknown>, new Date().toISOString()); bumpBinCount(); }
        const rn = dc?.resourceName as string | undefined;
        if (r.alsoDeleteRemote) {
          // "Also delete from Google" → remove it at the provider too; gone in
          // both places, not recoverable.
          deleteFromProvider(rn);
        } else if (rn && emailUser) {
          // CRM-only delete of a synced contact → blocklist it so it stays out
          // of the Synced column and is recoverable from the Dismissed view
          // (Model B). It still lives at the provider; Restore re-pulls it by
          // resourceName.
          const providerKey = emailUser.provider === 'microsoft365' ? 'microsoft365' : 'gmail';
          vApi.addDismissed(providerKey, rn).catch(() => {});
        }
        await vApi.deleteContact(r.contactId);
        refresh(); queryClient.invalidateQueries({ queryKey: ['contacts', 'trash'] });
      } else if (r.action === 'deletePerson') {
        setToastMsg('Contact Removed');
        // PREVIEW: record the deleted sub-person (with its parent group) so it
        // shows in the bin and Restore can re-attach it.
        const parent = (contacts as Array<Record<string, unknown>>).find((c) => c.id === r.contactId);
        const person = (((parent?.people as Array<Record<string, unknown>>) || []).find((p) => p.id === r.personId));
        if (person) { recordLocalTrashPerson(person as { id: string; name?: string; email?: string; phone1?: string }, { id: r.contactId, name: parent?.name as string }, new Date().toISOString()); bumpBinCount(); }
        if (r.alsoDeleteRemote && r.resourceName) deleteFromProvider(r.resourceName);
        await vApi.deletePerson(r.personId);
        refresh(); queryClient.invalidateQueries({ queryKey: ['contacts', 'trash'] });
      } else if (r.action === 'transferPrimary') {
        setToastMsg('Primary Deleted');
        await vApi.updatePerson(r.newPrimaryId, { role: 'Primary', sortOrder: 0 });
        if (r.oldPrimaryId) await vApi.deletePerson(r.oldPrimaryId);
        refresh(); queryClient.invalidateQueries({ queryKey: ['contacts', 'trash'] });
      }
    } catch (e) { setToastMsg('Delete failed: ' + (e instanceof Error ? e.message : '')); }
  };

  const togSort = (k: SortKey) => {
    // Same column toggles asc<->desc; a new column starts asc. One URL write;
    // defaults (name / asc) are dropped from the URL.
    const dir = sortKey === k && sortDir === 'asc' ? 'desc' : 'asc';
    update({ sort: k === 'name' ? null : k, dir: dir === 'asc' ? null : 'desc' });
  };

  // Source options for the Source filter — derived from the union of
  // every contact's source string. Same approach the original takes
  // (the sources list grows dynamically as new contacts get unique
  // source values).
  const allSources = useMemo(() => Array.from(new Set(
    contacts.map((c) => (c as { source?: string }).source).filter((s): s is string => !!s)
  )).sort(), [contacts]);

  // ── Sync view orchestration ────────────────────────────────
  // Provider state from the shared ProviderProvider context (same instance as
  // TopNav). This is the single source of truth for connection status.
  const { emailUser, restoreSettled, disconnect, openConnect, connect, promptContactSync, contactSyncOn, setContactSyncOn, justConnected } = useProvider();
  const providerLabel = emailUser?.provider === 'microsoft365' ? 'Microsoft 365' : 'Google';
  // Open the Connect modal when arriving at the Sync view while disconnected —
  // but ONLY once the async provider-restore has SETTLED (restoreSettled) and
  // we're not mid-connect (justConnected spin). On refresh a valid server
  // session reconnects silently a beat after mount; gating on `ready` alone
  // popped the modal at mount with the spin + sync running behind it. Now: if
  // auto-connect succeeds the modal never shows; if it genuinely fails, the
  // modal opens once the attempt is over.
  useEffect(() => { if (view === 'sync' && restoreSettled && !emailUser && !justConnected) openConnect(); }, [view, restoreSettled, emailUser, justConnected]); // eslint-disable-line react-hooks/exhaustive-deps
  // SSR-safe default; the persisted mode is read AFTER mount (below), not in
  // the initializer. Reading localStorage during render makes the server output
  // ('quick') differ from the client (the stored mode), which hydration-
  // mismatches the "Instant" control's icon and forces a full client re-render.
  const [syncMode, setSyncMode] = useState<string>('quick');
  const syncModeHydrated = useRef(false);
  useEffect(() => {
    try {
      const v = localStorage.getItem('syncMode');
      if (v && v !== 'bulk' && ['quick', 'fast', 'detailed'].includes(v)) setSyncMode(v);
    } catch { /* ignore */ }
    syncModeHydrated.current = true;
  }, []);
  // Persist — but skip the first run so we don't overwrite the stored value with
  // the default before the read-effect above has applied it.
  useEffect(() => { if (!syncModeHydrated.current) return; try { if (syncMode !== 'bulk') localStorage.setItem('syncMode', syncMode); } catch { /* ignore */ } }, [syncMode]);
  const syncModeRef = useRef<HTMLDivElement | null>(null);
  const [syncModeOpen, setSyncModeOpen] = useDrop(syncModeRef);
  const provRef = useRef<HTMLDivElement | null>(null);
  const [provOpen, setProvOpen] = useDrop(provRef);
  const [syncSearch, setSyncSearch] = useState('');
  const [showDismissed, setShowDismissed] = useState(false);
  const toggleDismissed = () => setShowDismissed((v) => !v);
  // SSR-safe: start empty (reading isDemoMode()/window in a useState initializer
  // would hydration-mismatch). When connected, the live full pull fills the rail.
  // Demo placeholder contacts are applied post-mount below and ONLY in demo mode
  // (?demo=1) — so a real disconnected user sees an empty board + the Connect
  // prompt, not fake cards that vanish on connect.
  const [syncSeed, setSyncSeed] = useState<SyncContact[]>([]);
  const [dismissedSeed, setDismissedSeed] = useState<SyncContact[]>([]);
  // React to connect/disconnect (and run once post-mount, SSR-safe):
  //  • connected → leave the rail to the live full pull (doSyncContacts).
  //  • disconnected → CLEAR. No seed/placeholder cards — staging serves only
  //    real provider data (dev standard: never inject frontend seed data).
  useEffect(() => {
    if (emailUser) return;
    setSyncSeed([]);
    setDismissedSeed([]);
  }, [emailUser]);
  const [importedSync, setImportedSync] = useState<SyncContact[]>([]);
  const [draftImport, setDraftImport] = useState<SyncContact | null>(null);
  const draftImportRef = useRef<SyncContact | null>(null);
  const putDraft = (v: SyncContact | null) => { draftImportRef.current = v; setDraftImport(v); };
  const seenSyncIdsRef = useRef<Set<string>>(new Set());
  const seenDismissedIdsRef = useRef<Set<string>>(new Set());
  const pendingImportRef = useRef<string | null>(null);
  const [syncEditModal, setSyncEditModal] = useState<SyncContact | null>(null);
  const [syncEditAnchor, setSyncEditAnchor] = useState<number | null>(null);

  const genId = () => (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : ('c_' + Math.random().toString(36).slice(2));
  // buildSyncContact — mirror of contacts-page.jsx line 554. Builds a CRM
  // contact from a provider sync record, flagged fromSync + carrying syncId /
  // syncSource so a later CRM-only delete can re-add the card to the rail.
  const buildSyncContact = (sc: SyncContact, status: string, type: string, source: string, groups?: string[], tags?: string[]): SyncContact => {
    const st = status || '';
    const nc: SyncContact = {
      ...sc,
      id: genId(),
      name: sc.name,
      company: sc.company,
      phone1: sc.phone1 || sc.phone,
      status: st,
      types: type ? [type] : [],
      source: source || '',
      people: sc.people ? sc.people.map((p) => ({ ...p })) : undefined,
      fromSync: true,
      syncId: sc.id,
      syncSource: { ...sc },
      score: snapScore(st || 'General', (sc.score as number) || 0),
      lastContact: new Date().toISOString().slice(0, 10),
    };
    if (groups && groups.length) (nc as { groups?: string[] }).groups = groups;
    if (tags && tags.length) (nc as { tags?: string[] }).tags = tags;
    return nc;
  };
  // Persist a newly-imported sync contact to the backend. Best-effort + async —
  // never blocks the UI. Swaps the temp client-side UUID for the server-minted id
  // so subsequent edits/deletes hit the real row. Also persists sub-persons (group
  // household members) each with their provider resourceName link.
  const persistImportedContact = async (nc: SyncContact) => {
    const x = nc as Record<string, unknown>;
    try {
      const created = (await vApi.createContact({
        name: x.name as string, company: x.company as string, title: x.title as string,
        email: (x.email as string) ?? null, phone1: (x.phone1 as string) ?? null, phone1Type: x.phone1Type as string,
        phone2: (x.phone2 as string) ?? null, phone2Type: x.phone2Type as string,
        status: x.status as string, types: x.types as string[], source: (x.source as string) ?? null,
        displayAs: x.displayAs as string, tags: x.tags as string[], groups: x.groups as string[],
        syncId: (x.syncId as string) ?? null, resourceName: (x.resourceName as string) ?? null, syncSource: x.syncSource,
      })) as { id?: string } | null;
      const serverId = (created as { id?: string } | null)?.id;
      if (serverId) {
        setImportedSync((p) => p.map((c) => (c.id === nc.id ? { ...c, id: serverId } : c)));
        const subs = ((nc as { people?: Array<Record<string, unknown>> }).people || []).filter((p) => p.role !== 'Primary');
        for (const pp of subs) {
          try {
            await vApi.createPerson({
              contactId: serverId, name: (pp.name as string) ?? null, role: (pp.role as string) || 'Spouse',
              email: (pp.email as string) ?? null, phone1: (pp.phone1 as string) ?? null, phone1Type: pp.phone1Type,
              company: pp.company, title: pp.title, resourceName: (pp.resourceName as string) ?? null,
            });
          } catch (e) { console.error('[sync] persist sub-person failed', e); }
        }
      }
      refresh();
    } catch (e) { setToastMsg('Import save failed: ' + (e instanceof Error ? e.message : '')); }
  };
  // Direct import (fast / bulk modes) — build, push to kanban, drop from rail.
  const impSync = (id: string, status: string, type: string, source: string, groups?: string[], tags?: string[]): SyncContact | null => {
    const sc = syncSeed.find((s) => s.id === id);
    if (!sc) return null;
    const nc = buildSyncContact(sc, status, type, source, groups, tags);
    if (tags) tags.forEach((t) => addTag(t));
    setImportedSync((p) => [...p, nc]);
    setSyncSeed((p) => p.filter((s) => s.id !== id));
    seenSyncIdsRef.current.delete(id);
    persistImportedContact(nc);
    return nc;
  };
  // Draft import (detailed / quick modes) — lives in draftImport until committed.
  const createDraftImport = (id: string, status: string, type: string, source: string): SyncContact | null => {
    const sc = syncSeed.find((s) => s.id === id);
    if (!sc) return null;
    const nc = buildSyncContact(sc, status, type, source);
    nc._draft = true;
    putDraft(nc);
    return nc;
  };
  const commitDraftImport = (id: string) => {
    const prev = draftImportRef.current;
    if (!prev || prev.id !== id) return;
    const final: SyncContact = { ...prev };
    delete final._draft;
    setImportedSync((p) => [...p, final]);
    setSyncSeed((s) => s.filter((x) => x.id !== prev.syncId));
    seenSyncIdsRef.current.delete(prev.syncId as string);
    persistImportedContact(final);
    putDraft(null);
  };
  const markPendingImport = (id: string) => { pendingImportRef.current = id; };
  const cancelImport = (id?: string) => {
    if (draftImportRef.current && (!id || draftImportRef.current.id === id)) putDraft(null);
    pendingImportRef.current = null;
  };
  const updateImported = (id: string, type: string, source: string) => {
    if (draftImportRef.current && draftImportRef.current.id === id) {
      putDraft({ ...draftImportRef.current, types: type ? [type] : [], source });
      return;
    }
    setImportedSync((p) => p.map((c) => (c.id === id ? { ...c, types: type ? [type] : [], source } : c)));
    vApi.updateContact(id, { types: type ? [type] : [], source }).catch(() => {});
  };
  // Kanban drag between status columns.
  const chStSync = (id: string, status: string) => {
    setImportedSync((p) => p.map((c) => (c.id === id ? { ...c, status, score: snapScore(status || 'General', (c.score as number) || 0) } : c)));
    vApi.updateContact(id, { status }).catch(() => {});
  };
  // ── Live provider pull ──────────────────────────────────────────────────────
  // Pulls from window.emailProvider (Google People API via the OAuth scripts
  // loaded in layout.tsx). Mirrors the Vite app's doSyncContacts exactly.
  const syncPulledRef = useRef(false);
  useEffect(() => { syncPulledRef.current = false; }, [emailUser]);

  const doSyncContacts = async (manual = false) => {
    // Not connected: a manual click (the toolbar "Sync Now") should open the
    // Connect modal so the action has an obvious result; background/auto calls
    // just bail.
    if (!emailUser) { if (manual) openConnect(); return; }
    const providerKey = (emailUser.provider === 'microsoft365' ? 'microsoft365' : 'gmail') as string;
    // Background data sync (pull + edit-pull + CRM→provider reconcile) lives in
    // lib/crm/contactSync so the SAME path runs app-wide on connect (provider.tsx).
    // The lib self-fetches the REAL CRM set (never the seed fallback) and
    // coalesces concurrent runs, so the on-connect run and this one can't
    // double-create. We use the returned `pulled` for the review column below.
    let result;
    try {
      result = await runContactSync({ providerKey });
    } catch (e) {
      console.error('[sync] provider sync failed', e);
      if (manual) setToastMsg('Sync failed — try reconnecting your provider');
      return;
    }
    if (!result) { if (manual) openConnect(); return; }
    const { pulled, pulledEdits, linked, pushed, providerRemoved, providerRemovedCleared } = result;
    // Refresh the list on any write the sync made — incl. provider-delete moves to
    // the bin (providerRemoved) or flag retractions (providerRemovedCleared).
    // NOTE: the "deleted in provider → Recycle Bin" modal + bin refresh are NOT
    // handled here. They're driven by the CONTACT_SYNC_EVENT listener below so they
    // fire no matter which path detected the delete (this manual sync, the avatar
    // "Sync Now" via providerSync, or the background poll) — not only this handler.
    if (pulledEdits || linked || pushed || providerRemoved || providerRemovedCleared) refresh();

    // ── Review column (UI only): provider contacts not yet in the CRM. ──
    const emails = new Set<string>(); const phones = new Set<string>(); const rns = new Set<string>();
    const addPhone = (v: unknown) => { if (v) phones.add(String(v)); };
    (contacts as Array<Record<string, unknown>>).forEach((c) => {
      const em = c.email as string | undefined; if (em) emails.add(em.toLowerCase());
      addPhone(c.phone1); addPhone(c.phone2);
      const rn = c.resourceName as string | undefined; if (rn) rns.add(rn);
      ((c.people as Array<Record<string, unknown>> | undefined) || []).forEach((pp) => {
        const pe = pp.email as string | undefined; if (pe) emails.add(pe.toLowerCase());
        addPhone(pp.phone1); addPhone(pp.phone2);
        const pr = pp.resourceName as string | undefined; if (pr) rns.add(pr);
      });
    });
    const filtered = (pulled as unknown as SyncContact[]).filter((p) => {
      if (p.resourceName && rns.has(p.resourceName)) return false;
      if (p.email && emails.has(String(p.email).toLowerCase())) return false;
      if (p.phone1 && phones.has(p.phone1)) return false;
      const p2 = (p as { phone2?: string }).phone2;
      if (p2 && phones.has(p2)) return false;
      return true;
    });
    // Scalable dismissed split — bounded index-backed ANY() lookup on this page's IDs.
    let serverDismissedIds = new Set<string>();
    try {
      const pageIds = filtered.map((p) => p.resourceName || p.id);
      if (pageIds.length) {
        const checkRes = await vApi.checkDismissed(providerKey, pageIds);
        serverDismissedIds = new Set(checkRes?.dismissed || []);
      }
    } catch { /* best-effort */ }
    const notDismissed = filtered.filter((p) => !serverDismissedIds.has(p.resourceName || p.id));
    const serverDismissed = filtered.filter((p) => serverDismissedIds.has(p.resourceName || p.id));
    setSyncSeed(notDismissed);
    if (serverDismissed.length > 0) {
      setDismissedSeed(serverDismissed);
      serverDismissed.forEach((c) => seenDismissedIdsRef.current.add(c.id));
    }
    // Sync status (syncing / synced / error) is shown globally by
    // SyncStatusToast, driven by contactSync events — no page-local toast here.
  };

  // Auto-pull once when arriving at Sync view while connected. On a FRESH
  // connect (avatar still spinning) hold the pull until the spin finishes, so
  // its toast doesn't overlap the spin — and so it coalesces with the delayed
  // global on-connect sync. When merely navigating to the Sync view (already
  // connected, not spinning), pull immediately.
  useEffect(() => {
    if (view === 'sync' && emailUser && !syncPulledRef.current) {
      syncPulledRef.current = true;
      if (justConnected) { const t = setTimeout(() => doSyncContacts(), SPIN_MS); return () => clearTimeout(t); }
      doSyncContacts();
    }
  // justConnected intentionally NOT a dep — read once when the pull is armed
  // (on connect/arrival); adding it would let the spin-end re-run clear the
  // scheduled pull before it fires.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, emailUser]);

  // Auto-refresh every 10 min while the Sync view is open — matches the global
  // background contacts cadence (store/provider.tsx) and the documented "every
  // 10 minutes". This page-level tick additionally rebuilds the Sync view's
  // Review column (the global tick only syncs data), so it stays for that view.
  useEffect(() => {
    if (view !== 'sync' || !emailUser) return;
    const id = setInterval(() => doSyncContacts(), 10 * 60 * 1000);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, emailUser]);

  // Show Dismissed → load the agent's full blocklist and resolve each entry to
  // its provider contact by resourceName. The incremental sync pull won't
  // re-return these (no change at the provider), so without this a dismissed —
  // or CRM-deleted-but-still-at-provider (Model B) — contact would never appear
  // in the Dismissed view. Authoritative: replaces the seed with the fetched
  // set when opened. Gmail-only (batchGet); best-effort.
  useEffect(() => {
    if (view !== 'sync' || !showDismissed || !emailUser) return;
    let cancelled = false;
    (async () => {
      const providerKey = emailUser.provider === 'microsoft365' ? 'microsoft365' : 'gmail';
      try {
        const res = await vApi.getDismissed(providerKey);
        const ids = ((res?.data || []) as Array<{ providerId: string }>)
          .map((d) => d.providerId)
          .filter((x) => typeof x === 'string' && x.startsWith('people/'));
        if (!ids.length) { if (!cancelled) setDismissedSeed([]); return; }
        const ep = (window as unknown as { emailProvider?: { getContactsByResourceNames?: (rns: string[]) => Promise<{ contacts?: SyncContact[] }> } }).emailProvider;
        const out = await ep?.getContactsByResourceNames?.(ids);
        if (!cancelled && out?.contacts) setDismissedSeed(out.contacts as SyncContact[]);
      } catch { /* best-effort — keep whatever's shown */ }
    })();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, showDismissed, emailUser]);

  const disSync = (id: string) => {
    const card = syncSeed.find((s) => s.id === id);
    setSyncSeed((p) => p.filter((s) => s.id !== id));
    if (card) {
      setDismissedSeed((p) => (p.find((x) => x.id === id) ? p : [...p, card]));
      if (emailUser) {
        const providerKey = emailUser.provider === 'microsoft365' ? 'microsoft365' : 'gmail';
        vApi.addDismissed(providerKey, card.resourceName || card.id).catch(() => {});
      }
    }
    seenSyncIdsRef.current.delete(id);
  };
  const restoreSync = (id: string) => {
    const card = dismissedSeed.find((s) => s.id === id);
    setDismissedSeed((p) => p.filter((s) => s.id !== id));
    if (card) {
      setSyncSeed((p) => (p.find((x) => x.id === id) ? p : [...p, card]));
      if (emailUser) {
        const providerKey = emailUser.provider === 'microsoft365' ? 'microsoft365' : 'gmail';
        vApi.removeDismissed(providerKey, card.resourceName || card.id).catch(() => {});
      }
    }
    seenSyncIdsRef.current.delete(id);
    seenDismissedIdsRef.current.delete(id);
  };
  // Delete-from-provider (irreversible) — drop from rail + dismissed AND remove
  // the record from the provider (this is the action's whole point).
  const delSync = (id: string) => {
    const card = syncSeed.find((s) => s.id === id) || dismissedSeed.find((s) => s.id === id);
    setSyncSeed((p) => p.filter((s) => s.id !== id));
    setDismissedSeed((p) => p.filter((s) => s.id !== id));
    deleteFromProvider((card as { resourceName?: string } | undefined)?.resourceName);
  };
  const delSyncCrm = (id: string) => setImportedSync((p) => p.filter((c) => c.id !== id));
  // Kanban-card delete / transfer-primary (DeleteContactModal result). A
  // CRM-only delete of a synced contact re-adds its source card to the rail,
  // animated via the SyncBoard fly-back hook — mirrors contacts-page.jsx `del`.
  const onSyncContactAction = (r: DeleteResult) => {
    if (r.action === 'deleteContact') {
      const victim = importedSync.find((c) => c.id === r.contactId);
      if (r.alsoDeleteRemote) deleteFromProvider((victim as { resourceName?: string } | undefined)?.resourceName);
      const ss = victim && !r.alsoDeleteRemote ? (victim.syncSource as SyncContact | undefined) : undefined;
      const commit = () => {
        setImportedSync((p) => p.filter((c) => c.id !== r.contactId));
        if (ss) { setSyncSeed((p) => (p.find((x) => x.id === ss.id) ? p : [...p, ss])); seenSyncIdsRef.current.delete(ss.id); }
        vApi.deleteContact(r.contactId).catch(() => {});
      };
      const fb = (window as unknown as { __crmFlyBack?: (cid: string, opts?: { commit?: () => void; syncId?: string }) => void }).__crmFlyBack;
      if (ss && fb) fb(r.contactId, { commit, syncId: ss.id }); else commit();
    } else if (r.action === 'deletePerson') {
      if (r.alsoDeleteRemote && r.resourceName) deleteFromProvider(r.resourceName);
      setImportedSync((p) => p.map((c) => (c.id === r.contactId ? { ...c, people: (c.people || []).filter((x) => x.id !== r.personId) } : c)));
      if (r.personId) vApi.deletePerson(r.personId).catch(() => {});
    } else if (r.action === 'transferPrimary') {
      setImportedSync((p) => p.map((c) => {
        if (c.id !== r.contactId) return c;
        const people = (c.people || []).map((x) => ({ ...x, role: x.id === r.newPrimaryId ? 'Primary' : (x.role === 'Primary' ? 'Spouse' : x.role) }));
        const np = people.find((x) => x.id === r.newPrimaryId);
        return { ...c, people, name: np?.name || c.name };
      }));
      vApi.updatePerson(r.newPrimaryId, { role: 'Primary', sortOrder: 0 }).catch(() => {});
      if (r.oldPrimaryId) vApi.deletePerson(r.oldPrimaryId).catch(() => {});
    }
  };
  // Simplified local merge — append a dragged rail card onto an imported
  // contact as a secondary person (default role Spouse), drop it from the rail.
  // (The legacy app opened a full MergeModal; not ported to the new app yet.)
  const mergeSync = (syncId: string, crmId: string) => {
    const sc = syncSeed.find((s) => s.id === syncId);
    if (!sc) return;
    setImportedSync((p) => p.map((c) => {
      if (c.id !== crmId) return c;
      const existing = c.people && c.people.length ? c.people : [{ id: c.id + '_p0', name: c.name, role: 'Primary', company: c.company, phone1: c.phone1 }];
      const newPerson = { id: 'sp_' + sc.id, name: sc.name, role: 'Spouse', company: sc.company, phone1: sc.phone1 || sc.phone, syncId: sc.id, resourceName: (sc as { resourceName?: string }).resourceName, syncSource: { ...sc } };
      return { ...c, people: [...existing, newPerson] };
    }));
    setSyncSeed((p) => p.filter((s) => s.id !== syncId));
    seenSyncIdsRef.current.delete(syncId);
    const sx = sc as Record<string, unknown>;
    (async () => {
      try {
        await vApi.createPerson({
          contactId: crmId, name: (sx.name as string) ?? null, role: 'Spouse',
          phone1: ((sx.phone1 as string) || (sx.phone as string)) ?? null,
          company: sx.company, email: (sx.email as string) ?? null,
          resourceName: (sx.resourceName as string) ?? null,
        });
        refresh();
      } catch (e) { console.error('[sync] merge persist failed', e); }
    })();
  };
  // ContactForm onSave for the detailed-import edit modal. A draft commits into
  // the kanban (snapScore on status); an already-imported contact just updates.
  const syncSave = (r: ContactFormResult) => {
    if (r.action === 'update') {
      const base = draftImportRef.current && draftImportRef.current.id === r.contactId ? draftImportRef.current : null;
      if (base) {
        const st = r.status || base.status || '';
        const final: SyncContact = {
          ...base, ...r.person, status: st, types: r.types, source: r.source, displayAs: r.displayAs,
          score: snapScore(st || 'General', (base.score as number) || 0),
        };
        delete final._draft;
        r.tags.forEach((t) => addTag(t));
        if (r.tags.length) (final as { tags?: string[] }).tags = r.tags;
        setImportedSync((p) => [...p, final]);
        setSyncSeed((s) => s.filter((x) => x.id !== base.syncId));
        seenSyncIdsRef.current.delete(base.syncId as string);
        persistImportedContact(final);
        putDraft(null);
      } else {
        setImportedSync((p) => p.map((c) => (c.id === r.contactId ? { ...c, ...r.person, status: r.status, types: r.types, source: r.source, displayAs: r.displayAs } : c)));
      }
      setToastMsg('Contact imported');
    } else if (r.action === 'deleteContact' || r.action === 'deletePerson' || r.action === 'transferPrimary') {
      onSyncContactAction(r);
    }
    setSyncEditModal(null);
    setSyncEditAnchor(null);
  };
  // Cancel/close of the import edit modal. If the contact is still a draft,
  // trigger the SyncBoard fly-back (the new ContactForm doesn't call
  // window.__crmFlyBack on cancel the way the legacy contact-form.jsx did).
  const syncEditClose = () => {
    const c = syncEditModal;
    setSyncEditModal(null);
    setSyncEditAnchor(null);
    if (c && c._draft) {
      const fb = (window as unknown as { __crmFlyBack?: (cid: string, opts?: { commit?: () => void; syncId?: string }) => void }).__crmFlyBack;
      if (fb) fb(c.id, { commit: () => cancelImport(c.id) }); else cancelImport(c.id);
    }
  };
  // Rail (sorted by date last updated, desc) + dismissed (alpha) + the kanban
  // contacts (imported + the in-flight draft).
  const syncList = useMemo(() => [...syncSeed].sort((a, b) => {
    const da = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
    const db = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
    return db - da;
  }), [syncSeed]);
  const dismissedContacts = useMemo(() => [...dismissedSeed].sort((a, b) => (a.name || '').localeCompare(b.name || '')), [dismissedSeed]);
  const syncKanbanContacts = useMemo(() => (draftImport ? [...importedSync, draftImport] : importedSync), [importedSync, draftImport]);

  // Filter + sort. Search across name, email, phone1; plus four
  // multi-select axes (Status / Type / Tags / Source). 'None' is a
  // sentinel inside any axis that matches contacts with that field
  // empty — mirrors the original filter semantics at port 8000.
  const fl = useMemo(() => {
    const q = search.trim().toLowerCase();
    // Bin mode feeds the SAME list table from the trash set instead of active
    // contacts; the Status/Type/Source/search filters still apply on top.
    const out = (binMode ? binRows : contacts).filter((c) => {
      // Axis filters — Status / Type / Tags / Source. The 'None' option
      // matches contacts with no value on that axis.
      const status = (c as { status?: string }).status || '';
      const source = (c as { source?: string }).source || '';
      const types  = (c as { types?: string[] }).types  || [];
      const tags   = (c as { tags?:  string[] }).tags   || [];
      if (statusFilter.length && !statusFilter.some((s) => (s === 'None' ? !status : s === status))) return false;
      if (sourceFilter.length && !sourceFilter.some((s) => (s === 'None' ? !source : s === source))) return false;
      if (typeFilter.length   && !typeFilter.some((t)   => (t === 'None' ? types.length === 0 : types.includes(t)))) return false;
      if (tagsFilter.length   && !tagsFilter.some((t)   => (t === 'None' ? tags.length  === 0 : tags.includes(t))))  return false;
      // Search — name / company / email / phone1, plus any sub-person
      // (group member) name or company (mirrors contacts-page.jsx peopleMatch).
      if (!q) return true;
      const name = (c.displayAs === 'company' && c.company ? c.company : c.name) || '';
      const company = (c as { company?: string }).company || '';
      const email = (c as { email?: string }).email || '';
      const phone = (c as { phone1?: string }).phone1 || '';
      const peopleMatch = (((c as { people?: GroupPerson[] }).people) || []).some((p) =>
        (p.name || '').toLowerCase().includes(q) || (p.company || '').toLowerCase().includes(q));
      return name.toLowerCase().includes(q)
        || company.toLowerCase().includes(q)
        || email.toLowerCase().includes(q)
        || phone.toLowerCase().includes(q)
        || peopleMatch;
    });
    out.sort((a, b) => {
      const get = (c: ContactRow): string => {
        switch (sortKey) {
          case 'name': return (c.displayAs === 'company' && c.company ? c.company : c.name || '').toLowerCase();
          case 'phone': return ((c as { phone1?: string }).phone1 || '').toLowerCase();
          case 'status': return ((c as { status?: string }).status || '').toLowerCase();
          case 'type': return ((c as { types?: string[] }).types || []).join(',').toLowerCase();
          case 'source': return ((c as { source?: string }).source || '').toLowerCase();
          case 'lastContact': {
            const la = getLastAction(c.id, activities);
            return la ? (la.dt || la.d || '') : ((c as { lastContact?: string }).lastContact || '');
          }
        }
      };
      const cmp = get(a).localeCompare(get(b));
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return out;
  }, [contacts, activities, search, sortKey, sortDir, statusFilter, sourceFilter, typeFilter, tagsFilter, binMode, binRows]);

  // Pipeline base set — Type/Tags/Source filters apply, but NOT status (the
  // columns ARE statuses) and NOT search (search drives the pipeline's lens
  // column). The board needs every status so its lens can surface
  // Closed/Inactive/Unsorted contacts to pull back in.
  const pipelineBase = useMemo(() => contacts.filter((c) => {
    const source = (c as { source?: string }).source || '';
    const types  = (c as { types?: string[] }).types || [];
    const tags   = (c as { tags?: string[] }).tags || [];
    if (sourceFilter.length && !sourceFilter.some((s) => (s === 'None' ? !source : s === source))) return false;
    if (typeFilter.length   && !typeFilter.some((t)   => (t === 'None' ? types.length === 0 : types.includes(t)))) return false;
    if (tagsFilter.length   && !tagsFilter.some((t)   => (t === 'None' ? tags.length  === 0 : tags.includes(t))))  return false;
    return true;
  }), [contacts, sourceFilter, typeFilter, tagsFilter]);

  // ── "Deleted in provider" lens ────────────────────────────────────────────
  // Contacts deleted at the connected provider but kept in the CRM (flagged by
  // contactSync's §9 detection). Drives the amber toolbar button + focus mode.
  // Unified model: a contact deleted in the provider is moved to the Recycle Bin
  // (server-side soft-delete via the incremental delete delta); we just inform the
  // agent with a modal and point them to the bin. `googleDelCount` is set from a
  // sync's providerRemoved count — surfaced by the CONTACT_SYNC_EVENT listener
  // below so it fires for any sync trigger, not only the manual one.
  const [googleDelCount, setGoogleDelCount] = useState<number | null>(null);
  const [purgeConfirm, setPurgeConfirm] = useState<string[] | null>(null);
  const [restoreConfirm, setRestoreConfirm] = useState<string[] | null>(null);
  // Recycle Bin actions. In preview (no backend) they update the local list; with
  // the backend they hit restore / permanent-delete and re-join sync on restore.
  const restoreFromBin = (ids: string[]) => {
    if (!ids.length) return;
    flipPendingRef.current = true; // animate the bin rows sliding up as these leave
    if (trashIsPreview) { removeLocalTrash(ids); setPreviewTrash(getLocalTrash() as unknown as ContactRow[]); bumpBinCount(); setSel(new Set()); setToastMsg('Preview only — real Restore needs the backend (contact stays deleted)'); return; }
    // Route by kind: a sub-person re-attaches via restorePerson; a contact via restoreContact.
    const isPerson = (id: string) => (binRows.find((r) => r.id === id) as { kind?: string } | undefined)?.kind === 'person';
    // Contacts deleted IN the provider (deletedSource='provider') still carry their
    // old resourceName, but that Google/Outlook contact is GONE. Left as-is, the
    // sync treats them as "already linked" and never re-creates them (the create
    // path only acts on UNLINKED contacts; the edit path only on contacts present
    // in the pull — a provider-deleted contact is in neither). So on restore we
    // CLEAR the dead link, then kick a sync: the contact then looks brand-new,
    // finds no match (it's gone from the provider), and is re-created + re-linked —
    // a full round-trip undo of the provider-side delete.
    const relinkIds = ids.filter((id) => (binRows.find((r) => r.id === id) as { deletedSource?: string } | undefined)?.deletedSource === 'provider');
    Promise.allSettled(ids.map((id) => (isPerson(id) ? vApi.restorePerson(id) : vApi.restoreContact(id)))).then(async () => {
      // Clear the stale provider link on provider-deleted restores so the next
      // sync re-creates them in the provider instead of skipping them as linked.
      if (relinkIds.length) {
        await Promise.allSettled(relinkIds.map((id) => (isPerson(id)
          ? vApi.updatePerson(id, { resourceName: null, syncId: null })
          : vApi.updateContact(id, { resourceName: null, syncId: null }))));
      }
      // Un-hide the restored contacts in the list view: deleting added their ids
      // to the local deletedIds filter, so without this they'd stay hidden even
      // after the backend un-deletes them. Also drop them from the local preview.
      setDeletedIds((p) => { const n = new Set(p); ids.forEach((id) => n.delete(id)); return n; });
      removeLocalTrash(ids);
      setSel(new Set());
      queryClient.invalidateQueries({ queryKey: ['contacts', 'trash'] });
      refresh();
      bumpBinCount();
      setToastMsg(relinkIds.length ? `${ids.length} restored — re-creating in ${providerName(emailUser?.provider)}` : `${ids.length} restored`);
      // Re-create provider-deleted contacts back in the provider (full undo). Runs
      // after the link clear so the sync sees them as new and re-creates them.
      if (relinkIds.length) doSyncContacts();
      // Stay in the bin after restoring — the row slides out (FLIP) and the
      // user can keep restoring/managing. (Was exitBin() — too disruptive.)
    });
  };
  const purgeFromBin = (ids: string[]) => {
    if (!ids.length) return;
    flipPendingRef.current = true; // animate the bin rows sliding up as these leave
    if (trashIsPreview) { removeLocalTrash(ids); setPreviewTrash(getLocalTrash() as unknown as ContactRow[]); bumpBinCount(); setSel(new Set()); setPurgeConfirm(null); setToastMsg('Preview only — real Delete needs the backend'); return; }
    const isPerson = (id: string) => (binRows.find((r) => r.id === id) as { kind?: string } | undefined)?.kind === 'person';
    Promise.allSettled(ids.map((id) => (isPerson(id) ? vApi.permanentDeletePerson(id) : vApi.permanentDeleteContact(id)))).then(() => { setSel(new Set()); setPurgeConfirm(null); queryClient.invalidateQueries({ queryKey: ['contacts', 'trash'] }); setToastMsg(ids.length + ' deleted forever'); });
  };
  // Live refs so the console recovery hook below never closes over stale state.
  const liveContactsRef = useRef(contacts); liveContactsRef.current = contacts;
  const doSyncRef = useRef(doSyncContacts); doSyncRef.current = doSyncContacts;
  // Dev/preview hooks (real provider-delete detection is backend-gated). In the
  // browser console: __seedGoogleDeleted() adds Google-deleted contacts to the bin;
  // __showGoogleDelModal() shows the "N deleted in Google" modal. __repushByName(name)
  // clears a contact's stale provider link and re-syncs — the one-off recovery for a
  // contact orphaned by a provider-delete + restore that pre-dates the restore fix.
  // Lets us finalize both designs before the backend lands. Remove with the localTrash preview.
  useEffect(() => {
    const w = window as unknown as { __seedGoogleDeleted?: (n?: number) => string; __showGoogleDelModal?: (n?: number) => string; __repushByName?: (name: string) => string };
    w.__seedGoogleDeleted = (n = 1) => {
      const NAMES: [string, string][] = [['Jordan Maxwell', 'jordan.maxwell@gmail.com'], ['Priya Nair', 'priya.nair@gmail.com'], ['Marcus Lee', 'marcus.lee@gmail.com']];
      const k = 'velocity:trashPreview';
      let t: unknown[]; try { t = JSON.parse(localStorage.getItem(k) || '[]'); } catch { t = []; }
      for (let i = 0; i < n; i++) { const [name, email] = NAMES[i % NAMES.length]; t.unshift({ id: 'gdel_' + Date.now() + '_' + i, name, email, phone1: '(415) 555-0' + (100 + i), status: 'Warm', types: ['Buyer'], source: 'Google', deletedSource: 'provider', deletedAt: new Date().toISOString() }); }
      localStorage.setItem(k, JSON.stringify(t));
      bumpBinCount(); setPreviewTrash(getLocalTrash() as unknown as ContactRow[]); queryClient.invalidateQueries({ queryKey: ['contacts', 'trash'] });
      return `${n} Google-deleted preview contact(s) added — open the Recycle Bin`;
    };
    w.__showGoogleDelModal = (n = 3) => { setGoogleDelCount(n); return `Showing the "deleted in Google" modal for ${n}`; };
    w.__repushByName = (name = '') => {
      const q = String(name).trim().toLowerCase();
      const c = (liveContactsRef.current as Array<Record<string, unknown>>).find((x) => String(x.name || '').trim().toLowerCase() === q);
      if (!c) return `No active contact named "${name}".`;
      if (!c.resourceName) { doSyncRef.current(true); return `"${c.name}" has no provider link — running a sync to create it in your provider.`; }
      vApi.updateContact(c.id as string, { resourceName: null, syncId: null }).then(() => { refresh(); doSyncRef.current(true); }).catch((e) => console.error('[__repushByName] failed', e));
      return `Cleared the stale provider link on "${c.name}" — syncing now to re-create it in your provider.`;
    };
    return () => { delete w.__seedGoogleDeleted; delete w.__showGoogleDelModal; delete w.__repushByName; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Provider-delete surfacing — single source of truth. EVERY contact sync (this
  // page's manual run, the avatar "Sync Now" via providerSync, and the ~10-min
  // background poll) emits CONTACT_SYNC_EVENT on completion with a providerRemoved
  // count. Listening here (instead of only inside doSyncContacts) means the
  // "deleted in <provider> → Recycle Bin" modal fires and the bin/list refresh
  // live, no matter which path detected the delete. Invalidating the ['contacts']
  // prefix refetches BOTH the active list (the contact disappears) and the trash
  // query (it appears in the bin) — no manual reload needed.
  useEffect(() => {
    const onSync = (e: Event) => {
      const d = (e as CustomEvent).detail as { source?: string; phase?: string; providerRemoved?: number } | undefined;
      if (!d || d.source !== 'contacts' || d.phase !== 'done') return;
      const n = d.providerRemoved || 0;
      if (n > 0) { queryClient.invalidateQueries({ queryKey: ['contacts'] }); setGoogleDelCount(n); }
    };
    window.addEventListener(CONTACT_SYNC_EVENT, onSync);
    return () => window.removeEventListener(CONTACT_SYNC_EVENT, onSync);
  }, [queryClient]);

  // Reset page when filter/sort changes if the current page becomes empty.
  const pgs = Math.max(1, Math.ceil(fl.length / PAGE_SIZE));
  const safePage = Math.min(page, pgs);
  const pg = fl.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const allSel = pg.length > 0 && pg.every((c) => sel.has(c.id));
  const togSel = (id: string) => {
    setSel((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };
  const clearSel = () => setSel(new Set());

  // ── Sortable header cell ───────────────────────────────────
  const SH = ({ label, k, w, pl }: { label: string; k: SortKey; w?: string; pl?: number }) => {
    const a = sortKey === k;
    return (
      <th style={{
        ...TH, width: w || COL_REST, paddingLeft: pl !== undefined ? pl : 16,
        cursor: dupMode ? 'default' : 'pointer', userSelect: 'none',
      }} onClick={dupMode ? undefined : () => togSort(k)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {label}
          {/* No sorting in dup mode — rows are grouped by duplicate set, so a sort
              would break the grouping. Headers render as plain labels there. */}
          {!dupMode && (
            <span className="th-arrow" style={{
              display: 'inline-flex',
              color: a ? 'var(--primary)' : '#cbd5e1',
              transform: a && sortDir === 'desc' ? 'rotate(180deg)' : '',
              opacity: a ? 1 : 0,
            }}><Ic name="ChevronDown" size={11} /></span>
          )}
        </div>
      </th>
    );
  };

  // View-switcher pill row — only "list" works for now. Clicking other
  // views leaves the state but renders the same content with a notice.
  const viewSwitch = (
    <div style={{ display: 'flex', gap: 6, width: 130 }}>
      {(['list', 'grid', 'active-clients', 'sync'] as const).map((v) => (
        <Tip key={v} text={v === 'list' ? 'List View' : v === 'grid' ? 'Grid View' : v === 'active-clients' ? 'Active Clients' : 'Sync Contacts'} pos="top">
          <button className={'vbtn' + (view === v && !binMode && !dupMode ? ' on' : '')} onClick={() => setView(v)}>
            <Ic name={v === 'list' ? 'List' : v === 'grid' ? 'Grid' : v === 'active-clients' ? 'Signal' : 'Sync'} size={v === 'active-clients' ? 15 : 13} />
          </button>
        </Tip>
      ))}
    </div>
  );

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, paddingBottom: view !== 'sync' && sel.size > 0 ? 60 : 0 }}>
      {/* Dataset banner — tells you AT A GLANCE which data you're looking at.
          No seed/fake data — staging always uses the real backend. 'error' = API
          unreachable → loud red warning + Retry (table stays empty); 'empty' = API
          reachable but the account has no contacts → quiet note. */}
      {dataSource === 'error' && (
        <div style={{ background: '#fdecea', borderBottom: '1px solid #f5b9b2', color: '#9b2c1f', padding: '9px 24px', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 10, fontSize: 13, fontWeight: 600 }}>
          <span style={{ fontSize: 15 }}>⚠</span>
          <span style={{ flex: 1 }}>Can't reach the API — no contacts loaded. Check the SSH tunnel / VPN is up, then retry.</span>
          <button onClick={() => refresh()} style={{ border: '1px solid #d98a80', background: '#fff', color: '#9b2c1f', borderRadius: 6, padding: '4px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Retry</button>
        </div>
      )}
      {dataSource === 'empty' && (
        <div style={{ background: '#eef4fb', borderBottom: '1px solid #c9ddf2', color: '#2d5a87', padding: '8px 24px', flexShrink: 0, fontSize: 12.5, fontWeight: 500 }}>
          No contacts yet — add a contact or sync from Google to get started.
        </div>
      )}
      {view !== 'sync' && (<>
      {/* Filter bar. List/grid/pipeline get the contact axis filters; the dup view
          repurposes the slot for dedup controls (match strictness + scoped search),
          since Status/Type/Source are meaningless when reviewing duplicates. */}
      <div style={{ background: '#eef1f6', borderBottom: '1px solid #dde1e8', padding: '12px 24px 11px', flexShrink: 0 }}>
        {dupMode ? (
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {/* Scoped search — bound to the same `search` state; dupGroups filters by
                it (any member match) only in dup mode. Plain input (no navigate-away
                dropdown) since here search narrows the list, it doesn't jump to a record. */}
            <div className="sw" style={{ flex: 1, minWidth: 0 }}>
              <div className="sb">
                <Ic name="Search" size={16} style={{ color: 'var(--icon-indigo)' }} />
                <input placeholder="Name or Company" value={search} onChange={(e) => setSearch(e.target.value)} />
                {search && <span className="fclear" onClick={() => setSearch('')}><Ic name="X" size={14} /></span>}
              </div>
            </div>
            {/* Match strictness — filter-field dropdown, same .fdd/.ftrig/.fmenu shell
                as the Status/Type/Source fields on the browse views. */}
            <div className="fdd" ref={dupMatchRef} style={{ flex: 1 }}>
              <div className={'ftrig' + (dupMatchOpen ? ' open' : '')} onClick={() => setDupMatchOpen(!dupMatchOpen)}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
                  <Ic name="Copy" size={15} style={{ color: 'var(--icon-indigo)' }} />
                  {(() => {
                    const m = DUP_MATCH_MODES.find((x) => x.key === dupMatchMode) || DUP_MATCH_MODES[0];
                    return (
                      <span style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
                        <span style={{ color: TXT }}>{m.label} Match:</span>
                        <span style={{ color: '#b0b8c4' }}>&nbsp;&nbsp;{m.fields.join(' · ')}</span>
                      </span>
                    );
                  })()}
                </div>
                <span style={{ color: '#94a3b8', transition: 'transform .2s', transform: dupMatchOpen ? 'rotate(180deg)' : undefined, display: 'flex' }}>
                  <Ic name="ChevronDown" size={15} />
                </span>
              </div>
              {dupMatchOpen && (
                <div className="fmenu">
                  {DUP_MATCH_MODES.map((m) => {
                    const on = dupMatchMode === m.key;
                    return (
                      // Single-select → round check (radio-like); label + description per row.
                      <div key={m.key} className="fopt" onClick={() => { setDupMatchMode(m.key); setDupMatchOpen(false); }} style={{ height: 'auto', padding: '9px 12px', alignItems: 'flex-start' }}>
                        <div className={'fchk' + (on ? ' checked' : '')} style={{ borderRadius: '50%', marginTop: 1 }}>{on && <Ic name="Check" size={10} strokeWidth={3} style={{ color: '#fff' }} />}</div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ color: on ? TXTNAME : TXT, fontWeight: on ? 600 : 500, fontSize: 12 }}>{m.label}</div>
                          <div style={{ color: TXTSUB, fontSize: 10.5, marginTop: 2, lineHeight: 1.35, whiteSpace: 'normal' }}>{m.tip}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            {/* Merge All — primary action in the SAME field shell (36px height / 6px
                radius / 1px border as the fields); purple text at rest, fills purple
                on hover. Bulk-merges only the exact (email/phone) groups. */}
            {(() => {
              const exact = dupGroups.filter((g) => g.confidence === 'high');
              const exactContacts = exact.reduce((s, g) => s + g.contacts.length, 0);
              const busy = dupBusy === '__all__';
              const dis = exact.length === 0 || busy;
              return (
                <div style={{ flex: 1 }}>
                  {/* Neutral field-styled at rest (matches the other toolbar fields); on
                      hover only the text + icon turn purple. No tooltip — the confirm
                      modal carries the explanation. */}
                  <button disabled={dis} className="dup-mergeall" onClick={() => { if (!dis) setMergeAllConfirm(true); }}
                    style={{ display: 'flex', width: '100%', alignItems: 'center', justifyContent: 'flex-start', gap: 8, minHeight: 36, padding: '7px 12px', borderRadius: 6, border: '1px solid', fontSize: 13, fontFamily: "'Open Sans',sans-serif", background: '#fff', cursor: dis ? 'default' : 'pointer', borderColor: dis ? '#e3e7ee' : '#d4d4e8' }}>
                    <Ic name="Layers" size={15} style={{ color: dis ? '#c2c8d2' : 'var(--icon-indigo)' }} />
                    {busy ? (
                      <span className="mma" style={{ color: TXT }}>Merging…</span>
                    ) : exact.length ? (
                      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>
                        <span className="mma" style={{ color: TXT }}>Merge All:</span>
                        <span className="mma" style={{ color: '#b0b8c4' }}>&nbsp;&nbsp;{exact.length} Group{exact.length !== 1 ? 's' : ''} · {exactContacts} Contact{exactContacts !== 1 ? 's' : ''}</span>
                      </span>
                    ) : (
                      <span className="mma" style={{ color: '#c2c8d2' }}>Merge All</span>
                    )}
                  </button>
                </div>
              );
            })()}
          </div>
        ) : (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <SearchBox
            search={search}
            setSearch={setSearch}
            contacts={contacts as unknown as SbContact[]}
            onSelect={handleSearchSelect}
          />
          <StatusFilter selected={view === 'active-clients' ? pipelineStatusSel : statusFilter} onChange={setStatusFilter} />
          <MultiFilter label="Type"   icon="UserType" options={[...TYPES]}   selected={typeFilter}   onChange={setTypeFilter} />
          <MultiFilter label="Tags"   icon="Tag"      options={allTags}      selected={tagsFilter}   onChange={setTagsFilter} />
          <MultiFilter label="Source" icon="Globe"    options={allSources}   selected={sourceFilter} onChange={setSourceFilter} />
        </div>
        )}
      </div>

      {/* View-switcher row — view toggles left, count + Add right.
          Matches the original below-filter-bar toolbar. */}
      <div style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', flexShrink: 0 }}>
        {viewSwitch}
        <div style={{ flex: 1, textAlign: 'center' }}>
          {(() => {
            // Count title. The number reflects what each view actually shows:
            //  • List/Grid → fl (status/type/tags/source/search filtered).
            //  • Pipeline → contacts whose status lands in a visible lane
            //    (the pipeline defaults to the Active-Clients statuses even
            //    when no explicit filter is set, so fl's total would be wrong).
            // The noun reads "Active Clients" only when the effective status
            // selection IS exactly the Active Clients preset; otherwise
            // "Contacts". Same rule across all three views.
            const effSel = view === 'active-clients' ? pipelineStatusSel : statusFilter;
            const isActivePreset = effSel.length === ACTIVE_STATUSES.length && ACTIVE_STATUSES.every((s) => effSel.includes(s));
            let n: number;
            if (view === 'active-clients') {
              // Mirror ClientBoard exactly so the title equals the cards shown:
              // the board filters every lane by the search (matchQ) and only
              // renders lanes for the selected statuses (plus the None/Contacts
              // lane when None is selected or a search is active).
              const q = search.trim().toLowerCase();
              const matchesQ = (c: ContactRow): boolean => {
                if (!q) return true;
                const nm = (c.displayAs === 'company' && c.company ? c.company : c.name) || '';
                const company = (c as { company?: string }).company || '';
                const email = (c as { email?: string }).email || '';
                const phone = (c as { phone1?: string }).phone1 || '';
                const pm = (((c as { people?: GroupPerson[] }).people) || []).some((p) => (p.name || '').toLowerCase().includes(q) || (p.company || '').toLowerCase().includes(q));
                return nm.toLowerCase().includes(q) || company.toLowerCase().includes(q) || email.toLowerCase().includes(q) || phone.toLowerCase().includes(q) || pm;
              };
              n = pipelineBase.filter((c) => {
                if (!matchesQ(c)) return false;
                const st = (c as { status?: string }).status || '';
                if (!st) return pipelineStatusSel.includes('None') || !!q;
                return pipelineStatusSel.includes(st);
              }).length;
            } else {
              n = fl.length;
            }
            if (dupMode) { const dn = dupGroups.reduce((s, g) => s + g.contacts.length, 0); return <span style={{ fontSize: 13, fontWeight: 600, color: TXTSUB }}>{dupGroups.length} Duplicate Group{dupGroups.length !== 1 ? 's' : ''}{dn ? ` · ${dn} Contacts` : ''}</span>; }
            if (binMode) return <span style={{ fontSize: 13, fontWeight: 600, color: TXTSUB }}>{n} Deleted Contact{n !== 1 ? 's' : ''}</span>;
            const noun = isActivePreset ? 'Active Client' : 'Contact';
            return <span style={{ fontSize: 13, fontWeight: 600, color: TXTSUB }}>{n} {noun}{n !== 1 ? 's' : ''}</span>;
          })()}
        </div>
        <div style={{ minWidth: 130, display: 'flex', justifyContent: 'flex-end', gap: 8, alignItems: 'center' }}>
          {/* Grid + Pipeline have no column headers, so a single sort dropdown
              here drives the shared URL sort (List uses its headers; all three
              stay in sync). Just Name + Last Action — the two that matter for
              working an active board. */}
          {(view === 'grid' || view === 'active-clients') && (
            <SortMenu
              options={[{ key: 'name', label: 'Name' }, { key: 'lastContact', label: 'Last Action' }]}
              sortKey={sortKey}
              sortDir={sortDir}
              onChange={(k, dir) => update({ sort: k === 'name' ? null : k, dir: dir === 'asc' ? null : 'desc' })}
            />
          )}
          {(view === 'list' || binMode) && (() => {
            // Empty (no deletes) → disabled grey + "No Deleted Contacts". Has items
            // or open → amber (fills amber on hover/open), tip "N Deleted Contacts" /
            // "Close Recycle Bin". Amber distinguishes it from the purple Add button.
            const disabled = !binMode && binCount === 0;
            const tip = binMode ? 'Close Recycle Bin' : binCount > 0 ? `${binCount} Deleted Contact${binCount !== 1 ? 's' : ''}` : 'No Deleted Contacts';
            const amberFill = { background: 'var(--warning)', borderColor: 'var(--warning)', color: '#fff' };
            // Hover-when-filled stays the same standard amber (--warning) per the
            // single-amber rule; the rest→fill transition is the main hover cue.
            const amberFillHover = { background: 'var(--amber-400)', borderColor: 'var(--amber-400)', color: '#fff' };
            // Rest state: faded standard amber — light amber bg + a translucent
            // standard-amber border/text (keeps the reduced-opacity "not on hover"
            // look). Fills solid standard amber (+ white text) on hover/open.
            const amberRest = { background: 'var(--amber-50)', borderColor: 'rgba(var(--amber-500-rgb),.4)', color: 'var(--warning)' };
            const greyRest = { background: '#fff', borderColor: '#dde1e8', color: '#cbd5e1', cursor: 'default' };
            return (
              <Tip text={tip} pos="top">
                <button
                  className="vbtn"
                  disabled={disabled}
                  onClick={() => { if (disabled) return; if (binMode) exitBin(); else enterBin(); }}
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', ...(disabled ? greyRest : binMode ? amberFill : amberRest) }}
                  onMouseEnter={(e) => { if (!disabled) Object.assign(e.currentTarget.style, binMode ? amberFillHover : amberFill); }}
                  onMouseLeave={(e) => { if (!disabled) Object.assign(e.currentTarget.style, binMode ? amberFill : amberRest); }}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6M14 11v6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></svg>
                </button>
              </Tip>
            );
          })()}
          {(view === 'list' || binMode || dupMode) && (() => {
            // Duplicates button — mirrors the bin: grey/disabled when none found,
            // primary-tinted when groups exist (proactive surfacing), filled when open.
            const dupDisabled = !dupMode && dupAnyCount === 0; // only lock out when NO dups exist in any mode
            const dupTip = dupMode ? 'Close Duplicates' : dupCount > 0 ? `${dupCount} Duplicate Group${dupCount !== 1 ? 's' : ''}` : dupAnyCount > 0 ? 'Possible Duplicates' : 'No Duplicates';
            // Amber, matching the Recycle Bin button (both are "needs attention" review queues).
            const dupFill = { background: 'var(--warning)', borderColor: 'var(--warning)', color: '#fff' };
            const dupFillHover = { background: 'var(--amber-400)', borderColor: 'var(--amber-400)', color: '#fff' };
            const dupActive = { background: 'var(--amber-50)', borderColor: 'rgba(var(--amber-500-rgb),.4)', color: 'var(--warning)' };
            const dupGrey = { background: '#fff', borderColor: '#dde1e8', color: '#cbd5e1', cursor: 'default' };
            return (
              <Tip text={dupTip} pos="top">
                <button
                  className="vbtn"
                  disabled={dupDisabled}
                  onClick={() => { if (dupDisabled) return; if (dupMode) exitDup(); else enterDup(); }}
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', ...(dupDisabled ? dupGrey : dupMode ? dupFill : dupActive) }}
                  onMouseEnter={(e) => { if (!dupDisabled) Object.assign(e.currentTarget.style, dupMode ? dupFillHover : dupFill); }}
                  onMouseLeave={(e) => { if (!dupDisabled) Object.assign(e.currentTarget.style, dupMode ? dupFill : dupActive); }}
                >
                  <Ic name="Copy" size={13} />
                </button>
              </Tip>
            );
          })()}
          <Tip text="Add Contact" pos="top">
            <button className="vbtn on vbtn-add" onClick={() => setFormModal({ mode: 'create' })}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>
          </Tip>
        </div>
      </div>
      </>)}


      {view === 'sync' && (
      <div style={{ background: '#eef1f6', borderBottom: '1px solid #dde1e8', padding: '12px 24px 11px', flexShrink: 0 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <div className="sw" style={{ flex: 1, minWidth: 0 }}>
            <div className="sb">
              <Ic name="Search" size={16} style={{ color: 'var(--icon-indigo)' }} />
              <input placeholder="Name or Company" value={syncSearch} onChange={(e) => setSyncSearch(e.target.value)} />
              {syncSearch && <span className="fclear" onClick={() => setSyncSearch('')}><Ic name="X" size={14} /></span>}
            </div>
          </div>
          <div className="fdd" ref={syncModeRef}>
            <div className={'ftrig' + (syncModeOpen ? ' open' : '')} onClick={() => setSyncModeOpen(!syncModeOpen)}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
                <Ic name={(SYNC_MODES.find((m) => m.key === syncMode) || SYNC_MODES[1]).icon} size={(SYNC_MODES.find((m) => m.key === syncMode) || SYNC_MODES[1]).size || 15} style={{ color: 'var(--icon-indigo)' }} />
                <span style={{ fontSize: 12, color: TXT, whiteSpace: 'nowrap', fontWeight: 400, overflow: 'hidden', textOverflow: 'ellipsis' }}>{(() => { const m = SYNC_MODES.find((x) => x.key === syncMode) || SYNC_MODES[1]; return <>{m.label}{m.desc && <><span>:&nbsp;</span><span style={{ color: '#94a3b8' }}>{m.desc}</span></>}</>; })()}</span>
              </div>
              <Ic name="ChevronDown" size={13} style={{ color: '#94a3b8', flexShrink: 0 }} />
            </div>
            {syncModeOpen && <div className="fmenu" style={{ maxHeight: 'none' }}>{SYNC_MODES.filter((m) => m.key !== syncMode).map((m) => <div key={m.key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', cursor: 'pointer', fontSize: 12, borderBottom: '1px solid #e8eaef', transition: 'background .1s' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }} onClick={() => { setSyncMode(m.key); setSyncModeOpen(false); }}><Ic name={m.icon} size={m.size || 15} style={{ color: '#94a3b8' }} /><div style={{ flex: 1, fontSize: 12, color: TXT, fontWeight: 400, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.label}{m.desc && <><span>:&nbsp;</span><span style={{ color: '#94a3b8', fontWeight: 400 }}>{m.desc}</span></>}</div></div>)}</div>}
          </div>
          <div className="fdd">
            <div className="ftrig" onClick={toggleDismissed}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
                <Ic name="Ban" size={14} style={{ color: showDismissed ? 'var(--warning)' : 'var(--icon-indigo)' }} />
                <span style={{ fontSize: 12, color: showDismissed ? 'var(--warning)' : TXT, whiteSpace: 'nowrap', fontWeight: 400 }}>{showDismissed ? 'Hide Dismissed' : 'Show Dismissed'}</span>
              </div>
            </div>
          </div>
          {/* Auto Create New Contacts consent control — ALWAYS shown on the Sync
              view. Matches the "Show Dismissed" pattern: icon + ": Active /
              Inactive" state (no switch). Filled user + indigo when Active;
              outline user + amber when Inactive. Clicking toggles — turning ON
              opens the consent modal (only its Yes flips it on); OFF is direct.
              Sets the preference even when disconnected; applied on next connect. */}
          <div className="fdd">
            <Tip text={contactSyncOn ? `Deactivate Auto Creating New Contacts in ${providerLabel}` : `Activate Auto Creating New Contacts in ${providerLabel}`} pos="top" delay={350} persistent portal wrapStyle={{ display: 'block', width: '100%' }} tipStyle={{ maxWidth: 300 }}>
              <div className="ftrig" onClick={() => { if (contactSyncOn) { setContactSyncOn(false); } else { const pending = (contacts as Array<{ resourceName?: string }>).filter((c) => !c.resourceName).length; promptContactSync(pending); } }} style={{ cursor: 'pointer' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
                  <Ic name={contactSyncOn ? 'TabUser' : 'UserType'} size={15} style={{ color: contactSyncOn ? 'var(--primary)' : 'var(--warning)' }} />
                  <span style={{ fontSize: 12, color: TXT, whiteSpace: 'nowrap', fontWeight: 400 }}>Auto Create New Contacts: <span style={{ color: contactSyncOn ? 'var(--primary)' : 'var(--warning)', fontWeight: 600 }}>{contactSyncOn ? 'Active' : 'Inactive'}</span></span>
                </div>
              </div>
            </Tip>
          </div>
          <div className="fdd" ref={provRef}>
            <div className={'ftrig' + (provOpen ? ' open' : '')} onClick={() => setProvOpen(!provOpen)}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
                {emailUser ? (
                  <>
                    {emailUser.provider === 'microsoft365'
                      ? <svg width="15" height="15" viewBox="0 0 48 48" style={{ flexShrink: 0 }}><rect fill="#F25022" x="1" y="1" width="21" height="21" /><rect fill="#7FBA00" x="26" y="1" width="21" height="21" /><rect fill="#00A4EF" x="1" y="26" width="21" height="21" /><rect fill="#FFB900" x="26" y="26" width="21" height="21" /></svg>
                      : <svg width="15" height="15" viewBox="0 0 48 48" style={{ flexShrink: 0 }}><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" /><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>}
                    <span style={{ fontSize: 12, color: 'var(--success)', whiteSpace: 'nowrap', fontWeight: 400 }}>Connected</span>
                  </>
                ) : (
                  <span style={{ fontSize: 12, color: '#94a3b8', whiteSpace: 'nowrap', fontWeight: 400 }}>Not Connected</span>
                )}
              </div>
              <Ic name="ChevronDown" size={13} style={{ color: '#94a3b8', flexShrink: 0 }} />
            </div>
            {provOpen && (
              <div className="fmenu">
                {emailUser ? (
                  <>
                    <div className="fopt" style={{ color: TXT }} onClick={() => { disconnect(); connect('gmail'); }}>Switch to Google</div>
                    <div className="fopt" style={{ color: TXT }} onClick={() => { disconnect(); connect('microsoft365'); }}>Switch to Microsoft 365</div>
                    <div className="fopt" style={{ color: 'var(--danger)' }} onClick={() => { disconnect(); setProvOpen(false); }}>Disconnect</div>
                  </>
                ) : (
                  <>
                    <div className="fopt" style={{ color: TXT, display: 'flex', alignItems: 'center', gap: 8 }} onClick={() => { connect('gmail'); setProvOpen(false); }}>
                      <svg width="13" height="13" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
                      Connect Google
                    </div>
                    <div className="fopt" style={{ color: TXT, display: 'flex', alignItems: 'center', gap: 8 }} onClick={() => { connect('microsoft365'); setProvOpen(false); }}>
                      <svg width="13" height="13" viewBox="0 0 48 48"><rect fill="#F25022" x="1" y="1" width="21" height="21"/><rect fill="#7FBA00" x="26" y="1" width="21" height="21"/><rect fill="#00A4EF" x="1" y="26" width="21" height="21"/><rect fill="#FFB900" x="26" y="26" width="21" height="21"/></svg>
                      Connect Microsoft 365
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      )}
      {view === 'sync' && (
      <div style={{ padding: '20px 24px', display: 'flex', alignItems: 'center', flexShrink: 0 }}>
        {viewSwitch}
        <div style={{ flex: 1, textAlign: 'center' }}>{(() => {
          if (showDismissed) return <span style={{ fontSize: 13, fontWeight: 600, color: '#94a3b8' }}>{dismissedContacts.length} Dismissed Contact{dismissedContacts.length !== 1 ? 's' : ''}</span>;
          if (syncList.length === 0) return <span style={{ fontSize: 13, fontWeight: 600, color: '#94a3b8' }}>All Contacts Synced</span>;
          const titleText = syncList.length + ' Synced ' + providerLabel + ' Contact' + (syncList.length !== 1 ? 's' : '');
          return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#94a3b8' }}>{titleText}</span>
            <Tip text="Contacts Not Yet Imported or Dismissed · Sorted by Date Last Updated" pos="top" delay={400} portal persistent>
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 17, height: 17, borderRadius: '50%', background: '#cbd5e1', color: '#fff', cursor: 'pointer', fontSize: 11, fontWeight: 700, fontFamily: "'Times New Roman', Georgia, serif", lineHeight: 1, fontStyle: 'italic', userSelect: 'none', paddingTop: 1, boxSizing: 'border-box', transition: 'background .15s' }} onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--primary)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#cbd5e1'; }}>i</span>
            </Tip>
          </span>;
        })()}</div>
        <div style={{ width: 200, display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
          <Tip text="Sync Now" pos="top"><button className="vbtn" onClick={() => doSyncContacts(true)}><Ic name="Sync" size={13} /></button></Tip>
          <Tip text="Add Contact" pos="top"><button className="vbtn on vbtn-add" onClick={() => setFormModal({ mode: 'create' })}><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg></button></Tip>
        </div>
      </div>
      )}
      {view === 'sync' && (
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <SyncBoard
            contacts={syncKanbanContacts}
            onChangeStatus={chStSync}
            onClickContact={(c) => router.push('/contacts/' + c.id)}
            syncContacts={syncList}
            onDismissSync={disSync}
            onDeleteSync={delSync}
            onDeleteCrmContact={delSyncCrm}
            onContactAction={onSyncContactAction}
            onImportSync={impSync}
            onCreateDraftImport={createDraftImport}
            onCommitDraftImport={commitDraftImport}
            draftImportId={draftImport ? draftImport.id : null}
            draftSyncId={draftImport ? (draftImport.syncId as string) : null}
            onCancelImport={cancelImport}
            onMarkPendingImport={markPendingImport}
            onUpdateImported={updateImported}
            onMergeSync={mergeSync}
            emailUser={emailUser}
            seenSyncIdsRef={seenSyncIdsRef}
            seenDismissedIdsRef={seenDismissedIdsRef}
            dismissedContacts={dismissedContacts}
            dismissedCount={dismissedContacts.length}
            showDismissed={showDismissed}
            onToggleDismissed={toggleDismissed}
            onRestoreSync={restoreSync}
            syncSearch={syncSearch}
            onSyncSearchChange={setSyncSearch}
            editModalContact={syncEditModal}
            onOpenEditModal={(c, anchor) => { if (c) { setSyncEditModal(c); setSyncEditAnchor(anchor ?? null); } }}
            tags={allTags}
            sources={allSources}
            types={[...TYPES]}
            mode={syncMode}
            onModeReset={() => setSyncMode('quick')}
            onAddTag={addTag}
          />
        </div>
      )}

      {/* Duplicates banners — render above the SAME list table (below). The dup
          rows, title bar, scroll and editing are the List view's; only the
          right-side buttons + a gap between groups differ. */}
      {dupMode && dupNotice && (
        <div style={{ margin: '12px 24px 0', padding: '10px 14px', background: 'var(--amber-50)', border: '1px solid rgba(var(--amber-700-rgb),.35)', borderRadius: 8, color: 'var(--amber-800)', fontSize: 12.5, flexShrink: 0 }}>{dupNotice}</div>
      )}

      {view === 'active-clients' && !binMode && !dupMode && (
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <ClientBoard
            contacts={pipelineBase}
            search={search}
            sortKey={sortKey}
            sortDir={sortDir}
            statusFilter={pipelineStatusSel}
            onChangeStatusFilter={setStatusFilter}
            activities={activities}
            onViewContact={(c) => router.push('/contacts/' + c.id)}
            onViewPerson={(cid, personId) => router.push('/contacts/' + cid, { state: { scrollToPerson: personId } })}
            statuses={STATUSES}
            onChangeStatus={changeStatus}
            typeOptions={typeItems}
            onUpdateTypes={updateTypes}
            onManageTypes={() => setManageField('types')}
            sourceOptions={sourceItems}
            onUpdateSource={updateSource}
            onManageSource={() => setManageField('sources')}
            allTags={allTags}
            onUpdateTags={updateTagsForContact}
            onAddTag={addTag}
            onDeleteTag={delTag}
            onQuickAction={onQuickAction}
            onEdit={(c) => setFormModal({ mode: 'edit', contact: c })}
            onDelete={(c) => setDelContact(c)}
            peopleOpen={peopleOpen}
            setPeopleOpen={setPeopleOpen}
            peopleRef={peopleRef}
          />
        </div>
      )}

      {view === 'grid' && !binMode && !dupMode && (
        <div className="tbl-scroll" style={{ flex: 1, minHeight: 0 }}>
          <GridView
            contacts={fl}
            activities={activities}
            sel={sel}
            togSel={togSel}
            onViewContact={(c) => router.push('/contacts/' + c.id)}
            onViewPerson={(cid, personId) => router.push('/contacts/' + cid, { state: { scrollToPerson: personId } })}
            statuses={STATUSES}
            onChangeStatus={changeStatus}
            typeOptions={typeItems}
            onUpdateTypes={updateTypes}
            onManageTypes={() => setManageField('types')}
            sourceOptions={sourceItems}
            onUpdateSource={updateSource}
            onManageSource={() => setManageField('sources')}
            allTags={allTags}
            onUpdateTags={updateTagsForContact}
            onAddTag={addTag}
            onDeleteTag={delTag}
            onQuickAction={onQuickAction}
            onEdit={(c) => setFormModal({ mode: 'edit', contact: c })}
            onDelete={(c) => setDelContact(c)}
            peopleOpen={peopleOpen}
            setPeopleOpen={setPeopleOpen}
            peopleRef={peopleRef}
          />
        </div>
      )}

      {(view === 'list' || binMode || dupMode) && (
      <div className="tbl-scroll" style={{ flex: 1, minHeight: 0 }}>
        <div style={{ marginLeft: 24, paddingRight: 16 }}>
          <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: 40 }} />
              <col style={{ width: COL_NAME }} />
              <col style={{ width: COL_REST }} />
              <col style={{ width: COL_REST }} />
              <col style={{ width: COL_TYPE }} />
              <col style={{ width: COL_REST }} />
              <col style={{ width: COL_REST }} />
              <col style={{ width: COL_ACT }} />
            </colgroup>
            <thead><tr>
              <th className="th-first" style={{
                ...TH, width: 40, padding: '12px 0', textAlign: 'center', cursor: dupMode ? 'default' : 'pointer',
                borderRadius: '8px 0 0 0',
                boxShadow: `inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}, inset 1px 0 0 ${BC}`,
              }}
                onClick={dupMode ? undefined : () => {
                  if (allSel) clearSel();
                  else setSel(new Set([...sel, ...pg.map((c) => c.id)]));
                }}>
                {/* No select-all in dup mode — keep is single-select per group, not multi. */}
                {!dupMode && (
                  <div className={'tbl-chk' + (allSel ? ' checked' : '')}>
                    {allSel
                      ? <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>
                      : <svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>}
                  </div>
                )}
              </th>
              <SH label="Name" k="name" w={COL_NAME} />
              <SH label="Phone" k="phone" />
              <SH label="Status" k="status" pl={16} />
              <SH label="Type" k="type" pl={16} />
              <SH label="Source" k="source" pl={16} />
              {/* 6th column: "Last Action" everywhere, repurposed to "Auto Delete" in the
                  bin so all three views share one column layout (no extra bin column). */}
              {binMode
                ? <th style={{ ...TH, width: COL_REST, paddingLeft: 16 }}>Auto Delete</th>
                : <SH label="Last Action" k="lastContact" />}
              <th className="th-last" style={{
                ...TH, width: COL_REST,
                borderRadius: '0 8px 0 0',
                boxShadow: `inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}, inset -1px 0 0 ${BC}`,
              }} />
            </tr></thead>
            <tbody>
              {(dupMode ? dupRows.order : pg).map((c, i, bodyArr) => {
                const la = getLastAction(c.id, activities);
                const isLast = i === bodyArr.length - 1;
                const dgm = dupMode ? dupRows.meta.get(c.id) : undefined; // dup group meta
                const dupKeep = !!dgm && dupSurvivorOf(dgm.g) === c.id;    // survivor (KEEP) row → highlighted
                // Any record in the set can be the survivor now — the merge modal handles an
                // individual primary, a primary-match, or a member-match alike. (Was: a lock
                // that only let a Contact Group be kept.)
                // In-table match cue: tint ONLY the values that actually collide with
                // another member. matchValues holds the normalized shared values, so we
                // test THIS contact's value (not the group) — a member whose phone/email
                // differs is left alone. email/phone are strong (purple); name is weak (amber).
                const dupMV = dgm?.g.matchValues || [];
                // Row cue: highlight ONLY the contact's OWN email/phone/name (the
                // primary's, shown on the row). If the match is on a HIDDEN member, the
                // row's own values stay plain and we flag the +N trigger amber instead
                // (the matched member's email is revealed amber in the expanded popup).
                const dupPeople = ((c as { people?: Array<{ role?: string; email?: string; phone1?: string; phone2?: string }> }).people) || [];
                const cEmN = normEmail((c as { email?: string }).email);
                const cPhN = normPhone((c as { phone1?: string }).phone1);
                const cPh2N = normPhone((c as { phone2?: string }).phone2);
                const cNmN = normName(c.name);
                const cCoN = normCompany((c as { company?: string }).company);
                const hlEmail = dupMode && !!cEmN && dupMV.includes(cEmN);
                // The match may be on phone 1 OR phone 2 — surface whichever actually matched.
                const phone1Match = !!cPhN && dupMV.includes(cPhN);
                const phone2Match = !!cPh2N && dupMV.includes(cPh2N);
                const hlPhone = dupMode && (phone1Match || phone2Match);
                const matchedPhone = phone1Match ? (c as { phone1?: string }).phone1 : phone2Match ? (c as { phone2?: string }).phone2 : (c as { phone1?: string }).phone1;
                const hlName = dupMode && ((!!cNmN && !!cCoN && dupMV.includes(cNmN + '@@' + cCoN)) || (!!cNmN && dupMV.includes(cNmN)));
                // A NON-primary member matched (the match sits under the +N) → amber trigger.
                const memberMatch = dupMode && dupPeople.some((p) => {
                  if ((p.role || '') === 'Primary') return false;
                  const pe = normEmail(p.email); const pp = normPhone(p.phone1) || normPhone(p.phone2);
                  return (!!pe && dupMV.includes(pe)) || (!!pp && dupMV.includes(pp));
                });
                const DUP_ACCENT = 'var(--warning)'; // single amber accent for all match cues
                const tdFirst  = { boxShadow: `inset 1px 0 0 ${BC}, inset 0 -1px 0 #e5e7eb` };
                const tdLast   = { boxShadow: `inset -1px 0 0 ${BC}, inset 0 -1px 0 #e5e7eb` };
                const tdFirstL = { boxShadow: `inset 1px 0 0 ${BC}, inset 0 -1px 0 ${BC}`,  borderRadius: '0 0 0 8px' };
                const tdLastL  = { boxShadow: `inset -1px 0 0 ${BC}, inset 0 -1px 0 ${BC}`, borderRadius: '0 0 8px 0' };
                const tdMidL   = { boxShadow: `inset 0 -1px 0 ${BC}` };
                const dispName = c.displayAs === 'company' && c.company ? c.company : c.name;
                const cStatus = (c as { status?: string }).status || '';
                const cPhone1 = (c as { phone1?: string }).phone1;
                const cPhone1Type = (c as { phone1Type?: string }).phone1Type;
                const cEmail = (c as { email?: string }).email;
                const cTypes = [...(((c as { types?: string[] }).types) || [])].sort((a, b) => a.localeCompare(b)); // alpha — consistent across list / dup / bin
                const cSource = (c as { source?: string }).source || '';
                const cLastContact = (c as { lastContact?: string }).lastContact;
                void daysSince; // (reserved for an upcoming overdue badge)
                return (
                  <Fragment key={c.id}>
                  {dupMode && dgm && dgm.first && (
                    <tr aria-hidden><td colSpan={8} style={{ height: 38, background: '#fff', boxShadow: `${i === 0 ? '' : 'inset 0 13px 10px -9px rgba(15,23,32,.15), inset 0 1px 0 #dadde4, '}inset 0 -13px 10px -9px rgba(15,23,32,.15), inset 0 -1px 0 #dadde4, inset 1px 0 0 ${BC}, inset -1px 0 0 ${BC}`, padding: 0 }} /></tr>
                  )}
                  <tr data-row-id={c.id} className={'trow' + (!dupMode && i % 2 ? ' trow-even' : '') + (dupMode ? ' dup-row' : '') + (dupKeep ? ' dup-keep-row' : '') + (dgm?.last && !isLast ? ' dup-grp-last' : '')}
                    onClick={dupMode && dgm ? () => setDupSurvivor((s) => ({ ...s, [dgm.gKey]: c.id })) : undefined}>
                    <td style={{
                      ...TD, padding: '12.5px 0', textAlign: 'center', width: 40,
                      ...(isLast ? tdFirstL : tdFirst),
                    }} onClick={dupMode ? (() => dgm && setDupSurvivor((s) => ({ ...s, [dgm.gKey]: c.id }))) : ((e) => { e.stopPropagation(); togSel(c.id); })} className="chk-cell">
                      {dupMode ? (
                        // Keep-selector (replaces the bulk checkbox in dup mode): filled purple = the contact we KEEP.
                        // Every row is selectable — block flex wrapper (like .tbl-chk) centers it vertically.
                        <div title={dupKeep ? 'Keeping this contact — the others merge into it' : 'Keep this contact instead'} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <span className="dup-keep-dot" style={{ flexShrink: 0, width: 16, height: 16, borderRadius: '50%', border: `1.5px solid ${dupKeep ? 'var(--primary)' : '#cbd5e1'}`, background: dupKeep ? 'var(--primary)' : '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>{dupKeep && <Ic name="Check" size={10} strokeWidth={2.5} style={{ color: '#fff' }} />}</span>
                        </div>
                      ) : (
                        <div className={'tbl-chk' + (sel.has(c.id) ? ' checked' : '')}>
                          {sel.has(c.id)
                            ? <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>
                            : <svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>}
                        </div>
                      )}
                    </td>
                    <td style={{ ...TD, ...(isLast ? tdMidL : {}), padding: `12.5px ${ROW_PAD}px 12.5px 4px`, position: 'relative' }} className={binMode ? undefined : 'name-cell'}>
                      {(() => {
                        // Multi-person contact (a "group" — household, business
                        // partnership, etc.) — c.people has >= 2 entries.
                        //
                        // Design (an intentional improvement over the original at
                        // port 8000, which made the bare avatar the toggle):
                        //   • The avatar stays the identity-COLORED <AV> so it keeps
                        //     working with the row's color-coding.
                        //   • A dedicated trigger sits to the RIGHT of the name —
                        //     Users glyph + "+N" (count of other members) + chevron.
                        //     It turns indigo on hover/open; the chevron flips. This
                        //     reads as interactive far better than a plain avatar.
                        //   • Clicking it toggles the inline popup of secondary people
                        //     (mode 'click'). A secondary-person search match opens the
                        //     same popup focused on that one person (mode 'search').
                        // The popup itself is unchanged — it still drops below the
                        // avatar so its name column lines up under the contact name.
                        const people = ((c as { people?: GroupPerson[] }).people) || [];
                        const isGroup = people.length > 1;
                        const extra = isGroup ? people.length - 1 : 0;
                        const po = peopleOpen && peopleOpen.cid === c.id ? peopleOpen : null;
                        const open = !!po;
                        const isClick = !!po && po.mode === 'click';
                        const isSearch = !!po && po.mode === 'search';
                        const subPeople = isSearch
                          ? people.filter((p) => p.id === po?.personId)
                          : dupMode
                            // Dup mode: show ALL members (primary first) so the primary is visible
                            // with a star — mirrors the search dropdown's roster + role icons.
                            ? [...people].sort((a, b) => ((a.role === 'Primary' ? 0 : 1) - (b.role === 'Primary' ? 0 : 1)) || (a.name || '').localeCompare(b.name || ''))
                            : people
                                .filter((p) => p.role !== 'Primary')
                                .slice()
                                .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
                        return (
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{ position: 'relative', flexShrink: 0 }}>
                              {/* For a group, the avatar doubles as the members toggle (bigger target than the +N chevron). */}
                              <span data-keep-exempt className={isGroup ? 'grp-av-toggle' : undefined} onClick={isGroup ? (e) => { e.stopPropagation(); if (isClick) setPeopleOpen(null); else setPeopleOpen({ cid: c.id, mode: 'click' }); } : undefined} style={{ display: 'inline-flex', cursor: isGroup ? 'pointer' : undefined }}>
                                <AV name={dispName} size={34} group={isGroup} />
                              </span>
                              {isGroup && po && subPeople.length > 0 && (
                                <div style={{ position: 'absolute', top: '100%', left: -44, marginTop: 12, zIndex: 100, overflow: 'hidden', padding: '0 20px 24px 0', transform: 'translateY(-1px)' }}
                                     onMouseEnter={(e) => { const nc = (e.currentTarget as HTMLElement).closest('.name-cell'); if (nc) nc.classList.add('sub-hov'); }}
                                     onMouseLeave={(e) => { const nc = (e.currentTarget as HTMLElement).closest('.name-cell'); if (nc) nc.classList.remove('sub-hov'); }}>
                                  <div ref={peopleRef} className="grp-pop" style={{ background: '#fff', border: '1px solid #d4d4e8', borderRadius: '0 0 6px 6px', boxShadow: '0 10px 24px rgba(0,0,0,.18), 3px 4px 12px rgba(0,0,0,.07)', whiteSpace: 'nowrap' }}>
                                    {subPeople.map((p, pi, arr) => (
                                      <div key={p.id} style={{ display: 'flex', alignItems: 'center', padding: '11px 28px 11px 0', cursor: dupMode ? 'default' : 'pointer', fontSize: 12, transition: 'background .1s', borderBottom: pi < arr.length - 1 ? '1px solid #e8eaef' : 'none', borderRadius: pi === arr.length - 1 ? '0 0 6px 6px' : '' }}
                                           onClick={dupMode ? undefined : (e) => { e.stopPropagation(); setPeopleOpen(null); router.push('/contacts/' + c.id, { state: { scrollToPerson: p.id } }); }}
                                           onMouseEnter={dupMode ? undefined : (e) => { e.currentTarget.style.background = '#f5f3ff'; }}
                                           onMouseLeave={dupMode ? undefined : (e) => { e.currentTarget.style.background = ''; }}>
                                        {dupMode ? (
                                          // Role indicator — matches the search dropdown: gold star = primary, link = additional.
                                          <span style={{ width: 18, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginLeft: 14, marginRight: 10 }}>
                                            {p.role === 'Primary' ? <Ic name="Star" size={15} style={{ color: 'var(--brand-gold)' }} /> : <Ic name="Link" size={13} style={{ color: '#94a3b8' }} />}
                                          </span>
                                        ) : (
                                          <div style={{ width: 88, paddingLeft: 45, paddingRight: 13, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'flex-start', flexShrink: 0 }}>
                                            <AV name={p.name || 'Unnamed'} size={30} />
                                          </div>
                                        )}
                                        {(() => {
                                          // In dup mode, show each member's email under the name (amber on the
                                          // matched one) so the hidden match is visible when the group is expanded.
                                          const pEmail = (p as { email?: string }).email;
                                          const pEN = normEmail(pEmail);
                                          const pPN = normPhone(p.phone1) || normPhone((p as { phone2?: string }).phone2);
                                          const pME = dupMode && pEN != null && dupMV.includes(pEN);
                                          const pMP = dupMode && pPN != null && dupMV.includes(pPN);
                                          return (<>
                                            <div style={{ display: 'inline-flex', flexDirection: 'column', justifyContent: 'center', width: subNameW, gap: 1, overflow: 'hidden' }}>
                                              <span style={{ fontWeight: 600, color: TXTNAME, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name || 'Unnamed'}</span>
                                              {dupMode && pEmail && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: pME ? 'var(--warning)' : '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{pME && <Ic name="Copy" size={10} style={{ color: 'var(--warning)', flexShrink: 0 }} />}{pEmail}</span>}
                                            </div>
                                            <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: pMP ? 'var(--warning)' : TXT }}>{pMP ? <Ic name="Copy" size={11} style={{ color: 'var(--warning)', flexShrink: 0 }} /> : (p.phone1 ? <PhI type={p.phone1Type} /> : null)}{fmtPhone(p.phone1)}</span>
                                          </>);
                                        })()}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                            <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', flex: 1 }}>
                              <div style={{ minWidth: 0, cursor: (binMode || dupMode) ? 'default' : 'pointer', flex: '0 1 auto', overflow: 'hidden' }}
                                   onClick={(binMode || dupMode) ? undefined : () => router.push('/contacts/' + c.id)}>
                                <div className="cname" style={{ display: 'flex', alignItems: 'baseline', gap: 2 }}>
                                  {hlName ? (
                                    <span data-keep-exempt style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer', minWidth: 0, flex: '0 1 auto' }}>
                                    <Tip text="Matching Name" pos="top" portal wrapStyle={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0, flex: '0 1 auto' }}>
                                      <Ic name="Copy" size={12} style={{ color: DUP_ACCENT, flexShrink: 0 }} />
                                      <span style={{ fontWeight: 600, color: DUP_ACCENT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{c.displayAs === 'company' && c.company ? c.company : c.name}</span>
                                    </Tip>
                                    </span>
                                  ) : (
                                  <span className={(binMode || dupMode) ? undefined : 'cname-name'} style={{
                                    fontWeight: 600, color: TXTNAME,
                                    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                                    flex: '0 1 auto', minWidth: 0,
                                  }}>{c.displayAs === 'company' && c.company ? c.company : c.name}</span>
                                  )}
                                  {isGroup && (
                                    <div
                                      data-keep-exempt
                                      className={'grp-trig' + (open ? ' is-open' : '')}
                                      onClick={(e) => { e.stopPropagation(); if (isClick) { setPeopleOpen(null); } else { setPeopleOpen({ cid: c.id, mode: 'click' }); } }}
                                      style={{ display: 'inline-flex', alignItems: 'center', gap: 1, flexShrink: 0, padding: '1px 5px', borderRadius: 6, cursor: 'pointer', fontSize: 11, fontWeight: 600, lineHeight: 1 }}
                                    >
                                      <span className="gt-ct" style={{ fontSize: 11, lineHeight: 1, ...(memberMatch ? { color: 'var(--warning)' } : {}) }}>+{extra}</span>
                                      <span className="gt-ic" style={{ display: 'inline-flex', alignItems: 'center', transform: open ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }}><Ic name="ChevronDown" size={12} style={memberMatch ? { color: 'var(--warning)' } : undefined} /></span>
                                    </div>
                                  )}
                                </div>
                                <div style={{
                                  fontSize: 11, color: TXTSUB,
                                  whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                                }}>{hlEmail ? (
                                    <span data-keep-exempt style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer', maxWidth: '100%', padding: '3px 0' }}>
                                    <Tip text="Matching Email" pos="top" portal wrapStyle={{ display: 'inline-flex', alignItems: 'center', gap: 4, maxWidth: '100%' }}>
                                      <Ic name="Copy" size={11} style={{ color: DUP_ACCENT, flexShrink: 0 }} />
                                      <span style={{ color: DUP_ACCENT, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{cEmail}</span>
                                    </Tip>
                                    </span>
                                  ) : (binMode && (c as { kind?: string }).kind === 'person'
                                    ? <>{cEmail || 'Member'}{(c as { parentName?: string }).parentName ? <span style={{ color: '#94a3b8' }}> · from {(c as { parentName?: string }).parentName}</span> : null}</>
                                    : (c.displayAs === 'company' && c.company ? c.name : cEmail))}</div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </td>
                    <td style={{ ...TD, ...(isLast ? tdMidL : {}), cursor: 'default' }}>
                      {/* Dup view: the phone-type icon is noise here — show the duplicate
                          glyph on a shared number instead (icon alone is the cue; text stays
                          normal, hover explains it). Other views keep the phone-type icon. */}
                      {hlPhone ? (
                        <span data-keep-exempt style={{ display: 'inline-flex', cursor: 'pointer' }}>
                        <Tip text="Matching Phone" pos="top" portal>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--warning)', cursor: 'pointer' }}>
                            <Ic name="Copy" size={12} style={{ color: 'var(--warning)', flexShrink: 0 }} />{fmtPhone(matchedPhone)}
                          </span>
                        </Tip>
                        </span>
                      ) : (
                        <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, cursor: 'default' }}>
                          {cPhone1 ? <PhI type={cPhone1Type} /> : null}{fmtPhone(cPhone1)}
                        </span>
                      )}
                    </td>
                    <td style={{ ...TD, ...(isLast ? tdMidL : {}), padding: '8px 4px 8px 4px' }}>
                      {(dupMode || binMode)
                        ? (cStatus ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: TXT, paddingLeft: 12 }}><SDot status={cStatus} size={12} />{cStatus}</span> : <span style={{ paddingLeft: 12, color: '#cbd5e1' }}>—</span>)
                        : <StatusCell value={cStatus} options={STATUSES} onUpdate={(v) => changeStatus(c.id, v)} />}
                    </td>
                    <td style={{ ...TD, ...(isLast ? tdMidL : {}), padding: '8px 4px 8px 4px' }}>
                      {(binMode || dupMode)
                        ? <span style={{ fontSize: 12, paddingLeft: 12, color: cTypes.length ? TXT : '#cbd5e1', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cTypes.length ? cTypes.join(', ') : '—'}</span>
                        : <MultiCell values={cTypes} options={typeItems} width={165} onUpdate={(v) => updateTypes(c.id, v)} onManageClick={() => setManageField('types')} />}
                    </td>
                    <td style={{ ...TD, ...(isLast ? tdMidL : {}), padding: '8px 4px 8px 4px' }}>
                      {(binMode || dupMode)
                        ? <span style={{ fontSize: 12, paddingLeft: 12, color: cSource ? TXT : '#cbd5e1', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cSource || '—'}</span>
                        : <SourceCell value={cSource} options={sourceItems} onUpdate={(v) => updateSource(c.id, v)} onManageClick={() => setManageField('sources')} />}
                    </td>
                    <td style={{ ...TD, ...(isLast ? tdMidL : {}), cursor: (dupMode || la) ? 'pointer' : 'default' }}
                      onClick={dupMode ? undefined : (e) => { e.stopPropagation(); if (la && ACT_TYPE_TO_KEY[la.t]) onQuickAction(c, ACT_TYPE_TO_KEY[la.t] as 'email' | 'call' | 'tour' | 'meeting' | 'sms' | 'task'); }}
                      onMouseEnter={dupMode ? undefined : (e) => { if (!la) return; const inner = e.currentTarget.querySelector('.la-inner') as HTMLElement | null; if (inner) inner.style.color = 'var(--primary)'; const ic = e.currentTarget.querySelector('.la-ic') as HTMLElement | null; if (ic) ic.style.opacity = '1'; }}
                      onMouseLeave={dupMode ? undefined : (e) => { const inner = e.currentTarget.querySelector('.la-inner') as HTMLElement | null; if (inner) inner.style.color = TXT; const ic = e.currentTarget.querySelector('.la-ic') as HTMLElement | null; if (ic) ic.style.opacity = '.5'; }}>
                      {binMode ? (() => {
                          // Auto-delete countdown (repurposed Last Action column in the bin).
                          const dl = (c as { deletedAt?: string | null }).deletedAt;
                          const base = dl ? new Date(dl).getTime() : NaN;
                          if (Number.isNaN(base)) return <span style={{ fontSize: 12, color: '#cbd5e1' }}>—</span>;
                          const days = Math.max(0, Math.ceil((base + TRASH_RETENTION_DAYS * 86400000 - Date.now()) / 86400000));
                          return (
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: TXT, whiteSpace: 'nowrap' }} title={`Auto-deletes in ${days} day${days !== 1 ? 's' : ''}`}>
                              <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0, width: 14, height: 14, opacity: .5 }}><Ic name="Trash" size={14} /></span>
                              <span style={{ fontSize: 12 }}>{days} Day{days !== 1 ? 's' : ''}</span>
                            </div>
                          );
                        })() : (la
                        ? <div className="la-inner" style={{
                            display: 'flex', alignItems: 'center', gap: 5, color: TXT,
                            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                            transition: 'color .15s',
                          }}>
                            <span className="la-ic" style={{ opacity: .5, display: 'inline-flex', alignItems: 'center', flexShrink: 0, width: 14, height: 14, transition: 'opacity .15s' }}>
                              <ActIc type={la.t} size={14} style={{ color: 'currentColor' }} />
                            </span>
                            <span style={{ fontSize: 12 }}>{fmtD(la.d)}</span>
                            <span className="la-sub" style={{ fontSize: 12, color: TXTSUB, transition: 'color .15s' }}>{la.t === 'merge' ? 'Merged' : (la.sub || la.t)}</span>
                          </div>
                        : <div className="la-inner" style={{
                            display: 'flex', alignItems: 'center', gap: 5, color: TXT,
                            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                          }}>
                            {/* No logged activity yet → fall back to the contact's
                                creation as the baseline last action (person icon +
                                date + "Created"), matching the original's per-contact
                                "Contact created" activity. */}
                            <span className="la-ic" style={{ opacity: .5, display: 'inline-flex', alignItems: 'center', flexShrink: 0, width: 14, height: 14 }}>
                              <ActIc type="Created" size={14} style={{ color: 'currentColor' }} />
                            </span>
                            <span style={{ fontSize: 12 }}>{fmtD(((c as { created?: string }).created) || cLastContact || '')}</span>
                            <span className="la-sub" style={{ fontSize: 12, color: TXTSUB }}>Created</span>
                          </div>)}
                    </td>
                    <td style={{ ...TD, padding: `10px ${ROW_PAD}px 10px 6px`, ...(isLast ? tdLastL : tdLast) }}>
                      {binMode ? (
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
                          <Tip text="Restore" pos="top">
                            <button className="aicon" onClick={() => restoreFromBin([c.id])}>
                              <Ic name="RotateCcw" size={13} />
                            </button>
                          </Tip>
                          <Tip text="Delete Permanently" pos="top">
                            <button className="aicon aicon-danger" onClick={() => setPurgeConfirm([c.id])}>
                              <Ic name="Trash" size={13} />
                            </button>
                          </Tip>
                        </div>
                      ) : dupMode ? (
                        <div key={dupKeep ? 'keep' : 'member'} data-keep-exempt className="dup-act-fade" style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'flex-end' }}>
                          {dupKeep ? (
                            // Survivor: one wide labeled MERGE button (icon + text), width-matched to the
                            // Cancel+Delete pair on the other rows (28 + 8 gap + 28 = 64). Solid purple,
                            // lightens on hover like Add Contact. No Delete here — you don't delete the keeper.
                            <Tip text="Merge Contacts" pos="top" portal>
                              <button onClick={(e) => { e.stopPropagation(); if (dgm) setCompareGroup(dgm.g); }}
                                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4, width: 64, height: 28, borderRadius: 5, border: '1px solid var(--primary)', background: '#fff', color: 'var(--primary)', fontSize: 9, fontWeight: 700, letterSpacing: '.5px', lineHeight: 1, textTransform: 'uppercase', cursor: 'pointer', flexShrink: 0, fontFamily: "'Open Sans',sans-serif", transition: 'background .15s, color .15s' }}
                                onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; }}
                                onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = 'var(--primary)'; }}>
                                <Ic name="Layers" size={13} style={{ display: 'block', color: 'inherit' }} />Merge
                              </button>
                            </Tip>
                          ) : (
                            // Non-survivor: Cancel (Ban — distinct from trash) + Delete.
                            <>
                              {/* "Not a duplicate" prune — Ban at 12 to optically match the trash; .aicon
                                  so it fills purple + white icon on hover, like Delete's red fill. */}
                              <Tip text="Not Duplicate · Keep Contact" pos="top" portal>
                                <button className="aicon" onClick={(e) => { e.stopPropagation(); if (dgm) dupDismissOne(dgm.g, c.id); }}>
                                  <Ic name="Ban" size={12} style={{ display: 'block' }} />
                                </button>
                              </Tip>
                              {/* Delete — same danger button as the list view; soft-deletes to the Recycle Bin.
                                  Removing a member auto-updates the group: 3+ promotes the next survivor, a 2-record group dissolves. */}
                              <Tip text="Delete Contact" pos="top" portal>
                                <button className="aicon aicon-danger" onClick={(e) => { e.stopPropagation(); setDelContact(c); }}>
                                  <Ic name="Trash" size={14} style={{ display: 'block' }} />
                                </button>
                              </Tip>
                            </>
                          )}
                        </div>
                      ) : (
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
                        <QuickActions contact={c} onAction={onQuickAction} />
                        <TagIconBtn
                          contact={c as { id: string; tags?: string[] }}
                          allTags={allTags}
                          onUpdate={updateTagsForContact}
                          onAddTag={addTag}
                        />
                        <Tip text="Edit" pos="top">
                          <button className="aicon" onClick={() => setFormModal({ mode: 'edit', contact: c })}>
                            <Ic name="Edit" size={13} />
                          </button>
                        </Tip>
                        <Tip text="Delete" pos="top">
                          <button className="aicon aicon-danger" onClick={() => setDelContact(c)}>
                            <Ic name="Trash" size={13} />
                          </button>
                        </Tip>
                      </div>
                      )}
                    </td>
                  </tr>
                  </Fragment>
                );
              })}
              {!(dupMode ? dupRows.order.length : fl.length) && (
                <tr><td colSpan={binMode ? 9 : 8} style={{
                  ...TD, padding: 40, textAlign: 'center', color: TXTSUB,
                  boxShadow: `inset 1px 0 0 ${BC}, inset -1px 0 0 ${BC}, inset 0 -1px 0 ${BC}`,
                  borderRadius: '0 0 8px 8px',
                }}>{dupMode ? (
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: TXT }}>No duplicates found</div>
                    <div style={{ fontSize: 12.5, marginTop: 4 }}>Your contacts look unique by email, phone, and name &amp; company.</div>
                  </div>
                ) : 'No contacts found'}</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {(() => {
          // Shared pager — list mode pages rows; dup mode pages GROUPS. Same .pbtn buttons.
          const total = dupMode ? dupPageCount : pgs;
          if (total <= 1) return null;
          const cur = dupMode ? dupPage : safePage;
          return (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '24px 0', gap: 4 }}>
            <button className="pbtn" disabled={cur === 1} onClick={() => setPage(cur - 1)}>
              <Ic name="ChevronLeft" size={15} />
            </button>
            {Array.from({ length: Math.min(total, 10) }, (_, i) => i + Math.max(1, Math.min(cur - 4, total - 9))).map((p2) => (
              <button key={p2} className={'pbtn' + (p2 === cur ? ' on' : '')} onClick={() => setPage(p2)}>{p2}</button>
            ))}
            <button className="pbtn" disabled={cur === total} onClick={() => setPage(cur + 1)}>
              <Ic name="ChevronRight" size={15} />
            </button>
          </div>
          );
        })()}
      </div>
      )}

      {/* Modals */}
      {formModal && (
        <ContactForm
          contact={formModal.mode === 'edit' ? formModal.contact : null}
          onClose={() => setFormModal(null)}
          onSave={handleFormSave}
        />
      )}
      {/* Detailed-import edit modal — positioned at the drop anchor so it opens
          over the card slot the user dropped onto. Save commits the draft into
          the kanban; Cancel flies the card back to the synced rail. */}
      {syncEditModal && (
        <ContactForm
          contact={syncEditModal as unknown as ContactRow}
          personId={syncEditModal.personId}
          anchorTop={syncEditAnchor ?? undefined}
          onClose={syncEditClose}
          onSave={syncSave}
        />
      )}
      {emailModal && (
        <EmailComposer
          contact={emailModal.contact as { id: string; name: string; email?: string }}
          onClose={() => setEmailModal(null)}
        />
      )}
      {actModal && (
        <ActivityModal
          contact={actModal.contact as { id: string; name: string }}
          action={actModal.action}
          onClose={() => setActModal(null)}
          onLog={handleActivitySaved}
        />
      )}
      {delContact && (
        <DeleteContactModal
          contact={delContact as unknown as DcContact}
          person={null}
          onClose={() => setDelContact(null)}
          onConfirm={handleDeleteResult}
        />
      )}
      {compareGroup && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,.45)', zIndex: 1000, display: 'flex', overflowY: 'auto', padding: '24px 20px', fontFamily: "'Open Sans',sans-serif" }}>
          {/* Width adapts to the contact count so each data column stays a consistent
              ~240px (150px label + N×240), capped to the viewport. margin:auto centers it
              vertically + horizontally, yet still scrolls from the top if the group is tall. */}
          <div onClick={(e) => e.stopPropagation()} style={{ width: 150 + compareGroup.contacts.length * 240, maxWidth: '100%', margin: 'auto' }}>
            <DuplicateCompare
              group={compareGroup}
              initialPrimaryId={dupSurvivorOf(compareGroup)}
              busy={dupBusy === compareGroup.key}
              onMerge={(sid, _mergeIds, fields) => dupMerge(compareGroup, sid, fields)}
              onClose={() => setCompareGroup(null)}
              onDismissOne={(grp, id) => { dupDismissOne(grp, id); removeFromCompareGroup(id); }}
              onDelete={(c) => setDelContact(c as unknown as ContactRow)}
            />
          </div>
        </div>
      )}
      {view !== 'sync' && !dupMode && sel.size > 0 && (
        <ContactsBulkBar
          count={sel.size}
          onClear={clearSel}
          onStatus={bulkSetStatus}
          onBulkApplyTypes={bulkApplyTypes}
          onBulkReplaceTypes={bulkReplaceTypes}
          onDeleteContacts={bulkDelContacts}
          onDeleteGroups={bulkDelGroups}
          contactCount={contacts.filter((c) => sel.has(c.id) && !isGroupRow(c)).length}
          groupCount={contacts.filter((c) => sel.has(c.id) && isGroupRow(c)).length}
          statuses={STATUSES}
          types={TYPES}
          tags={allTags}
          onAddTag={addTag}
          onDeleteTag={delTag}
          onBulkApplyTags={bulkApplyTags}
          onBulkReplaceTags={bulkReplaceTags}
          binMode={binMode}
          onRestore={() => { const ids = Array.from(sel); if (ids.length > 1) setRestoreConfirm(ids); else restoreFromBin(ids); }}
          onPurge={() => setPurgeConfirm(Array.from(sel))}
        />
      )}
      {/* Manage Types / Sources — opened from the inline cells' "Manage"
          footer. Deleting an in-use entry opens the reassign step. */}
      <ManageTypeSourceModals
        open={manageField}
        onClose={() => setManageField(null)}
        types={typeItems}
        sources={sourceItems}
        contacts={contacts as unknown as { types?: string[]; source?: string | null }[]}
        onAddType={addType}
        onRenameType={renameType}
        onDeleteType={deleteType}
        onAddSource={addSource}
        onRenameSource={renameSource}
        onDeleteSource={deleteSource}
      />
      {/* Toast self-positions bottom-right via the `.toast` class. */}
      {toastMsg && <Toast msg={toastMsg} onDone={() => setToastMsg(null)} />}
      {dupUndo && <Toast msg="Marked Not a Duplicate" action={{ label: 'Undo', onClick: () => dupUndoDismiss(dupUndo) }} duration={6000} onDone={() => setDupUndo(null)} />}

      {/* Recycle Bin: Delete-forever confirm (irreversible). */}
      {restoreConfirm && (
        // Standard modal shell — purple header (non-destructive). Bulk restore
        // only (>1); single per-row restore is direct (no confirm).
        <div style={{ position: 'fixed', inset: 0, zIndex: 2100, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', background: 'rgba(0,0,0,.35)', paddingTop: 'max(16px, calc(50vh - 160px))' }} onClick={() => setRestoreConfirm(null)}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: 400, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'hidden', fontFamily: "'Open Sans',sans-serif" }}>
            <div style={{ background: 'var(--primary)', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 8, borderRadius: '12px 12px 0 0', WebkitFontSmoothing: 'antialiased' }}>
              <Ic name="RotateCcw" size={16} style={{ color: '#fff' }} />
              <span style={{ fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '.5px', textTransform: 'uppercase' }}>Restore Contacts</span>
              <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s' }}
                onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }}
                onClick={() => setRestoreConfirm(null)}><Ic name="X" size={15} /></div>
            </div>
            <div style={{ padding: '22px 24px', textAlign: 'center' }}>
              <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5, marginBottom: 10 }}>Restore these {restoreConfirm.length} Contacts?</div>
              <div style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic', lineHeight: 1.5 }}>They will be moved back to active contacts.</div>
            </div>
            <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 12px 12px', padding: '0 20px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <button onClick={() => setRestoreConfirm(null)} style={{ height: 32, width: 72, padding: 0, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#a0a8b8', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--danger)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--danger)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; }}>No</button>
              <button onClick={() => { const ids = restoreConfirm; setRestoreConfirm(null); restoreFromBin(ids); }} style={{ height: 32, width: 72, padding: 0, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#a0a8b8', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; }}>Yes</button>
            </div>
          </div>
        </div>
      )}
      {purgeConfirm && (
        // Standard modal shell (matches DeleteContactModal / ConfirmModal): red
        // header (destructive) + centered body + #eef1f6 footer with No / Yes.
        <div style={{ position: 'fixed', inset: 0, zIndex: 2100, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', background: 'rgba(0,0,0,.35)', paddingTop: 'max(16px, calc(50vh - 160px))' }} onClick={() => setPurgeConfirm(null)}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: 400, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'hidden', fontFamily: "'Open Sans',sans-serif" }}>
            <div style={{ background: 'var(--danger)', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 8, borderRadius: '12px 12px 0 0', WebkitFontSmoothing: 'antialiased' }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="#fff" stroke="none" style={{ flexShrink: 0 }}><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" /></svg>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '.5px', textTransform: 'uppercase' }}>{purgeConfirm.length === 1 ? 'Delete Contact' : 'Delete Contacts'}</span>
              <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s' }}
                onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }}
                onClick={() => setPurgeConfirm(null)}><Ic name="X" size={15} /></div>
            </div>
            <div style={{ padding: '22px 24px', textAlign: 'center' }}>
              <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5, marginBottom: 10 }}>Permanently Delete {purgeConfirm.length === 1 ? 'this Contact' : `these ${purgeConfirm.length} Contacts`}?</div>
              <div style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic', lineHeight: 1.5 }}>All Data Related to {purgeConfirm.length === 1 ? 'this Contact' : 'these Contacts'} will be Removed</div>
            </div>
            <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 12px 12px', padding: '0 20px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <button onClick={() => setPurgeConfirm(null)} style={{ height: 32, width: 72, padding: 0, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#a0a8b8', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; }}>No</button>
              <button onClick={() => purgeFromBin(purgeConfirm)} style={{ height: 32, width: 72, padding: 0, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#a0a8b8', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--danger)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--danger)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; }}>Yes</button>
            </div>
          </div>
        </div>
      )}

      {mergeAllConfirm && (() => {
        // Bulk-merge confirm. Purple (not red) header — merging consolidates and the
        // merged-away records go to the Recycle Bin (restorable), so it's significant
        // but not a permanent delete. Acts on exact-match groups only.
        const exact = dupGroups.filter((g) => g.confidence === 'high');
        const contactsN = exact.reduce((s, g) => s + g.contacts.length, 0);
        // Name-only (low-confidence) groups are deliberately excluded from bulk-merge → surfaced
        // separately so the modal's exact-match counts reconcile with the page's all-groups total.
        const nameGroups = dupGroups.filter((g) => g.confidence === 'low').length;
        return (
        <div style={{ position: 'fixed', inset: 0, zIndex: 2100, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', background: 'rgba(0,0,0,.35)', paddingTop: 'max(16px, calc(50vh - 160px))' }} onClick={() => setMergeAllConfirm(false)}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: 440, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'hidden', fontFamily: "'Open Sans',sans-serif" }}>
            <div style={{ background: 'var(--primary)', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 8, borderRadius: '12px 12px 0 0', WebkitFontSmoothing: 'antialiased' }}>
              <Ic name="Layers" size={16} style={{ color: '#fff' }} />
              <span style={{ fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '.5px', textTransform: 'uppercase' }}>Merge Duplicates</span>
              <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s' }}
                onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }}
                onClick={() => setMergeAllConfirm(false)}><Ic name="X" size={15} /></div>
            </div>
            <div style={{ padding: '22px 24px', textAlign: 'center' }}>
              {/* Purple count title — same 12px/700 treatment as the app's other count lines. */}
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', letterSpacing: '.3px', marginBottom: nameGroups ? 4 : 10 }}>
                {exact.length} Duplicate Group{exact.length !== 1 ? 's' : ''} · {contactsN} Contacts
              </div>
              {nameGroups > 0 && (
                // Reconciles the exact-only counts above with the page total: the rest are
                // name matches Merge All won't touch (too risky to bulk-merge — manual only).
                <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--warning)', letterSpacing: '.2px', marginBottom: 10 }}>
                  {nameGroups} Name Match{nameGroups !== 1 ? 'es' : ''} Require{nameGroups === 1 ? 's' : ''} Manual Review
                </div>
              )}
              <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5, marginBottom: 10 }}>
                Merge {contactsN} Contacts Into {exact.length}, Removing All Duplicates?
              </div>
              {/* text-wrap: balance → the two lines come out near-equal width. */}
              <div style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic', lineHeight: 1.6, textWrap: 'balance' }}>
                The default contact in each duplicate group is selected based on field value completeness and quality. Removed contacts move to the Recycle Bin.
              </div>
            </div>
            <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 12px 12px', padding: '0 20px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <button onClick={() => setMergeAllConfirm(false)} style={{ height: 32, width: 72, padding: 0, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#a0a8b8', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; }}>No</button>
              <button onClick={dupMergeAll} style={{ height: 32, width: 72, padding: 0, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#a0a8b8', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; }}>Yes</button>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Unified delete model: when a sync detects contacts deleted in the provider,
          they've been moved to the Recycle Bin server-side — tell the agent once and
          offer a jump to the bin to review/restore. */}
      {googleDelCount && googleDelCount > 0 && (
        // Standard modal shell (matches ConfirmModal / DeleteContactModal):
        // colored header bar + centered body + #eef1f6 footer bar. No backdrop
        // click-to-close — dismiss via the header X only.
        <div style={{ position: 'fixed', inset: 0, zIndex: 2100, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', background: 'rgba(0,0,0,.35)', paddingTop: 'max(16px, calc(50vh - 160px))' }}>
          <div style={{ width: 400, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'hidden', fontFamily: "'Open Sans',sans-serif" }}>
            {/* Header — standard purple (--primary) + white text, matching the
                app's other informational modals (Move, restore-confirm). This is a
                notice, not a destructive confirm, so it's not red; and no other
                modal uses an amber header, so amber lives only on the count line. */}
            <div style={{ background: 'var(--primary)', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 8, borderRadius: '12px 12px 0 0', WebkitFontSmoothing: 'antialiased' }}>
              <Ic name="Trash" size={16} style={{ color: '#fff' }} />
              <span style={{ fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '.5px', textTransform: 'uppercase' }}>Deleted in {providerName(emailUser?.provider)}</span>
              <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s' }}
                onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }}
                onClick={() => setGoogleDelCount(null)}><Ic name="X" size={15} /></div>
            </div>
            {/* Body — provider glyph + amber count line, outcome statement, italic
                subline. The count line carries "Deleted in <Provider>" so the
                statement just states the outcome (no triple "Deleted in Google"). */}
            <div style={{ padding: '20px', textAlign: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 12 }}>
                <ProviderGlyph provider={emailUser?.provider} size={15} style={{ marginTop: -1 }} />
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--warning)', letterSpacing: '.3px' }}>
                  {googleDelCount} Contact{googleDelCount !== 1 ? 's' : ''} Deleted in {providerName(emailUser?.provider)}
                </span>
              </div>
              <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5, marginBottom: 10 }}>
                {googleDelCount === 1 ? 'This contact in the CRM was' : 'These contacts in the CRM were'} moved to the Recycle Bin.
              </div>
              <div style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic', lineHeight: 1.5 }}>
                You can restore {googleDelCount === 1 ? 'it' : 'them'} for 30 days, then {googleDelCount === 1 ? 'it’s' : 'they’re'} permanently deleted.
              </div>
            </div>
            {/* Footer — two equal-width buttons: open the bin, or OK (dismiss, same
                as the X). Recycle Bin hovers the standard amber (--warning) with white
                text (matches the toolbar bin button); OK hovers purple. */}
            <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 12px 12px', padding: '0 20px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <button onClick={() => { setGoogleDelCount(null); enterBin(); }} style={{ height: 32, width: 94, padding: 0, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#a0a8b8', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--warning)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--warning)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; }}>Recycle Bin</button>
              <button onClick={() => setGoogleDelCount(null)} style={{ height: 32, width: 94, padding: 0, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#a0a8b8', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s' }}
                onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; }}>OK</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Source options — small fixed list ported from the original's IS
// array in crm/js/data.js. Source list will be data-driven once the
// backend exposes a /sources endpoint.
const SOURCE_OPTIONS = [
  'Zillow', 'Referral', 'Website', 'LinkedIn',
  'Open House', 'Realtor.com', 'Social Media', 'Cold Call',
];

