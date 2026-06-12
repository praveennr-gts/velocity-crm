"use client";
// EventsTab — contact-detail Events tab. A two-pane month calendar (left =
// month grid, right = selected-day / search event list) styled to match the
// rest of the contact-detail tabs (light headers + cards, see ActivityTab).
// Rebuilt in TS from the legacy crm/js/tabs/events-tab.jsx; merges three row
// sources:
//   • this    — this contact's activities (full color)              ← `thisActs`
//   • other   — every OTHER contact's activities (muted)            ← useContactsData()
//   • orphan  — Google "orphan" rows (muted + G badge)              ← no live source
//               in the new app today; the branch is kept for parity / future
//               Google sync (legacy fed this from a dedicated gCalOrphans prop).
//
// Wired for real: clicking a row opens the existing ActivityModal bound to the
// row's own contact (so other-contact edits keep the right cid — ActivityModal
// hardcodes cid: contact.id on save); Delete calls vApi.deleteActivity; the
// toolbar Sync button pulls the visible month via vApi.getCalendar + refresh.
import { useState, useMemo, useRef, useEffect, type CSSProperties } from 'react';
import { Ic, ActIc } from '../Ic';
import { TXT, TXTSUB, TXTNAME } from '@/lib/crm/constants';
import ConfirmModal from '../modals/ConfirmModal';
import ActivityModal, { type ActivityRecord } from '../modals/ActivityModal';
import { useContactsData } from '@/components/crm/pages/Contacts';
import { vApi } from '@/lib/crm/client';
import { pullProviderCalendar, pushActivityUpdate, pushActivityDelete, type CalActivityish } from '@/lib/crm/calendarSync';
import { providerConnected } from '@/lib/crm/providerClient';
import type { ActivityRow, ContactRow } from '../dashboard/ScheduleSection';

type SourceKind = 'this' | 'other' | 'orphan';
type ActionKey = 'call' | 'tour' | 'meeting' | 'task';

interface EventItem {
  id: string;
  cid: string;
  date: string;
  type: string;
  icon: string;
  time: string;
  subject: string;
  location: string;
  synced: boolean;
  source: SourceKind;
  otherContactName: string | null;
  // Provider linkage (for calendar push on edit/delete).
  externalId: string | null;
  sourceSys: string | null;
}

type ModalContact = { id: string; name: string; email?: string; people?: Array<{ id: string; name?: string; role?: string; email?: string }> };

interface EventsTabProps {
  contact: ContactRow;
  thisActs: ActivityRow[];
  onToast: (msg: string) => void;
  onAfterMutate: () => void;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

const GoogleBadge = () => (
  <svg width="13" height="13" viewBox="0 0 18 18" style={{ flexShrink: 0 }} aria-label="Google Calendar"><title>Google Calendar</title><path fill="#4285F4" d="M16.51 8H8.98v3h4.3c-.18 1-.74 1.48-1.6 2.04v2.01h2.6a7.8 7.8 0 002.38-5.88c0-.57-.05-.66-.15-1.18z" /><path fill="#34A853" d="M8.98 17c2.16 0 3.97-.72 5.3-1.94l-2.6-2A4.8 4.8 0 018.98 14c-2 0-3.74-1.4-4.34-3.32H1.93v2.07A8 8 0 008.98 17z" /><path fill="#FBBC05" d="M4.64 10.68a4.8 4.8 0 010-3.36V5.25H1.93a8 8 0 000 7.5l2.71-2.07z" /><path fill="#EA4335" d="M8.98 4.72c1.16 0 2.23.4 3.06 1.2l2.3-2.3A8 8 0 008.98 1a8 8 0 00-7.05 4.25l2.71 2.07a4.8 4.8 0 014.34-2.6z" /></svg>
);

// Toolbar dropdown — matches the app's filter dropdown (ActionFilterChip in
// ContactDetail): white trigger, #d4d4e8 border, polyline chevron, #f5f3ff
// item hover. Replaces native <select> so month/year fit the rest of the app.
function Picker({ label, options, value, onChange, minWidth }: { label: string; options: Array<{ value: number; label: string }>; value: number; onChange: (v: number) => void; minWidth?: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <div onClick={() => setOpen(!open)} style={{ height: 30, minWidth: minWidth || 110, padding: '0 28px 0 10px', fontSize: 12, fontWeight: 500, color: TXT, border: '1px solid #d4d4e8', borderRadius: open ? '6px 6px 0 0' : 6, background: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', position: 'relative', whiteSpace: 'nowrap', boxSizing: 'border-box', transition: 'border-color .15s' }} onMouseEnter={(e) => { if (!open) e.currentTarget.style.borderColor = '#a5b4fc'; }} onMouseLeave={(e) => { if (!open) e.currentTarget.style.borderColor = '#d4d4e8'; }}>
        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</span>
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)' }}><polyline points="6 9 12 15 18 9" /></svg>
      </div>
      {open && (
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, minWidth: '100%', background: '#fff', border: '1px solid #d4d4e8', borderTop: 'none', borderRadius: '0 0 6px 6px', boxShadow: '0 8px 20px rgba(0,0,0,.1)', zIndex: 20, maxHeight: 240, overflowY: 'auto' }}>
          {options.map((o) => (
            <div key={o.value} onClick={() => { onChange(o.value); setOpen(false); }} style={{ padding: '8px 12px', cursor: 'pointer', color: o.value === value ? 'var(--primary)' : TXT, fontWeight: o.value === value ? 600 : 400, fontSize: 12 }} onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }} onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}>{o.label}</div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function EventsTab({ contact, thisActs, onToast, onAfterMutate }: EventsTabProps) {
  const today = new Date();
  const [month, setMonth] = useState(today.getMonth());
  const [year, setYear] = useState(today.getFullYear());
  const [selDay, setSelDay] = useState(today.getDate());
  const [search, setSearch] = useState('');
  const [delTarget, setDelTarget] = useState<EventItem | null>(null);
  const [actEdit, setActEdit] = useState<{ action: ActionKey; existing: Partial<ActivityRecord>; modalContact: ModalContact } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [hovRow, setHovRow] = useState(-1);

  // Cross-contact data — same source-of-truth hook the Contacts/Calendar pages
  // use. Provides the "agent's full schedule" (other contacts) + name lookup.
  const { data: cd } = useContactsData();
  const otherActivities = cd?.activities ?? {};
  const otherContacts = cd?.contacts ?? [];
  const contactById = useMemo(() => {
    const m: Record<string, ContactRow> = {};
    otherContacts.forEach((c) => { m[c.id] = c; });
    return m;
  }, [otherContacts]);

  // Build the calendar from the three sources merged together (port of
  // events-tab.jsx:17-66). Only Call/Tour/Meeting/Task surface.
  const events = useMemo(() => {
    const ev: Record<string, EventItem[]> = {};
    const TYPE_ICON: Record<string, string> = { Call: 'Call', Tour: 'Tour', Meeting: 'Meeting', Task: 'Task' };
    const fmtT = (t: string) => {
      const [h, m] = t.split(':');
      const hr = parseInt(h, 10);
      const ap = hr >= 12 ? 'PM' : 'AM';
      const h12 = hr === 0 ? 12 : hr > 12 ? hr - 12 : hr;
      return String(h12).padStart(2, '0') + ':' + m + ' ' + ap;
    };
    const buildItem = (a: ActivityRow, source: SourceKind, otherName?: string | null): EventItem | null => {
      if (!a || !a.d) return null;
      if (!TYPE_ICON[a.t]) return null;
      let timeStr = '';
      if (a.dt && a.dt.includes('T')) {
        const tm = a.dt.split('T')[1].slice(0, 5);
        const dur = (a as { duration?: number | null }).duration || (a.t === 'Meeting' ? 30 : a.t === 'Tour' ? 45 : a.t === 'Call' ? 15 : 30);
        const startTm = fmtT(tm);
        const endDate = new Date(a.dt);
        endDate.setMinutes(endDate.getMinutes() + dur);
        const endTm = fmtT(String(endDate.getHours()).padStart(2, '0') + ':' + String(endDate.getMinutes()).padStart(2, '0'));
        timeStr = startTm + ' - ' + endTm;
      }
      return {
        id: a.id,
        cid: a.cid,
        date: a.d,
        type: a.t,
        icon: TYPE_ICON[a.t] || 'Call',
        time: timeStr,
        subject: a.subject || a.l || '',
        location: a.l || '',
        synced: !!((a as { externalId?: string | null }).externalId || (a as { googleEventId?: string }).googleEventId),
        source,
        otherContactName: otherName || null,
        externalId: (a as { externalId?: string | null }).externalId ?? null,
        sourceSys: (a as { source?: string | null }).source ?? null,
      };
    };
    const push = (item: EventItem | null) => { if (!item) return; (ev[item.date] ||= []).push(item); };
    // 1. This contact's activities.
    (thisActs || []).forEach((a) => push(buildItem(a, 'this')));
    // 2. Other contacts' activities — iterate all keys except this contact.
    Object.entries(otherActivities).forEach(([cid, list]) => {
      if (cid === contact.id) return;
      const oc = contactById[cid];
      const ocName = oc ? (oc.displayAs === 'company' && oc.company ? oc.company : oc.name) : 'Unknown';
      (list || []).forEach((a) => push(buildItem(a, 'other', ocName)));
    });
    // 3. Orphan Google events — no live source in the new app (kept for parity).
    // Sort each day's events chronologically by start time.
    Object.keys(ev).forEach((k) => { ev[k].sort((x, y) => (x.time || '').localeCompare(y.time || '')); });
    return ev;
  }, [thisActs, otherActivities, contactById, contact.id]);

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDow = (new Date(year, month, 1).getDay() + 6) % 7;
  const calWeeks: (number | null)[][] = [];
  let week: (number | null)[] = Array(firstDow).fill(null);
  for (let d = 1; d <= daysInMonth; d++) { week.push(d); if (week.length === 7) { calWeeks.push(week); week = []; } }
  if (week.length) calWeeks.push([...week, ...Array(7 - week.length).fill(null)]);
  const selKey = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(selDay).padStart(2, '0');
  const _searchLc = search.trim().toLowerCase();
  const dayEvents = _searchLc
    ? Object.values(events).flat().filter((e) => (e.subject || '').toLowerCase().includes(_searchLc) || (e.location || '').toLowerCase().includes(_searchLc) || (e.type || '').toLowerCase().includes(_searchLc) || (e.time || '').toLowerCase().includes(_searchLc) || (e.otherContactName || '').toLowerCase().includes(_searchLc))
    : (events[selKey] || []);
  const isToday = (d: number | null) => !!d && today.getFullYear() === year && today.getMonth() === month && today.getDate() === d;
  const hasEvents = (d: number | null) => { if (!d) return false; const k = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(d).padStart(2, '0'); return !!events[k]; };
  const prevMonth = () => { if (month === 0) { setMonth(11); setYear((y) => y - 1); } else setMonth((m) => m - 1); setSelDay(1); };
  const nextMonth = () => { if (month === 11) { setMonth(0); setYear((y) => y + 1); } else setMonth((m) => m + 1); setSelDay(1); };
  const prevDay = () => { if (selDay > 1) setSelDay((d) => d - 1); else prevMonth(); };
  const nextDay = () => { if (selDay < daysInMonth) setSelDay((d) => d + 1); else nextMonth(); };

  // Light header / card tokens — match the other detail tabs (ActivityTab) so
  // the Events tab integrates with the rest of the app.
  const hdrBar: CSSProperties = { background: '#f8fafc', color: TXTNAME, padding: '0 14px', height: 42, display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, fontWeight: 700, letterSpacing: '.3px', textTransform: 'uppercase', borderBottom: '1px solid #e2e8f0', flexShrink: 0, boxSizing: 'border-box' };
  const navBtn: CSSProperties = { background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', display: 'flex', alignItems: 'center', padding: 4, transition: 'color .15s' };
  const card: CSSProperties = { flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, overflow: 'hidden' };
  const selBg = 'var(--primary)';
  const navHover = (e: React.MouseEvent<HTMLButtonElement>, on: boolean) => { e.currentTarget.style.color = on ? 'var(--primary)' : '#94a3b8'; };

  const actionForType = (t: string): ActionKey => (t === 'Tour' ? 'tour' : t === 'Meeting' ? 'meeting' : t === 'Task' ? 'task' : 'call');

  // Open the activity editor for a row, bound to the row's own contact.
  const openEdit = (ev: EventItem) => {
    if (ev.source === 'orphan') {
      const w = window as unknown as { __velocityOpenConflict?: (arg: unknown) => void };
      if (typeof w.__velocityOpenConflict === 'function') w.__velocityOpenConflict({ activity: null, contactName: 'Google Calendar', orphan: true });
      return;
    }
    const row = ev.source === 'this'
      ? (thisActs || []).find((x) => x.id === ev.id)
      : (otherActivities[ev.cid] || []).find((x) => x.id === ev.id);
    if (!row) return;
    const existing: Partial<ActivityRecord> = {
      id: row.id, cid: row.cid, t: row.t, sub: row.sub, d: row.d, dt: row.dt,
      subject: row.subject, m: row.m, l: row.l,
      location: (row as { location?: string }).location,
      duration: (row as { duration?: number }).duration,
      personId: row.personId ?? null, n: row.n,
    };
    const oc = ev.source === 'other' ? contactById[ev.cid] : contact;
    const modalContact: ModalContact = {
      id: ev.source === 'other' ? ev.cid : contact.id,
      name: ev.source === 'other' ? (ev.otherContactName || 'Unknown') : contact.name,
      email: oc?.email as string | undefined,
      people: oc?.people as ModalContact['people'],
    };
    setActEdit({ action: actionForType(row.t), existing, modalContact });
  };

  const onEditSaved = async (rec: ActivityRecord) => {
    onToast(`${rec.t} updated`);
    try {
      const updated = await vApi.updateActivity(rec.id, rec);
      onAfterMutate();
      // Best-effort calendar push — the updated row carries the provider
      // linkage (externalId/source), so update/create/remove routes itself.
      void pushActivityUpdate(updated as CalActivityish, actEdit?.modalContact)
        .then((note) => { if (note) onToast(note); });
    } catch (e) { onToast('Save failed: ' + (e instanceof Error ? e.message : '')); }
  };

  const confirmDelete = async () => {
    const t = delTarget;
    setDelTarget(null);
    if (!t) return;
    try {
      await vApi.deleteActivity(t.id);
      onToast('Event deleted');
      onAfterMutate();
      // Remove from the provider calendar too (no-op when never pushed).
      void pushActivityDelete({ id: t.id, externalId: t.externalId, source: t.sourceSys ?? undefined })
        .then((note) => { if (note) onToast(note); });
    } catch (e) { onToast('Delete failed: ' + (e instanceof Error ? e.message : '')); }
  };

  // Sync — REAL two-way pull when a provider is connected: import the
  // provider's calendar (-30/+90 days, matched to contacts) into the
  // activities table, then refresh the visible month. With no provider
  // connected it stays the CRM-side refresh it always was.
  const doSync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      let toastMsg = 'Calendar refreshed';
      if (providerConnected()) {
        const r = await pullProviderCalendar(otherContacts);
        if (r.note) {
          onToast(r.note);
          setSyncing(false);
          return;
        }
        const parts: string[] = [];
        if (r.imported) parts.push(`${r.imported} imported`);
        if (r.updated) parts.push(`${r.updated} updated`);
        if (r.orphans.length) parts.push(`${r.orphans.length} unmatched skipped`);
        toastMsg = parts.length ? `Calendar synced — ${parts.join(', ')}` : 'Calendar synced — up to date';
      }
      const monthStart = year + '-' + String(month + 1).padStart(2, '0') + '-01';
      const monthEnd = year + '-' + String(month + 1).padStart(2, '0') + '-' + String(daysInMonth).padStart(2, '0');
      await vApi.getCalendar({ from: monthStart, to: monthEnd });
      onAfterMutate();
      onToast(toastMsg);
    } catch (e) { onToast('Sync failed: ' + (e instanceof Error ? e.message : '')); }
    setSyncing(false);
  };

  const inputWrap: CSSProperties = { display: 'flex', alignItems: 'center', gap: 6, padding: '0 10px', borderRadius: 6, border: '1px solid #d4d4e8', background: '#fff', height: 30, boxSizing: 'border-box', width: 220 };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Toolbar — search, month/year selectors, sync. */}
      <div style={{ padding: '20px 28px', display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
        <div style={inputWrap}>
          <Ic name="Search" size={14} style={{ color: '#94a3b8', flexShrink: 0 }} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Activity, listing…" style={{ border: 'none', outline: 'none', background: 'transparent', fontSize: 12, color: '#1f2937', flex: 1, minWidth: 0, fontFamily: 'inherit' }} />
          {search && <div onClick={() => setSearch('')} style={{ cursor: 'pointer', color: '#94a3b8', display: 'flex', alignItems: 'center', padding: 2 }}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg></div>}
        </div>
        <div style={{ flex: 1 }} />
        <Picker label={MONTHS[month]} value={month} minWidth={120} options={MONTHS.map((m, i) => ({ value: i, label: m }))} onChange={(v) => { setMonth(v); setSelDay(1); }} />
        <Picker label={String(year)} value={year} minWidth={82} options={[2023, 2024, 2025, 2026, 2027].map((y) => ({ value: y, label: String(y) }))} onChange={(v) => { setYear(v); setSelDay(1); }} />
        <button className="vbtn" title="Refresh calendar" onClick={doSync} disabled={syncing} style={{ width: 30, height: 30, opacity: syncing ? 0.5 : 1 }}>
          <Ic name="Sync" size={14} />
        </button>
      </div>

      <div style={{ display: 'flex', flex: 1, minHeight: 0, gap: 20, padding: '0 28px 28px 28px' }}>
        {/* Left — month calendar grid */}
        <div style={card}>
          <div style={hdrBar}>
            <button onClick={prevMonth} style={navBtn} onMouseEnter={(e) => navHover(e, true)} onMouseLeave={(e) => navHover(e, false)}><Ic name="ChevronLeft" size={16} /></button>
            <span>{MONTHS[month].toUpperCase() + ' ' + year}</span>
            <button onClick={nextMonth} style={navBtn} onMouseEnter={(e) => navHover(e, true)} onMouseLeave={(e) => navHover(e, false)}><Ic name="ChevronRight" size={16} /></button>
          </div>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', background: '#f8fafc', color: TXTSUB, fontSize: 11, fontWeight: 600, letterSpacing: '.5px', textTransform: 'uppercase', boxShadow: 'inset 0 -1px 0 #e2e8f0' }}>
              {DAYS.map((d) => <div key={d} style={{ padding: '9px 0', textAlign: 'center' }}>{d}</div>)}
            </div>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              {calWeeks.map((wk, wi) => (
                <div key={wi} style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', flex: 1, borderBottom: wi < calWeeks.length - 1 ? '1px solid #eef1f6' : 'none' }}>
                  {wk.map((d, di) => {
                    const sel = d === selDay;
                    const todayD = isToday(d);
                    const has = hasEvents(d);
                    const bg = sel ? selBg : (has ? '#f5f3ff' : 'transparent');
                    const dateColor = sel ? '#fff' : (todayD ? 'var(--primary)' : TXTNAME);
                    const dateWeight = sel || todayD ? 700 : 400;
                    return (
                      <div key={di} onClick={() => d && setSelDay(d)} style={{ cursor: d ? 'pointer' : 'default', display: 'flex', padding: 0, borderRight: di < 6 ? '1px solid #eef1f6' : 'none' }}>
                        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', background: bg, transition: 'background .15s' }} onMouseEnter={(e) => { if (d && !sel) e.currentTarget.style.background = '#ede9fe'; }} onMouseLeave={(e) => { if (d && !sel && !has) e.currentTarget.style.background = 'transparent'; else if (d && !sel && has) e.currentTarget.style.background = '#f5f3ff'; }}>
                          {d != null && <span style={{ fontSize: 13, fontWeight: dateWeight, color: dateColor }}>{d}</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right — selected-day / search event list */}
        <div style={card}>
          <div style={hdrBar}>
            {_searchLc ? <span style={{ flex: 1, textAlign: 'center' }}>{'Search results · ' + dayEvents.length}</span> : <>
              <button onClick={prevDay} style={navBtn} onMouseEnter={(e) => navHover(e, true)} onMouseLeave={(e) => navHover(e, false)}><Ic name="ChevronLeft" size={16} /></button>
              <span>{MONTHS[month] + ' ' + selDay + ', ' + year}</span>
              <button onClick={nextDay} style={navBtn} onMouseEnter={(e) => navHover(e, true)} onMouseLeave={(e) => navHover(e, false)}><Ic name="ChevronRight" size={16} /></button>
            </>}
          </div>
          <div style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', minHeight: 0 }}>
            {dayEvents.length === 0
              ? <div style={{ padding: 60, textAlign: 'center', color: TXTSUB, fontSize: 12 }}>{_searchLc ? 'No matching events' : 'No events on this day'}</div>
              : dayEvents.map((ev, i) => {
                const isThis = ev.source === 'this';
                const isOrphan = ev.source === 'orphan';
                const nameLabel = isThis ? contact.name : (ev.source === 'other' ? ev.otherContactName : 'Google Calendar');
                const nameColor = isThis ? TXTNAME : '#94a3b8';
                const hov = hovRow === i;
                return (
                  <div key={ev.id + '-' + ev.source} onClick={() => openEdit(ev)} onMouseEnter={() => setHovRow(i)} onMouseLeave={() => setHovRow(-1)}
                    style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px 10px 16px', borderTop: i > 0 ? '1px solid #f1f5f9' : 'none', cursor: 'pointer', background: hov ? '#f8fafc' : '#fff', opacity: isThis ? 1 : 0.92 }}>
                    <div style={{ width: 32, height: 32, borderRadius: 8, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: isThis ? '#eef0ff' : '#f1f5f9', color: isThis ? 'var(--primary)' : '#94a3b8' }}>
                      <ActIc type={ev.icon} size={15} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        {(ev.synced || isOrphan) && <GoogleBadge />}
                        <span style={{ fontSize: 13, fontWeight: 600, color: nameColor, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nameLabel}</span>
                        <span style={{ fontSize: 12, color: TXTSUB, whiteSpace: 'nowrap', flexShrink: 0 }}>· {ev.type}</span>
                      </div>
                      {ev.subject && <div style={{ fontSize: 12, color: TXTSUB, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>{ev.subject}</div>}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                      <div style={{ textAlign: 'right' }}>
                        {ev.time && <div style={{ fontSize: 12, color: TXT, whiteSpace: 'nowrap' }}>{ev.time}</div>}
                        {_searchLc && <div style={{ fontSize: 11, color: TXTSUB, whiteSpace: 'nowrap', marginTop: ev.time ? 2 : 0 }}>{MONTHS[parseInt(ev.date.slice(5, 7), 10) - 1].slice(0, 3) + ' ' + parseInt(ev.date.slice(8, 10), 10)}</div>}
                      </div>
                      <button className="aicon aicon-danger" title="Delete" onClick={(e) => { e.stopPropagation(); setDelTarget(ev); }} style={{ width: 26, height: 26, cursor: 'pointer', flexShrink: 0, opacity: hov ? 1 : 0, transition: 'opacity .12s' }}><Ic name="Trash" size={14} /></button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      </div>

      {delTarget && (() => {
        const isOther = delTarget.source === 'other';
        const isOrphan = delTarget.source === 'orphan';
        const title = isOrphan ? 'Delete Calendar Event' : 'Delete Event';
        const itemName = delTarget.subject || (delTarget.type + (delTarget.time ? ' · ' + delTarget.time : ''));
        const message = isOrphan
          ? 'Delete this event from Google Calendar?'
          : (isOther ? 'Delete this event from ' + (delTarget.otherContactName || 'the other contact') + '?' : 'Delete this event?');
        return (
          <ConfirmModal open onClose={() => setDelTarget(null)} onConfirm={confirmDelete} iconName="Trash" title={title} itemName={itemName} message={message} destructive>
            {delTarget.synced && !isOrphan && <div style={{ fontSize: 12, color: TXTSUB, lineHeight: 1.5 }}>This will also remove the event from Google Calendar.</div>}
          </ConfirmModal>
        );
      })()}

      {actEdit && (
        <ActivityModal
          contact={actEdit.modalContact}
          action={actEdit.action}
          existing={actEdit.existing}
          onClose={() => setActEdit(null)}
          onLog={onEditSaved}
        />
      )}
    </div>
  );
}
