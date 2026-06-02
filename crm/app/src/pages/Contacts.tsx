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

import { useState, useMemo, useRef } from 'react';
import { useDrop } from '../lib/useDrop';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ic, ActIc } from '../components/Ic';
import Tip from '../components/Tip';
import AV from '../components/AV';
import PhI from '../components/PhI';
import Toast from '../components/Toast';
import QuickActions from '../components/QuickActions';
import TagIconBtn from '../components/TagIconBtn';
import ClientBoard from '../components/ClientBoard';
import GridView from '../components/GridView';
import { StatusCell, MultiCell, SourceCell } from '../components/cells';
import ActivityModal from '../components/modals/ActivityModal';
import ConfirmModal from '../components/modals/ConfirmModal';
import ContactForm, { type ContactFormResult } from '../components/modals/ContactForm';
import EmailComposer, { type EmailActivityRecord } from '../components/modals/EmailComposer';
import { TXT, TXTSUB, TXTNAME, STATUSES, TYPES, COL_PAD } from '../lib/constants';
import { fmtD, daysSince } from '../lib/helpers';
import { vApi, vDotnetApi } from '../api/client';
import { SEED_CONTACTS, SEED_ACTIVITIES } from '../lib/seedData';
import type { ContactRow, ActivityMap, ActivityRow } from '../components/dashboard/ScheduleSection';

type ActionKey = 'call' | 'tour' | 'meeting' | 'sms' | 'task';

// ── Style tokens (list-view rhythm — looser than dashboard) ────────
const BC = '#d5d9e2';
const ROW_PAD = 14;
const COL_NAME = '18%';
const COL_REST = '13.67%';
const TH: React.CSSProperties = {
  textAlign: 'left', padding: `12px ${COL_PAD}px`,
  fontSize: 11, fontWeight: 600, color: TXTSUB,
  textTransform: 'uppercase', letterSpacing: .5,
  background: '#eef1f6', position: 'sticky', top: 0, zIndex: 10,
  boxShadow: `inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}`,
};
const TD: React.CSSProperties = {
  padding: `12.5px ${COL_PAD}px`,
  fontSize: 13, color: TXT,
  boxShadow: 'inset 0 -1px 0 #e5e7eb',
};

const PAGE_SIZE = 20;

// ── Filter components (ported from crm/js/filters.jsx) ─────────────
const CHKSVG = <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#5a52e0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>;

function FmtMulti({ items }: { items: string[] }) {
  if (items.length === 1) return <>{items[0]}</>;
  return <>{items[0]} <span style={{ color: '#94a3b8', fontWeight: 400 }}>+{items.length - 1}</span></>;
}

function MultiFilter({ label, options, selected, onChange }: {
  label: string; options: string[]; selected: string[]; onChange: (v: string[]) => void;
}) {
  const r = useRef<HTMLDivElement>(null);
  const [o, setO] = useDrop(r);
  const [xHov, setXHov] = useState(false);
  const allOpts = [...options, 'None'];
  const tog = (v: string) => onChange(selected.includes(v) ? selected.filter(x => x !== v) : [...selected, v]);
  return (
    <div className="fdd" ref={r}>
      <div className={'ftrig' + (o ? ' open' : '')} onClick={() => setO(!o)}
        onMouseEnter={() => setXHov(true)} onMouseLeave={() => setXHov(false)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
          {selected.length > 0
            ? <span style={{ fontSize: 12, color: TXT, overflow: 'hidden', flex: 1, minWidth: 0 }}><FmtMulti items={selected} /></span>
            : <span style={{ color: '#94a3b8', fontSize: 13 }}>{label}</span>}
        </div>
        {selected.length > 0 && xHov
          ? <span className="fclear-swap" onClick={e => { e.stopPropagation(); onChange([]); }}><Ic name="X" size={14} /></span>
          : <span style={{ color: '#94a3b8', transition: 'transform .2s', transform: o ? 'rotate(180deg)' : '', display: 'flex' }}><Ic name="ChevronDown" size={15} /></span>}
      </div>
      {o && (
        <div className="fmenu">
          {allOpts.map(x => (
            <div key={x} className="fopt" onClick={() => tog(x)}>
              <div className="fchk">{selected.includes(x) && CHKSVG}</div>
              <span style={{ color: selected.includes(x) ? TXTNAME : TXT, fontWeight: selected.includes(x) ? 600 : 400 }}>{x}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function StatusFilter({ selected, onChange }: { selected: string[]; onChange: (v: string[]) => void }) {
  const r = useRef<HTMLDivElement>(null);
  const [o, setO] = useDrop(r);
  const [xHov, setXHov] = useState(false);
  const tog = (s: string) => onChange(selected.includes(s) ? selected.filter(x => x !== s) : [...selected, s]);
  return (
    <div className="fdd" ref={r}>
      <div className={'ftrig' + (o ? ' open' : '')} onClick={() => setO(!o)}
        onMouseEnter={() => setXHov(true)} onMouseLeave={() => setXHov(false)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
          <Ic name="Signal" size={15} style={{ color: '#818cf8' }} />
          {selected.length > 0
            ? <span style={{ fontSize: 12, color: TXT, overflow: 'hidden', flex: 1, minWidth: 0 }}><FmtMulti items={selected} /></span>
            : <span style={{ color: '#94a3b8', fontSize: 13 }}>Status</span>}
        </div>
        {selected.length > 0 && xHov
          ? <span className="fclear-swap" onClick={e => { e.stopPropagation(); onChange([]); }}><Ic name="X" size={14} /></span>
          : <span style={{ color: '#94a3b8', transition: 'transform .2s', transform: o ? 'rotate(180deg)' : '', display: 'flex' }}><Ic name="ChevronDown" size={15} /></span>}
      </div>
      {o && (
        <div className="fmenu">
          {[...STATUSES, 'None'].map(s => (
            <div key={s} className="fopt" onClick={() => tog(s)}>
              <div className="fchk">{selected.includes(s) && CHKSVG}</div>
              <span style={{ color: selected.includes(s) ? TXTNAME : TXT, fontWeight: selected.includes(s) ? 600 : 400 }}>{s}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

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

function useContactsData() {
  return useQuery({
    queryKey: ['contacts', 'list'],
    queryFn: async (): Promise<{ contacts: ContactRow[]; activities: ActivityMap }> => {
      try {
        const [contactsRes, activitiesRes] = await Promise.all([
          vApi.getContacts({ from: 0, to: 500 }),
          vApi.getActivities({ limit: 1000 }),
        ]);
        const contacts = (contactsRes as { items?: ContactRow[] }).items ?? [];
        const flat = (activitiesRes as { data?: Array<Record<string, unknown>> }).data ?? [];
        const activities: ActivityMap = {};
        for (const raw of flat) {
          const a = raw as { cid?: string; contactId?: string } & Record<string, unknown>;
          const cid = (a.cid || a.contactId) as string | undefined;
          if (!cid) continue;
          (activities[cid] ||= []).push(a as never);
        }
        // Fallback to seed when API has no contacts (same pattern as Dashboard).
        if (contacts.length === 0) return { contacts: SEED_CONTACTS, activities: SEED_ACTIVITIES };
        return { contacts, activities };
      } catch {
        return { contacts: SEED_CONTACTS, activities: SEED_ACTIVITIES };
      }
    },
  });
}

type SortKey = 'name' | 'phone' | 'status' | 'type' | 'source' | 'lastContact';

export default function Contacts() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['contacts', 'list'] });
  const { data } = useContactsData();
  const { data: sourceDefs } = useQuery({
    queryKey: ['contacts', 'sources'],
    queryFn: () => vApi.getSources(),
    staleTime: 5 * 60 * 1000,
  });
  const sourceOptions = sourceDefs?.map(s => s.key) ?? SOURCE_OPTIONS;
  // Local overlay state — until vApi.updateContact / deleteContact ship.
  const [contactsOverlay, setContactsOverlay] = useState<Record<string, Partial<ContactRow>>>({});
  const [deletedIds, setDeletedIds] = useState<Set<string>>(new Set());
  const [extraActivities, setExtraActivities] = useState<ActivityRow[]>([]);
  const [addedContacts, setAddedContacts] = useState<ContactRow[]>([]);
  const [extraTags, setExtraTags] = useState<string[]>([]);
  const rawContacts = data?.contacts ?? [];
  const contacts = [
    ...addedContacts,
    ...rawContacts
      .filter((c) => !deletedIds.has(c.id))
      .map((c) => (contactsOverlay[c.id] ? { ...c, ...contactsOverlay[c.id] } : c)),
  ];
  const activities: ActivityMap = { ...(data?.activities ?? {}) };
  for (const rec of extraActivities) {
    (activities[rec.cid] ||= []).unshift(rec);
  }

  const [view, setView] = useState<'list' | 'grid' | 'pipeline' | 'sync'>('list');
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string[]>([]);
  const [typeFilter,   setTypeFilter]   = useState<string[]>([]);
  const [tagsFilter,   setTagsFilter]   = useState<string[]>([]);
  const [sourceFilter, setSourceFilter] = useState<string[]>([]);
  const [sel, setSel] = useState<Set<string>>(new Set());
  // Modal state
  const [actModal, setActModal] = useState<{ contact: ContactRow; action: ActionKey } | null>(null);
  const [delContact, setDelContact] = useState<ContactRow | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [formModal, setFormModal] = useState<{ mode: 'edit'; contact: ContactRow } | { mode: 'create' } | null>(null);
  const [emailModal, setEmailModal] = useState<{ contact: ContactRow } | null>(null);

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
      } catch (e) { setToastMsg('Save failed: ' + (e instanceof Error ? e.message : '')); }
    } else {
      const newId = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : ('c_' + Math.random().toString(36).slice(2));
      setAddedContacts((p) => [{
        id: newId, displayAs: r.displayAs, ...r.person,
        status: r.status, types: r.types, source: r.source,
        lastContact: new Date().toISOString().slice(0, 10),
      } as ContactRow, ...p]);
      setToastMsg('Contact created');
      setFormModal(null);
      try {
        await vApi.createContact({
          id: newId, ...r.person,
          status: r.status, types: r.types, source: r.source, displayAs: r.displayAs,
        });
        setAddedContacts((p) => p.filter((x) => x.id !== newId));
        refresh();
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
  const updateTagsForContact = async (id: string, tags: string[]) => {
    setContactsOverlay((p) => ({ ...p, [id]: { ...(p[id] || {}), tags } as Partial<ContactRow> }));
    try { await vApi.updateContact(id, { tags }); refresh(); } catch (e) { setToastMsg('Tags save failed: ' + (e instanceof Error ? e.message : '')); }
  };
  const addTag = (t: string) => { setExtraTags((p) => (p.includes(t) ? p : [...p, t])); };
  const allTags = Array.from(new Set([
    ...extraTags,
    ...contacts.flatMap((c) => ((c as { tags?: string[] }).tags) || []),
  ])).sort();
  const onQuickAction = (c: ContactRow, action: 'email' | 'call' | 'tour' | 'meeting' | 'sms' | 'task') => {
    if (action === 'email') { setEmailModal({ contact: c }); return; }
    setActModal({ contact: c, action });
  };
  const handleActivitySaved = async (rec: ActivityRow & { cid: string }) => {
    setExtraActivities((p) => [rec, ...p]);
    setToastMsg(`${rec.t} ${(rec.sub || '').toLowerCase()} — logged`);
    try {
      await vApi.createActivity(rec);
      setExtraActivities((p) => p.filter((a) => a.id !== rec.id));
      // When a Task activity is logged from the contacts page, also write it
      // to the .NET tasks table so it appears in the Tasks tab on contact detail.
      if (rec.t === 'Task' && rec.cid) {
        vDotnetApi.createTask({
          contactId: rec.cid,
          title: rec.subject || rec.m || 'Task',
          dueAt: rec.d ? rec.d + 'T00:00:00Z' : null,
        }).catch(() => {});
      }
      refresh();
    } catch (e) { setToastMsg('Save failed: ' + (e instanceof Error ? e.message : '')); }
  };
  const confirmDelete = async () => {
    if (!delContact) return;
    const id = delContact.id;
    setDeletedIds((p) => new Set(p).add(id));
    setToastMsg('Contact deleted');
    setDelContact(null);
    try { await vApi.deleteContact(id); refresh(); } catch (e) {
      setToastMsg('Delete failed — restoring. ' + (e instanceof Error ? e.message : ''));
      setDeletedIds((p) => { const n = new Set(p); n.delete(id); return n; });
    }
  };

  const togSort = (k: SortKey) => {
    if (sortKey === k) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(k); setSortDir('asc'); }
  };

  // Filter + sort. Search across name, email, phone1.
  const fl = useMemo(() => {
    const q = search.trim().toLowerCase();
    const out = contacts.filter((c) => {
      if (!q) return true;
      const name = (c.displayAs === 'company' && c.company ? c.company : c.name) || '';
      const email = (c as { email?: string }).email || '';
      const phone = (c as { phone1?: string }).phone1 || '';
      return name.toLowerCase().includes(q)
        || email.toLowerCase().includes(q)
        || phone.toLowerCase().includes(q);
    }).filter((c) => {
      const status = (c as { status?: string }).status || '';
      const source = (c as { source?: string }).source || '';
      const types  = (c as { types?: string[] }).types  || [];
      const tags   = (c as { tags?:  string[] }).tags   || [];
      if (statusFilter.length && !statusFilter.some(s => s === 'None' ? !status : s === status)) return false;
      if (sourceFilter.length && !sourceFilter.some(s => s === 'None' ? !source : s === source)) return false;
      if (typeFilter.length   && !typeFilter.some(t   => t === 'None' ? types.length === 0 : types.includes(t))) return false;
      if (tagsFilter.length   && !tagsFilter.some(t   => t === 'None' ? tags.length  === 0 : tags.includes(t)))  return false;
      return true;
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
  }, [contacts, activities, search, sortKey, sortDir, statusFilter, sourceFilter, typeFilter, tagsFilter]);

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
        ...TH, width: w || COL_REST, paddingLeft: pl !== undefined ? pl : COL_PAD,
        cursor: 'pointer', userSelect: 'none',
      }} onClick={() => togSort(k)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {label}
          <span className="th-arrow" style={{
            display: 'inline-flex',
            color: a ? '#5a52e0' : '#cbd5e1',
            transform: a && sortDir === 'desc' ? 'rotate(180deg)' : '',
            opacity: a ? 1 : 0,
          }}><Ic name="ChevronDown" size={11} /></span>
        </div>
      </th>
    );
  };

  // View-switcher pill row — only "list" works for now. Clicking other
  // views leaves the state but renders the same content with a notice.
  const viewSwitch = (
    <div style={{ display: 'flex', gap: 6, width: 130 }}>
      {(['list', 'grid', 'pipeline', 'sync'] as const).map((v) => (
        <Tip key={v} text={v === 'list' ? 'List View' : v === 'grid' ? 'Grid View' : v === 'pipeline' ? 'Client Pipeline' : 'Sync Contacts'} pos="top">
          <button className={'vbtn' + (view === v ? ' on' : '')} onClick={() => setView(v)}>
            <Ic name={v === 'list' ? 'List' : v === 'grid' ? 'Grid' : v === 'pipeline' ? 'Signal' : 'Sync'} size={v === 'pipeline' ? 15 : 13} />
          </button>
        </Tip>
      ))}
    </div>
  );

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      {/* View switcher row */}
      <div style={{ padding: '12px 24px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
        {viewSwitch}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: TXTSUB }}>{fl.length} Contact{fl.length !== 1 ? 's' : ''}</span>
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
      {/* Filter / search toolbar */}
      <div style={{ background: '#eef1f6', borderBottom: '1px solid #dde1e8', padding: '12px 24px', flexShrink: 0 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          {/* Search */}
          <div className="sw" style={{ maxWidth: 220 }}>
            <div className="sb">
              <Ic name="Search" size={16} style={{ color: '#94a3b8', flexShrink: 0 }} />
              <input
                placeholder="Name or Company" value={search}
                onChange={e => { setSearch(e.target.value); setPage(1); }}
              />
              {search && <span className="fclear" onClick={() => { setSearch(''); setPage(1); }}><Ic name="X" size={14} /></span>}
            </div>
          </div>
          {/* Status */}
          <StatusFilter selected={statusFilter} onChange={v => { setStatusFilter(v); setPage(1); }} />
          {/* Type */}
          <MultiFilter label="Type" options={[...TYPES]} selected={typeFilter} onChange={v => { setTypeFilter(v); setPage(1); }} />
          {/* Tags */}
          <MultiFilter label="Tags" options={allTags} selected={tagsFilter} onChange={v => { setTagsFilter(v); setPage(1); }} />
          {/* Source */}
          <MultiFilter label="Source" options={sourceOptions} selected={sourceFilter} onChange={v => { setSourceFilter(v); setPage(1); }} />
          {/* Clear all */}
          {(statusFilter.length > 0 || sourceFilter.length > 0 || typeFilter.length > 0 || tagsFilter.length > 0) && (
            <button onClick={() => { setStatusFilter([]); setSourceFilter([]); setTypeFilter([]); setTagsFilter([]); setPage(1); }}
              className="fclear-swap-danger" style={{ padding: '0 10px', height: 36, border: '1px solid #fca5a5', borderRadius: 6, fontSize: 11, background: '#fff', cursor: 'pointer', whiteSpace: 'nowrap' }}>
              Clear filters
            </button>
          )}
        </div>
      </div>

      {sel.size > 0 && (
        <div style={{ background: '#1e293b', color: '#fff', padding: '10px 24px', display: 'flex', alignItems: 'center', gap: 16, flexShrink: 0 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>{sel.size} selected</span>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: '#94a3b8' }}>Set status:</span>
            {STATUSES.map(s => (
              <button key={s} onClick={async () => {
                const ids = Array.from(sel);
                try {
                  await vApi.bulkUpdateStatus(ids, s);
                  ids.forEach(id => setContactsOverlay(p => ({ ...p, [id]: { ...(p[id] || {}), status: s } as Partial<ContactRow> })));
                  setToastMsg(`${ids.length} contact${ids.length !== 1 ? 's' : ''} → ${s}`);
                } catch (e) { setToastMsg('Bulk update failed: ' + (e instanceof Error ? e.message : '')); }
                clearSel(); refresh();
              }} style={{ padding: '3px 9px', border: '1px solid #475569', borderRadius: 4, background: 'transparent', color: '#e2e8f0', fontSize: 11, cursor: 'pointer' }}>
                {s}
              </button>
            ))}
          </div>
          <button onClick={clearSel} style={{ marginLeft: 'auto', padding: '3px 9px', border: '1px solid #475569', borderRadius: 4, background: 'transparent', color: '#94a3b8', fontSize: 12, cursor: 'pointer' }}>
            Clear selection
          </button>
        </div>
      )}

      {view === 'pipeline' && (
        <div style={{ flex: 1, minHeight: 0, overflow: 'auto' }}>
          <ClientBoard
            contacts={fl}
            onChangeStatus={(id, next) => changeStatus(id, next)}
            onClickContact={(c) => navigate('/contacts/' + c.id)}
          />
        </div>
      )}

      {view === 'grid' && (
        <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: '8px 0' }}>
          <GridView
            contacts={fl}
            activities={activities}
            onViewContact={(c) => navigate('/contacts/' + c.id)}
            sel={sel}
            togSel={togSel}
          />
        </div>
      )}

      {view === 'sync' && (
        <div style={{ padding: '16px 24px', textAlign: 'center', color: TXTSUB, fontSize: 12 }}>
          (Sync view stays on the original app at port 8000 for now.)
        </div>
      )}

      {view === 'list' && (
      <div className="tbl-scroll" style={{ flex: 1, minHeight: 0 }}>
        <div style={{ marginLeft: 24, paddingRight: 16 }}>
          <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: 40 }} />
              <col style={{ width: COL_NAME }} />
              <col style={{ width: COL_REST }} />
              <col style={{ width: COL_REST }} />
              <col style={{ width: COL_REST }} />
              <col style={{ width: COL_REST }} />
              <col style={{ width: COL_REST }} />
              <col style={{ width: COL_REST }} />
            </colgroup>
            <thead><tr>
              <th className="th-first" style={{
                ...TH, width: 40, padding: '12px 0', textAlign: 'center', cursor: 'pointer',
                borderRadius: '8px 0 0 0',
                boxShadow: `inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}, inset 1px 0 0 ${BC}`,
              }}
                onClick={() => {
                  if (allSel) clearSel();
                  else setSel(new Set([...sel, ...pg.map((c) => c.id)]));
                }}>
                <div className={'tbl-chk' + (allSel ? ' checked' : '')}>
                  {allSel
                    ? <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>
                    : <svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>}
                </div>
              </th>
              <SH label="Name" k="name" w={COL_NAME} />
              <SH label="Phone" k="phone" />
              <SH label="Status" k="status" pl={16} />
              <SH label="Type" k="type" pl={16} />
              <SH label="Source" k="source" pl={16} />
              <SH label="Last Action" k="lastContact" />
              <th className="th-last" style={{
                ...TH, width: COL_REST,
                borderRadius: '0 8px 0 0',
                boxShadow: `inset 0 1px 0 ${BC}, inset 0 -1px 0 ${BC}, inset -1px 0 0 ${BC}`,
              }} />
            </tr></thead>
            <tbody>
              {pg.map((c, i) => {
                const la = getLastAction(c.id, activities);
                const isLast = i === pg.length - 1;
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
                const cTypes = ((c as { types?: string[] }).types) || [];
                const cSource = (c as { source?: string }).source || '';
                const cLastContact = (c as { lastContact?: string }).lastContact;
                void daysSince; // (reserved for an upcoming overdue badge)
                return (
                  <tr key={c.id} className={'trow' + (i % 2 ? ' trow-even' : '')}>
                    <td style={{
                      ...TD, padding: '12.5px 0', textAlign: 'center', width: 40,
                      ...(isLast ? tdFirstL : tdFirst),
                    }} onClick={(e) => { e.stopPropagation(); togSel(c.id); }} className="chk-cell">
                      <div className={'tbl-chk' + (sel.has(c.id) ? ' checked' : '')}>
                        {sel.has(c.id)
                          ? <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>
                          : <svg className="chk-ghost" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="3"><polyline points="20 6 9 17 4 12" /></svg>}
                      </div>
                    </td>
                    <td style={{ ...TD, ...(isLast ? tdMidL : {}), padding: `12.5px ${ROW_PAD}px 12.5px 4px`, position: 'relative' }} className="name-cell">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {/* TODO: group-avatar with sub-people expand — defer */}
                        <AV name={dispName} size={34} />
                        <div style={{ minWidth: 0, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}
                             onClick={() => navigate('/contacts/' + c.id)}>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="cname" style={{
                              fontWeight: 600, color: TXTNAME,
                              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                            }}>{dispName}</div>
                            <div style={{
                              fontSize: 11, color: TXTSUB,
                              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                            }}>{c.displayAs === 'company' && c.company ? c.name : cEmail}</div>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td style={{ ...TD, ...(isLast ? tdMidL : {}) }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                        {cPhone1 ? <PhI type={cPhone1Type} /> : null}{cPhone1}
                      </span>
                    </td>
                    <td style={{ ...TD, ...(isLast ? tdMidL : {}), padding: '8px 4px 8px 4px' }}>
                      <StatusCell value={cStatus} options={STATUSES} onUpdate={(v) => changeStatus(c.id, v)} />
                    </td>
                    <td style={{ ...TD, ...(isLast ? tdMidL : {}), padding: '8px 4px 8px 4px' }}>
                      <MultiCell values={cTypes} options={[...TYPES]} onUpdate={(v) => updateTypes(c.id, v)} />
                    </td>
                    <td style={{ ...TD, ...(isLast ? tdMidL : {}), padding: '8px 4px 8px 4px' }}>
                      <SourceCell value={cSource} options={sourceOptions} onUpdate={(v) => updateSource(c.id, v)} />
                    </td>
                    <td style={{ ...TD, ...(isLast ? tdMidL : {}), cursor: la ? 'pointer' : 'default' }}>
                      {la
                        ? <div className="la-inner" style={{
                            display: 'flex', alignItems: 'center', gap: 5, color: TXT,
                            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                            transition: 'color .15s',
                          }}>
                            <span className="la-ic" style={{ opacity: .5, display: 'inline-flex', alignItems: 'center', flexShrink: 0, width: 14, height: 14, transition: 'opacity .15s' }}>
                              <ActIc type={la.t} size={14} style={{ color: 'currentColor' }} />
                            </span>
                            <span style={{ fontSize: 12 }}>{fmtD(la.d)}</span>
                            <span className="la-sub" style={{ fontSize: 12, color: TXTSUB, transition: 'color .15s' }}>{la.sub || la.t}</span>
                          </div>
                        : <span style={{ fontSize: 12, color: TXT }}>{fmtD(cLastContact)}</span>}
                    </td>
                    <td style={{ ...TD, padding: `10px ${ROW_PAD}px 10px 6px`, ...(isLast ? tdLastL : tdLast) }}>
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
                    </td>
                  </tr>
                );
              })}
              {!fl.length && (
                <tr><td colSpan={8} style={{
                  ...TD, padding: 40, textAlign: 'center', color: TXTSUB,
                  boxShadow: `inset 1px 0 0 ${BC}, inset -1px 0 0 ${BC}, inset 0 -1px 0 ${BC}`,
                  borderRadius: '0 0 8px 8px',
                }}>No contacts found</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {pgs > 1 && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '24px 0', gap: 4 }}>
            <button className="pbtn" disabled={safePage === 1} onClick={() => setPage(safePage - 1)}>
              <Ic name="ChevronLeft" size={15} />
            </button>
            {Array.from({ length: Math.min(pgs, 5) }, (_, i) => i + Math.max(1, Math.min(safePage - 2, pgs - 4))).map((p2) => (
              <button key={p2} className={'pbtn' + (p2 === safePage ? ' on' : '')} onClick={() => setPage(p2)}>{p2}</button>
            ))}
            <button className="pbtn" disabled={safePage === pgs} onClick={() => setPage(safePage + 1)}>
              <Ic name="ChevronRight" size={15} />
            </button>
          </div>
        )}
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
      {emailModal && (
        <EmailComposer
          contact={emailModal.contact as { id: string; name: string; email?: string }}
          onClose={() => setEmailModal(null)}
          onLog={async (rec: EmailActivityRecord) => {
            setExtraActivities((p) => [rec as unknown as ActivityRow, ...p]);
            setToastMsg('Email sent — logged');
            try {
              await vApi.createActivity(rec as unknown as ActivityRow);
              setExtraActivities((p) => p.filter((a) => a.id !== rec.id));
              refresh();
            } catch (e) { setToastMsg('Email save failed: ' + (e instanceof Error ? e.message : '')); }
          }}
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
      <ConfirmModal
        open={!!delContact}
        title="Delete Contact"
        iconName="Users"
        itemName={delContact?.displayAs === 'company' && delContact?.company ? delContact.company : delContact?.name}
        message="This will remove the contact and all their activity history."
        destructive
        onClose={() => setDelContact(null)}
        onConfirm={confirmDelete}
      />
      {toastMsg && (
        <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', zIndex: 1500 }}>
          <Toast msg={toastMsg} onDone={() => setToastMsg(null)} />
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
