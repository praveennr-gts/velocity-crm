"use client";
// ContactDetail — shape-correct port of crm/js/detail-page.jsx
// (~832 lines in the original; ~350 here). Same hero header, same
// tab strip, same dark-navy theme. Only the Contact and Activity
// tabs render full content this commit; the other 8 tabs show a
// polished placeholder so they're navigable and don't 404.
//
// Route: /contacts/:id
//
// What's preserved verbatim:
//  • Dark navy hero (#1a2029) with avatar, name, status pill,
//    source pill, types multi-pill — same byte-for-byte styles
//  • DTABS strip (Contact/Activity/Listings/Portfolio/Events/Tasks/
//    Tags/Notes/Campaigns/Deals) with the .dp-tab CSS classes
//    already present in global.css
//  • Contact tab field rows (.dp-frow / .dp-flbl / .dp-fval) —
//    rendered as READ-ONLY for now (the original's inline editors
//    span hundreds of lines; the full port lands later)
//  • Activity tab — table styled the same as the original, lists
//    the contact's activities sorted desc by dt|d
//
// What's DEFERRED (per-tab):
//  • Listings tab → "ports next"
//  • Portfolio tab → "ports next"
//  • Events / Tasks / Tags / Notes / Campaigns / Deals → same
//  • Inline editing on Contact tab fields → uses readonly text
//  • Hero status / type / source dropdowns → display only
//  • Multi-person sub-people switcher in hero → display only
//
// IMPORTANT: clicking a contact's name anywhere in the app should
// route here. The shell (TopNav + PageToolbar) stays around the
// page so the user can navigate back.

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useParams } from "next/navigation";
import { useRouter, usePathname } from "next/navigation";;
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ic, ActIc } from '@/components/crm/Ic';
import PhI from '@/components/crm/PhI';
import Toast from '@/components/crm/Toast';
import ActivityModal, { type ActivityRecord } from '@/components/crm/modals/ActivityModal';
import ManageListModal from '@/components/crm/modals/ManageListModal';
import ManageTypeSourceModals from '@/components/crm/modals/ManageTypeSourceModals';
import ContactForm, { type ContactFormResult } from '@/components/crm/modals/ContactForm';
import EmailComposer, { type EmailActivityRecord } from '@/components/crm/modals/EmailComposer';
import MoveContactModal, { type MoveResult } from '@/components/crm/modals/MoveContactModal';
import DeleteContactModal, { type DeleteResult } from '@/components/crm/modals/DeleteContactModal';
import AV from '@/components/crm/AV';
import Tip from '@/components/crm/Tip';
import { TXT, TXTSUB, TXTNAME, STATUSES, TYPES } from '@/lib/crm/constants';
import { fmtD, sColor, groupAvatarColors } from '@/lib/crm/helpers';
import { vApi, vDotnetApi, type ApiTask, type ApiDeal, type ApiContactNote, type ApiContactCampaign } from '@/lib/crm/client';
import { SEED_CONTACTS, SEED_ACTIVITIES } from '@/lib/crm/seedData';
import { useSyncedEmails } from '@/lib/crm/useSyncedEmails';
import { pushActivityCreate, type CalActivityish } from '@/lib/crm/calendarSync';
import type { ContactRow, ActivityRow } from '@/components/crm/dashboard/ScheduleSection';
import { ListingsTab, PortfolioTab } from './ListingsTab';
import { ListingsToolbar, type RangeVal } from './ListingsToolbar';
import EventsTab from '@/components/crm/contact/EventsTab';
import TagsTab from '@/components/crm/contact/TagsTab';

const SOURCE_OPTIONS = [
  'Zillow', 'Referral', 'Website', 'LinkedIn',
  'Open House', 'Realtor.com', 'Social Media', 'Cold Call',
];

// ── Birthday formatters ────────────────────────────────────
// Ported verbatim from crm/js/detail-page.jsx. Storage format is
// "YYYY-MM-DD"; the field displays + edits as "MM/DD/YY". parseBday
// converts a typed "M/D/YY" (or with dashes) back to storage form,
// expanding 2-digit years (>50 → 19xx, else 20xx).
const fmtBday = (v: string): string => {
  const m = v.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? m[2] + '/' + m[3] + '/' + m[1].slice(2) : v;
};
const editBday = fmtBday;
const parseBday = (v: string): string => {
  const m = v.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (!m) return v;
  const yr = m[3].length === 2 ? (parseInt(m[3], 10) > 50 ? '19' : '20') + m[3] : m[3];
  return yr + '-' + m[1].padStart(2, '0') + '-' + m[2].padStart(2, '0');
};

// Tab definitions — mirrors DTABS in crm/js/data.js
const DTABS: Array<{ key: string; label: string; icon: string }> = [
  { key: 'contact',    label: 'Contact',    icon: 'TabUser' },
  { key: 'activity',   label: 'Activity',   icon: 'TabList' },
  { key: 'listings',   label: 'Listings',   icon: 'TabSearch' },
  { key: 'portfolio',  label: 'Portfolio',  icon: 'TabHome' },
  { key: 'events',     label: 'Events',     icon: 'TabCalendar' },
  { key: 'tasks',      label: 'Tasks',      icon: 'TabCheck' },
  { key: 'tags',       label: 'Tags',       icon: 'TabTag' },
  { key: 'notes',      label: 'Notes',      icon: 'TabNote' },
  { key: 'campaigns',  label: 'Campaigns',  icon: 'TabCampaign' },
  { key: 'deals',      label: 'Deals',      icon: 'TabDeals' },
];

type ActionKey = 'call' | 'tour' | 'meeting' | 'sms' | 'task';

function useContactById(id?: string) {
  return useQuery({
    enabled: !!id,
    queryKey: ['contact', id],
    queryFn: async (): Promise<{ contact: ContactRow | null; activities: ActivityRow[] }> => {
      if (!id) return { contact: null, activities: [] };
      // Try the real backend first. Fall back to seed when 404s or
      // empty — same pattern as Dashboard.
      try {
        const [c, acts] = await Promise.all([
          vApi.getContact(id),
          vApi.getActivities({ contactId: id, limit: 200 }),
        ]);
        const data = (acts as { data?: ActivityRow[] }).data ?? [];
        if (c) return { contact: c as ContactRow, activities: data };
      } catch {
        // fall through
      }
      // Seed fallback
      const sc = SEED_CONTACTS.find((x) => x.id === id);
      const sa = SEED_ACTIVITIES[id] || [];
      return { contact: sc || null, activities: sa };
    },
  });
}

export default function ContactDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const pathname = usePathname();
  // Scroll-to-person: when the list view's group popup links to a specific
  // person, it navigates with { state: { scrollToPerson } }. We snapshot that
  // id once into a ref (so a later refetch / re-render can't re-trigger it),
  // pad the people column with 50vh of bottom space so even the last person
  // can reach the top, then smooth-scroll that card to 28px below the scroll
  // container's top — matching detail-page.jsx lines 514/517-518.
  const scrollToPersonRef = useRef<string | null>(
    (location.state as { scrollToPerson?: string } | null)?.scrollToPerson ?? null,
  );
  const [scrollPad, setScrollPad] = useState<boolean>(() => !!scrollToPersonRef.current);
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['contact', id] });
  const { data, isLoading } = useContactById(id);
  const [tab, setTab] = useState<string>('contact');
  const [actModal, setActModal] = useState<{ action: ActionKey } | null>(null);
  // Unified delete modal (matches old detail-page's single DeleteContactModal
  // that handles individual / secondary / primary modes). `delModal` holds the
  // person whose delete was triggered (or null for the hero "Delete Contact"
  // button on a single-person contact). The modal computes its own mode.
  const [delModal, setDelModal] = useState<{ person: GroupPerson | null } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [extraActs, setExtraActs] = useState<ActivityRow[]>([]);
  const [editOpen, setEditOpen] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [overlay, setOverlay] = useState<Partial<ContactRow>>({});
  // Listings-tab filter state — owned here, threaded into <ListingsToolbar>
  // and <ListingsTab>, mirroring DetailPage in crm/js/detail-page.jsx:567.
  const [priceF, setPriceF] = useState<RangeVal>('');
  const [bedsF, setBedsF] = useState('');
  const [bathsF, setBathsF] = useState('');
  const [sqftF, setSqftF] = useState<RangeVal>('');
  const [acresF, setAcresF] = useState<RangeVal>('');
  const [typeF, setTypeF] = useState<string[]>([]);
  const [amenitiesF, setAmenitiesF] = useState<string[]>([]);
  const [listingLocations, setListingLocations] = useState<string[]>(['New York City']);
  // Multi-person ("group") state — only used when c.people.length > 1
  type GroupPerson = { id: string; name: string; email?: string; phone1?: string; role?: string };
  const [movePerson, setMovePerson] = useState<GroupPerson | null>(null);
  // Editable relationship list for the per-person role menu's "Manage"
  // footer — local-only (not persisted), matching detail-page.jsx's
  // `roles` state. `showManageRoles` toggles the Manage Relationships modal.
  const [roles, setRoles] = useState<string[]>(() => [...DEFAULT_RELATIONSHIPS]);
  const [showManageRoles, setShowManageRoles] = useState(false);
  // FLIP reorder animation — when a person's role changes (e.g. promoted
  // to Primary), the people cards re-sort Primary-first and slide into
  // their new positions. capturePositions() snapshots current card rects
  // before the change; the useLayoutEffect below animates the delta after
  // the re-render. Matches detail-page.jsx lines 509-513.
  const peopleContainerRef = useRef<HTMLDivElement | null>(null);
  const prevRects = useRef<Record<string, DOMRect>>({});
  // The card order at capture time. Because the reorder lands asynchronously
  // (after vApi + React Query refetch), the layout effect runs on intermediate
  // re-renders too. We only animate — and only discard the snapshot — once the
  // DOM order actually differs from what we captured; otherwise we keep waiting.
  const prevOrder = useRef<string>('');
  const readOrder = () => {
    if (!peopleContainerRef.current) return '';
    return Array.from(peopleContainerRef.current.querySelectorAll<HTMLElement>('[data-pid]'))
      .map((c) => c.dataset.pid || '').join('|');
  };
  const capturePositions = () => {
    if (!peopleContainerRef.current) return;
    const cards = peopleContainerRef.current.querySelectorAll<HTMLElement>('[data-pid]');
    const r: Record<string, DOMRect> = {};
    cards.forEach((c) => { if (c.dataset.pid) r[c.dataset.pid] = c.getBoundingClientRect(); });
    prevRects.current = r;
    prevOrder.current = readOrder();
  };
  useLayoutEffect(() => {
    const prev = prevRects.current;
    if (!Object.keys(prev).length || !peopleContainerRef.current) return;
    // Order unchanged yet → this is an intermediate render (e.g. React Query
    // toggling isFetching before fresh data arrives). Keep the snapshot.
    if (readOrder() === prevOrder.current) return;
    const cards = peopleContainerRef.current.querySelectorAll<HTMLElement>('[data-pid]');
    cards.forEach((c) => {
      const pid = c.dataset.pid;
      const old = pid ? prev[pid] : undefined;
      if (!old) return;
      const nw = c.getBoundingClientRect();
      const dy = old.top - nw.top;
      if (Math.abs(dy) < 2) return;
      c.style.transform = 'translateY(' + dy + 'px)';
      c.style.transition = 'none';
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          c.style.transition = 'transform .35s ease';
          c.style.transform = '';
        });
      });
    });
    prevRects.current = {};
    prevOrder.current = '';
  });
  // Scroll-to-person: once the contact's data has loaded and the people cards
  // are in the DOM, smooth-scroll the targeted person's card to 28px below the
  // scroll container's top, then clear the request. Keyed on `data` (not a
  // fixed timer like detail-page.jsx line 514) because our contact arrives via
  // React Query and may resolve async. Placed here — above the loading/early
  // returns — so the hook order stays stable across renders.
  useEffect(() => {
    const pid = scrollToPersonRef.current;
    if (!pid || !peopleContainerRef.current) return;
    const t = setTimeout(() => {
      const container = peopleContainerRef.current;
      const el = container?.querySelector<HTMLElement>('[data-pid="' + pid + '"]');
      if (!el) { setScrollPad(false); scrollToPersonRef.current = null; return; }
      scrollToPersonRef.current = null;
      let sp: HTMLElement | null = el.parentElement;
      while (sp) {
        const s = getComputedStyle(sp);
        if (s.overflow === 'auto' || s.overflowY === 'auto' || s.overflow === 'scroll' || s.overflowY === 'scroll') break;
        sp = sp.parentElement;
      }
      if (sp) {
        // 28px top margin — matches the scroll container's side padding and
        // the inter-card gap (both 28px), so the targeted card lands with the
        // same breathing room on top as the cards have left/right. With gap ==
        // margin, the previous card's body bottom lands exactly at the top edge
        // (hidden); only its near-invisible 0.04-alpha shadow could graze it.
        const offset = el.getBoundingClientRect().top - sp.getBoundingClientRect().top + sp.scrollTop - 28;
        sp.scrollTo({ top: offset, behavior: 'smooth' });
      } else {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
    return () => clearTimeout(t);
  }, [id, data]);
  // Editable Type / Source lists for the hero dropdowns' "Manage" footer.
  // Seeded from the constants; local-only (not persisted to the backend),
  // matching detail-page.jsx's localTypes/localSources. `manageField`
  // tracks which ManageListModal is open ('types' | 'sources' | null).
  const [localTypes, setLocalTypes] = useState<string[]>(() => [...TYPES]);
  const [localSources, setLocalSources] = useState<string[]>(() => [...SOURCE_OPTIONS]);
  const [manageField, setManageField] = useState<'types' | 'sources' | null>(null);
  // Alphabetical (case-insensitive) views for the dropdowns + manage modals.
  const alpha = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' });
  const typesSorted = [...localTypes].sort(alpha);
  const sourcesSorted = [...localSources].sort(alpha);
  // Other contacts (for MoveContactModal target picker) — fetched once
  // and reused across modal opens. Filtered later (after c is computed)
  // to exclude the current contact itself.
  const { data: allContactsData } = useQuery({
    queryKey: ['contacts', 'list', 'minimal'],
    enabled: !!id,
    queryFn: async () => {
      const r = await vApi.getContacts({ from: 0, to: 500 });
      return r.items as Array<{ id: string; name: string; company?: string; displayAs?: string; people?: unknown[] }>;
    },
  });
  // Merge the local overlay so edits show up immediately.
  const baseC = data?.contact;
  const c = baseC ? ({ ...baseC, ...overlay } as ContactRow) : null;
  const allActs = data?.activities ?? [];

  // Provider correspondence for the Activity tab — fetched (cached) from
  // the connected mailbox, merged display-only into the timeline below.
  const { syncedEmails } = useSyncedEmails(
    c as { id: string; name?: string; email?: string | null; people?: Array<{ name?: string; email?: string | null }> | null } | null,
    tab === 'activity',
  );

  if (isLoading) {
    return <div style={{ padding: 40, color: TXTSUB, fontSize: 13 }}>Loading…</div>;
  }
  if (!c) {
    return (
      <div style={{ padding: 40, color: TXTSUB, fontSize: 13 }}>
        <h2 style={{ marginBottom: 8, color: TXTNAME }}>Contact not found</h2>
        <p><a href="#/contacts" onClick={(e) => { e.preventDefault(); router.push('/contacts'); }} style={{ color: '#5a52e0', cursor: 'pointer' }}>← Back to Contacts</a></p>
      </div>
    );
  }

  const dispName = c.displayAs === 'company' && c.company ? c.company : c.name;
  const cStatus = (c as { status?: string }).status || '';
  const cTypes = ((c as { types?: string[] }).types) || [];
  const cSource = (c as { source?: string }).source || '';
  const cEmail = (c as { email?: string }).email || '';
  const cPhone1 = (c as { phone1?: string }).phone1 || '';
  const cPhone1Type = (c as { phone1Type?: string }).phone1Type || 'mobile';
  const cPhone2 = (c as { phone2?: string }).phone2 || '';
  const cPhone2Type = (c as { phone2Type?: string }).phone2Type || 'office';
  const cAddress = (c as { address?: string }).address || '';
  const cCity = (c as { city?: string }).city || '';
  const cState = (c as { state?: string }).state || '';
  const cZip = (c as { zip?: string }).zip || '';
  const cCountry = (c as { country?: string }).country || '';
  const cCompany = (c as { company?: string }).company || '';
  const cTitle = (c as { title?: string }).title || '';
  const cBirthday = (c as { birthday?: string }).birthday || '';

  const onQuickAction = (_c: ContactRow, action: 'email' | 'call' | 'tour' | 'meeting' | 'sms' | 'task') => {
    if (action === 'email') { setEmailOpen(true); return; }
    setActModal({ action });
  };
  // Persist a single field edit. Optimistic update via the local
  // overlay; PATCH /contacts/:id on the wire; refresh on success.
  // No success toast — the row updates inline so the agent already has
  // confirmation. Errors still surface via toast.
  const saveField = async (field: string, next: string) => {
    if (!c) return;
    setOverlay((p) => ({ ...p, [field]: next } as Partial<ContactRow>));
    try { await vApi.updateContact(c.id, { [field]: next }); refresh(); }
    catch (e) { setToastMsg('Save failed: ' + (e instanceof Error ? e.message : '')); }
  };
  // Clear the "removed at provider" flag once the agent has acknowledged it
  // (the "act on it" path for §9 — the CRM contact stays either way).
  const clearProviderRemoved = async () => {
    if (!c) return;
    setOverlay((p) => ({ ...p, providerRemovedAt: null } as Partial<ContactRow>));
    try { await vApi.updateContact(c.id, { providerRemovedAt: null }); refresh(); setToastMsg('Cleared "removed at provider"'); }
    catch (e) { setToastMsg('Failed: ' + (e instanceof Error ? e.message : '')); }
  };
  const handleActivitySaved = async (rec: ActivityRow & { cid: string }) => {
    setExtraActs((p) => [rec, ...p]);
    setToastMsg(`${rec.t} ${(rec.sub || '').toLowerCase()} — logged`);
    try {
      const created = await vApi.createActivity(rec);
      setExtraActs((p) => p.filter((a) => a.id !== rec.id));
      // Best-effort calendar push (planned Call/Tour/Meeting/Task) — the
      // server id goes along so the provider event id writes back to the
      // right row. Surfaces a toast only when access is the problem.
      void pushActivityCreate(
        { ...rec, id: (created as { id?: string })?.id ?? rec.id } as CalActivityish,
        c,
      ).then((note) => { if (note) setToastMsg(note); });
      // A logged Task also becomes a real task so it appears in the Tasks tab.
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
  // ── Unified delete handler ────────────────────────────────────────
  // DeleteContactModal emits one of three action objects (matching the
  // old cells.jsx DeleteContactModal). We dispatch each to the API here:
  //   • deleteContact   — drop the whole contact, navigate back to list
  //   • deletePerson    — remove a single sub-person from the group
  //   • transferPrimary — promote a new Primary, then delete the old one
  const handleDeleteResult = async (r: DeleteResult) => {
    if (!c) return;
    setDelModal(null);
    try {
      if (r.action === 'deleteContact') {
        setToastMsg('Contact deleted');
        await vApi.deleteContact(r.contactId);
        queryClient.invalidateQueries({ queryKey: ['dashboard', 'data'] });
        queryClient.invalidateQueries({ queryKey: ['contacts', 'list'] });
        setTimeout(() => router.push('/contacts', { replace: true }), 600);
      } else if (r.action === 'deletePerson') {
        setToastMsg('Contact removed');
        await vApi.deletePerson(r.personId);
        refresh();
        queryClient.invalidateQueries({ queryKey: ['contacts', 'list'] });
      } else if (r.action === 'transferPrimary') {
        setToastMsg('Primary deleted');
        // Two writes: promote the new primary, then delete the old one.
        await vApi.updatePerson(r.newPrimaryId, { role: 'Primary', sortOrder: 0 });
        if (r.oldPrimaryId) await vApi.deletePerson(r.oldPrimaryId);
        refresh();
        queryClient.invalidateQueries({ queryKey: ['contacts', 'list'] });
      }
    } catch (e) { setToastMsg('Delete failed: ' + (e instanceof Error ? e.message : '')); }
  };
  // From MoveContactModal — either makes the person standalone (new
  // contact) or moves them to an existing target contact.
  const handleMoveResult = async (r: MoveResult) => {
    setMovePerson(null);
    try {
      if (r.action === 'makeStandalone') {
        // Create a new contact whose primary is this person, then update
        // the person's contactId to the new contact id and role to Primary.
        const newContact = await vApi.createContact({
          name: r.person.name,
          email: r.person.email,
          phone1: r.person.phone1,
          displayAs: 'individual',
        });
        const newId = (newContact as { id: string }).id;
        await vApi.updatePerson(r.person.id, { contactId: newId, role: 'Primary', sortOrder: 0 });
        setToastMsg(`${r.person.name} is now standalone`);
      } else if (r.action === 'moveToContact' && r.targetContactId) {
        await vApi.updatePerson(r.person.id, {
          contactId: r.targetContactId,
          role: 'Family Member',
        });
        setToastMsg(`${r.person.name} moved`);
      }
      // When the moved person was the group's Primary (3+ group), promote
      // the chosen remaining person to Primary in the source contact.
      if (r.newPrimaryId) {
        await vApi.updatePerson(r.newPrimaryId, { role: 'Primary' });
      }
      refresh();
      queryClient.invalidateQueries({ queryKey: ['contacts', 'list'] });
    } catch (e) { setToastMsg('Move failed: ' + (e instanceof Error ? e.message : '')); }
  };

  // Timeline = persisted activities + provider correspondence. Synced
  // rows dedup against persisted ones by id AND by externalId — an email
  // sent through the composer is persisted with the provider msgId, so
  // it must not show twice when the same message comes back in a fetch.
  const persistedActs = [...extraActs, ...allActs];
  const seenActIds = new Set(persistedActs.map((a) => a.id));
  const seenExternalIds = new Set(
    persistedActs.map((a) => (a as { externalId?: string | null }).externalId).filter(Boolean) as string[],
  );
  const acts = [
    ...persistedActs,
    ...syncedEmails.filter((e) => !seenActIds.has(e.id) && !seenExternalIds.has(e.msgId)) as unknown as ActivityRow[],
  ].sort((a, b) => {
    const ad = a.dt || a.d || '';
    const bd = b.dt || b.d || '';
    return bd.localeCompare(ad);
  });

  const ini = (c.name || '').split(' ').map((w) => w[0] || '').join('').slice(0, 2).toUpperCase() || '?';

  // Multi-person rendering — when the contact has 2+ people, the
  // Contact tab body renders ONE 3-column card per person instead
  // of just the parent contact's card.
  // Primary first, then the rest alphabetical by name — matches the
  // ordering detail-page.jsx applies after every role change so the
  // FLIP animation has a stable target order to slide cards into.
  const people = (() => {
    const arr = ((c as { people?: GroupPerson[] }).people) || [];
    const pri = arr.filter((p) => p.role === 'Primary');
    const rest = arr.filter((p) => p.role !== 'Primary').sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    return [...pri, ...rest];
  })();
  const isGroup = people.length > 1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
      {/* ── Compact dark gradient header (wrapped in #354560 panel so
           the tab strip's gap:1 separators show that color, matching
           detail-page.jsx) ───────────────────────────────────── */}
      <div style={{ background: '#354560', flexShrink: 0, borderTop: 'none' }}>
      <div style={{
        background: 'linear-gradient(to bottom, #1a2029, #354560)',
        padding: '34px 22px 34px',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,.08)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', width: '100%' }}>
          {/* Left: back arrow + avatar + name */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1 }}>
            <div onClick={() => { if (location.key && location.key !== 'default') router.push(-1); else nav('/contacts'); }} style={{
              width: 28, height: 28, borderRadius: 6,
              background: '#262626', border: '1px solid #454545',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              cursor: 'pointer', color: 'rgba(255,255,255,.5)',
              transition: 'all .15s', flexShrink: 0,
            }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#000'; e.currentTarget.style.color = '#FFD24A'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = '#262626'; e.currentTarget.style.color = 'rgba(255,255,255,.5)'; }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="11 17 6 12 11 7" />
                <polyline points="18 17 13 12 18 7" />
              </svg>
            </div>
            <div style={{
              width: 46, height: 46, borderRadius: '50%',
              background: 'rgba(255,255,255,.10)',
              border: '1.5px solid rgba(255,255,255,.15)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 14, fontWeight: 700, color: 'rgba(255,255,255,.7)',
              flexShrink: 0,
            }}>{ini}</div>
            <div>
              <div style={{ fontSize: 18, fontWeight: 700, color: '#fff', lineHeight: 1, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span>{dispName}</span>
                {isGroup && (
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: 4,
                    fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,.6)',
                    lineHeight: 1,
                  }}>
                    <Ic name="UsersFilled" size={15} />
                    {people.length}
                  </span>
                )}
                {(c as { providerRemovedAt?: string | null }).providerRemovedAt && (
                  <span
                    onClick={clearProviderRemoved}
                    title="This contact's record was deleted in your connected provider. The CRM contact was kept. Click to clear the flag."
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 5,
                      fontSize: 9.5, fontWeight: 700, letterSpacing: '.05em', textTransform: 'uppercase',
                      color: '#fff', background: 'rgba(239,68,68,.85)', borderRadius: 4,
                      padding: '3px 7px', cursor: 'pointer', lineHeight: 1,
                    }}
                  >
                    Removed at provider
                    <span style={{ fontSize: 12, opacity: 0.85 }}>×</span>
                  </span>
                )}
              </div>
              {c.displayAs === 'company' && c.company && c.name !== c.company && (
                <div style={{ fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,.55)', marginTop: 4 }}>{c.name}</div>
              )}
            </div>
          </div>

          {/* Center: Status / Type / Source dropdowns */}
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, flexShrink: 0 }}>
            <HeroDropdown
              label="Status" value={cStatus || '—'} dotColor={sColor(cStatus)} dotFn={sColor}
              options={[...STATUSES]}
              onSelect={(v) => saveField('status', v === 'None' ? '' : v)}
            />
            <HeroDropdown
              label="Type" multi selected={cTypes} options={typesSorted}
              onToggle={(v) => {
                const next = cTypes.includes(v) ? cTypes.filter((x) => x !== v) : [...cTypes, v];
                saveField('types' as never, next as never);
              }}
              onManage={() => setManageField('types')}
            />
            <HeroDropdown
              label="Source" value={cSource || '—'}
              options={sourcesSorted}
              onSelect={(v) => saveField('source', v === 'None' ? '' : v)}
              onManage={() => setManageField('sources')}
            />
            {/* Last Action pill — always rendered. Surfaces the most
                recent logged activity, or falls back to a "Created ·
                <date>" stamp (lastContact then created) when the contact
                has no logged activities. Matches detail-page.jsx's hero. */}
            {(() => {
              const la = acts[0];
              const cc = c as { lastContact?: string; created?: string };
              const fallbackDate: string = cc.lastContact || cc.created || '';
              const laD: string = la ? (la.dt || la.d || '') : '';
              const valueText = la
                ? `${la.t} · ${fmtD(laD)}`
                : (fallbackDate ? `Created · ${fmtD(fallbackDate)}` : '—');
              const heroIcon = la
                ? <ActIc type={la.t} size={14} dark style={{ color: 'rgba(255,255,255,.7)' }} />
                : (fallbackDate ? <ActIc type="Created" size={14} dark style={{ color: 'rgba(255,255,255,.7)' }} /> : null);
              return (
                <HeroDropdown
                  label="Last Action"
                  value={valueText}
                  icon={heroIcon}
                  centered
                  readOnly
                />
              );
            })()}
          </div>

          {/* Right: action buttons + nav arrows */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1, justifyContent: 'flex-end' }}>
            {([
              ['email', 'Email', 'Email'],
              ['call',  'Call',  'Call'],
              ['tour',  'Tour',  'Tour'],
              ['meeting','Meeting','Meeting'],
              ['sms',   'Text',  'Text'],
              ['task',  'Task',  null],
            ] as const).map(([key, tt, actType]) => (
              <HeroActBtn key={key} label={tt} onClick={() => onQuickAction(c, key as never)} icon={
                actType
                  ? <ActIc type={actType} size={14} dark style={{ color: 'currentColor' }} />
                  : <Ic name="CheckSquare" size={14} />
              } />
            ))}
            {/* Divider */}
            <div style={{ width: 1, height: 22, background: 'rgba(255,255,255,.12)', margin: '0 4px' }} />
            {/* Edit + Delete */}
            <HeroActBtn label="Edit" onClick={() => setEditOpen(true)} icon={<Ic name="Edit" size={13} />} />
            <HeroActBtn label="Delete" onClick={() => setDelModal({ person: isGroup ? (people.find((p) => p.role === 'Primary') || null) : null })} icon={<Ic name="Trash" size={13} />} />
          </div>
        </div>
      </div>

      {/* ── Dark tab strip (.dp-tabs class from global.css) ──── */}
      <div className="dp-tabs" style={{ background: 'transparent', borderBottom: 'none', gap: 1, paddingBottom: 1 }}>
        {DTABS.map((t) => {
          const active = tab === t.key;
          return (
            <div
              key={t.key}
              className={'dp-tab' + (active ? ' active' : '')}
              style={{ background: active ? '#1a1a1a' : '#262626', borderRight: 'none' }}
              onClick={() => setTab(t.key)}
            >
              <Ic name={t.icon} size={15} />
              {t.label}
            </div>
          );
        })}
      </div>
      </div>

      {/* Listings filter toolbar band — sits above the tab body, only on the
          Listings tab (mirrors crm/js/detail-page.jsx:730). */}
      {tab === 'listings' && (
        <ListingsToolbar
          listingLocations={listingLocations} setListingLocations={setListingLocations}
          priceF={priceF} setPriceF={setPriceF}
          bedsF={bedsF} setBedsF={setBedsF}
          bathsF={bathsF} setBathsF={setBathsF}
          typeF={typeF} setTypeF={setTypeF}
          sqftF={sqftF} setSqftF={setSqftF}
          amenitiesF={amenitiesF} setAmenitiesF={setAmenitiesF}
          acresF={acresF} setAcresF={setAcresF}
        />
      )}

      {/* Tab body */}
      <div style={(tab === 'listings' || tab === 'portfolio' || tab === 'events' || tab === 'tags' || tab === 'tasks')
        ? { flex: 1, overflow: 'hidden', padding: 0, display: (tab === 'listings' || tab === 'events' || tab === 'tags' || tab === 'tasks') ? 'flex' : 'block', flexDirection: 'column', minHeight: 0 }
        : { flex: 1, overflow: 'auto', padding: '28px 28px' }}>
        {tab === 'contact' && isGroup && (() => {
          // Force-distinct avatar colors within the group so two
          // siblings can never collide on the same palette slot (the
          // 10-color identity hash has ~28% collision rate for a
          // 3-person group). Primary goes first so its color stays
          // closest to its natural hash. See groupAvatarColors in
          // lib/helpers.
          const groupColors = groupAvatarColors(people.map((p) => p.name));
          return (
          <div ref={peopleContainerRef} style={{ display: 'flex', flexDirection: 'column', gap: 28, paddingBottom: scrollPad ? '50vh' : 0 }}>
            {/* Multi-person rendering — one 3-column card row per
                person in the group, ordered with Primary first.
                Each row gets a role badge + per-person 3-dot menu.
                The data-pid wrapper is what the FLIP animation tracks. */}
            {people.map((p, i) => (
              <div key={p.id} data-pid={p.id}>
              <PersonGroupCard
                person={p}
                avatarColor={groupColors[i]}
                contactDisplayAs={c.displayAs}
                contactCompany={cCompany}
                contactCity={cCity}
                contactState={cState}
                contactZip={cZip}
                contactCountry={cCountry}
                contactAddress={cAddress}
                roles={roles}
                onManageRoles={() => setShowManageRoles(true)}
                onMove={() => setMovePerson(p)}
                onDelete={() => setDelModal({ person: p })}
                onRoleChange={async (personId, newRole) => {
                  // Snapshot positions BEFORE the reorder so the FLIP
                  // effect can animate the cards into their new order.
                  capturePositions();
                  try {
                    // Promoting someone to Primary demotes the current
                    // Primary to "Other" — a group has exactly one Primary
                    // (matches detail-page.jsx onRoleChange line 512).
                    if (newRole === 'Primary') {
                      const cur = people.find((pp) => pp.role === 'Primary' && pp.id !== personId);
                      if (cur) await vApi.updatePerson(cur.id, { role: 'Other' });
                    }
                    await vApi.updatePerson(personId, { role: newRole });
                    refresh();
                  } catch (e) { setToastMsg('Update failed: ' + (e instanceof Error ? e.message : '')); }
                }}
                onSavePerson={async (personId, body) => {
                  try {
                    await vApi.updatePerson(personId, body);
                    refresh();
                  } catch (e) { setToastMsg('Save failed: ' + (e instanceof Error ? e.message : '')); }
                }}
                onToggleDisplayAs={p.role === 'Primary' ? () => {
                  // Toggle contact-level displayAs between person and company.
                  // Only the Primary's card surfaces this control (matches
                  // the original — displayAs is a contact setting that
                  // gates whether the parent contact reads as "Aaron
                  // Bennett" (person) or "Bennett Architects" (company)).
                  const next = c.displayAs === 'company' ? 'person' : 'company';
                  saveField('displayAs', next);
                } : undefined}
              />
              </div>
            ))}
          </div>
          );
        })()}
        {tab === 'contact' && !isGroup && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 24 }}>
            {/* ── Card 1: Identity ─────────────────────────────── */}
            <div style={CARD_WRAP}>
              <div style={HDR_BAR}>
                <div style={{
                  width: 30, height: 30, borderRadius: '50%',
                  background: '#fff', border: '1.5px solid #d5d9e2',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 10, fontWeight: 700, color: '#a0a8b8', marginRight: 8,
                  lineHeight: 1, flexShrink: 0,
                }}>{ini}</div>
                <span style={HDR_LBL}>{(dispName || 'New Contact').toUpperCase()}</span>
              </div>
              <CardRow bg="#fff"      label="Name"     value={c.name}     onSave={(v) => saveField('name', v)} />
              <CardRow bg="#f9fafb"   label="Company"  value={cCompany}   onSave={(v) => saveField('company', v)} />
              <CardRow bg="#fff"      label="Title"    value={cTitle}     onSave={(v) => saveField('title', v)} />
              <CardRow bg="#f9fafb"   label="Birthday" value={cBirthday}  onSave={(v) => saveField('birthday', v)} displayFmt={fmtBday} editFmt={editBday} parseFmt={parseBday} placeholder="00/00/00" last />
            </div>
            {/* ── Card 2: Connect ──────────────────────────────── */}
            <div style={CARD_WRAP}>
              <div style={HDR_BAR}>
                <Ic name="Share2" size={13} style={{ color: '#94a3b8', marginRight: 6 }} />
                <span style={HDR_LBL}>Connect</span>
              </div>
              <CardRow bg="#fff"      label="Phone 1"  value={cPhone1}  onSave={(v) => saveField('phone1', v)}
                       adornment={<PhI type={cPhone1Type} />} placeholder="(000) 000-0000" />
              <CardRow bg="#f9fafb"   label="Phone 2"  value={cPhone2}  onSave={(v) => saveField('phone2', v)}
                       adornment={<PhI type={cPhone2Type} />} placeholder="(000) 000-0000" />
              <CardRow bg="#fff"      label="Email"    value={cEmail}   onSave={(v) => saveField('email', v)}
                       adornment={<MailRowIcon />} placeholder="name@email.com" />
              {(() => {
                const sType = ((c as { socialType?: SocialType }).socialType || 'website') as SocialType;
                const cycleSocialType = () => {
                  const idx = SOCIAL_TYPES.indexOf(sType);
                  saveField('socialType', SOCIAL_TYPES[(idx + 1) % SOCIAL_TYPES.length]);
                };
                return (
                  <CardRow bg="#f9fafb" label="Social"
                           value={(c as { social?: string }).social || ''}
                           onSave={(v) => saveField('social', v)}
                           adornment={<ClickableSocialIcon type={sType} onClick={cycleSocialType} />}
                           placeholder={SOCIAL_PLACEHOLDERS[sType]} last />
                );
              })()}
            </div>
            {/* ── Card 3: Address ──────────────────────────────── */}
            <div style={CARD_WRAP}>
              <div style={HDR_BAR}>
                <Ic name="Home" size={13} style={{ color: '#94a3b8', marginRight: 6 }} />
                <span style={HDR_LBL}>Address</span>
              </div>
              <CardRow bg="#fff"    label="Street"    value={cAddress}  onSave={(v) => saveField('address', v)} placeholder="Street" />
              <CardRow bg="#f9fafb" label="City"      value={cCity}     onSave={(v) => saveField('city', v)}    placeholder="City" />
              <CardRow bg="#fff"    label="State Zip" value={`${cState || ''}${cState && cZip ? ' ' : ''}${cZip || ''}`}
                       onSave={(v) => {
                         // Split on whitespace — first chunk = state, rest = zip.
                         // Single-input convenience; the original splits state/zip
                         // into two autoWidth fields. Both behaviors save via the
                         // same PATCH /contacts/:id call.
                         const parts = v.trim().split(/\s+/);
                         saveField('state', parts[0] || '');
                         saveField('zip', parts.slice(1).join(' '));
                       }} placeholder="State Zip" />
              <CardRow bg="#f9fafb" label="Country"   value={cCountry}  onSave={(v) => saveField('country', v)} placeholder="Select" last />
            </div>
          </div>
        )}

        {tab === 'activity' && <ActivityTab activities={acts} />}

        {tab === 'notes' && (
          <NotesTab contactId={c.id} onToast={setToastMsg} />
        )}

        {tab === 'tasks' && (
          <TasksTab contactId={c.id} contactName={(c as ContactRow).name || 'Contact'} onToast={setToastMsg} />
        )}

        {tab === 'tags' && (
          <TagsTab
            tags={(c as { tags?: string[] }).tags || []}
            contactId={c.id}
            onUpdate={async (id, t) => {
              setOverlay((p) => ({ ...p, tags: t } as Partial<ContactRow>));
              setToastMsg('Tags saved');
              try { await vApi.updateContact(id, { tags: t }); refresh(); }
              catch (e) { setToastMsg('Tags save failed: ' + (e instanceof Error ? e.message : '')); }
            }}
          />
        )}

        {tab === 'events'    && <EventsTab contact={c as ContactRow} thisActs={acts} onToast={setToastMsg} onAfterMutate={() => { refresh(); queryClient.invalidateQueries({ queryKey: ['contacts', 'list'] }); }} />}
        {tab === 'campaigns' && <CampaignsTab contactId={c.id} />}
        {tab === 'deals'     && <DealsTab contactId={c.id} onToast={setToastMsg} />}
        {tab === 'listings'  && (
          <ListingsTab
            contact={c as ContactRow}
            onLogActivity={handleActivitySaved}
            onQuickAction={onQuickAction}
            priceF={priceF} setPriceF={setPriceF}
            bedsF={bedsF} setBedsF={setBedsF}
            bathsF={bathsF} setBathsF={setBathsF}
            sqftF={sqftF} setSqftF={setSqftF}
            typeF={typeF} setTypeF={setTypeF}
            listingLocations={listingLocations}
          />
        )}
        {tab === 'portfolio' && <PortfolioTab contact={c as ContactRow} onLogActivity={handleActivitySaved} onQuickAction={onQuickAction} />}

        {tab !== 'contact' && tab !== 'activity' && tab !== 'notes' && tab !== 'tags'
         && tab !== 'tasks' && tab !== 'events' && tab !== 'campaigns' && tab !== 'deals'
         && tab !== 'listings' && tab !== 'portfolio' && (
          <TabPlaceholder tab={tab} />
        )}
      </div>

      {/* Modals */}
      {actModal && (
        <ActivityModal
          contact={c as { id: string; name: string }}
          action={actModal.action}
          onClose={() => setActModal(null)}
          onLog={handleActivitySaved}
        />
      )}
      {emailOpen && (
        <EmailComposer
          contact={c as { id: string; name: string; email?: string }}
          onClose={() => setEmailOpen(false)}
          onLog={async (rec: EmailActivityRecord) => {
            setExtraActs((p) => [rec as unknown as ActivityRow, ...p]);
            setToastMsg('Email sent — logged');
            try {
              await vApi.createActivity(rec as unknown as ActivityRow);
              setExtraActs((p) => p.filter((a) => a.id !== rec.id));
              refresh();
            } catch (e) { setToastMsg('Email save failed: ' + (e instanceof Error ? e.message : '')); }
          }}
        />
      )}
      {editOpen && (
        <ContactForm
          contact={c}
          onClose={() => setEditOpen(false)}
          onSave={async (r: ContactFormResult) => {
            if (r.action === 'update' && c) {
              setOverlay((p) => ({ ...p, ...r.person, status: r.status, types: r.types, source: r.source } as Partial<ContactRow>));
              setToastMsg('Contact saved');
              setEditOpen(false);
              try {
                await vApi.updateContact(c.id, {
                  ...r.person, status: r.status, types: r.types, source: r.source, displayAs: r.displayAs,
                });
                refresh();
              } catch (e) { setToastMsg('Save failed: ' + (e instanceof Error ? e.message : '')); }
            } else {
              setEditOpen(false);
            }
          }}
        />
      )}
      {/* Delete — one modal handles individual / secondary / primary modes
          (Delete Group vs. transfer-Primary tabs), matching the old
          cells.jsx DeleteContactModal exactly. `person` is null for a
          single-person contact so the modal renders "individual" mode. */}
      {delModal && (
        <DeleteContactModal
          contact={c as unknown as import('../components/modals/DeleteContactModal').DcContact}
          person={isGroup ? (delModal.person as unknown as import('../components/modals/DeleteContactModal').DcPerson) : null}
          onClose={() => setDelModal(null)}
          onConfirm={handleDeleteResult}
        />
      )}
      {/* Move a person to another contact (or extract as standalone). */}
      {movePerson && (
        <MoveContactModal
          contact={c as unknown as import('../components/modals/cfShared').CfContact}
          person={movePerson}
          contacts={(allContactsData || []) as unknown as import('../components/modals/cfShared').CfContact[]}
          onClose={() => setMovePerson(null)}
          onConfirm={handleMoveResult}
        />
      )}
      {/* Manage Types / Sources — opened from the hero dropdowns' footer.
          Local-only edits (rename cascades onto the contact's current
          type/source selections so the hero stays in sync). */}
      <ManageTypeSourceModals
        open={manageField}
        onClose={() => setManageField(null)}
        types={typesSorted}
        sources={sourcesSorted}
        onAddType={(v) => setLocalTypes((prev) => [...prev, v])}
        onRenameType={(oldV, newV) => {
          setLocalTypes((prev) => prev.map((t) => (t === oldV ? newV : t)));
          if (cTypes.includes(oldV)) {
            saveField('types' as never, cTypes.map((t) => (t === oldV ? newV : t)) as never);
          }
        }}
        onDeleteType={(v) => {
          setLocalTypes((prev) => prev.filter((t) => t !== v));
          if (cTypes.includes(v)) {
            saveField('types' as never, cTypes.filter((t) => t !== v) as never);
          }
        }}
        onAddSource={(v) => setLocalSources((prev) => [...prev, v])}
        onRenameSource={(oldV, newV) => {
          setLocalSources((prev) => prev.map((s) => (s === oldV ? newV : s)));
          if (cSource === oldV) saveField('source', newV);
        }}
        onDeleteSource={(v) => {
          setLocalSources((prev) => prev.filter((s) => s !== v));
          if (cSource === v) saveField('source', '');
        }}
      />
      {showManageRoles && (
        <ManageListModal
          open
          onClose={() => setShowManageRoles(false)}
          title="Manage Relationships"
          items={roles.filter((r) => r !== 'Primary')}
          icon="Users"
          onAdd={(v) => setRoles((prev) => [...prev, v])}
          onRename={(oldV, newV) => {
            setRoles((prev) => prev.map((r) => (r === oldV ? newV : r)));
            // Re-label any person currently carrying the old relationship.
            people.filter((p) => p.role === oldV).forEach((p) => {
              vApi.updatePerson(p.id, { role: newV }).then(refresh).catch(() => {});
            });
          }}
          onDelete={(v) => {
            setRoles((prev) => prev.filter((r) => r !== v));
            // Clear the relationship from any person who held it.
            people.filter((p) => p.role === v).forEach((p) => {
              vApi.updatePerson(p.id, { role: '' }).then(refresh).catch(() => {});
            });
          }}
        />
      )}
      {/* Toast self-positions bottom-right via the `.toast` class. */}
      {toastMsg && <Toast msg={toastMsg} onDone={() => setToastMsg(null)} />}
    </div>
  );
}

// ── Hero pill — small label-above + value row used in the hero ─
function HeroPill({ label, dot, value }: { label: string; dot?: string; value: string }) {
  return (
    <div style={{ position: 'relative' }}>
      <div style={{
        fontSize: 9, fontWeight: 600, color: 'rgba(255,255,255,.45)',
        textTransform: 'uppercase', letterSpacing: '.4px',
        marginBottom: 4, paddingLeft: 10,
      }}>{label}</div>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 6,
        background: '#1a2029', border: '1px solid #354560',
        borderRadius: 6, padding: '8px 12px', minWidth: 140,
      }}>
        {dot && <span style={{ width: 9, height: 9, borderRadius: 1, background: dot, flexShrink: 0 }} />}
        <span style={{ fontSize: 11, fontWeight: 600, color: '#fff' }}>{value}</span>
      </div>
    </div>
  );
}

// ── TabPlaceholder ──────────────────────────────────────────
// Polished "ports next" card for the 5 detail-page tabs still
// pending (Listings, Portfolio, Events, Campaigns, Deals). Each
// gets a per-tab description so the user understands what's
// missing — matches the placeholder card style used for the
// top-nav routes (Websites/Company/Account/Help).
function TabPlaceholder({ tab }: { tab: string }) {
  const DESCRIPTIONS: Record<string, string> = {
    listings:  'Saved listings, matched listings, and listing-search filters for this contact.',
    portfolio: 'Properties this contact saved on their portfolio website (separate Portfolio service).',
    events:    'Calendar events for this contact — meetings, showings, deadlines synced with Google Calendar.',
    campaigns: 'Email + SMS drip campaigns this contact is enrolled in. Open/click/reply rates.',
    deals:     'Sales-pipeline deals attached to this contact. Stage, value, and close-date tracking.',
  };
  const tabDef = DTABS.find((t) => t.key === tab);
  return (
    <div style={{
      padding: 40, display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div style={{
        maxWidth: 520, textAlign: 'center',
        background: '#fff', border: '1px solid #e2e8f0',
        borderRadius: 12, padding: 36,
        boxShadow: '0 1px 3px rgba(0,0,0,.04)',
      }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 48, height: 48, borderRadius: '50%',
          background: '#eef0ff', marginBottom: 16, color: '#5a52e0',
        }}>
          <Ic name={tabDef?.icon || 'HelpCircle'} size={22} />
        </div>
        <h2 style={{ margin: '0 0 8px', fontSize: 16, fontWeight: 600, color: TXTNAME }}>{tabDef?.label}</h2>
        <p style={{ margin: '0 0 16px', color: TXTSUB, fontSize: 13, lineHeight: 1.5 }}>
          {DESCRIPTIONS[tab] || 'This tab ports next.'}
        </p>
        <div style={{
          fontSize: 11, color: '#94a3b8', textTransform: 'uppercase',
          letterSpacing: '.5px', fontWeight: 600,
        }}>Ports next</div>
        <div style={{ marginTop: 4, fontSize: 11, color: TXTSUB }}>
          For full functionality, use the original app at <span style={{ color: '#5a52e0', fontWeight: 600 }}>localhost:8000</span>.
        </div>
      </div>
    </div>
  );
}

// ── Card layout style constants (mirror crm/js/detail-page.jsx) ─
const HC = '#94a3b8';
const HDR_LBL: React.CSSProperties = {
  fontSize: 11, fontWeight: 600, color: HC,
  textTransform: 'uppercase', letterSpacing: '.5px',
};
const CARD_WRAP: React.CSSProperties = {
  background: '#fff', borderRadius: 10,
  border: '1px solid #d5d9e2', overflow: 'hidden',
  boxShadow: '0 1px 3px rgba(0,0,0,.04)',
};
const HDR_BAR: React.CSSProperties = {
  display: 'flex', alignItems: 'center',
  padding: '6px 16px', background: '#eef1f6',
  minHeight: 42, boxSizing: 'border-box',
  borderBottom: '1px solid #d5d9e2',
  borderRadius: '9px 9px 0 0',
};

// ── CardRow ────────────────────────────────────────────────
// A single row inside a Contact tab card. Background alternates
// (white / #f9fafb) per the original's RW/RW_LAST pattern. Label
// is fixed 82px wide; value is inline-editable on click (same UX
// pattern as the EditableField used earlier, but styled to match
// the .dp-frow rhythm: 42px row height, 16px horizontal padding,
// 1px bottom border between rows, rounded bottom corners on last).
// ── PersonGroupCard ────────────────────────────────────────────────
// Single-person row inside a multi-person contact. Renders the same
// 3-column layout (Identity / Connect / Address) as the single-person
// Contact tab body, but scoped to one sub-person rather than the
// parent contact. Each card has a role badge (Primary / Spouse / etc)
// in the top-right of the Identity card and a 3-dot menu trigger
// next to it. The menu exposes:
//   • Move Contact — opens MoveContactModal (move to another contact
//                    or make standalone)
//   • Delete       — opens DeleteContactModal (one modal handles
//                    individual / secondary / primary modes)
//
// Editing person fields is wired through onSave handlers that defer
// to the parent ContactDetail's persistence path — a follow-up commit
// can swap them to vApi.updatePerson() for true per-person edits.
// For now they're a no-op stub; the read-only display is what matters
// for the audit fix.
// Matches crm/js/detail-page.jsx line 327 exactly — "Primary" is first so
// it surfaces (with a star) at the top of the relationship menu for any
// non-primary person. Must stay in sync with PERSON_ROLES in crm/api/src/routes/people.ts
const DEFAULT_RELATIONSHIPS = ['Primary', 'Spouse', 'Partner', 'Co-Signer', 'Attorney', 'Family Member', 'Friend', 'Other'];

// Section icons — match the original at crm/js/detail-page.jsx 390-391.
// These are FILLED custom SVGs, not the outline feather-style icons
// from the Ic library. STAR_PRIMARY is the gold marker next to a
// Primary person; CONNECT_ICON_F is the share-style 3-circle glyph
// for the Connect card; ADDR_ICON_F is the filled location pin for
// the Address card.
const HC_GRAY = '#94a3b8';
const STAR_PRIMARY = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="#FFD24A" stroke="none">
    <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
  </svg>
);
const CONNECT_ICON_F = (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={HC_GRAY} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="18" cy="5" r="3.5" fill={HC_GRAY} stroke="none" />
    <circle cx="6" cy="12" r="3.5" fill={HC_GRAY} stroke="none" />
    <circle cx="18" cy="19" r="3.5" fill={HC_GRAY} stroke="none" />
    <line x1="8.7" y1="10.7" x2="15.3" y2="6.3" stroke={HC_GRAY} strokeWidth="1.2" />
    <line x1="8.7" y1="13.3" x2="15.3" y2="17.7" stroke={HC_GRAY} strokeWidth="1.2" />
  </svg>
);
const ADDR_ICON_F = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill={HC_GRAY} stroke="none">
    <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 110-5 2.5 2.5 0 010 5z" />
  </svg>
);

// Social field — type cycler (matches CF_SOCIAL_TYPES in
// crm/js/contact-form.jsx). The icon to the left of the Social row's
// value is clickable; clicking cycles through website → linkedin →
// instagram → facebook → website. SocialIcon renders one of four
// brand-specific SVGs based on the current type.
const SOCIAL_TYPES = ['website', 'linkedin', 'instagram', 'facebook'] as const;
type SocialType = typeof SOCIAL_TYPES[number];
const SOCIAL_LABELS: Record<SocialType, string> = {
  website: 'Website', linkedin: 'LinkedIn', instagram: 'Instagram', facebook: 'Facebook',
};
const SOCIAL_PLACEHOLDERS: Record<SocialType, string> = {
  website: 'www.website.com',
  linkedin: 'linkedin.com/in/name',
  instagram: '@username',
  facebook: 'facebook.com/name',
};
function SocialIcon({ type, color }: { type: SocialType; color: string }) {
  if (type === 'linkedin') return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill={color} stroke="none" style={{ flexShrink: 0 }}>
      <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 01-2.063-2.065 2.064 2.064 0 112.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
    </svg>
  );
  if (type === 'instagram') return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill={color} stroke="none" style={{ flexShrink: 0 }}>
      <path d="M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2m-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6m9.65 1.5a1.25 1.25 0 0 1 1.25 1.25A1.25 1.25 0 0 1 17.25 8 1.25 1.25 0 0 1 16 6.75a1.25 1.25 0 0 1 1.25-1.25M12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5m0 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3z" />
    </svg>
  );
  if (type === 'facebook') return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill={color} stroke="none" style={{ flexShrink: 0 }}>
      <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
    </svg>
  );
  // website (globe) — default
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <circle cx="12" cy="12" r="10"/>
      <line x1="2" y1="12" x2="22" y2="12"/>
      <path d="M12 2a15.3 15.3 0 014 10 15.3 15.3 0 01-4 10 15.3 15.3 0 01-4-10 15.3 15.3 0 014-10z"/>
    </svg>
  );
}

// ClickableSocialIcon — wraps SocialIcon in a click-to-cycle button.
// Used as the adornment on the Social CardRow. Matches the ClickablePhI
// pattern: hover the icon → purple, click → next type in the cycle.
function ClickableSocialIcon({ type, onClick }: { type: SocialType; onClick: () => void }) {
  const [hov, setHov] = useState(false);
  return (
    <Tip text={SOCIAL_LABELS[type]} pos="top" delay={700} persistent>
      <span
        onClick={(e) => { e.stopPropagation(); onClick(); }}
        onMouseEnter={() => setHov(true)}
        onMouseLeave={() => setHov(false)}
        style={{
          cursor: 'pointer', display: 'inline-flex', alignItems: 'center',
          padding: 2, borderRadius: 4,
          transition: 'background .12s',
        }}>
        <SocialIcon type={type} color={hov ? '#5a52e0' : '#b0b8c4'} />
      </span>
    </Tip>
  );
}

// Phone-swap FLIP animation — same family as the dashboard's row-glow
// reordering pattern, but here we animate the value content of each
// row sliding past the boundary into the swapped position.
//
// After a swap:
//   Phone 1's new value was previously DOWN (at Phone 2's row), so it
//     animates from translateY(+42px) → 0  — appears to come up from below.
//   Phone 2's new value was previously UP (at Phone 1's row), so it
//     animates from translateY(-42px) → 0  — appears to come down from above.
//
// The two animations crossover, communicating "these two values
// swapped positions" without any color flash. 42px matches the row's
// minHeight so the slide distance lines up exactly with the row above/
// below.
const PHONE_SWAP_FLIP_CSS = `
@keyframes dp-swap-from-below {
  0%   { transform: translateY(42px); }
  100% { transform: translateY(0); }
}
@keyframes dp-swap-from-above {
  0%   { transform: translateY(-42px); }
  100% { transform: translateY(0); }
}
.dp-swap-from-below { animation: dp-swap-from-below .5s cubic-bezier(.22,.61,.36,1); }
.dp-swap-from-above { animation: dp-swap-from-above .5s cubic-bezier(.22,.61,.36,1); }
`;

function PersonGroupCard({
  person, contactDisplayAs, contactCompany, contactCity, contactState, contactZip, contactCountry, contactAddress,
  onMove, onDelete, onRoleChange, onSavePerson, onToggleDisplayAs, avatarColor, roles, onManageRoles,
}: {
  person: { id: string; name: string; email?: string; phone1?: string; phone1Type?: string;
            phone2?: string; phone2Type?: string; company?: string; title?: string;
            birthday?: string; role?: string; address?: string; city?: string;
            state?: string; zip?: string; country?: string };
  contactDisplayAs?: string; contactCompany?: string;
  contactCity?: string; contactState?: string; contactZip?: string;
  contactCountry?: string; contactAddress?: string;
  onMove: () => void;
  onDelete: () => void;
  onRoleChange: (personId: string, newRole: string) => void;
  // Persist a single field edit on this sub-person — body merges into
  // vApi.updatePerson(person.id, body). The PersonGroupCard doesn't
  // know about React Query; the parent handles refresh + toast.
  onSavePerson: (personId: string, body: Record<string, unknown>) => void;
  // Only set on the Primary's card — toggles the contact-level
  // displayAs between 'person' and 'company'. undefined hides the eye.
  onToggleDisplayAs?: () => void;
  // Explicit avatar color from the parent's groupAvatarColors() pass.
  // When two siblings would otherwise hash to the same palette slot,
  // the parent walks them onto distinct colors and threads them down.
  avatarColor?: string;
  // Relationship options for the role menu (falls back to the module
  // default). onManageRoles opens the parent's Manage Relationships modal.
  roles?: string[];
  onManageRoles?: () => void;
}) {
  // Two separate dropdowns, matching the original at port 8000:
  //   • personMenu — triggered by the avatar+name region (LEFT side
  //     of the header bar). Opens Move Contact + Delete options.
  //   • roleMenu   — triggered by the Relationship label (RIGHT side
  //     of the header bar). Opens a list of roles to switch this
  //     person's role to (Spouse / Family Member / etc). Primary is
  //     special — no dropdown, just shows the gold star + label.
  const [personMenuOpen, setPersonMenuOpen] = useState(false);
  const [personHov, setPersonHov] = useState(false);
  const personMenuRef = useRef<HTMLDivElement | null>(null);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const roleMenuRef = useRef<HTMLDivElement | null>(null);

  // Close on outside click — separate listener for each so they don't
  // affect each other.
  useEffect(() => {
    if (!personMenuOpen) return;
    const h = (e: MouseEvent) => {
      if (personMenuRef.current && !personMenuRef.current.contains(e.target as Node)) setPersonMenuOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [personMenuOpen]);
  useEffect(() => {
    if (!roleMenuOpen) return;
    const h = (e: MouseEvent) => {
      if (roleMenuRef.current && !roleMenuRef.current.contains(e.target as Node)) setRoleMenuOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [roleMenuOpen]);

  // Sub-people may override address fields; fall back to the parent
  // contact's address when the sub-person doesn't have its own.
  const addr = person.address || contactAddress || '';
  const city = person.city || contactCity || '';
  const state = person.state || contactState || '';
  const zip = person.zip || contactZip || '';
  const country = person.country || contactCountry || '';

  // Per-field save shim — funnels every CardRow edit + phone-type
  // toggle + phone swap through onSavePerson(id, {field: value}).
  const save = (body: Record<string, unknown>) => onSavePerson(person.id, body);
  // Optimistic phone override + swap-animation counter.
  //
  // When the user clicks the swap arrow:
  //   1. We immediately stash the swapped values in `phoneOverride`
  //      so the displayed Phone 1 / Phone 2 cells render the NEW
  //      values synchronously (no waiting on the API round-trip).
  //   2. We bump `swapFlash` — this is the swapKey threaded down to
  //      both phone CardRows. The CardRow notices the change and
  //      remounts its value cell, restarting the slide-in keyframe.
  //   3. We fire save() in the background to persist.
  //   4. When React Query's refetch lands and `person.phone1/phone2`
  //      catch up to the override, we clear the override.
  //
  // This shape (optimistic display + sync animation trigger) is what
  // makes the FLIP feel right — the animation plays on the new
  // values, with motion that crosses past the row boundary, just
  // like the dashboard's row-reorder pattern.
  const [phoneOverride, setPhoneOverride] = useState<{
    phone1: string; phone1Type: string; phone2: string; phone2Type: string;
  } | null>(null);
  const [swapFlash, setSwapFlash] = useState(0);
  useEffect(() => {
    if (!phoneOverride) return;
    if ((person.phone1 || '') === phoneOverride.phone1 &&
        (person.phone2 || '') === phoneOverride.phone2) {
      setPhoneOverride(null);
    }
  }, [person.phone1, person.phone2, phoneOverride]);

  const displayedPhone1     = phoneOverride?.phone1     ?? person.phone1     ?? '';
  const displayedPhone2     = phoneOverride?.phone2     ?? person.phone2     ?? '';
  const displayedPhone1Type = phoneOverride?.phone1Type ?? person.phone1Type ?? 'mobile';
  const displayedPhone2Type = phoneOverride?.phone2Type ?? person.phone2Type ?? 'office';

  const swapPhones = () => {
    const next = {
      phone1: person.phone2 || '',
      phone1Type: person.phone2Type || 'office',
      phone2: person.phone1 || '',
      phone2Type: person.phone1Type || 'mobile',
    };
    setPhoneOverride(next);
    setSwapFlash((n) => n + 1);
    save(next);
  };
  const togglePhoneType = (which: 1 | 2) => {
    const cur = (which === 1 ? person.phone1Type : person.phone2Type) || (which === 1 ? 'mobile' : 'office');
    const next = cur === 'mobile' ? 'office' : 'mobile';
    save({ [which === 1 ? 'phone1Type' : 'phone2Type']: next });
  };

  const isPrimary = person.role === 'Primary';
  const role = person.role || '';
  const otherRoles = (roles || DEFAULT_RELATIONSHIPS).filter((r) => r !== role);
  const personMenuActive = personHov || personMenuOpen;
  // Display-As eye is shown ONLY when (a) this is the Primary, (b) we
  // were given a toggle handler, AND (c) both name + company are set.
  // The original uses the same gating — if there's no company, there
  // is nothing to switch to.
  const showDisplayEye = !!onToggleDisplayAs && isPrimary && !!person.name && !!person.company;
  // Whether Phone 1 ↔ Phone 2 swap is offered. Same rule as original:
  // only when BOTH phones have a number.
  const canSwapPhones = !!displayedPhone1 && !!displayedPhone2;
  // CARD_WRAP overflow: keep hidden in the default state so the
  // rounded corners on the card stay clean, but switch to visible
  // any time a dropdown / popover could escape the card bounds —
  // matches CARD_WRAP_ROLE in crm/js/detail-page.jsx so the role
  // dropdown isn't clipped at the bottom of the card.
  const identityCardStyle: React.CSSProperties = (roleMenuOpen || personMenuOpen)
    ? { ...CARD_WRAP, overflow: 'visible' as const }
    : CARD_WRAP;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 24 }}>
      {/* Card 1: Identity (with avatar/name action menu LEFT + role picker RIGHT) */}
      <div style={identityCardStyle}>
        <div style={{ ...HDR_BAR, position: 'relative' }}>
          {/* LEFT: avatar + name = click target for Move/Delete menu */}
          <div
            ref={personMenuRef}
            onClick={() => setPersonMenuOpen((o) => !o)}
            onMouseEnter={() => setPersonHov(true)}
            onMouseLeave={() => setPersonHov(false)}
            style={{ display: 'flex', alignItems: 'center', cursor: 'pointer', minWidth: 0, flexShrink: 1, position: 'relative' }}
          >
            <AV name={person.name} size={26} style={{ marginRight: 8 }} color={avatarColor} />
            <span style={{
              ...HDR_LBL,
              color: personMenuActive ? '#5a52e0' : HDR_LBL.color,
              transition: 'color .15s',
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0,
            }}>{(person.name || '').toUpperCase()}</span>
            <Ic name="ChevronDown" size={11} style={{
              color: '#5a52e0', marginLeft: 4, flexShrink: 0,
              opacity: personMenuActive ? 1 : 0,
              transform: personMenuOpen ? 'rotate(180deg)' : 'none',
              transition: 'opacity .15s, transform .15s',
            }} />
            {personMenuOpen && (
              <div onClick={(e) => e.stopPropagation()} style={{
                position: 'absolute', top: 'calc(100% + 6px)', left: -17,
                background: '#fff', border: '1px solid #d5d9e2',
                borderRadius: '0 0 9px 9px',
                boxShadow: '0 6px 12px rgba(0,0,0,.08), -2px 2px 6px rgba(0,0,0,.04), 2px 2px 6px rgba(0,0,0,.04)',
                zIndex: 50, width: 200, overflow: 'hidden',
              }}>
                <div onClick={() => { setPersonMenuOpen(false); onMove(); }} style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '10px 16px', fontSize: 12, color: '#64748b', cursor: 'pointer',
                  borderBottom: '1px solid #e8eaef', transition: 'background .12s',
                }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}>
                  <div style={{ width: 22, display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" />
                      <polyline points="16 17 21 12 16 7" />
                      <line x1="21" y1="12" x2="9" y2="12" />
                    </svg>
                  </div>
                  <span>Move Contact</span>
                </div>
                <div onClick={() => { setPersonMenuOpen(false); onDelete(); }} style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '10px 16px', fontSize: 12, color: '#ef4444', cursor: 'pointer',
                  transition: 'background .12s',
                }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = '#fef2f2'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}>
                  <div style={{ width: 22, display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
                    <Ic name="Trash" size={13} style={{ color: '#ef4444' }} />
                  </div>
                  <span>{isPrimary ? 'Delete Contact' : 'Delete Person'}</span>
                </div>
              </div>
            )}
          </div>
          <div style={{ flex: 1 }} />
          {/* RIGHT: role badge / picker. Primary is non-interactive
              (star + label, no dropdown). Other roles open a dropdown
              to switch role. */}
          {isPrimary ? (
            /* Primary card right side: just the gold star + label. The
               displayAs toggle lives in the Name and Company rows
               below (one eye per row), matching the original. */
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginLeft: 8, flexShrink: 0 }}>
              {STAR_PRIMARY}
              <span style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', whiteSpace: 'nowrap' }}>Primary</span>
            </div>
          ) : (
            <div ref={roleMenuRef} style={{ position: 'relative', flexShrink: 0, marginLeft: 8 }}>
              <div onClick={() => setRoleMenuOpen(!roleMenuOpen)} style={{
                display: 'flex', alignItems: 'center', gap: 5, cursor: 'pointer',
                padding: '3px 4px', transition: 'color .12s',
              }}
                onMouseEnter={(e) => {
                  const span = e.currentTarget.querySelector('span');
                  const sv = e.currentTarget.querySelector('svg');
                  if (span) (span as HTMLElement).style.color = '#5a52e0';
                  if (sv) (sv as SVGElement).style.color = '#5a52e0';
                }}
                onMouseLeave={(e) => {
                  if (roleMenuOpen) return;
                  const span = e.currentTarget.querySelector('span');
                  const sv = e.currentTarget.querySelector('svg');
                  if (span) (span as HTMLElement).style.color = role ? '#94a3b8' : '#c0c8d4';
                  if (sv) (sv as SVGElement).style.color = '#94a3b8';
                }}>
                <span style={{
                  fontSize: 11, fontWeight: 600,
                  color: roleMenuOpen ? '#5a52e0' : (role ? '#94a3b8' : '#c0c8d4'),
                  whiteSpace: 'nowrap', transition: 'color .12s',
                }}>{role || 'Relationship'}</span>
                <Ic name="ChevronDown" size={11} style={{
                  color: roleMenuOpen ? '#5a52e0' : '#94a3b8',
                  transform: roleMenuOpen ? 'rotate(180deg)' : 'none',
                  transition: 'transform .15s,color .12s', flexShrink: 0,
                }} />
              </div>
              {roleMenuOpen && (
                <div style={{
                  // Match the original at port 8000:
                  //   top:  10px gap below the trigger (calc(100% + 10px))
                  //   right: -17 — extends past the trigger so the
                  //          dropdown's right edge sits at the card edge
                  //          rather than at the inside of HDR_BAR's
                  //          16px padding
                  //   width: 170 fixed (was minWidth:180 which made the
                  //          dropdown spill past the card)
                  //   separator color #e8eaef (was #f1f5f9 — too light)
                  position: 'absolute', top: 'calc(100% + 10px)', right: -17,
                  background: '#fff', border: '1px solid #d5d9e2',
                  borderRadius: '0 0 9px 9px',
                  boxShadow: '0 6px 12px rgba(0,0,0,.08), -2px 2px 6px rgba(0,0,0,.04), 2px 2px 6px rgba(0,0,0,.04)',
                  zIndex: 61, width: 170, overflow: 'hidden',
                  display: 'flex', flexDirection: 'column',
                }}>
                  <div style={{ overflowY: 'auto', maxHeight: 240 }}>
                    {otherRoles.map((r, i) => (
                      <Fragment key={r}>
                        <div onClick={() => { setRoleMenuOpen(false); onRoleChange(person.id, r); }} style={{
                          display: 'flex', alignItems: 'center', gap: 6,
                          padding: '10px 16px', fontSize: 12, color: '#64748b',
                          cursor: 'pointer', transition: 'background .15s',
                        }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}>
                          {r === 'Primary' && STAR_PRIMARY}{r}
                        </div>
                        {i < otherRoles.length - 1 && (
                          <div style={{ height: 1, background: '#e8eaef' }} />
                        )}
                      </Fragment>
                    ))}
                  </div>
                  {/* Manage footer — mirrors DdManageFooter (ui.jsx 36):
                      cog glyph + "Manage", opens the Manage Relationships
                      modal. */}
                  <div style={{ flexShrink: 0, borderTop: '1px solid #e8eaef', background: '#f9fafb', borderRadius: '0 0 9px 9px', overflow: 'hidden' }}>
                    <div
                      style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 16px', height: 34, cursor: 'pointer', fontSize: 12, fontWeight: 400, color: '#94a3b8', background: '#f9fafb', boxSizing: 'border-box' }}
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setRoleMenuOpen(false); if (onManageRoles) onManageRoles(); }}
                      onMouseEnter={(e) => { e.currentTarget.style.color = '#5a52e0'; }}
                      onMouseLeave={(e) => { e.currentTarget.style.color = '#94a3b8'; }}>
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" /></svg>
                      <span style={{ fontSize: 12, lineHeight: 1 }}>Manage</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
        <CardRow bg="#fff" label="Name" value={person.name || ''} onSave={(v) => save({ name: v })}
                 rightSlot={showDisplayEye ? (
                   <EyeToggle
                     active={!contactDisplayAs || contactDisplayAs === 'individual' || contactDisplayAs === 'person'}
                     title="Display as Individual"
                     onClick={() => onToggleDisplayAs && onToggleDisplayAs()}
                   />
                 ) : undefined} />
        <CardRow bg="#f9fafb" label="Company" value={person.company || ''} onSave={(v) => save({ company: v })}
                 rightSlot={showDisplayEye ? (
                   <EyeToggle
                     active={contactDisplayAs === 'company'}
                     title="Display as Company"
                     onClick={() => onToggleDisplayAs && onToggleDisplayAs()}
                   />
                 ) : undefined} />
        <CardRow bg="#fff"    label="Title"    value={person.title || ''}    onSave={(v) => save({ title: v })} />
        <CardRow bg="#f9fafb" label="Birthday" value={person.birthday || ''} onSave={(v) => save({ birthday: v })} displayFmt={fmtBday} editFmt={editBday} parseFmt={parseBday} placeholder="00/00/00" last />
      </div>
      {/* Card 2: Connect */}
      <div style={CARD_WRAP}>
        {/* Inject the swap FLIP keyframes once per card mount. */}
        <style dangerouslySetInnerHTML={{ __html: PHONE_SWAP_FLIP_CSS }} />
        <div style={HDR_BAR}>
          <span style={{ marginRight: 6, display: 'inline-flex' }}>{CONNECT_ICON_F}</span>
          <span style={HDR_LBL}>Connect</span>
        </div>
        <CardRow bg="#fff" label="Phone 1" value={displayedPhone1} onSave={(v) => save({ phone1: v })}
                 adornment={<ClickablePhI type={displayedPhone1Type} onClick={() => togglePhoneType(1)} />}
                 placeholder="(000) 000-0000"
                 swapKey={swapFlash}
                 swapDir="from-below"
                 rightSlot={canSwapPhones ? (
                   <SwapArrowBtn dir="down" onClick={swapPhones} />
                 ) : undefined} />
        <CardRow bg="#f9fafb" label="Phone 2" value={displayedPhone2} onSave={(v) => save({ phone2: v })}
                 adornment={<ClickablePhI type={displayedPhone2Type} onClick={() => togglePhoneType(2)} />}
                 placeholder="(000) 000-0000"
                 swapKey={swapFlash}
                 swapDir="from-above"
                 rightSlot={canSwapPhones ? (
                   <SwapArrowBtn dir="up" onClick={swapPhones} />
                 ) : undefined} />
        <CardRow bg="#fff"    label="Email"    value={person.email || ''}   onSave={(v) => save({ email: v })}
                 adornment={<MailRowIcon />} placeholder="name@email.com" />
        {(() => {
          // Social row: type cycler on the LEFT (website → linkedin →
          // instagram → facebook), placeholder + validation derive
          // from the current type. Matches the original Social row in
          // crm/js/detail-page.jsx.
          const sType = ((person as { socialType?: SocialType }).socialType || 'website') as SocialType;
          const cycleSocialType = () => {
            const idx = SOCIAL_TYPES.indexOf(sType);
            const next = SOCIAL_TYPES[(idx + 1) % SOCIAL_TYPES.length];
            save({ socialType: next });
          };
          return (
            <CardRow bg="#f9fafb" label="Social"
                     value={(person as { social?: string }).social || ''}
                     onSave={(v) => save({ social: v })}
                     adornment={<ClickableSocialIcon type={sType} onClick={cycleSocialType} />}
                     placeholder={SOCIAL_PLACEHOLDERS[sType]} last />
          );
        })()}
      </div>
      {/* Card 3: Address */}
      <div style={CARD_WRAP}>
        <div style={HDR_BAR}>
          <span style={{ marginRight: 6, display: 'inline-flex' }}>{ADDR_ICON_F}</span>
          <span style={HDR_LBL}>Address</span>
        </div>
        <CardRow bg="#fff"    label="Street"    value={addr}    onSave={(v) => save({ address: v })} placeholder="Street" />
        <CardRow bg="#f9fafb" label="City"      value={city}    onSave={(v) => save({ city: v })}    placeholder="City" />
        <CardRow bg="#fff"    label="State Zip" value={`${state}${state && zip ? ' ' : ''}${zip}`}
                 onSave={(v) => {
                   // Split on whitespace — first chunk = state, rest = zip.
                   const parts = v.trim().split(/\s+/);
                   save({ state: parts[0] || '', zip: parts.slice(1).join(' ') });
                 }} placeholder="State Zip" />
        <CardRow bg="#f9fafb" label="Country"   value={country} onSave={(v) => save({ country: v })} placeholder="Select" last />
      </div>
    </div>
  );
}

// Phone-type icon (mobile/office) wrapped in a clickable button. Clicking
// flips the type — same UX the original at port 8000 uses (click the
// little phone icon to swap mobile ↔ office on a per-line basis).
function ClickablePhI({ type, onClick }: { type?: string; onClick: () => void }) {
  return (
    <Tip text={type === 'mobile' ? 'Change to Phone' : 'Change to Mobile'} pos="top" delay={700}>
      <span
        onClick={(e) => { e.stopPropagation(); onClick(); }}
        style={{ display: 'inline-flex', cursor: 'pointer', padding: 2, borderRadius: 3, transition: 'background .12s' }}
        onMouseEnter={(e) => { e.currentTarget.style.background = '#eef0ff'; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
      >
        <PhI type={type} />
      </span>
    </Tip>
  );
}

// MailRowIcon — static envelope glyph for the Email row's leading slot.
// Unlike the phone/social icons it isn't a type-cycler (email has no
// sub-type), it's purely there so the Email row matches the other Connect
// rows visually and its value text aligns with them. Same 13px footprint
// + muted gray (#b0b8c4) as PhI. Wrapped with the same padding so it sits
// in the fixed adornment slot identically to the phone/social icons.
function MailRowIcon() {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', padding: 2 }}>
      <ActIc type="Email" size={14} style={{ color: '#b0b8c4' }} />
    </span>
  );
}

// EyeToggle — display-as toggle that lives in the Name / Company rows
// of the Identity card. Two instances per Primary person: one in the
// Name row (active when displayAs is individual/person), one in the
// Company row (active when displayAs is company). The active one shows
// a filled eye glyph; the inactive shows a hollow eye. Click flips the
// contact-level displayAs. Mirrors crm/js/detail-page.jsx lines
// 431-432.
function EyeToggle({ active, title, onClick }: { active: boolean; title: string; onClick: () => void }) {
  return (
    <Tip text={title} pos="top" delay={700}>
      <span onClick={(e) => { e.stopPropagation(); onClick(); }}
            style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              padding: 6, cursor: 'pointer',
            }}
            onMouseEnter={(e) => {
              const sv = e.currentTarget.querySelector('svg');
              if (sv && !active) (sv as SVGElement).style.color = '#5a52e0';
            }}
            onMouseLeave={(e) => {
              const sv = e.currentTarget.querySelector('svg');
              if (sv && !active) (sv as SVGElement).style.color = '#c0c8d4';
            }}>
        {active ? (
          // Filled eye — "this display mode is currently active"
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" fill="#94a3b8" />
          </svg>
        ) : (
          // Hollow eye — "click to switch to this display mode"
          <Ic name="Eye" size={14} style={{ color: '#c0c8d4', transition: 'color .15s' }} />
        )}
      </span>
    </Tip>
  );
}

// SwapArrowBtn — hover-revealed phone-row swap button. Down arrow on
// the Phone 1 row, up arrow on the Phone 2 row; clicking either swaps
// the two phone numbers + their type adornments. Only visible (passed
// in as rightSlot) when both phones have a value.
function SwapArrowBtn({ dir, onClick }: { dir: 'up' | 'down'; onClick: () => void }) {
  return (
    <span onClick={(e) => { e.stopPropagation(); onClick(); }}
          style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            padding: 6, cursor: 'pointer',
          }}
          onMouseEnter={(e) => {
            const sv = e.currentTarget.querySelector('svg');
            if (sv) (sv as SVGElement).style.color = '#5a52e0';
          }}
          onMouseLeave={(e) => {
            const sv = e.currentTarget.querySelector('svg');
            if (sv) (sv as SVGElement).style.color = '#c0c8d4';
          }}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: '#c0c8d4', transition: 'color .15s' }}>
        {dir === 'down' ? (
          <>
            <polyline points="12 3 12 21" />
            <polyline points="6 15 12 21 18 15" />
          </>
        ) : (
          <>
            <polyline points="12 3 12 21" />
            <polyline points="6 9 12 3 18 9" />
          </>
        )}
      </svg>
    </span>
  );
}

function CardRow({ bg, label, value, onSave, adornment, placeholder, last, rightSlot, swapKey, swapDir, displayFmt, editFmt, parseFmt }: {
  bg: string;
  label: string;
  value: string;
  onSave: (v: string) => void;
  adornment?: React.ReactNode;
  placeholder?: string;
  last?: boolean;
  // Optional format transforms (used by the Birthday row). displayFmt
  // formats the stored value for the read-only span; editFmt seeds the
  // input draft; parseFmt converts the typed draft back to storage form
  // on commit. When omitted, the value passes through unchanged.
  displayFmt?: (v: string) => string;
  editFmt?: (v: string) => string;
  parseFmt?: (v: string) => string;
  // Optional right-aligned slot. Renders absolutely positioned on the
  // right of the row; fades in when the row is hovered. Used for the
  // EyeToggle on Name/Company rows and the SwapArrow on Phone rows.
  // Matches the .phone-swap / .dp-eye hover-reveal pattern in the
  // original at port 8000.
  rightSlot?: React.ReactNode;
  // When swapKey changes, the value cell (NOT the row) plays the
  // FLIP animation indicated by swapDir. Used by the Phone 1 / Phone 2
  // rows so the values appear to slide past each other into their
  // swapped positions. Label stays put.
  swapKey?: number;
  swapDir?: 'from-above' | 'from-below';
}) {
  const [editing, setEditing] = useState(false);
  const [hover, setHover] = useState(false);
  const [draft, setDraft] = useState(editFmt ? editFmt(value || '') : (value || ''));
  // Click coords + input ref. When the user clicks the read-only
  // span, we capture (x,y) and use it after the input mounts to drop
  // the cursor at the clicked character — matching native text-edit
  // behavior. Without this, autoFocus drops the cursor at the END,
  // which feels off when the user intentionally clicked in the middle
  // of a long field.
  const inputRef = useRef<HTMLInputElement | null>(null);
  const clickCoordsRef = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!editing || !inputRef.current) return;
    const input = inputRef.current;
    input.focus();
    const coords = clickCoordsRef.current;
    clickCoordsRef.current = null;
    if (!coords) {
      // Fallback when entered via keyboard / no click coords known:
      // place cursor at end (matches original DpTextField behavior).
      const end = input.value.length;
      input.setSelectionRange(end, end);
      return;
    }
    // Compute character offset from click coords using the
    // caretPositionFromPoint / caretRangeFromPoint browser APIs. The
    // span was unmounted by the time this effect runs, so we measure
    // against the input itself by temporarily setting an invisible
    // probe span at the same position. Simplest fallback: measure
    // against the input's bounding rect + approximate offset.
    const rect = input.getBoundingClientRect();
    const relX = Math.max(0, coords.x - rect.left);
    // Approximate via font metrics — create a hidden measuring span
    // matching the input's font and walk through characters until we
    // pass relX. Reliable enough for 8–12px monospace-ish fonts at
    // this size; falls back to end-of-string if we run out of chars.
    const measure = document.createElement('span');
    const cs = window.getComputedStyle(input);
    measure.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:${cs.font};letter-spacing:${cs.letterSpacing};`;
    document.body.appendChild(measure);
    const txt = input.value;
    let pos = txt.length;
    for (let i = 0; i <= txt.length; i++) {
      measure.textContent = txt.slice(0, i);
      if (measure.offsetWidth >= relX) { pos = i; break; }
    }
    document.body.removeChild(measure);
    input.setSelectionRange(pos, pos);
  }, [editing]);
  // FLIP animation trigger.
  //
  // We watch BOTH swapKey (the user-clicked-swap counter) AND the
  // value prop. The animation has to fire when the new value actually
  // arrives, not when the click happens — because save() is async,
  // so swapKey bumps immediately but value updates one render later
  // (after the API + React Query refetch lands).
  //
  // armedRef is set when swapKey actually CHANGES (compared against
  // the previous swapKey, not against a "first render" flag — React
  // 18 strict-mode dev fires effects twice on mount which trips a
  // first-render flag, but a value-equality check is idempotent and
  // survives double-fire correctly). It's consumed on the next real
  // value change. That ensures the animation ONLY plays after an
  // explicit swap (not on initial data load / not on unrelated edits).
  // FLIP animation trigger.
  //
  // The parent (PersonGroupCard) owns the swap action. When the
  // user clicks the swap arrow, the parent does an OPTIMISTIC
  // update of the displayed phone values AND synchronously bumps
  // swapKey. By the time this CardRow re-renders, the displayed
  // value is already the new value — so the slide-in animation
  // animates the NEW value into position. The actual save() runs
  // in the background.
  //
  // We compare swapKey against its previous value (not against a
  // "first render" flag) so that React 18 strict-mode dev's
  // double-effect-fire on mount is naturally idempotent — both
  // fires see the same swapKey, and the equality check returns
  // early without bumping valueAnimKey.
  const [valueAnimKey, setValueAnimKey] = useState(0);
  const prevSwapKeyRef = useRef(swapKey);
  useEffect(() => {
    if (swapKey === undefined) return;
    if (swapKey === prevSwapKeyRef.current) return;
    prevSwapKeyRef.current = swapKey;
    setValueAnimKey((n) => n + 1);
  }, [swapKey]);
  useEffect(() => { if (!editing) setDraft(editFmt ? editFmt(value || '') : (value || '')); }, [value, editing, editFmt]);
  const commit = () => {
    const parsed = parseFmt ? parseFmt(draft) : draft;
    if (parsed !== (value || '')) onSave(parsed);
    setEditing(false);
  };
  // Match original (.dp-frow) behavior:
  //   - cursor: pointer over the whole row (hand, not text)
  //   - hover background tinted, editing row keeps background
  //   - value TEXT turns purple on hover, and on editing
  // Purple-on-hover for the text and the empty-placeholder reveal
  // are handled by the .dp-frow / .dp-fval / .row-active CSS in
  // global.css — DO NOT inline-style the text color here, or it
  // overrides those rules.
  const active = editing || hover;
  return (
    <div
      className={'dp-frow' + (editing ? ' row-active' : '')}
      style={{
      background: active ? '#fff' : bg, padding: '0 16px',
      display: 'flex', alignItems: 'center', minHeight: 42,
      borderBottom: last ? 'none' : '1px solid #e5e7eb',
      borderRadius: last ? '0 0 9px 9px' : '0',
      cursor: 'pointer',
      transition: 'background .12s',
      position: 'relative',
      // Purple 2px outline when editing — matches the RW() inline
      // style in crm/js/detail-page.jsx. Without it, the active row
      // has no visual indicator beyond the text-color change, which
      // reads as too subtle.
      outline: editing ? '2px solid #5a52e0' : 'none',
      outlineOffset: '-1px',
      // While the FLIP animation is mid-swap, the value cell is
      // translated up to 42px out of its row. We bump z-index so it
      // renders ABOVE neighbor rows while crossing past them.
      zIndex: editing ? 3 : 'auto',
      margin: 0,
    }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onClick={(e) => {
        if (editing) return;
        // Capture click coords so the post-mount focus effect can
        // drop the cursor at the clicked character position rather
        // than at the end of the input.
        clickCoordsRef.current = { x: e.clientX, y: e.clientY };
        setEditing(true);
      }}>
      <div className="dp-flbl" style={{
        fontSize: 10, fontWeight: 600, color: '#94a3b8',
        textTransform: 'uppercase', letterSpacing: '.4px',
        width: 82, flexShrink: 0,
      }}>{label}</div>
      {/* Value cell — keyed by valueAnimKey so React remounts it
          when the parent bumps swapKey, restarting the slide-in
          keyframe. swapDir picks which direction the value comes
          from (Phone 1 receives from-below, Phone 2 from-above).
          Class .dp-fval lets the global hover rule color the text
          purple on hover (and the .row-active sibling rule colors
          it purple while editing). */}
      <div
        key={valueAnimKey}
        className={'dp-fval' + (editing ? ' is-editing' : '') + (swapDir && valueAnimKey > 0 ? ` dp-swap-${swapDir}` : '')}
        style={{
          flex: 1, fontSize: 13,
          display: 'flex', alignItems: 'center', gap: 6,
          minHeight: 26, padding: '2px 6px',
        }}>
        {/* Type-cycler / social adornment. When the field is EMPTY it gets
            .dp-icon-empty so the icon is hidden until the row is hovered —
            matches detail-page.jsx's `className={value?"":"dp-icon-empty"}`
            on the phone / social icons. */}
        {adornment && (
          <span
            className={value ? '' : 'dp-icon-empty'}
            style={{ width: 20, flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
          >
            {adornment}
          </span>
        )}
        {editing ? (
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit();
              else if (e.key === 'Escape') { setDraft(editFmt ? editFmt(value || '') : (value || '')); setEditing(false); }
            }}
            placeholder={placeholder || ''}
            style={{
              flex: 1, border: 'none', outline: 'none',
              background: 'transparent', fontSize: 13,
              padding: 0, fontFamily: "'Open Sans',sans-serif",
            }}
          />
        ) : (
          // Empty fields: render the placeholder via .dp-empty-placeholder
          // (opacity 0 at rest, fades to gray on row hover / while editing) —
          // never a literal "—". Matches DpTextField in detail-page.jsx so an
          // empty Company etc. shows nothing until the row is hovered.
          // Non-empty values run through displayFmt when provided (Birthday).
          <span
            className={value ? '' : 'dp-empty-placeholder'}
            style={{ flex: 1, color: value ? '#64748b' : '#cbd5e1' }}
          >{value ? (displayFmt ? displayFmt(value) : value) : (placeholder || '')}</span>
        )}
      </div>
      {/* Right-side overlay (display-as eye, phone swap arrow, etc) —
          fades in on row hover. Pointer events only when visible so the
          icon doesn't block clicks elsewhere on the row. */}
      {rightSlot && (
        <div style={{
          position: 'absolute', right: 6, top: 0, bottom: 0,
          display: 'flex', alignItems: 'center', zIndex: 3,
          opacity: hover || editing ? 1 : 0,
          pointerEvents: (hover || editing) ? 'auto' : 'none',
          transition: 'opacity .15s',
        }}>
          {rightSlot}
        </div>
      )}
    </div>
  );
}

// ── HeroDropdown ───────────────────────────────────────────
// Status / Type / Source dropdown in the detail-page header.
// Dark navy field with white text, opens a dark navy menu.
// Mirrors crm/js/detail-page.jsx's HeroField — same dimensions
// (170px wide, 34px tall), same border (#354560), same hover.
function HeroDropdown({
  label, value, dotColor, dotFn, icon, options, onSelect, onManage, multi, selected, onToggle, centered, readOnly,
}: {
  label: string;
  value?: string;
  dotColor?: string;
  dotFn?: (v: string) => string;
  icon?: React.ReactNode;
  options?: string[];
  onSelect?: (v: string) => void;
  onManage?: () => void;
  multi?: boolean;
  selected?: string[];
  onToggle?: (v: string) => void;
  centered?: boolean;
  readOnly?: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [hov, setHov] = useState(false);
  const showLabel = hov || open;
  const isDropdown = !!options && !readOnly;
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  const heroMulti = multi && selected && selected.length > 0;
  const displayVal = multi && selected && selected.length ? selected.join(', ') : (value || '—');
  return (
    <div ref={ref} onClick={() => { if (isDropdown) setOpen(!open); }} style={{
      position: 'relative', flexShrink: 0, width: 170,
      cursor: isDropdown ? 'pointer' : 'default',
    }}>
      <span style={{
        position: 'absolute', bottom: '100%', left: 0, right: 0,
        textAlign: centered ? 'center' : 'left',
        fontSize: 9, fontWeight: 600, color: 'rgba(255,255,255,.45)',
        textTransform: 'uppercase', letterSpacing: '.4px',
        lineHeight: 1, marginBottom: 8,
        opacity: showLabel ? 1 : 0, transition: 'opacity .15s',
        pointerEvents: 'none',
        paddingLeft: centered ? 0 : 10,
      }}>{label}</span>
      <div
        onMouseEnter={() => setHov(true)}
        onMouseLeave={() => setHov(false)}
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          height: 34, boxSizing: 'border-box',
          padding: isDropdown ? '0 8px 0 10px' : '0 10px',
          background: open && isDropdown
            ? 'linear-gradient(rgba(255,255,255,.08),rgba(255,255,255,.08)),#1a2029'
            : '#1a2029',
          border: '1px solid #354560',
          borderRadius: open ? '6px 6px 0 0' : 6,
          transition: 'background .15s',
          justifyContent: centered ? 'center' : 'flex-start',
        }}>
        {dotColor && <span style={{ width: 9, height: 9, borderRadius: 3, background: dotColor, flexShrink: 0, marginTop: -1 }} />}
        {icon && <span style={{ display: 'inline-flex', alignItems: 'center', color: 'rgba(255,255,255,.7)', fontSize: 0 }}>{icon}</span>}
        <span style={{
          fontSize: 11, fontWeight: 600, color: '#fff',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          flex: centered ? undefined : 1,
        }}>{heroMulti ? (selected as string[]).join(', ') : displayVal}</span>
        {isDropdown && (
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{
            flexShrink: 0,
            transform: open ? 'rotate(180deg)' : 'none',
            transition: 'transform .15s',
          }}>
            <polyline points="6 9 12 15 18 9" />
          </svg>
        )}
      </div>
      {open && options && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, right: 0,
          background: '#1a2029', border: '1px solid #354560', borderTop: 'none',
          borderRadius: '0 0 8px 8px',
          boxShadow: '0 8px 24px rgba(0,0,0,.35)',
          zIndex: 100, overflow: 'auto', maxHeight: 290,
        }}>
          {options.filter((o) => multi || o !== value).map((o, i, arr) => {
            const on = multi && selected ? selected.includes(o) : false;
            const isNone = o === 'None';
            // Per-option status dot (Status dropdown passes dotFn=sColor).
            // "None" reserves the same 9px slot with no dot so labels align.
            const dc = dotFn ? dotFn(o) : null;
            return (
              <div key={o}
                   onClick={(e) => { e.stopPropagation(); if (multi && onToggle) onToggle(o); else if (onSelect) { onSelect(o); setOpen(false); } }}
                   style={{
                     display: 'flex', alignItems: 'center', gap: 8,
                     padding: '9px 10px', cursor: 'pointer',
                     background: 'transparent',
                     borderBottom: i < arr.length - 1 || onManage ? '1px solid rgba(255,255,255,.15)' : 'none',
                     transition: 'background .12s',
                   }}
                   onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,.08)'; }}
                   onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
                {multi && (
                  <span style={{
                    width: 14, height: 14, borderRadius: 3,
                    border: '1px solid rgba(255,255,255,.25)',
                    background: 'transparent',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    {on && (
                      <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#FFD24A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </span>
                )}
                {dotFn && (isNone
                  ? <span style={{ display: 'inline-block', width: 9, height: 9, flexShrink: 0 }} />
                  : (dc && <span style={{ width: 9, height: 9, borderRadius: 3, background: dc, flexShrink: 0 }} />))}
                <span style={{
                  fontSize: 11, fontWeight: multi && on ? 600 : 400,
                  color: multi && on ? '#FFD24A' : (isNone ? 'rgba(255,255,255,.45)' : 'rgba(255,255,255,.75)'),
                }}>{o}</span>
              </div>
            );
          })}
          {/* Manage footer — opens ManageListModal (Type / Source). */}
          {onManage && (
            <div
              onClick={(e) => { e.stopPropagation(); setOpen(false); onManage(); }}
              style={{
                display: 'flex', alignItems: 'center', gap: multi ? 8 : 6,
                padding: '9px 10px', cursor: 'pointer',
                background: 'rgba(0,0,0,.3)', borderRadius: '0 0 7px 7px',
                transition: 'color .12s',
              }}
              onMouseEnter={(e) => { e.currentTarget.querySelectorAll<HTMLElement>('span').forEach((s) => { s.style.color = '#7c6ef6'; }); e.currentTarget.querySelectorAll<SVGElement>('svg').forEach((s) => { s.style.color = '#7c6ef6'; }); }}
              onMouseLeave={(e) => { e.currentTarget.querySelectorAll<HTMLElement>('span').forEach((s) => { s.style.color = 'rgba(255,255,255,.55)'; }); e.currentTarget.querySelectorAll<SVGElement>('svg').forEach((s) => { s.style.color = 'rgba(255,255,255,.45)'; }); }}>
              {multi
                ? <span style={{ width: 14, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Ic name="Settings" size={14} style={{ color: 'rgba(255,255,255,.45)', transition: 'color .12s' }} /></span>
                : <Ic name="Settings" size={14} style={{ color: 'rgba(255,255,255,.45)', transition: 'color .12s' }} />}
              <span style={{ fontSize: 11, fontWeight: 600, color: 'rgba(255,255,255,.55)', transition: 'color .12s' }}>Manage</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── HeroActBtn ─────────────────────────────────────────────
// Small dark icon button in the detail-page header (Email, Call,
// Tour, etc + Edit / Delete). 30x30, semi-transparent white bg.
// Floating label above on hover (mirrors crm/js/detail-page.jsx
// HeroActBtn behavior).
function HeroActBtn({ label, icon, onClick }: { label: string; icon: React.ReactNode; onClick: () => void }) {
  const [show, setShow] = useState(false);
  const enterT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideT  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onEnter = (e: React.MouseEvent<HTMLDivElement>) => {
    if (hideT.current) clearTimeout(hideT.current);
    enterT.current = setTimeout(() => {
      setShow(true);
      hideT.current = setTimeout(() => setShow(false), 2200);
    }, 550);
    const btn = e.currentTarget.querySelector('.abtn') as HTMLElement | null;
    if (btn) { btn.style.background = 'rgba(255,255,255,.22)'; btn.style.color = '#fff'; }
  };
  const onLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    if (enterT.current) clearTimeout(enterT.current);
    if (hideT.current)  clearTimeout(hideT.current);
    setShow(false);
    const btn = e.currentTarget.querySelector('.abtn') as HTMLElement | null;
    if (btn) { btn.style.background = 'rgba(255,255,255,.10)'; btn.style.color = 'rgba(255,255,255,.6)'; }
  };
  return (
    <div style={{ position: 'relative' }} onMouseEnter={onEnter} onMouseLeave={onLeave}>
      <span style={{
        position: 'absolute', bottom: '100%', left: '50%', transform: 'translateX(-50%)',
        fontSize: 9, fontWeight: 600, color: 'rgba(255,255,255,.45)',
        letterSpacing: '.3px', lineHeight: 1, marginBottom: 6,
        opacity: show ? 1 : 0, transition: 'opacity .15s',
        pointerEvents: 'none', whiteSpace: 'nowrap',
      }}>{label}</span>
      <div className="abtn" style={{
        width: 30, height: 30, borderRadius: 6,
        background: 'rgba(255,255,255,.10)',
        border: '1px solid rgba(255,255,255,.15)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        cursor: 'pointer', color: 'rgba(255,255,255,.6)',
        transition: 'all .15s',
      }} onClick={onClick}>{icon}</div>
    </div>
  );
}

// ── Events tab ─────────────────────────────────────────────
// ── Campaigns tab ──────────────────────────────────────────
// Loads drip campaign enrollments from GET /api/contacts/{id}/campaigns
// (vDotnetApi → .NET API → mailer schema). Columns match what the
// backend actually stores: name (drip subject), enrolled date, status
// derived from dripStatus/contactStatus codes, and open/click stats.
// Write operations (enroll / unenroll) are deferred to the Campaign
// Management feature.

// ProcessStatus codes (mailer drip_email_queue.status):
//   0=ReadyToProcess  3=Preparing  2=Processing  10=Sending  1=Sent  -1=Failed
function dripStatusLabel(dripStatus: number, contactStatus: number): { label: string; color: string } {
  if (contactStatus === -1)         return { label: 'Failed',    color: '#ef4444' };
  if (dripStatus === 1)             return { label: 'Sent',      color: '#22c55e' };
  if (dripStatus === -1)            return { label: 'Cancelled', color: '#94a3b8' };
  if (contactStatus === 1)          return { label: 'Delivered', color: '#22c55e' };
  if ([10, 2, 3].includes(dripStatus)) return { label: 'Active', color: '#5a52e0' };
  return                                   { label: 'Pending',   color: '#f59e0b' };
}

function CampaignsTab({ contactId }: { contactId: string }) {
  const { data: rows = [], isLoading } = useQuery<ApiContactCampaign[]>({
    queryKey: ['campaigns', contactId],
    queryFn:  () => vDotnetApi.getCampaigns(contactId),
  });
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<'name' | 'enrolledAt' | 'status'>('enrolledAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const sort = (k: typeof sortKey) => { if (sortKey === k) setSortDir((d) => d === 'asc' ? 'desc' : 'asc'); else { setSortKey(k); setSortDir('asc'); } };

  const filtered = rows
    .filter((r) => !search || r.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      const d = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'name')       return d * a.name.localeCompare(b.name);
      if (sortKey === 'enrolledAt') return d * a.enrolledAt.localeCompare(b.enrolledAt);
      if (sortKey === 'status')     return d * (a.dripStatus - b.dripStatus);
      return 0;
    });

  const TH: React.CSSProperties = { padding: '10px 14px', fontSize: 11, fontWeight: 600, color: '#94a3b8', background: '#eef1f6', borderBottom: '1px solid #e8eaef', textTransform: 'uppercase', letterSpacing: '.5px', textAlign: 'left', whiteSpace: 'nowrap' };
  const TD: React.CSSProperties = { padding: '10px 14px', fontSize: 13, borderBottom: '1px solid #e8eaef', verticalAlign: 'middle', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
  const SortIc = ({ k }: { k: typeof sortKey }) => {
    const active = sortKey === k;
    return (
      <span style={{ display: 'inline-flex', marginLeft: 3, color: active ? '#5a52e0' : '#c0c8d4', verticalAlign: 'middle' }}>
        <Ic name="ChevronDown" size={11} style={{ transform: active && sortDir === 'desc' ? 'none' : (active ? 'rotate(180deg)' : 'none') }} />
      </span>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <div style={{ position: 'relative', minWidth: 200 }}>
          <Ic name="Search" size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none' }} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search campaigns" style={{ paddingLeft: 28, paddingRight: 8, paddingTop: 7, paddingBottom: 7, borderRadius: 5, border: '1px solid #d1d5db', fontSize: 12, outline: 'none', color: '#334155', fontFamily: "'Open Sans',sans-serif", width: '100%', background: '#fff' }} />
        </div>
        <div style={{ flex: 1 }} />
      </div>
      <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
          <colgroup>
            <col />
            <col style={{ width: '13%' }} />
            <col style={{ width: '10%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '9%' }} />
            <col style={{ width: '11%' }} />
          </colgroup>
          <thead><tr>
            <th style={{ ...TH, cursor: 'pointer' }} onClick={() => sort('name')}>Campaign <SortIc k="name" /></th>
            <th style={{ ...TH, cursor: 'pointer' }} onClick={() => sort('enrolledAt')}>Enrolled <SortIc k="enrolledAt" /></th>
            <th style={TH}>Emails Sent</th>
            <th style={TH}>Opens</th>
            <th style={TH}>Clicks</th>
            <th style={{ ...TH, cursor: 'pointer' }} onClick={() => sort('status')}>Status <SortIc k="status" /></th>
          </tr></thead>
          <tbody>
            {isLoading && (
              <tr><td colSpan={6} style={{ padding: 40, textAlign: 'center', color: TXTSUB, fontSize: 12 }}>Loading…</td></tr>
            )}
            {!isLoading && filtered.map((r, i) => {
              const { label, color } = dripStatusLabel(r.dripStatus, r.contactStatus);
              const bg = i % 2 === 0 ? '#fff' : '#f9fafb';
              return (
                <tr key={r.id} style={{ background: bg }}>
                  <td style={TD}><span style={{ color: '#5a52e0', fontWeight: 500 }}>{r.name}</span></td>
                  <td style={{ ...TD, fontSize: 12, color: TXT }}>{fmtD(r.enrolledAt)}</td>
                  <td style={{ ...TD, fontSize: 12, color: TXT, textAlign: 'center' }}>{r.emailsSent}</td>
                  <td style={{ ...TD, fontSize: 12, color: TXT, textAlign: 'center' }}>{r.opens}</td>
                  <td style={{ ...TD, fontSize: 12, color: TXT, textAlign: 'center' }}>{r.clicks}</td>
                  <td style={{ ...TD, fontSize: 12 }}>
                    <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 4, fontSize: 11, fontWeight: 600, background: color + '18', color }}>{label}</span>
                  </td>
                </tr>
              );
            })}
            {!isLoading && filtered.length === 0 && (
              <tr><td colSpan={6} style={{ padding: 40, textAlign: 'center', color: TXTSUB, fontSize: 12 }}>No campaigns</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Deals tab ──────────────────────────────────────────────
// Loads deals from /api/deals?contactId=... (vDotnetApi). Inline
// "+ Deal" form creates via POST; trash icon deletes. Stage pills
// use the .NET API stage names (Prospect / Active / Under Contract /
// Closed Won / Closed Lost) with colour-coded backgrounds.
const DEAL_STAGE_COLORS: Record<string, string> = {
  Prospect: '#64748b', Active: '#3b82f6', 'Under Contract': '#5a52e0',
  'Closed Won': '#22c55e', 'Closed Lost': '#ef4444',
};
const DEAL_STAGES = ['Prospect', 'Active', 'Under Contract', 'Closed Won', 'Closed Lost'];

function DealsTab({ contactId, onToast }: { contactId: string; onToast: (msg: string) => void }) {
  const qc = useQueryClient();
  const { data: deals = [], isLoading } = useQuery<ApiDeal[]>({
    queryKey: ['deals', contactId],
    queryFn: () => vDotnetApi.getDeals({ contactId, limit: 200 }),
    enabled: !!contactId,
  });
  const [search, setSearch]     = useState('');
  const [addOpen, setAddOpen]   = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newStage, setNewStage] = useState('Prospect');
  const [newValue, setNewValue] = useState('');
  const [newClose, setNewClose] = useState('');

  const del = async (id: string) => {
    try {
      await vDotnetApi.deleteDeal(id);
      qc.invalidateQueries({ queryKey: ['deals', contactId] });
    } catch (e) { onToast('Delete failed: ' + (e instanceof Error ? e.message : '')); }
  };

  const add = async () => {
    if (!newTitle.trim()) return;
    const val = newValue ? parseFloat(newValue.replace(/[^0-9.]/g, '')) : null;
    try {
      await vDotnetApi.createDeal({ contactId, title: newTitle, stage: newStage, value: val || null, closeDate: newClose || null });
      qc.invalidateQueries({ queryKey: ['deals', contactId] });
      setNewTitle(''); setNewStage('Prospect'); setNewValue(''); setNewClose('');
      setAddOpen(false);
      onToast('Deal added');
    } catch (e) { onToast('Add failed: ' + (e instanceof Error ? e.message : '')); }
  };

  const fmtMoney = (n: number | null): string => n == null ? '—' : '$' + n.toLocaleString();
  const fmtClose = (d: string | null): string => {
    if (!d) return '—';
    const p = d.split('-');
    return p.length >= 3 ? p[1] + '-' + p[2] + '-' + p[0].slice(2) : d;
  };

  const filtered = deals.filter((d) => !search || d.title.toLowerCase().includes(search.toLowerCase()));

  const TH: React.CSSProperties = { padding: '10px 14px', fontSize: 11, fontWeight: 600, color: '#94a3b8', background: '#eef1f6', borderBottom: '1px solid #e8eaef', textTransform: 'uppercase', letterSpacing: '.5px', textAlign: 'left', whiteSpace: 'nowrap' };
  const TD: React.CSSProperties = { padding: '10px 14px', fontSize: 13, borderBottom: '1px solid #e8eaef', verticalAlign: 'middle' };

  if (isLoading) return <div style={{ padding: 24, color: TXTSUB, fontSize: 12 }}>Loading deals…</div>;

  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <div style={{ position: 'relative', minWidth: 200 }}>
          <Ic name="Search" size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none' }} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search deals" style={{ paddingLeft: 28, paddingRight: 8, paddingTop: 7, paddingBottom: 7, borderRadius: 5, border: '1px solid #d1d5db', fontSize: 12, outline: 'none', color: '#334155', fontFamily: "'Open Sans',sans-serif", width: '100%', background: '#fff' }} />
        </div>
        <div style={{ flex: 1 }} />
        <button className="tbtn on" style={{ height: 28, padding: '0 10px', fontSize: 11, gap: 4 }} onClick={() => setAddOpen(!addOpen)}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"><line x1="12" y1="4" x2="12" y2="20" /><line x1="4" y1="12" x2="20" y2="12" /></svg>
          Deal
        </button>
      </div>
      {addOpen && (
        <div style={{ background: '#fff', border: '1px solid #d4d4e8', borderRadius: 8, padding: '12px 14px', marginBottom: 12, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <input value={newTitle} onChange={(e) => setNewTitle(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') add(); else if (e.key === 'Escape') setAddOpen(false); }}
            placeholder="Deal title…" autoFocus
            style={{ flex: '1 1 200px', border: '1px solid #d4d4e8', borderRadius: 5, padding: '6px 10px', fontSize: 13, outline: 'none', color: TXT, fontFamily: "'Open Sans',sans-serif" }} />
          <select value={newStage} onChange={(e) => setNewStage(e.target.value)}
            style={{ border: '1px solid #d4d4e8', borderRadius: 5, padding: '6px 10px', fontSize: 12, outline: 'none', color: TXT, fontFamily: "'Open Sans',sans-serif" }}>
            {DEAL_STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <input value={newValue} onChange={(e) => setNewValue(e.target.value)} placeholder="Value ($)"
            style={{ width: 110, border: '1px solid #d4d4e8', borderRadius: 5, padding: '6px 10px', fontSize: 12, outline: 'none', color: TXT, fontFamily: "'Open Sans',sans-serif" }} />
          <input type="date" value={newClose} onChange={(e) => setNewClose(e.target.value)}
            style={{ border: '1px solid #d4d4e8', borderRadius: 5, padding: '6px 10px', fontSize: 12, outline: 'none', color: TXT, fontFamily: "'Open Sans',sans-serif" }} />
          <button className="tbtn on" style={{ height: 30, padding: '0 12px', fontSize: 12 }} onClick={add}>Add</button>
          <button className="tbtn" style={{ height: 30, padding: '0 10px', fontSize: 12 }} onClick={() => setAddOpen(false)}>Cancel</button>
        </div>
      )}
      <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
          <colgroup>
            <col />
            <col style={{ width: '13%' }} />
            <col style={{ width: '18%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: 80 }} />
          </colgroup>
          <thead><tr>
            <th style={TH}>Title</th>
            <th style={TH}>Value</th>
            <th style={TH}>Stage</th>
            <th style={TH}>Close Date</th>
            <th style={TH} />
          </tr></thead>
          <tbody>
            {filtered.map((d, i) => {
              const stageColor = DEAL_STAGE_COLORS[d.stage] ?? '#64748b';
              return (
                <tr key={d.id} style={{ background: i % 2 === 0 ? '#fff' : '#f9fafb' }}>
                  <td style={TD}><span style={{ color: '#5a52e0', fontWeight: 500 }}>{d.title}</span></td>
                  <td style={{ ...TD, fontSize: 12, fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{fmtMoney(d.value)}</td>
                  <td style={TD}>
                    <span style={{ display: 'inline-block', padding: '3px 9px', borderRadius: 12, background: stageColor + '20', color: stageColor, fontSize: 11, fontWeight: 600 }}>{d.stage}</span>
                  </td>
                  <td style={{ ...TD, fontSize: 12, color: TXT }}>{fmtClose(d.closeDate)}</td>
                  <td style={{ ...TD, padding: '10px 10px 10px 4px' }}>
                    <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                      <Tip text="Delete" pos="top">
                        <div className="aicon aicon-danger" onClick={() => del(d.id)} style={{ width: 26, height: 26 }}>
                          <Ic name="Trash" size={11} />
                        </div>
                      </Tip>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr><td colSpan={5} style={{ padding: 40, textAlign: 'center', color: TXTSUB, fontSize: 12 }}>No deals</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Activity tab ───────────────────────────────────────────
// Table-layout port of crm/js/detail-page.jsx's activity tab
// (line 733). 6 columns: Name / Action / Date / Subject /
// Message / actions. Same TH/TD style tokens (BC2 #d5d9e2 outer
// border, 12px padding, sticky header, alternating row bg).
// Search + action-type filter at the top.
function ActivityTab({ activities }: { activities: ActivityRow[] }) {
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [sortKey, setSortKey] = useState<'name' | 'action' | 'date'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Action type list — derived from activities present so filter
  // only shows types that exist on this contact.
  const actionTypes = Array.from(new Set(activities.map((a) => a.t))).sort();

  const togSort = (k: 'name' | 'action' | 'date') => {
    if (sortKey === k) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(k); setSortDir(k === 'date' ? 'desc' : 'asc'); }
  };

  const filtered = activities
    .filter((a) => actionFilter === 'all' || a.t === actionFilter)
    .filter((a) => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (a.subject || '').toLowerCase().includes(q)
          || (a.m || '').toLowerCase().includes(q);
    })
    .sort((a, b) => {
      const d = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'name')   return d * (a.n || '').localeCompare(b.n || '');
      if (sortKey === 'action') return d * (a.t || '').localeCompare(b.t || '');
      return d * (a.dt || a.d || '').localeCompare(b.dt || b.d || '');
    });

  const fmtActD = (dStr?: string): string => {
    if (!dStr) return '—';
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    const yest = new Date(today); yest.setDate(yest.getDate() - 1);
    const yestStr = yest.toISOString().slice(0, 10);
    if (dStr === todayStr) return 'Today';
    if (dStr === yestStr)  return 'Yesterday';
    return fmtD(dStr);
  };
  const fmtTime = (dt?: string): string => {
    if (!dt || !dt.includes('T')) return '';
    try {
      const d = new Date(dt);
      if (isNaN(d.getTime())) return '';
      const h = d.getHours();
      const m = d.getMinutes();
      const ap = h >= 12 ? 'PM' : 'AM';
      const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
      return String(h12).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ap;
    } catch { return ''; }
  };
  const getIni = (n?: string): string =>
    n ? n.split(' ').map((w) => w[0] || '').join('').slice(0, 2).toUpperCase() : '?';

  const BC2 = '#d5d9e2';
  const TH2: React.CSSProperties = {
    textAlign: 'left', padding: '12px 16px',
    fontSize: 11, fontWeight: 600, color: TXTSUB,
    textTransform: 'uppercase', letterSpacing: .5,
    background: '#eef1f6', position: 'sticky', top: 0, zIndex: 10,
    boxShadow: `inset 0 1px 0 ${BC2}, inset 0 -1px 0 ${BC2}`,
  };
  const TD2: React.CSSProperties = {
    padding: '10px 16px', fontSize: 13, color: TXT,
    boxShadow: 'inset 0 -1px 0 #e5e7eb', verticalAlign: 'middle',
  };
  const tdFirst2 = { boxShadow: `inset 1px 0 0 ${BC2}, inset 0 -1px 0 #e5e7eb` };
  const tdLast2  = { boxShadow: `inset -1px 0 0 ${BC2}, inset 0 -1px 0 #e5e7eb` };
  const tdFirstL2 = { boxShadow: `inset 1px 0 0 ${BC2}, inset 0 -1px 0 ${BC2}`,  borderRadius: '0 0 0 8px' };
  const tdLastL2  = { boxShadow: `inset -1px 0 0 ${BC2}, inset 0 -1px 0 ${BC2}`, borderRadius: '0 0 8px 0' };
  const tdMidL2   = { boxShadow: `inset 0 -1px 0 ${BC2}` };

  const SH = ({ label, k, w, pl, extra }: { label: string; k: 'name' | 'action' | 'date'; w?: string; pl?: number; extra?: React.CSSProperties }) => {
    const active = sortKey === k;
    return (
      <th style={{ ...TH2, width: w, paddingLeft: pl !== undefined ? pl : 14, cursor: 'pointer', userSelect: 'none', ...(extra || {}) }}
          onClick={() => togSort(k)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {label}
          <span className="th-arrow" style={{
            display: 'inline-flex',
            color: active ? '#5a52e0' : '#cbd5e1',
            transform: active && sortDir === 'desc' ? 'rotate(180deg)' : '',
            opacity: active ? 1 : 0,
          }}><Ic name="ChevronDown" size={11} /></span>
        </div>
      </th>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {/* Toolbar — search left, count center, filter right */}
      <div style={{ padding: '0 0 16px', display: 'flex', alignItems: 'center', gap: 10, position: 'relative' }}>
        <div style={{ width: 220, display: 'flex', alignItems: 'center', gap: 6, padding: '5px 10px', borderRadius: 6, border: '1px solid #d4d4e8', background: '#fff', minHeight: 30, boxSizing: 'border-box' }}>
          <Ic name="Search" size={14} style={{ color: '#94a3b8', flexShrink: 0 }} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Subject or Message"
                 style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: 12, color: '#1f2937', flex: 1, minWidth: 0 }} />
          {search && (
            <div onClick={() => setSearch('')} style={{ cursor: 'pointer', color: '#94a3b8', display: 'flex', alignItems: 'center', padding: 2 }}>
              <Ic name="X" size={12} />
            </div>
          )}
        </div>
        <div style={{ flex: 1, textAlign: 'center' }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#94a3b8' }}>
            {filtered.length} Activit{filtered.length === 1 ? 'y' : 'ies'}
          </span>
        </div>
        <ActionFilterChip value={actionFilter} onChange={setActionFilter} options={actionTypes} />
      </div>

      {/* Table */}
      <div style={{ flex: 1, overflow: 'auto' }}>
        {filtered.length === 0 ? (
          <div style={{ padding: 40, color: TXTSUB, fontSize: 13, textAlign: 'center', border: '1px dashed #e2e8f0', borderRadius: 8 }}>
            {activities.length === 0 ? 'No activity yet. Use the lightning button on the header to log one.' : 'No activities match your filters.'}
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: '18%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '13%' }} />
              <col />
              <col style={{ width: 44 }} />
            </colgroup>
            <thead><tr>
              <SH label="Name"   k="name"   pl={14} extra={{ borderRadius: '8px 0 0 0', boxShadow: `inset 0 1px 0 ${BC2}, inset 0 -1px 0 ${BC2}, inset 1px 0 0 ${BC2}` }} />
              <SH label="Action" k="action" pl={14} />
              <SH label="Date"   k="date" />
              <th style={TH2}>Subject</th>
              <th style={TH2}>Message</th>
              <th style={{ ...TH2, width: 44, borderRadius: '0 8px 0 0', boxShadow: `inset 0 1px 0 ${BC2}, inset 0 -1px 0 ${BC2}, inset -1px 0 0 ${BC2}` }} />
            </tr></thead>
            <tbody>
              {filtered.map((a, i) => {
                const isLast = i === filtered.length - 1;
                return (
                  <tr key={a.id} className={'trow act-row' + (i % 2 ? ' trow-even' : '')}>
                    <td style={{ ...TD2, padding: '6px 4px 6px 8px', ...(isLast ? tdFirstL2 : tdFirst2) }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <div className="nav act-av" style={{
                          width: 30, height: 30, borderRadius: '50%',
                          border: '1.5px solid #e2e8f0',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 11, fontWeight: 700, color: '#94a3b8',
                          flexShrink: 0,
                        }}>{getIni(a.n)}</div>
                        <span style={{
                          fontWeight: 600, fontSize: 12, color: TXT,
                          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                          marginLeft: 4,
                        }}>{a.n || '—'}</span>
                      </div>
                    </td>
                    <td style={{ ...TD2, paddingLeft: 14, ...(isLast ? tdMidL2 : {}) }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0, opacity: .5 }}>
                          <ActIc type={a.t} size={13} style={{ color: 'currentColor' }} />
                        </span>
                        <span style={{ fontSize: 12 }}>
                          {a.t}
                          {a.sub && <span style={{ color: TXTSUB }}>{' · ' + a.sub}</span>}
                        </span>
                      </div>
                    </td>
                    <td style={{ ...TD2, fontSize: 12, ...(isLast ? tdMidL2 : {}) }}>
                      {fmtActD(a.d)}
                      {a.dt && fmtTime(a.dt) && (
                        <span style={{ color: '#94a3b8', marginLeft: 6, fontSize: 12 }}>{fmtTime(a.dt)}</span>
                      )}
                    </td>
                    <td style={{ ...TD2, fontWeight: 500, fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', ...(isLast ? tdMidL2 : {}) }}>
                      {a.t === 'Tour' ? (a.l || '') : (a.subject || '')}
                    </td>
                    <td style={{ ...TD2, fontSize: 12, color: TXTSUB, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', ...(isLast ? tdMidL2 : {}) }}>
                      {a.m || ''}
                    </td>
                    <td style={{ ...TD2, ...(isLast ? tdLastL2 : tdLast2) }} />
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// Small filter pill for activity action-type — mirrors the
// FilterChip pattern in the original detail-page activity toolbar.
function ActionFilterChip({ value, onChange, options }: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  const label = value === 'all' ? 'All Actions' : value;
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <div onClick={() => setOpen(!open)} style={{
        height: 30, minWidth: 130, padding: '0 28px 0 10px',
        fontSize: 12, fontWeight: 500, color: TXT,
        border: '1px solid #d4d4e8',
        borderRadius: open ? '6px 6px 0 0' : 6,
        background: '#fff', cursor: 'pointer',
        display: 'flex', alignItems: 'center', gap: 6,
        position: 'relative', whiteSpace: 'nowrap', boxSizing: 'border-box',
      }}>
        {value !== 'all' && <ActIc type={value} size={13} />}
        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)' }}>
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </div>
      {open && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, right: 0,
          minWidth: '100%',
          background: '#fff', border: '1px solid #d4d4e8', borderTop: 'none',
          borderRadius: '0 0 6px 6px',
          boxShadow: '0 8px 20px rgba(0,0,0,.1)',
          zIndex: 10, maxHeight: 288, overflowY: 'auto',
        }}>
          {value !== 'all' && (
            <div onClick={() => { onChange('all'); setOpen(false); }} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', cursor: 'pointer', color: TXT, fontSize: 12 }}
                 onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }}
                 onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}>
              <span>All Actions</span>
            </div>
          )}
          {options.filter((o) => o !== value).map((o) => (
            <div key={o} onClick={() => { onChange(o); setOpen(false); }}
                 style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', cursor: 'pointer', color: TXT, fontSize: 12 }}
                 onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }}
                 onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}>
              <ActIc type={o} size={13} />
              <span>{o}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Tasks tab ──────────────────────────────────────────────
// Full-width table (Subject / Notes / Status / Due Date / Completed),
// faithful to the legacy crm/js/tabs/tasks-tab.jsx layout + behavior
// (checkbox toggle, All/To-Do/Done filter, sortable Status/Due, inline
// add, edit modal, delete), wired to /api/tasks (vDotnetApi) via react-query.
// NOTE: like legacy, `notes` and a real priority are NOT persisted by the
// backend (the tasks API stores title/dueAt/completedAt only) — the Notes
// column + input mirror legacy and are display-only until the backend adds
// the columns (see docs/api/CONTACT_TABS_BACKEND_NEEDS.md).
type TaskFilter = 'All' | 'To Do' | 'Done';
function TasksTab({ contactId, contactName, onToast }: { contactId: string; contactName: string; onToast: (msg: string) => void }) {
  const qc = useQueryClient();
  const { data: tasks = [], isLoading } = useQuery<ApiTask[]>({
    queryKey: ['tasks', contactId],
    queryFn: () => vDotnetApi.getTasks({ contactId, limit: 200 }),
    enabled: !!contactId,
  });
  const [filter, setFilter]         = useState<TaskFilter>('All');
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortKey, setSortKey]       = useState<'due' | 'status'>('due');
  const [sortDir, setSortDir]       = useState<'asc' | 'desc'>('asc');
  const [modalOpen, setModalOpen]   = useState(false);
  const [editTask, setEditTask]     = useState<ApiTask | null>(null);
  const filterRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!filterOpen) return;
    const h = (e: MouseEvent) => { if (filterRef.current && !filterRef.current.contains(e.target as Node)) setFilterOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [filterOpen]);

  // Map the API shape to the legacy row model. `notes`/`priority` are not
  // stored by the backend (always blank / 'normal'), exactly as in legacy.
  const rows = tasks.map((t) => ({
    id: t.id,
    subject: t.title || '',
    done: t.completedAt != null,
    due: t.dueAt ? t.dueAt.slice(0, 10) : '',
    completed: t.completedAt ? t.completedAt.slice(0, 10) : null,
    message: (t as { message?: string }).message ?? '',
    priority: 'normal',
  }));
  const filtered = rows
    .filter((t) => (filter === 'All' ? true : filter === 'Done' ? t.done : !t.done))
    .sort((a, b) => {
      const d = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'due')    return d * ((a.due || '9').localeCompare(b.due || '9'));
      if (sortKey === 'status') return d * ((a.done ? 1 : 0) - (b.done ? 1 : 0));
      return 0;
    });

  const sort = (k: 'due' | 'status') => { if (sortKey === k) setSortDir((s) => (s === 'asc' ? 'desc' : 'asc')); else { setSortKey(k); setSortDir('asc'); } };
  const sDot = (t: { done: boolean; priority: string }) => (t.done ? '#94a3b8' : t.priority === 'high' ? '#ef4444' : '#f59e0b');

  const toggleDone = async (id: string, currentlyDone: boolean) => {
    try {
      await vDotnetApi.updateTask(id, { completedAt: currentlyDone ? null : new Date().toISOString() });
      qc.invalidateQueries({ queryKey: ['tasks', contactId] });
    } catch (e) { onToast('Update failed: ' + (e instanceof Error ? e.message : '')); }
  };
  const del = async (id: string) => {
    try {
      await vDotnetApi.deleteTask(id);
      qc.invalidateQueries({ queryKey: ['tasks', contactId] });
      onToast('Task deleted');
    } catch (e) { onToast('Delete failed: ' + (e instanceof Error ? e.message : '')); }
  };
  const openAdd     = () => { setEditTask(null); setModalOpen(true); };
  const openEditRow = (id: string) => { setEditTask(tasks.find((t) => t.id === id) ?? null); setModalOpen(true); };
  const closeModal  = () => { setModalOpen(false); setEditTask(null); };
  // Saved from the shared Actions → Task modal (ActivityModal). Map its record
  // onto the tasks API: Subject → title, Date+Time → dueAt, status → completedAt,
  // Message → message (sent; persisted once the backend column lands).
  const saveFromModal = async (rec: ActivityRecord) => {
    const title = (rec.subject || '').trim() || (rec.m || '').trim() || 'Task';
    const dueAt = rec.dt || (rec.d ? rec.d + 'T00:00:00Z' : null);
    const completedAt = rec.sub === 'Completed' ? (editTask?.completedAt ?? new Date().toISOString()) : null;
    const payload = { title, dueAt, completedAt, message: (rec.m || '').trim() };
    try {
      if (editTask) await vDotnetApi.updateTask(editTask.id, payload);
      else          await vDotnetApi.createTask({ contactId, ...payload });
      qc.invalidateQueries({ queryKey: ['tasks', contactId] });
      onToast(editTask ? 'Task updated' : 'Task added');
    } catch (e) { onToast('Save failed: ' + (e instanceof Error ? e.message : '')); }
  };

  const TH: React.CSSProperties = { padding: '10px 14px', fontSize: 11, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '.5px', background: '#eef1f6', borderBottom: '1px solid #e8eaef', whiteSpace: 'nowrap', textAlign: 'left' };
  const TD: React.CSSProperties = { padding: '10px 14px', fontSize: 13, borderBottom: '1px solid #e8eaef', verticalAlign: 'middle', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' };
  const SortIc = ({ k }: { k: 'due' | 'status' }) => {
    const active = sortKey === k;
    return <span style={{ display: 'inline-flex', marginLeft: 3, color: active ? 'var(--primary)' : '#c0c8d4', verticalAlign: 'middle' }}><Ic name={active && sortDir === 'desc' ? 'ChevronDown' : 'ChevronUp'} size={11} /></span>;
  };
  const FILTERS: TaskFilter[] = ['All', 'To Do', 'Done'];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div style={{ padding: '20px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        {/* Filter dropdown (left) */}
        <div ref={filterRef} style={{ position: 'relative' }}>
          <div onClick={() => setFilterOpen(!filterOpen)} style={{ height: 30, minWidth: 96, padding: '0 28px 0 10px', fontSize: 12, color: TXTNAME, border: '1px solid #d4d4e8', borderRadius: filterOpen ? '6px 6px 0 0' : 6, background: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', position: 'relative', whiteSpace: 'nowrap', boxSizing: 'border-box' }}>
            <span style={{ flex: 1 }}>{filter}</span>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ position: 'absolute', right: 9, top: '50%', transform: 'translateY(-50%)' }}><polyline points="6 9 12 15 18 9" /></svg>
          </div>
          {filterOpen && (
            <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, minWidth: '100%', background: '#fff', border: '1px solid #d4d4e8', borderTop: 'none', borderRadius: '0 0 6px 6px', boxShadow: '0 8px 20px rgba(0,0,0,.1)', zIndex: 10 }}>
              {FILTERS.map((f) => (
                <div key={f} onClick={() => { setFilter(f); setFilterOpen(false); }} style={{ padding: '8px 10px', cursor: 'pointer', fontSize: 12, color: f === filter ? 'var(--primary)' : TXTNAME, fontWeight: f === filter ? 600 : 400 }} onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }} onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}>{f}</div>
              ))}
            </div>
          )}
        </div>
        {/* Add task (right) — purple, consistent with the Add Contact button */}
        <button className="vbtn on vbtn-add" title="Add Task" onClick={openAdd} style={{ width: 30, height: 30 }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
        </button>
      </div>

      <div style={{ flex: 1, overflow: 'auto', minHeight: 0, padding: '0 28px 28px' }}>
      <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
          <colgroup>
            <col style={{ width: 40 }} /><col style={{ width: '22%' }} /><col /><col style={{ width: 130 }} /><col style={{ width: 120 }} /><col style={{ width: 120 }} /><col style={{ width: 76 }} />
          </colgroup>
          <thead><tr>
            <th style={TH} />
            <th style={TH}>Subject</th>
            <th style={TH}>Message</th>
            <th style={{ ...TH, cursor: 'pointer' }} onClick={() => sort('status')}>Status<SortIc k="status" /></th>
            <th style={{ ...TH, cursor: 'pointer' }} onClick={() => sort('due')}>Due Date<SortIc k="due" /></th>
            <th style={TH}>Completed</th>
            <th style={TH} />
          </tr></thead>
          <tbody>
            {isLoading && <tr><td colSpan={7} style={{ padding: 32, textAlign: 'center', color: TXTSUB, fontSize: 12 }}>Loading…</td></tr>}
            {!isLoading && filtered.map((t, i) => {
              const bg = i % 2 === 0 ? '#fff' : '#f9fafb';
              return (
                <tr key={t.id} style={{ background: bg }} onMouseEnter={(e) => { e.currentTarget.style.background = '#f8f9ff'; }} onMouseLeave={(e) => { e.currentTarget.style.background = bg; }}>
                  <td style={{ ...TD, textAlign: 'center', padding: '10px 4px' }}>
                    <div onClick={() => toggleDone(t.id, t.done)} title={t.done ? 'Reopen' : 'Mark done'} style={{ width: 16, height: 16, borderRadius: 3, border: t.done ? '2px solid #818cf8' : '2px solid #cbd5e1', background: t.done ? '#818cf8' : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', margin: '0 auto' }}>
                      {t.done && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>}
                    </div>
                  </td>
                  <td style={TD}><span onClick={() => openEditRow(t.id)} style={{ color: 'var(--primary)', fontWeight: 500, cursor: 'pointer' }}>{t.subject || 'Untitled task'}</span></td>
                  <td style={{ ...TD, color: TXT }}>{t.message || ''}</td>
                  <td style={TD}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div style={{ width: 10, height: 10, borderRadius: 2, background: sDot(t), flexShrink: 0 }} />
                      <span style={{ fontSize: 12, color: t.done ? TXTSUB : TXT }}>{t.done ? 'Done' : 'To Do'}</span>
                    </div>
                  </td>
                  <td style={{ ...TD, fontSize: 12, color: TXT }}>{t.due ? fmtD(t.due) : '—'}</td>
                  <td style={{ ...TD, fontSize: 12, color: TXTSUB }}>{t.completed ? fmtD(t.completed) : '—'}</td>
                  <td style={{ ...TD, padding: '10px 10px 10px 4px' }}>
                    <div style={{ display: 'flex', gap: 4, justifyContent: 'flex-end' }}>
                      <button className="aicon" title="Edit" onClick={() => openEditRow(t.id)} style={{ width: 26, height: 26, cursor: 'pointer' }}><Ic name="Edit" size={11} /></button>
                      <button className="aicon aicon-danger" title="Delete" onClick={() => del(t.id)} style={{ width: 26, height: 26, cursor: 'pointer' }}><Ic name="Trash" size={11} /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!isLoading && filtered.length === 0 && <tr><td colSpan={7} style={{ padding: 40, textAlign: 'center', color: TXTSUB, fontSize: 12 }}>No tasks</td></tr>}
          </tbody>
        </table>
      </div>
      </div>

      {modalOpen && (
        <ActivityModal
          action="task"
          contact={{ id: contactId, name: contactName }}
          existing={editTask ? {
            id: editTask.id,
            cid: contactId,
            subject: editTask.title || '',
            m: (editTask as { message?: string }).message || '',
            sub: editTask.completedAt ? 'Completed' : 'New',
            d: editTask.dueAt ? editTask.dueAt.slice(0, 10) : undefined,
            dt: editTask.dueAt || undefined,
          } : undefined}
          onClose={closeModal}
          onLog={saveFromModal}
        />
      )}
    </div>
  );
}

// ── Notes tab ──────────────────────────────────────────────
// Loads structured notes from /api/contacts/:id/notes (vDotnetApi).
// Textarea at top adds a new note on Save (Ctrl+Enter also works).
// Each note shows body + relative timestamp + delete button.
function NotesTab({ contactId, onToast }: { contactId: string; onToast: (msg: string) => void }) {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['notes', contactId],
    queryFn: () => vDotnetApi.getNotes(contactId, { to: 50 }),
    enabled: !!contactId,
  });
  const notes: ApiContactNote[] = data?.items ?? [];
  const [draft, setDraft]     = useState('');
  const [saving, setSaving]   = useState(false);
  const [search, setSearch]   = useState('');
  const [sortDesc, setSortDesc] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const save = async () => {
    if (!draft.trim()) return;
    setSaving(true);
    try {
      await vDotnetApi.createNote(contactId, draft.trim());
      qc.invalidateQueries({ queryKey: ['notes', contactId] });
      setDraft('');
      onToast('Note saved');
    } catch (e) {
      onToast('Save failed: ' + (e instanceof Error ? e.message : ''));
    } finally { setSaving(false); }
  };

  const saveEdit = async (noteId: string) => {
    if (!editDraft.trim()) return;
    try {
      await vDotnetApi.updateNote(contactId, noteId, editDraft.trim());
      qc.invalidateQueries({ queryKey: ['notes', contactId] });
      setEditingId(null);
      onToast('Note updated');
    } catch (e) { onToast('Save failed: ' + (e instanceof Error ? e.message : '')); }
  };

  const del = async (noteId: string) => {
    try {
      await vDotnetApi.deleteNote(contactId, noteId);
      qc.invalidateQueries({ queryKey: ['notes', contactId] });
    } catch (e) { onToast('Delete failed: ' + (e instanceof Error ? e.message : '')); }
  };

  const fmtAgo = (iso: string): string => {
    const diff = Date.now() - new Date(iso).getTime();
    const min = Math.floor(diff / 60000);
    if (min < 1) return 'just now';
    if (min < 60) return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h ago`;
    return fmtD(iso.slice(0, 10));
  };

  const visible = notes
    .filter((n) => !search || (n.body || '').toLowerCase().includes(search.toLowerCase()))
    .slice()
    .sort((a, b) => {
      const d = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return sortDesc ? -d : d;
    });

  if (isLoading) return <div style={{ padding: 24, color: TXTSUB, fontSize: 12 }}>Loading notes…</div>;

  return (
    <div style={{ maxWidth: 720 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: TXTSUB, textTransform: 'uppercase', letterSpacing: '.4px' }}>Contact Notes</div>
        <div style={{ flex: 1 }} />
        <div style={{ position: 'relative', width: 180 }}>
          <Ic name="Search" size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', pointerEvents: 'none' }} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search notes" style={{ paddingLeft: 28, paddingRight: 8, height: 28, borderRadius: 5, border: '1px solid #d4d4e8', fontSize: 12, outline: 'none', color: '#334155', fontFamily: "'Open Sans',sans-serif", width: '100%', background: '#fff', boxSizing: 'border-box' }} />
        </div>
        <button className="tbtn" style={{ height: 28, padding: '0 10px', fontSize: 11, gap: 5 }} title="Toggle order" onClick={() => setSortDesc((s) => !s)}>
          {sortDesc ? 'Newest' : 'Oldest'}
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ transform: sortDesc ? 'none' : 'rotate(180deg)' }}><polyline points="6 9 12 15 18 9" /></svg>
        </button>
      </div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 16, alignItems: 'flex-end' }}>
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save(); }}
          placeholder="Add a note… (Ctrl+Enter to save)"
          rows={3}
          style={{ flex: 1, padding: '10px 12px', borderRadius: 6, border: '1px solid #d4d4e8', outline: 'none', fontSize: 13, lineHeight: 1.6, color: TXT, fontFamily: "'Open Sans',sans-serif", resize: 'vertical', background: '#fff' }}
        />
        <button className="tbtn on"
          style={{ height: 34, padding: '0 14px', fontSize: 12, flexShrink: 0, opacity: (!draft.trim() || saving) ? .5 : 1 }}
          onClick={save} disabled={saving || !draft.trim()}>
          {saving ? '…' : 'Save'}
        </button>
      </div>
      {visible.length === 0 ? (
        <div style={{ padding: 24, color: TXTSUB, fontSize: 12, textAlign: 'center', border: '1px dashed #e2e8f0', borderRadius: 8 }}>
          {notes.length === 0 ? 'No notes yet. Type a note above and click Save.' : 'No notes match your search.'}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {visible.map((n) => {
            const editing = editingId === n.id;
            return (
              <div key={n.id} style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, padding: '12px 16px' }}>
                {editing ? (
                  <>
                    <textarea value={editDraft} autoFocus onChange={(e) => setEditDraft(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) saveEdit(n.id); else if (e.key === 'Escape') setEditingId(null); }}
                      rows={3}
                      style={{ width: '100%', padding: '8px 10px', borderRadius: 6, border: '1px solid #d4d4e8', outline: 'none', fontSize: 13, lineHeight: 1.6, color: TXT, fontFamily: "'Open Sans',sans-serif", resize: 'vertical', background: '#fff', boxSizing: 'border-box' }} />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                      <button className="tbtn" style={{ height: 28, padding: '0 10px', fontSize: 12 }} onClick={() => setEditingId(null)}>Cancel</button>
                      <button className="tbtn on" style={{ height: 28, padding: '0 12px', fontSize: 12, opacity: editDraft.trim() ? 1 : .5 }} onClick={() => saveEdit(n.id)} disabled={!editDraft.trim()}>Save</button>
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ fontSize: 13, color: TXT, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{n.body}</div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                      <span style={{ fontSize: 10, color: TXTSUB }}>{fmtAgo(n.createdAt)}</span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button className="aicon" title="Edit" onClick={() => { setEditingId(n.id); setEditDraft(n.body ?? ''); }} style={{ width: 26, height: 26, cursor: 'pointer' }}><Ic name="Edit" size={12} /></button>
                        <button className="aicon aicon-danger" title="Delete" onClick={() => del(n.id)} style={{ width: 26, height: 26, cursor: 'pointer' }}><Ic name="Trash" size={12} /></button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Inline-editable field row ──────────────────────────────
// Click the value to start editing, commit on Enter or blur,
// Escape cancels. Mirrors the original detail-page's DpTextField
// but simpler (no autoWidth / no commitRef bridge). Same .dp-frow
// / .dp-flbl / .dp-fval CSS classes from global.css so the visual
// is identical to the read-only port.
function EditableField({ label, value, adornment, onSave }: {
  label: string;
  value?: string;
  adornment?: React.ReactNode;
  onSave: (next: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value || '');
  // Keep draft synced when value changes externally (e.g. after a refresh).
  useEffect(() => { if (!editing) setDraft(value || ''); }, [value, editing]);
  const commit = () => {
    if (draft !== (value || '')) onSave(draft);
    setEditing(false);
  };
  const cancel = () => { setDraft(value || ''); setEditing(false); };
  return (
    <div className="dp-frow" style={{ display: 'flex', alignItems: 'center', borderBottom: '1px solid #e8eaef', padding: '10px 0' }}>
      <div className="dp-flbl" style={{ width: 120, fontSize: 10, fontWeight: 600, color: TXTSUB, textTransform: 'uppercase', letterSpacing: '.4px', flexShrink: 0 }}>{label}</div>
      <div className="dp-fval" style={{ flex: 1, fontSize: 13, color: value ? TXT : '#cbd5e1', display: 'flex', alignItems: 'center', gap: 8, cursor: 'text' }}
           onClick={() => { if (!editing) setEditing(true); }}>
        {adornment}
        {editing ? (
          <input
            value={draft}
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit();
              else if (e.key === 'Escape') cancel();
            }}
            style={{
              flex: 1, border: 'none', outline: 'none',
              background: 'transparent', fontSize: 13, color: TXT,
              padding: 0, fontFamily: "'Open Sans',sans-serif",
            }}
          />
        ) : (
          <span style={{ flex: 1 }}>{value || '—'}</span>
        )}
      </div>
    </div>
  );
}
