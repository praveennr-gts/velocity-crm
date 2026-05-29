// ActiveClientsSection — PORTED from crm/js/dashboard-page.jsx (line 182).
//
// What this section is: the agent's active follow-up queue. Shows
// contacts whose status is New / Warm / Hot / Cold and surfaces "days
// since last action" with an overdue color when the contact has gone
// stale per its tier's threshold (New 1, Hot 7, Warm 15, Cold 30).
//
// What's preserved verbatim from the original:
//  • 7-column table layout (Name / Phone / Status / Type / Last Action /
//    Days / actions). Column widths byte-identical (18/16/13/14/12/13/14).
//  • Sortable headers (Name + Days only — Days asc = most recent first).
//  • Status filter dropdown ("All" = active set, or any one of the 4).
//  • Overdue Days color (#dc2626) when days >= ACTIVE_THRESHOLDS[status].
//  • Last Action cell: ActIc + fmtD(date) + sub|type label, with hover
//    color animations on the inner spans.
//  • FLIP reorder animation including new-row slide-in (translateY +
//    fade — when a contact's status change moves it into the list, the
//    row slides down from above instead of popping).
//  • Collapsed/expanded toggle (6-row preview by default; expanded
//    shows up to 10 rows inside a vertical-scroll container so other
//    modules below stay reachable).
//
// What's DEFERRED (clearly stubbed — see TODOs in code):
//  • Inline-editable Status cell (StatusCell from contacts-page.jsx).
//    Renders a read-only colored chip here; click does nothing.
//  • Inline-editable Type cell (MultiCell with manage modal). Renders
//    a comma-separated list here; not editable.
//  • QuickActions popover (Email/Call/Tour/Meeting/Text/Task launchers
//    + reach-out chips). Hidden for now; lands with the ActivityModal port.
//  • TagIconBtn (tag dropdown with add/delete/manage). Hidden for now.
//  • Edit modal (ContactForm) and Delete modal (DeleteContactModal).
//    The icons still render and fire onEditContact / onDeleteContact
//    if provided, but no in-section modal opens.
//  • Glow effect (`row-glow` className triggered by glowIds set when
//    a row just gained focus from a router-initiated nav). Defer until
//    the App-level routing is fuller.
//  • PresenceDot / UnreadDot overlays. These are Alex's PR #4/#5 work
//    that read window.vRealtime; once realtime is ported, they slot
//    back into the avatar wrapper.

import { useState, useRef, useEffect, useLayoutEffect, useMemo } from 'react';
import { Ic, ActIc } from '../Ic';
import Tip from '../Tip';
import PhI from '../PhI';
import AV from '../AV';
import QuickActions from '../QuickActions';
import TagIconBtn from '../TagIconBtn';
import { StatusCell, MultiCell } from '../cells';
import {
  TXT, TXTSUB, TXTNAME,
  STATUSES, ACTIVE_STATUSES, ACTIVE_THRESHOLDS,
} from '../../lib/constants';
import { sColor, fmtD, daysSince } from '../../lib/helpers';
import { DB_TH, DB_TD, DB_BC, DB_ROW_H, ModuleCard } from './primitives';
import StatusPick from './StatusPick';
import type { ContactRow, ActivityRow, ActivityMap } from './ScheduleSection';

export interface ActiveClientsSectionProps {
  contacts: ContactRow[];
  activities: ActivityMap;
  types: string[];   // master list for the Type MultiCell dropdown
  onViewContact?: (c: ContactRow, p?: unknown, tab?: string) => void;
  onEditContact?: (c: ContactRow) => void;
  onDeleteContact?: (id: string) => void;
  onChangeStatus?: (contactId: string, next: string) => void;
  onUpdateContactTypes?: (contactId: string, types: string[]) => void;
  onQuickAction?: (c: ContactRow, action: 'email' | 'call' | 'tour' | 'meeting' | 'sms' | 'task') => void;
  // Tag editor inputs — supplied at the page level so the master tag
  // list (allTags) is shared across rows and the persist callbacks
  // hit the same vApi.updateContact path the other cells use.
  allTags?: string[];
  onUpdateTags?: (contactId: string, tags: string[]) => void;
  onAddTag?: (tag: string) => void;
  pinToggle?: (setter: (v: boolean) => void) => void;
}

const COLLAPSED_LIMIT = 6;
const HDR_H = 35;
const SCROLL_ROWS = 10;
const ROW_PX = 45;
const SCROLL_MAX = HDR_H + ROW_PX * SCROLL_ROWS;

// Most-recent completed activity for a contact (sorted by dt|d).
// Mirrors crm/js/data.js getLastAction. Returns null when empty.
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

function daysSinceAction(c: ContactRow, activities: ActivityMap): number | null {
  const la = getLastAction(c.id, activities);
  const dateStr = la ? la.d : (c as { lastContact?: string }).lastContact;
  return daysSince(dateStr);
}

export default function ActiveClientsSection({
  contacts, activities, types,
  onViewContact, onEditContact, onDeleteContact,
  onChangeStatus, onUpdateContactTypes, onQuickAction,
  allTags, onUpdateTags, onAddTag,
  pinToggle,
}: ActiveClientsSectionProps) {
  const [status, setStatus] = useState('All');
  const [expanded, setExpanded] = useState(false);
  // Sort: only Name and Days are user-sortable. Default Days asc
  // (smallest = most recently engaged) per the original.
  const [sortKey, setSortKey] = useState<'name' | 'days'>('days');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [hoverSortKey, setHoverSortKey] = useState<string | null>(null);
  const chevronRef = useRef<HTMLButtonElement | null>(null);

  // skipFlipRef: set when the user initiates a bulk reorder so dozens
  // of rows don't slide at once. mountedRef gates FLIP for the first
  // 400ms so the initial layout settle doesn't trigger a slide.
  const skipFlipRef = useRef(false);
  const mountedRef  = useRef(false);
  const prevRectsRef = useRef<Record<string, { top: number }>>({});
  const prevOrderRef = useRef<string[]>([]);

  useEffect(() => {
    const t = setTimeout(() => { mountedRef.current = true; }, 400);
    return () => clearTimeout(t);
  }, []);

  const togSort = (k: 'name' | 'days') => {
    skipFlipRef.current = true;
    if (sortKey === k) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(k); setSortDir('asc'); }
  };

  const rows = useMemo(() => {
    // "All" = the 4 active follow-up statuses (excludes Closed/Inactive).
    const ACT = ACTIVE_STATUSES as readonly string[];
    const filtered = status === 'All'
      ? contacts.filter((c) => ACT.includes((c as { status?: string }).status || ''))
      : contacts.filter((c) => (c as { status?: string }).status === status);
    const decorated = filtered.map((c) => {
      const la = getLastAction(c.id, activities);
      const days = daysSinceAction(c, activities);
      return { c, la, days };
    });
    decorated.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name') {
        const an = ((a.c.displayAs === 'company' && a.c.company ? a.c.company : a.c.name) || '').toLowerCase();
        const bn = ((b.c.displayAs === 'company' && b.c.company ? b.c.company : b.c.name) || '').toLowerCase();
        cmp = an.localeCompare(bn);
      } else {
        // Sort by full timestamp (date + time) so same-day actions are
        // ordered by *when*. "Days asc" = most-recent first = desc ts.
        const aLast = (a.c as { lastContact?: string }).lastContact || '';
        const bLast = (b.c as { lastContact?: string }).lastContact || '';
        const aTs = a.la ? (a.la.dt || a.la.d || '') : aLast;
        const bTs = b.la ? (b.la.dt || b.la.d || '') : bLast;
        cmp = aTs.localeCompare(bTs);
        return sortDir === 'asc' ? -cmp : cmp;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return decorated;
  }, [contacts, activities, status, sortKey, sortDir]);

  const visibleRows = expanded ? rows : rows.slice(0, COLLAPSED_LIMIT);
  const hasFooter = rows.length > COLLAPSED_LIMIT;

  useLayoutEffect(() => {
    const prev = prevRectsRef.current;
    const trs = document.querySelectorAll<HTMLElement>('[data-active-row]');
    const next: Record<string, { top: number }> = {};
    const order: string[] = [];
    trs.forEach((el) => {
      const id = el.getAttribute('data-active-row');
      if (!id) return;
      next[id] = { top: el.offsetTop };
      order.push(id);
    });
    const orderChanged = order.length !== prevOrderRef.current.length
      || order.some((id, i) => prevOrderRef.current[i] !== id);
    if (Object.keys(prev).length && !skipFlipRef.current && mountedRef.current && orderChanged) {
      const rowH = DB_ROW_H;
      trs.forEach((el) => {
        const id = el.getAttribute('data-active-row');
        if (!id) return;
        const oldR = prev[id]; const newR = next[id];
        if (!newR) return;
        // New row (wasn't present last render): slide in from above so
        // the existing rows visibly slide down to make room.
        if (!oldR) {
          el.style.transform = 'translateY(' + (-rowH) + 'px)';
          el.style.opacity = '0';
          el.style.transition = 'none';
          requestAnimationFrame(() => requestAnimationFrame(() => {
            el.style.transition = 'transform .35s cubic-bezier(.4,0,.2,1), opacity .35s ease';
            el.style.transform = '';
            el.style.opacity = '';
          }));
          return;
        }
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

  const togglePin = () => {
    skipFlipRef.current = true;
    if (pinToggle) pinToggle(setExpanded);
    else setExpanded(!expanded);
  };

  // ── Sortable header cell ───────────────────────────────────
  // Active column shows the current direction. Hovering an active
  // column flips the arrow to preview the *next* direction (clearer
  // affordance than a hover color change alone).
  const SH = ({
    label, k, extra, align, tip,
  }: { label: string; k: 'name' | 'days'; extra?: React.CSSProperties; align?: 'center' | 'right'; tip?: string }) => {
    const a = sortKey === k;
    const hovActive = a && hoverSortKey === k;
    const dir = hovActive ? (sortDir === 'asc' ? 'desc' : 'asc') : sortDir;
    const arrow = (
      <span className="th-arrow" style={{
        display: 'inline-flex', color: a ? '#5a52e0' : '#cbd5e1',
        transform: dir === 'desc' ? 'rotate(180deg)' : '',
        opacity: a ? 1 : 0, transition: 'transform .15s',
      }}><Ic name="ChevronDown" size={11} /></span>
    );
    const labelEl = tip ? <Tip text={tip} pos="top" portal>{label}</Tip> : label;
    return (
      <th style={{ ...DB_TH, cursor: 'pointer', userSelect: 'none', textAlign: align || 'left', ...(extra || {}) }}
          onClick={() => togSort(k)}
          onMouseEnter={() => setHoverSortKey(k)}
          onMouseLeave={() => setHoverSortKey(null)}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 4,
          justifyContent: align === 'center' ? 'center' : (align === 'right' ? 'flex-end' : 'flex-start'),
        }}>
          {align === 'center' && (
            <span aria-hidden="true" style={{ visibility: 'hidden', display: 'inline-flex' }}>
              <Ic name="ChevronDown" size={11} />
            </span>
          )}
          {labelEl}
          {arrow}
        </div>
      </th>
    );
  };

  return (
    <ModuleCard
      title="Active Clients" icon="TabUser"
      headerRight={<StatusPick value={status} onChange={(s) => { skipFlipRef.current = true; setStatus(s); }} />}
    >
      <div style={expanded ? { maxHeight: SCROLL_MAX, overflowY: 'auto' } : undefined}>
        <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed' }}>
          <colgroup>
            <col style={{ width: '18%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '14%' }} />
          </colgroup>
          <thead><tr>
            <SH label="Name" k="name" extra={{ boxShadow: `inset 0 -1px 0 ${DB_BC}, inset 1px 0 0 ${DB_BC}` }} />
            <th style={DB_TH}>Phone</th>
            <th style={DB_TH}>Status</th>
            <th style={DB_TH}>Type</th>
            <th style={DB_TH}>Last Action</th>
            <SH label="Days" k="days" align="center" tip="Days Since Last Action" />
            <th style={{ ...DB_TH, boxShadow: `inset 0 -1px 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}` }} />
          </tr></thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr><td colSpan={7} style={{
                ...DB_TD, padding: 32, textAlign: 'center', color: TXTSUB,
                boxShadow: `inset 1px 0 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,
                borderRadius: '0 0 8px 8px',
              }}>No {status === 'All' ? '' : status + ' '}Clients</td></tr>
            ) : visibleRows.map(({ c, la, days }, i) => {
              const isLast = i === visibleRows.length - 1 && !hasFooter;
              const tdFirst  = { boxShadow: `inset 1px 0 0 ${DB_BC}, inset 0 -1px 0 #e5e7eb` };
              const tdLast   = { boxShadow: `inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 #e5e7eb` };
              const tdFirstL = { boxShadow: `inset 1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,  borderRadius: '0 0 0 8px' };
              const tdLastL  = { boxShadow: `inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`, borderRadius: '0 0 8px 0' };
              const tdMidL   = { boxShadow: `inset 0 -1px 0 ${DB_BC}` };
              const dispName = c.displayAs === 'company' && c.company ? c.company : c.name;
              const cStatus = (c as { status?: string }).status || '';
              const cPhone1 = (c as { phone1?: string }).phone1;
              const cPhone1Type = (c as { phone1Type?: string }).phone1Type;
              const cTypes = ((c as { types?: string[] }).types) || [];
              const cLastContact = (c as { lastContact?: string }).lastContact;
              const threshold = ACTIVE_THRESHOLDS[cStatus];
              const isOverdue = threshold != null && days != null && days >= threshold;
              const daysColor = isOverdue ? '#dc2626' : TXTSUB;
              return (
                <tr key={c.id} data-active-row={c.id} className="db-trow" style={{ background: i % 2 ? '#f9fafb' : '#fff' }}>
                  <td style={{ ...DB_TD, ...(isLast ? tdFirstL : tdFirst) }} className="name-cell">
                    {(() => {
                      const people = (c as { people?: unknown[] }).people || [];
                      const isGroup = people.length > 1;
                      const extra = isGroup ? people.length - 1 : 0;
                      return (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, cursor: 'pointer' }} onClick={() => onViewContact?.(c)}>
                          <div style={{ position: 'relative', flexShrink: 0 }}>
                            {/* Colored AV — same identity-color avatar used on the
                                Contacts list view. See docs/MIGRATION_DECISIONS.md
                                for the rationale. */}
                            <AV name={dispName} size={30} />
                            {isGroup && (
                              <div style={{
                                position: 'absolute', right: -2, bottom: -2,
                                width: 14, height: 14, borderRadius: '50%',
                                background: '#fff',
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                boxShadow: '0 1px 3px rgba(0,0,0,.18)',
                              }}>
                                <Ic name="UsersFilled" size={10} style={{ color: '#64748b' }} />
                              </div>
                            )}
                          </div>
                          <div className="cname" style={{
                            display: 'flex', alignItems: 'baseline', gap: 6,
                            fontSize: 12, fontWeight: 500, color: TXTNAME,
                            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                            minWidth: 0, flex: 1,
                          }}>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{dispName}</span>
                            {extra > 0 && <span style={{ color: TXTSUB, fontWeight: 500, fontSize: 11, flexShrink: 0 }}>+{extra}</span>}
                          </div>
                        </div>
                      );
                    })()}
                  </td>
                  <td style={{ ...DB_TD, ...(isLast ? tdMidL : {}) }}>
                    <span style={{
                      display: 'flex', alignItems: 'center', gap: 5,
                      fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                    }}>{cPhone1 && <PhI type={cPhone1Type} />}{cPhone1}</span>
                  </td>
                  <td style={{ ...DB_TD, ...(isLast ? tdMidL : {}), paddingTop: 4, paddingBottom: 4 }}>
                    <StatusCell
                      value={cStatus}
                      options={STATUSES}
                      onUpdate={(v) => onChangeStatus?.(c.id, v)}
                    />
                  </td>
                  <td style={{ ...DB_TD, ...(isLast ? tdMidL : {}), paddingTop: 4, paddingBottom: 4 }}>
                    <MultiCell
                      values={cTypes}
                      options={types}
                      onUpdate={(v) => onUpdateContactTypes?.(c.id, v)}
                    />
                  </td>
                  <td style={{
                    ...DB_TD, ...(isLast ? tdMidL : {}),
                    whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                    cursor: la ? 'pointer' : 'default',
                  }}>
                    {la ? (
                      <div className="la-inner" style={{
                        display: 'inline-flex', alignItems: 'center', gap: 5, color: TXT,
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                        transition: 'color .15s',
                      }}>
                        <span className="la-ic" style={{ opacity: .5, display: 'inline-flex', alignItems: 'center', flexShrink: 0, width: 14, height: 14, transition: 'opacity .15s' }}>
                          <ActIc type={la.t} size={14} style={{ color: 'currentColor' }} />
                        </span>
                        <span style={{ fontSize: 12 }}>{fmtD(la.d)}</span>
                        <span className="la-sub" style={{ fontSize: 12, color: TXTSUB, transition: 'color .15s' }}>{la.sub || la.t}</span>
                      </div>
                    ) : <span style={{ fontSize: 12, color: TXTSUB }}>{cLastContact ? fmtD(cLastContact) : '—'}</span>}
                  </td>
                  <td style={{
                    ...DB_TD, ...(isLast ? tdMidL : {}),
                    textAlign: 'center', fontVariantNumeric: 'tabular-nums',
                    fontWeight: 600, color: daysColor,
                    cursor: isOverdue ? 'pointer' : 'default',
                    transition: 'color .15s',
                  }}
                    onMouseEnter={(e) => { if (isOverdue) e.currentTarget.style.color = '#5a52e0'; }}
                    onMouseLeave={(e) => { if (isOverdue) e.currentTarget.style.color = daysColor; }}>
                    {(() => {
                      const txt = days == null ? '—' : days;
                      if (!isOverdue) return txt;
                      const unit = threshold === 1 ? 'Day' : 'Days';
                      const tipBody = (
                        <div style={{ textAlign: 'center' }}>
                          <div style={{ color: sColor(cStatus), fontWeight: 500 }}>{`${cStatus} Clients Require Action Within ${threshold} ${unit}`}</div>
                          <div style={{ marginTop: 6 }}>Update Status Accordingly</div>
                        </div>
                      );
                      return <Tip text={tipBody} pos="top" persistent portal tipStyle={{ padding: '9px 12px', fontSize: 12 }}>{String(txt)}</Tip>;
                    })()}
                  </td>
                  <td style={{ ...DB_TD, ...(isLast ? tdLastL : tdLast) }}>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
                      {onQuickAction && <QuickActions contact={c} onAction={onQuickAction} />}
                      {onUpdateTags && (
                        <TagIconBtn
                          contact={c as { id: string; tags?: string[] }}
                          allTags={allTags || []}
                          onUpdate={onUpdateTags}
                          onAddTag={onAddTag}
                        />
                      )}
                      <Tip text="Edit" pos="top">
                        <button className="aicon" onClick={() => onEditContact?.(c)}>
                          <Ic name="Edit" size={13} />
                        </button>
                      </Tip>
                      <Tip text="Delete" pos="top">
                        <button className="aicon aicon-danger" onClick={() => onDeleteContact?.(c.id)}>
                          <Ic name="Trash" size={13} />
                        </button>
                      </Tip>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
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
          onMouseEnter={(e) => { e.currentTarget.style.color = '#5a52e0'; e.currentTarget.style.background = '#e6eaf2'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = TXTSUB; e.currentTarget.style.background = '#eef1f6'; }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
            <polyline points={expanded ? '6 15 12 9 18 15' : '6 9 12 15 18 9'} />
          </svg>
        </button>
      )}
    </ModuleCard>
  );
}
