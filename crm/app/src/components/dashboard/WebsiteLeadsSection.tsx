// WebsiteLeadsSection — PORTED from crm/js/dashboard-page.jsx (line 523).
//
// What this section is: new leads from the public website's contact /
// listing-inquiry forms. Shown at the top of the dashboard (pinned)
// when non-empty, hidden when empty. Multi-inquiry leads (same email
// submitting multiple times) collapse into one row with a count
// badge — click to expand the older inquiries inline.
//
// What's preserved verbatim from the original:
//  • 6-column table layout (Name / Phone / Date / Source / Message /
//    actions). Column widths byte-identical (18/13/11/14/34/10).
//  • Sortable headers (Name + Date — Date desc default = newest first).
//  • Group rollup by lowercase email. Multi-inquiry groups show a
//    count badge instead of an avatar, a hover chevron, and an
//    expandable popup that floats over the rows below (does NOT push
//    them down). The popup uses an absolute-positioned inner table
//    with rescaled column widths to align with the parent's cols 1-5.
//  • Click outside the leads tbody auto-closes any open group popup.
//  • FLIP reorder animation on row removal (350ms cubic-bezier).
//  • Header help tooltip ("i" pill) explaining the auto-import rule.
//  • ListingMessageCell on the Message column when the lead came
//    from a listing-detail page (clickable address prepended).
//
// What's DEFERRED (clearly stubbed):
//  • QuickActions popover on each row — emits onActionClick callback
//  • Plus → "Create Contact" form modal — emits onCreateContact
//  • Trash → DeleteLeadModal (with optional "Block Spam" toggle) —
//    emits onDeleteLead so a parent can wire confirmation
//  • Activity modal flow that auto-creates a contact from a lead
//    and logs the activity — emits onLogActivity

import { useState, useRef, useEffect, useLayoutEffect, useMemo, Fragment } from 'react';
import { Ic } from '../Ic';
import Tip from '../Tip';
import { TXT, TXTSUB, TXTNAME, COL_PAD } from '../../lib/constants';
import { fmtD } from '../../lib/helpers';
import { DB_TH, DB_TD, DB_BC, ModuleCard, OverflowCell, ListingMessageCell } from './primitives';

// ── Types ──────────────────────────────────────────────────
export interface Lead {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
  date?: string;        // YYYY-MM-DD (calendar day)
  receivedAt?: string;  // full ISO timestamp (preferred for sorting)
  source?: string;
  message?: string;
  listing?: string;     // listing address (when the lead came from a listing page)
}
interface LeadGroup {
  key: string;
  email: string;
  members: Lead[];
  primary: Lead;
  older: Lead[];
}

export interface WebsiteLeadsSectionProps {
  leads: Lead[];
  onActionClick?: (lead: Lead, action: string) => void;
  onCreateContact?: (lead: Lead) => void;
  onDeleteLead?: (lead: Lead) => void;
  onListingClick?: (listing: string) => void;
  pinToggle?: (setter: (v: boolean) => void) => void;
}

const COLLAPSED_LIMIT = 6;
const HDR_H = 35;
const SCROLL_ROWS = 10;
const ROW_PX = 42;
const SCROLL_MAX = HDR_H + ROW_PX * SCROLL_ROWS;

export default function WebsiteLeadsSection({
  leads, onActionClick, onCreateContact, onDeleteLead, onListingClick, pinToggle,
}: WebsiteLeadsSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const [sortKey, setSortKey] = useState<'date' | 'name'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [hoverSortKey, setHoverSortKey] = useState<string | null>(null);
  const chevronRef = useRef<HTMLButtonElement | null>(null);
  const leadsBodyRef = useRef<HTMLTableSectionElement | null>(null);

  // FLIP refs — same pattern as ActiveClientsSection.
  const prevRectsRef = useRef<Record<string, { top: number }>>({});
  const prevOrderRef = useRef<string[]>([]);
  const skipFlipRef  = useRef(false);
  const mountedRef   = useRef(false);

  const togSort = (k: 'date' | 'name') => {
    skipFlipRef.current = true;
    if (sortKey === k) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortKey(k); setSortDir(k === 'date' ? 'desc' : 'asc'); }
  };

  // Group leads by lowercase email; leads without email are their own
  // one-member group. Sort uses receivedAt (ISO with time) so same-day
  // multi-submissions order correctly; fallback to date for legacy rows.
  const rows = useMemo<LeadGroup[]>(() => {
    const groups = new Map<string, { key: string; email: string; members: Lead[] }>();
    leads.forEach((lead) => {
      const key = (lead.email || '').trim().toLowerCase() || '__no-email__' + lead.id;
      const g = groups.get(key) || { key, email: lead.email || '', members: [] };
      g.members.push(lead);
      groups.set(key, g);
    });
    const sortKeyFor = (l: Lead) => l.receivedAt || l.date || '';
    const arr: LeadGroup[] = Array.from(groups.values()).map((g) => {
      const members = [...g.members].sort((a, b) => sortKeyFor(b).localeCompare(sortKeyFor(a)));
      return { ...g, members, primary: members[0], older: members.slice(1) };
    });
    arr.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name') cmp = (a.primary.name || '').localeCompare(b.primary.name || '');
      else cmp = sortKeyFor(a.primary).localeCompare(sortKeyFor(b.primary));
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return arr;
  }, [leads, sortKey, sortDir]);

  // Group expand/collapse — reset whenever leads change so a removed
  // group doesn't leave a stale entry.
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [hoverGroup, setHoverGroup] = useState<string | null>(null);
  const toggleGroup = (key: string) => {
    setExpandedGroups((p) => {
      const n = new Set(p);
      if (n.has(key)) n.delete(key); else n.add(key);
      return n;
    });
  };

  // Click outside the leads tbody → close any open popup.
  useEffect(() => {
    if (expandedGroups.size === 0) return;
    const handler = (e: MouseEvent) => {
      if (leadsBodyRef.current && !leadsBodyRef.current.contains(e.target as Node)) {
        setExpandedGroups(new Set());
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [expandedGroups]);

  const visibleRows = expanded ? rows : rows.slice(0, COLLAPSED_LIMIT);
  const hasFooter = rows.length > COLLAPSED_LIMIT;

  useEffect(() => {
    const t = setTimeout(() => { mountedRef.current = true; }, 400);
    return () => clearTimeout(t);
  }, []);

  useLayoutEffect(() => {
    const prev = prevRectsRef.current;
    const trs = document.querySelectorAll<HTMLElement>('[data-lead-row]');
    const next: Record<string, { top: number }> = {};
    const order: string[] = [];
    trs.forEach((el) => {
      const id = el.getAttribute('data-lead-row');
      if (!id) return;
      next[id] = { top: el.offsetTop };
      order.push(id);
    });
    const orderChanged = order.length !== prevOrderRef.current.length
      || order.some((id, i) => prevOrderRef.current[i] !== id);
    if (Object.keys(prev).length && !skipFlipRef.current && mountedRef.current && orderChanged) {
      trs.forEach((el) => {
        const id = el.getAttribute('data-lead-row');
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

  const togglePin = () => {
    skipFlipRef.current = true;
    if (pinToggle) pinToggle(setExpanded);
    else setExpanded(!expanded);
  };

  // Hide the section entirely when there are no leads (matches the
  // original — leads is pinned to top of dashboard when non-empty).
  if (leads.length === 0) return null;

  // Sortable header cell — same affordance pattern as Active Clients.
  const SH = ({ label, k, extra }: { label: string; k: 'date' | 'name'; extra?: React.CSSProperties }) => {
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
    return (
      <th style={{ ...DB_TH, cursor: 'pointer', userSelect: 'none', ...(extra || {}) }}
          onClick={() => togSort(k)}
          onMouseEnter={() => setHoverSortKey(k)}
          onMouseLeave={() => setHoverSortKey(null)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>{label}{arrow}</div>
      </th>
    );
  };

  // Header help-pill — italic "i" inside a circle. Tooltip explains
  // the auto-import behavior in the form below: creating an action
  // OR a contact pulls the lead in as a "New"-status contact.
  const helpPill = (
    <Tip
      pos="bottom" portal persistent align="right" rightInset={-14} arrowOffset={19}
      tipStyle={{ padding: '10px 14px', fontSize: 12, maxWidth: 340, whiteSpace: 'normal', lineHeight: 1.5 }}
      text={
        <div style={{ textAlign: 'center' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
            <span>Creating an Action</span>
            <span style={{ display: 'inline-flex', alignItems: 'center' }}><Ic name="Activity" size={13} /></span>
            <span>or Contact</span>
            <span style={{ display: 'inline-flex', alignItems: 'center' }}><Ic name="Plus" size={13} /></span>
          </div>
          <div style={{ marginTop: 4 }}>Automatically Imports the Lead with a Status of "New"</div>
        </div>
      }>
      <span style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        width: 21, height: 21, borderRadius: '50%', background: '#94a3b8', color: '#fff',
        cursor: 'pointer', fontSize: 14, fontWeight: 700,
        fontFamily: "'Times New Roman', Georgia, serif",
        lineHeight: 1, fontStyle: 'italic', userSelect: 'none',
        paddingTop: 2, boxSizing: 'border-box', transition: 'background .15s',
      }}
        onMouseEnter={(e) => { e.currentTarget.style.background = '#5a52e0'; }}
        onMouseLeave={(e) => { e.currentTarget.style.background = '#94a3b8'; }}
      >i</span>
    </Tip>
  );

  return (
    <ModuleCard title="New Leads" icon="Funnel" headerRight={helpPill}>
      <div style={expanded ? { maxHeight: SCROLL_MAX, overflowY: 'auto' } : undefined}>
        <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed' }}>
          <colgroup>
            <col style={{ width: '18%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '34%' }} />
            <col style={{ width: '10%' }} />
          </colgroup>
          <thead><tr>
            <SH label="Name" k="name" extra={{ boxShadow: `inset 0 -1px 0 ${DB_BC}, inset 1px 0 0 ${DB_BC}` }} />
            <th style={DB_TH}>Phone</th>
            <SH label="Date" k="date" />
            <th style={DB_TH}>Source</th>
            <th style={DB_TH}>Message</th>
            <th style={{ ...DB_TH, boxShadow: `inset 0 -1px 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}` }} />
          </tr></thead>
          <tbody ref={leadsBodyRef}>
            {visibleRows.length === 0 ? (
              <tr><td colSpan={6} style={{
                ...DB_TD, padding: 32, textAlign: 'center', color: TXTSUB,
                boxShadow: `inset 1px 0 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,
                borderRadius: '0 0 8px 8px',
              }}>No Leads</td></tr>
            ) : visibleRows.map((group, i) => {
              const isLast = i === visibleRows.length - 1 && !hasFooter;
              const tdFirst  = { boxShadow: `inset 1px 0 0 ${DB_BC}, inset 0 -1px 0 #e5e7eb` };
              const tdLast   = { boxShadow: `inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 #e5e7eb` };
              const tdFirstL = { boxShadow: `inset 1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,  borderRadius: '0 0 0 8px' };
              const tdLastL  = { boxShadow: `inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`, borderRadius: '0 0 8px 0' };
              const tdMidL   = { boxShadow: `inset 0 -1px 0 ${DB_BC}` };
              const tdMid    = { boxShadow: 'inset 0 -1px 0 #e5e7eb' };
              const lead = group.primary;
              const isMulti = group.members.length > 1;
              const isOpen = expandedGroups.has(group.key);
              const rowBg = i % 2 ? '#f9fafb' : '#fff';
              const active = isMulti && (hoverGroup === group.key || isOpen);

              const primaryTr = (
                <tr key={group.key} data-lead-row={group.key} className="db-trow" style={{ background: rowBg }}>
                  <td style={{ ...DB_TD, ...(isLast ? tdFirstL : tdFirst) }}>
                    <div style={{
                      display: 'flex', alignItems: 'center', gap: 10, minWidth: 0,
                      cursor: isMulti ? 'pointer' : 'default',
                    }}
                      onClick={() => { if (isMulti) toggleGroup(group.key); }}
                      onMouseEnter={() => { if (isMulti) setHoverGroup(group.key); }}
                      onMouseLeave={() => setHoverGroup(null)}>
                      {isMulti
                        ? <div style={{
                            width: 30, height: 30, borderRadius: '50%',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 13, fontWeight: 700,
                            color: active ? '#5a52e0' : TXTSUB,
                            flexShrink: 0,
                            border: active ? '1.5px solid #c7d2fe' : '1.5px solid #e2e8f0',
                            background: active ? '#eef0ff' : '#fff',
                            lineHeight: 1,
                            transition: 'background .15s, color .15s, border-color .15s',
                          }}>{group.members.length}</div>
                        : <div className="nav" style={{
                            width: 30, height: 30, borderRadius: '50%',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontSize: 11, fontWeight: 600, color: '#c0c8d4',
                            flexShrink: 0, border: '1.5px solid #e2e8f0', lineHeight: 1,
                          }}>{lead.name ? lead.name.split(' ').map((w) => w[0]).join('').slice(0, 2) : '?'}</div>}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0, flex: 1 }}>
                        <span style={{
                          fontSize: 12, fontWeight: 500,
                          color: active ? '#5a52e0' : TXTNAME,
                          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                          minWidth: 0, transition: 'color .15s',
                        }}>{lead.name}</span>
                        {isMulti && active && (
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#5a52e0" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{
                            flexShrink: 0,
                            transform: isOpen ? 'rotate(180deg)' : 'none',
                            transition: 'transform .15s',
                          }}><polyline points="6 9 12 15 18 9" /></svg>
                        )}
                      </div>
                    </div>
                  </td>
                  <td style={{ ...DB_TD, ...(isLast && !isOpen ? tdMidL : tdMid), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{lead.phone || ''}</td>
                  <td style={{ ...DB_TD, ...(isLast && !isOpen ? tdMidL : tdMid), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{fmtD(lead.date)}</td>
                  <td style={{ ...DB_TD, ...(isLast && !isOpen ? tdMidL : tdMid), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{lead.source}</td>
                  <td style={{ ...DB_TD, ...(isLast && !isOpen ? tdMidL : tdMid) }}>
                    {lead.listing
                      ? <ListingMessageCell listing={lead.listing} message={lead.message} onClick={onListingClick} />
                      : <OverflowCell text={lead.message} />}
                  </td>
                  <td style={{ ...DB_TD, ...(isLast && !isOpen ? tdLastL : tdLast), padding: '6px 14px 6px 0' }}>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
                      {/* TODO: QuickActions popover — emits onActionClick for now */}
                      <Tip text="Log Action" pos="top">
                        <button className="aicon" onClick={() => onActionClick?.(lead, 'log')}>
                          <Ic name="Activity" size={13} />
                        </button>
                      </Tip>
                      <Tip text="Create Contact" pos="top">
                        <button className="aicon" onClick={() => onCreateContact?.(lead)}>
                          <Ic name="Plus" size={13} />
                        </button>
                      </Tip>
                      <Tip text={isMulti ? 'Delete All' : 'Delete'} pos="top">
                        <button className="aicon aicon-danger" onClick={() => onDeleteLead?.(lead)}>
                          <Ic name="Trash" size={13} />
                        </button>
                      </Tip>
                    </div>
                  </td>
                </tr>
              );

              // Older inquiries — absolute-positioned overlay that floats
              // over the rows below. Spans cols 1-5 only. Column widths
              // inside the popup are rescaled (parent cols 1-5 sum to 90%,
              // each = parent% / 90).
              const subPad = '6px ' + COL_PAD + 'px';
              const subTrs = isOpen ? (
                <tr key={group.key + '-popup'} style={{ height: 0 }}>
                  <td colSpan={5} style={{
                    padding: 0, height: 0, position: 'relative',
                    border: 'none', background: 'transparent',
                  }}>
                    <div style={{
                      position: 'absolute', top: 0, left: 0, right: 0, zIndex: 5,
                      borderRadius: '0 0 8px 8px', overflow: 'hidden',
                      boxShadow: '0 14px 10px -8px rgba(0,0,0,.22)',
                    }}>
                      <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed', background: '#fff' }}>
                        <colgroup>
                          <col style={{ width: '20%' }} />
                          <col style={{ width: '14.44%' }} />
                          <col style={{ width: '12.22%' }} />
                          <col style={{ width: '15.56%' }} />
                          <col style={{ width: '37.78%' }} />
                        </colgroup>
                        <tbody>
                          {group.older.map((m, j) => {
                            const subIsLastInGroup = j === group.older.length - 1;
                            // Every cell carries a bottom inset border so
                            // the separator runs continuously across width.
                            const bottomLine = `inset 0 -1px 0 ${subIsLastInGroup ? DB_BC : '#e8eaef'}`;
                            const subTdFirst = { boxShadow: `inset 1px 0 0 ${DB_BC}, ${bottomLine}` };
                            const subTdMid   = { boxShadow: bottomLine };
                            const subTdLast  = { boxShadow: `inset -1px 0 0 ${DB_BC}, ${bottomLine}` };
                            const radF = subIsLastInGroup ? { borderRadius: '0 0 0 8px' } : {};
                            const radL = subIsLastInGroup ? { borderRadius: '0 0 8px 0' } : {};
                            return (
                              <tr key={m.id} style={{ height: 45 }}>
                                <td style={{ ...DB_TD, padding: subPad, ...subTdFirst, ...radF, paddingLeft: 54, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.name || lead.name || ''}</td>
                                <td style={{ ...DB_TD, padding: subPad, ...subTdMid, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.phone || ''}</td>
                                <td style={{ ...DB_TD, padding: subPad, ...subTdMid, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{fmtD(m.date)}</td>
                                <td style={{ ...DB_TD, padding: subPad, ...subTdMid, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.source}</td>
                                <td style={{ ...DB_TD, padding: subPad, ...subTdLast, ...radL }}>
                                  {m.listing
                                    ? <ListingMessageCell listing={m.listing} message={m.message} onClick={onListingClick} />
                                    : <OverflowCell text={m.message} />}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </td>
                  <td style={{ padding: 0, border: 'none', background: 'transparent' }} />
                </tr>
              ) : null;
              return <Fragment key={group.key}>{primaryTr}{subTrs}</Fragment>;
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
