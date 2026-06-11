"use client";
// ScheduleSection — PORTED from crm/js/dashboard-page.jsx (line 1567).
//
// What this section is: the agent's upcoming 1-on-1 actions
// (calls / tours / meetings / texts / tasks) for today and beyond.
// Email is excluded by design — drip emails belong in Campaigns, and
// listing alerts belong in Listings. "Schedule" represents personal
// touchpoints the agent will perform.
//
// What's preserved verbatim:
//  • Layout: 6-column table with the dashboard's denser DB_TH/DB_TD
//    style tokens (see primitives.tsx). Column widths byte-identical.
//  • Sorting: chronological ascending by activity.dt || activity.d
//    so today's earliest items come first.
//  • Filter: status !== "completed" && status !== "cancelled"; date >=
//    today (local timezone, parsed component-wise to avoid UTC drift).
//  • FLIP reorder animation when a row falls off (mark-complete or
//    user reschedules). 350ms cubic-bezier translateY.
//  • Collapsed/expanded toggle: 6-row preview by default, click chevron
//    to expand to full list. The chevron's `skipFlipRef` guard prevents
//    the toggle itself from triggering FLIP (it's a layout change, not
//    a data change).
//  • Multi-person rendering: when activity.n is comma-separated, shows
//    "Marco Rivera +1" instead of the contact's primary. Uses the
//    activity's recorded "who" (set during scheduling), not the
//    contact's people array — matches the original semantics.
//
// What's stubbed for now (TODO once ported):
//  • The activity-log modal (ActivityModalShared) — clicking the
//    inline "Log" button currently calls the optional `onLogClick`
//    callback so a parent can wire any handler it wants. The modal
//    itself is a separate ~600-line port that lands later.
//  • The follow-up email composer (EmailComposer) — same story.
//  • pinToggle (parent's per-user collapsed-state persistence) is
//    accepted but falls back to direct setExpanded if absent.

import { useState, useMemo, useRef, useLayoutEffect, useEffect } from 'react';
import { Ic, ActIc } from '../Ic';
import Tip from '../Tip';
import AV from '../AV';
import { TXT, TXTSUB, TXTNAME } from '@/lib/crm/constants';
import { fmtSchedDate, fmtSchedTime } from '@/lib/crm/helpers';
import { DB_TH, DB_TD, DB_BC, ModuleCard, OverflowCell } from './primitives';

// ── Types ──────────────────────────────────────────────────
export interface ContactRow {
  id: string;
  name: string;
  displayAs?: string;
  company?: string;
  email?: string;
  phone?: string;
  people?: Array<{ id: string; name: string; [k: string]: unknown }>;
  [k: string]: unknown;
}
export interface ActivityRow {
  id: string;
  cid: string;
  n?: string;     // who (comma-separated for multi-person)
  d?: string;     // YYYY-MM-DD
  dt?: string;    // ISO with time
  t: string;      // type: Email/Call/Tour/Meeting/Text/Task
  sub?: string;   // sub-status: Scheduled/Connected/Voicemail/etc
  m?: string;     // message body
  l?: string;     // listing/location address (Tour activities)
  subject?: string;
  status?: string;
  personId?: string | null;
  msgId?: string;   // provider message id — inbound rows; Inbox page dedups by it
}
export interface ActivityMap { [contactId: string]: ActivityRow[] }

export interface ScheduleSectionProps {
  contacts: ContactRow[];
  activities: ActivityMap;
  onViewContact?: (c: ContactRow, p: unknown, tab?: string) => void;
  onLogClick?: (c: ContactRow, a: ActivityRow) => void;
  pinToggle?: (setter: (v: boolean) => void) => void;
}

// Map activity.t to an ActivityModalShared action key. Email isn't in
// the map intentionally — Email rows are filtered out of Schedule.
const ACTION_KEY: Record<string, string> = {
  Call: 'call', Tour: 'tour', Meeting: 'meeting', Text: 'sms', Task: 'task',
};

const COLLAPSED_LIMIT = 6;

export default function ScheduleSection({
  contacts, activities, onViewContact, onLogClick, pinToggle,
}: ScheduleSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const chevronRef = useRef<HTMLButtonElement | null>(null);

  // FLIP refs for reorder animation when an activity is completed and
  // falls off the schedule. Same pattern as Inbox/Active Clients.
  const prevRectsRef = useRef<Record<string, { top: number }>>({});
  const prevOrderRef = useRef<string[]>([]);
  const skipFlipRef  = useRef(false);
  const mountedRef   = useRef(false);

  // Build the upcoming list: any activity dated today or later, sorted
  // chronologically. Today's earliest items first. Email excluded —
  // see header comment for the why.
  const rows = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const list: Array<{ a: ActivityRow; c: ContactRow }> = [];
    Object.entries(activities || {}).forEach(([cid, acts]) => {
      const c = contacts.find((x) => x.id === cid);
      if (!c || !acts) return;
      acts.forEach((a) => {
        if (!a.d || a.status === 'completed' || a.status === 'cancelled') return;
        if (a.t === 'Email') return;
        const parts = a.d.split('-');
        if (parts.length < 3) return;
        const ad = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        if (ad >= today) list.push({ a, c });
      });
    });
    list.sort((x, y) => (x.a.dt || x.a.d || '').localeCompare(y.a.dt || y.a.d || ''));
    return list;
  }, [contacts, activities]);
  const visibleRows = expanded ? rows : rows.slice(0, COLLAPSED_LIMIT);
  const hasFooter = rows.length > COLLAPSED_LIMIT;

  // Wait one tick before enabling FLIP so the initial mount doesn't
  // animate (every row would slide from position 0 → its destination).
  useEffect(() => {
    const t = setTimeout(() => { mountedRef.current = true; }, 400);
    return () => clearTimeout(t);
  }, []);

  useLayoutEffect(() => {
    const prev = prevRectsRef.current;
    const trs = document.querySelectorAll<HTMLElement>('[data-schedule-row]');
    const next: Record<string, { top: number }> = {};
    const order: string[] = [];
    trs.forEach((el) => {
      const id = el.getAttribute('data-schedule-row');
      if (!id) return;
      next[id] = { top: el.offsetTop };
      order.push(id);
    });
    const orderChanged = order.length !== prevOrderRef.current.length
      || order.some((id, i) => prevOrderRef.current[i] !== id);
    if (Object.keys(prev).length && !skipFlipRef.current && mountedRef.current && orderChanged) {
      trs.forEach((el) => {
        const id = el.getAttribute('data-schedule-row');
        if (!id) return;
        const oldR = prev[id]; const newR = next[id];
        if (!oldR || !newR) return;
        const dy = oldR.top - newR.top;
        if (Math.abs(dy) < 2) return;
        el.style.transform = 'translateY(' + dy + 'px)';
        el.style.transition = 'none';
        requestAnimationFrame(() => requestAnimationFrame(() => {
          el.style.transition = 'transform .35s cubic-bezier(.4,0,.2,1)';
          el.style.transform = '';
        }));
      });
    }
    skipFlipRef.current = false;
    prevRectsRef.current = next;
    prevOrderRef.current = order;
  });

  const openComplete = (a: ActivityRow, c: ContactRow) => {
    if (!ACTION_KEY[a.t]) return;
    // refresh FLIP baseline so the next render diffs against the
    // current layout, not whatever was captured by the previous tick.
    const trs = document.querySelectorAll<HTMLElement>('[data-schedule-row]');
    const next: Record<string, { top: number }> = {};
    const order: string[] = [];
    trs.forEach((el) => {
      const id = el.getAttribute('data-schedule-row');
      if (!id) return;
      next[id] = { top: el.offsetTop };
      order.push(id);
    });
    prevRectsRef.current = next;
    prevOrderRef.current = order;
    onLogClick?.(c, a);
  };

  const togglePin = () => {
    skipFlipRef.current = true;
    if (pinToggle) pinToggle(setExpanded);
    else setExpanded(!expanded);
  };

  return (
    <ModuleCard title="Schedule" icon="Calendar">
      <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed' }}>
        <colgroup>
          <col style={{ width: '18%' }} />
          <col style={{ width: '15%' }} />
          <col style={{ width: '14%' }} />
          <col style={{ width: '18%' }} />
          <col style={{ width: '24%' }} />
          <col style={{ width: '11%' }} />
        </colgroup>
        <thead><tr>
          <th style={{ ...DB_TH, boxShadow: `inset 0 -1px 0 ${DB_BC}, inset 1px 0 0 ${DB_BC}` }}>Name</th>
          <th style={DB_TH}>Action</th>
          <th style={DB_TH}>Date</th>
          <th style={DB_TH}>Subject</th>
          <th style={DB_TH}>Message</th>
          <th style={{ ...DB_TH, boxShadow: `inset 0 -1px 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}` }} />
        </tr></thead>
        <tbody>
          {visibleRows.length === 0 ? (
            <tr><td colSpan={6} style={{
              ...DB_TD, padding: 32, textAlign: 'center', color: TXTSUB,
              boxShadow: `inset 1px 0 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,
              borderRadius: '0 0 8px 8px',
            }}>Nothing Upcoming</td></tr>
          ) : visibleRows.map(({ a, c }, i) => {
            const isLast = i === visibleRows.length - 1 && !hasFooter;
            const tdFirst  = { boxShadow: `inset 1px 0 0 ${DB_BC}, inset 0 -1px 0 #e5e7eb` };
            const tdLast   = { boxShadow: `inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 #e5e7eb` };
            const tdFirstL = { boxShadow: `inset 1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,  borderRadius: '0 0 0 8px' };
            const tdLastL  = { boxShadow: `inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`, borderRadius: '0 0 8px 0' };
            const tdMidL   = { boxShadow: `inset 0 -1px 0 ${DB_BC}` };
            // The activity's `n` field records who this touchpoint is
            // with — set when the agent picked people during scheduling.
            // Use it (not the contact's people array) so a call with
            // two secondary people shows "Marco Rivera +1".
            const names = (a.n || '').split(',').map((s) => s.trim()).filter(Boolean);
            const isMultiPerson = names.length > 1;
            const fallback = c.displayAs === 'company' && c.company ? c.company : c.name;
            const firstName = names[0] || fallback;
            const extra = isMultiPerson ? names.length - 1 : 0;
            const dateLabel = fmtSchedDate(a.d);
            const isToday = dateLabel === 'Today';
            return (
              <tr key={a.id} data-schedule-row={a.id} className="db-trow" style={{ background: i % 2 ? '#f9fafb' : '#fff' }}>
                <td style={{ ...DB_TD, ...(isLast ? tdFirstL : tdFirst) }} className="name-cell">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, cursor: 'pointer' }}
                       onClick={() => onViewContact?.(c, null, 'activity')}>
                    {/* Multi-person attendees render a group icon on a
                        neutral gray bg (no single identity color makes
                        sense for a group). Single-name rows get the
                        colored AV like the rest of the app. */}
                    {isMultiPerson ? (
                      <div style={{
                        width: 30, height: 30, borderRadius: '50%',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 11, fontWeight: 600, color: '#fff',
                        flexShrink: 0, background: '#94a3b8', lineHeight: 1,
                      }}>
                        <Ic name="UsersFilled" size={16} style={{ color: '#fff' }} />
                      </div>
                    ) : (
                      <AV name={firstName} size={30} />
                    )}
                    <div className="cname" style={{
                      display: 'flex', alignItems: 'baseline', gap: 5,
                      fontSize: 12, fontWeight: 500, color: TXTNAME,
                      whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                      minWidth: 0, flex: 1,
                    }}>
                      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{firstName}</span>
                      {extra > 0 && <span style={{ color: TXTSUB, fontWeight: 400, fontSize: 11, flexShrink: 0 }}>+{extra}</span>}
                    </div>
                  </div>
                </td>
                <td style={{ ...DB_TD, ...(isLast ? tdMidL : {}), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <span style={{ opacity: .5, display: 'inline-flex', alignItems: 'center', flexShrink: 0, width: 14, height: 14 }}>
                      <ActIc type={a.t} size={14} style={{ color: 'currentColor' }} />
                    </span>
                    <span style={{ fontSize: 12 }}>{a.t}{a.sub && <span style={{ color: TXTSUB }}>{' · ' + a.sub}</span>}</span>
                  </span>
                </td>
                <td style={{ ...DB_TD, ...(isLast ? tdMidL : {}), whiteSpace: 'nowrap', fontSize: 12 }}>
                  <span style={{ fontWeight: isToday ? 600 : 400, color: isToday ? 'var(--warning)' : TXT }}>{dateLabel}</span>
                  {fmtSchedTime(a.dt) && <span style={{ color: TXTSUB, marginLeft: 6 }}>{fmtSchedTime(a.dt)}</span>}
                </td>
                <td style={{ ...DB_TD, ...(isLast ? tdMidL : {}) }}><OverflowCell text={a.subject || ''} /></td>
                <td style={{ ...DB_TD, ...(isLast ? tdMidL : {}) }}><OverflowCell text={a.m || ''} /></td>
                <td style={{ ...DB_TD, ...(isLast ? tdLastL : tdLast), padding: '6px 14px 6px 0' }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
                    <Tip text={'Log ' + a.t} pos="top">
                      <button className="aicon" onClick={() => openComplete(a, c)}>
                        {a.t === 'Task' ? <Ic name="CheckSquare" size={13} /> : <ActIc type={a.t} size={13} />}
                      </button>
                    </Tip>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {hasFooter && (
        <button ref={chevronRef} onClick={togglePin} aria-label={expanded ? 'Show less' : 'Show more'} style={{
          width: '100%', background: '#eef1f6', border: 'none',
          borderTop: '1px solid #e5e7eb', borderBottom: `1px solid ${DB_BC}`,
          boxShadow: `inset 1px 0 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}`,
          padding: '7px 0', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: TXTSUB, borderRadius: '0 0 8px 8px',
          transition: 'color .15s, background .15s',
        }}
          onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--primary)'; e.currentTarget.style.background = '#e6eaf2'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = TXTSUB; e.currentTarget.style.background = '#eef1f6'; }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
            <polyline points={expanded ? '6 15 12 9 18 15' : '6 9 12 15 18 9'} />
          </svg>
        </button>
      )}
    </ModuleCard>
  );
}
