// InboxSection — PORTED from crm/js/dashboard-page.jsx (line 936).
//
// What this section is: unread incoming messages (emails, texts, leads,
// chats) the agent hasn't responded to yet. The "what needs my reply"
// queue, sibling to Schedule's "what I planned to do" queue.
//
// What's preserved verbatim from the original:
//  • 7-column table layout (Name / Phone / Type / Date / Subject /
//    Message / actions). Column widths byte-identical (15/13/11/12/14/
//    25/10).
//  • Collapsed/expanded toggle (6-row preview default).
//  • FLIP reorder animation when an item is dismissed (350ms cubic-
//    bezier translateY) — same pattern as ScheduleSection.
//  • Empty state ("Inbox Empty") in the matching dashboard style.
//  • Type icon strip: Email/Text/Lead/Chat with the original ActIc
//    sprite (Web for Lead, MessageCircle-style path for Chat).
//  • Date formatting: "Today 10:30 AM" / "Yesterday 2:15 PM" via
//    fmtInboxTime; date and time render in different colors.
//
// What's DEFERRED (clearly stubbed — port lands once their deps are
// migrated; details below). These features live on the original at
// port 8000 today — they don't disappear, the migration target just
// doesn't expose them yet:
//  • Chat items pulled from window.vRealtime — chat is a separate
//    realtime subsystem; once vRealtime is ported, the chat row
//    synthesis from the original (lines ~1099–1125) will be re-added.
//  • Lead-row rollup by email (collapses multiple inquiries from the
//    same lead into one row with a count badge + expandable older
//    inquiries). The render with rollup is intricate enough that it
//    deserves its own commit once data flow is stable.
//  • Mismatched-phone amber display (when a lead submits a phone
//    that doesn't match the matched contact's phone1/phone2). Skipped
//    here; the cell renders the contact's primary phone like usual.
//  • EmailReader popup (clicking Message preview opens the full body).
//    EmailReader is a window-mounted component (~400 lines) — its
//    port lands later.
//  • Per-row pixel-width measurement of <thead> columns for the
//    popup overlay's inner colgroup. Uses percentage widths here —
//    same fallback the original uses until ResizeObserver fires.
//  • Custom-event integration with the App for opening the contact
//    edit modal with a pending phone queued.

import { useState, useRef, useLayoutEffect, useEffect, useMemo } from 'react';
import { Ic, ActIc } from '../Ic';
import Tip from '../Tip';
import PhI from '../PhI';
import { TXT, TXTSUB, TXTNAME } from '../../lib/constants';
import { splitInboxDateTime } from '../../lib/helpers';
import { DB_TH, DB_TD, DB_BC, ModuleCard, OverflowCell } from './primitives';
import type { ContactRow, ActivityRow } from './ScheduleSection';

// ── Types ──────────────────────────────────────────────────
// InboxItem is the original `inbox[]` shape from app.jsx. Field names
// preserved so the api-client mapper can drop these in untouched.
export interface InboxItem {
  id: string;
  dt?: string;
  channel?: 'email' | 'text' | 'chat' | string;
  subtype?: 'Lead' | 'Received' | 'Chat' | 'Chat (Direct)' | string;
  contactName?: string;
  subject?: string;
  snippet?: string;
  listing?: string;     // address string (for Lead with a referenced listing)
  phone?: string;       // submitted phone (Lead rows only)
  email?: string;       // submitted email (Lead rows only)
  source?: string;      // 'gmail' | 'outlook' | 'website' | 'seed'
  msgId?: string;       // provider's message id (gmail/outlook)
  // (Chat-specific fields like listingId, isDirect, visitorEmail are
  // accepted on the shape for forward compat — currently unused since
  // chat rendering is deferred.)
  listingId?: string;
  isDirect?: boolean;
  visitorEmail?: string;
}

export interface InboxSectionProps {
  inbox: InboxItem[];
  setInbox?: (updater: (p: InboxItem[]) => InboxItem[]) => void;
  contacts: ContactRow[];
  onViewContact?: (c: ContactRow, p: unknown, tab?: string) => void;
  onLogActivity?: (a: ActivityRow & { cid: string }) => void;
  pinToggle?: (setter: (v: boolean) => void) => void;
}

const COLLAPSED_LIMIT = 6;
const HDR_H = 35;
const SCROLL_ROWS = 10;
const ROW_PX = 42;
const SCROLL_MAX = HDR_H + ROW_PX * SCROLL_ROWS;

export default function InboxSection({
  inbox, setInbox, contacts, onViewContact, pinToggle,
}: InboxSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const chevronRef = useRef<HTMLButtonElement | null>(null);

  // FLIP reorder animation refs — declared at the top so dismiss()
  // can refresh the captured positions before mutating state. See
  // ScheduleSection for the same pattern.
  const prevRectsRef = useRef<Record<string, { top: number }>>({});
  const prevOrderRef = useRef<string[]>([]);
  const skipFlipRef  = useRef(false);
  const mountedRef   = useRef(false);

  // Match inbox items to contacts. Same lookup the original uses:
  // by contact.name OR by any sub-person.name on the contact (so a
  // message addressed to a person inside a multi-person contact still
  // resolves to the parent contact for routing).
  //
  // NOTE: chat items, lead-row rollup, and mismatched-phone are all
  // deferred — see header comment. This yields a simple {item,c} list
  // sorted desc by dt, matching the original's basic shape.
  const rows = useMemo(() => {
    const out = (inbox || [])
      .map((item) => {
        const c = contacts.find(
          (x) => x.name === item.contactName
            || (x.people || []).some((p) => p.name === item.contactName)
        );
        return c ? { item, c } : null;
      })
      .filter((x): x is { item: InboxItem; c: ContactRow } => x !== null);
    return out.sort((a, b) => (b.item.dt || '').localeCompare(a.item.dt || ''));
  }, [inbox, contacts]);
  const visibleRows = expanded ? rows : rows.slice(0, COLLAPSED_LIMIT);
  const hasFooter = rows.length > COLLAPSED_LIMIT;

  const refreshFlipBaseline = () => {
    const trs = document.querySelectorAll<HTMLElement>('[data-inbox-row]');
    const next: Record<string, { top: number }> = {};
    const order: string[] = [];
    trs.forEach((el) => {
      const id = el.getAttribute('data-inbox-row');
      if (!id) return;
      next[id] = { top: el.offsetTop };
      order.push(id);
    });
    prevRectsRef.current = next;
    prevOrderRef.current = order;
  };

  // Mark an inbox item as handled — drops it off the queue. For
  // Gmail-sourced items, also persist the msgId to localStorage so
  // the bridge in app.jsx doesn't re-add them on the next pull. The
  // localStorage key matches the original ("velocity:gmail-inbox-
  // dismissed") so dismissed lists survive the migration.
  const dismiss = (itemId: string) => {
    if (!setInbox) return;
    refreshFlipBaseline();
    const victim = (inbox || []).find((i) => i.id === itemId);
    if (victim && victim.source === 'gmail' && victim.msgId) {
      try {
        const arr = JSON.parse(localStorage.getItem('velocity:gmail-inbox-dismissed') || '[]') as string[];
        if (!arr.includes(victim.msgId)) {
          arr.push(victim.msgId);
          localStorage.setItem('velocity:gmail-inbox-dismissed', JSON.stringify(arr));
        }
      } catch { /* ignore quota / parse */ }
      // TODO once vRealtime is ported: window.vRealtime.markRead(...)
      // TODO once gmail bridge is ported: window.gmailMarkRead(...)
    }
    setInbox((p) => (p || []).filter((i) => i.id !== itemId));
  };

  useEffect(() => {
    const t = setTimeout(() => { mountedRef.current = true; }, 400);
    return () => clearTimeout(t);
  }, []);

  useLayoutEffect(() => {
    const prev = prevRectsRef.current;
    const trs = document.querySelectorAll<HTMLElement>('[data-inbox-row]');
    // offsetTop instead of getBoundingClientRect — viewport-relative
    // positions go stale on scroll, so the very first FLIP after a
    // scroll would compare against pre-scroll rects and apply huge
    // transforms. offsetTop is layout-position, scroll-independent.
    const next: Record<string, { top: number }> = {};
    const order: string[] = [];
    trs.forEach((el) => {
      const id = el.getAttribute('data-inbox-row');
      if (!id) return;
      next[id] = { top: el.offsetTop };
      order.push(id);
    });
    const orderChanged = order.length !== prevOrderRef.current.length
      || order.some((id, i) => prevOrderRef.current[i] !== id);
    if (Object.keys(prev).length && !skipFlipRef.current && mountedRef.current && orderChanged) {
      trs.forEach((el) => {
        const id = el.getAttribute('data-inbox-row');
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

  return (
    <ModuleCard title="Unread Inbox" icon="Mail">
      <div style={expanded ? { maxHeight: SCROLL_MAX, overflowY: 'auto' } : undefined}>
        <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed' }}>
          <colgroup>
            <col style={{ width: '15%' }} />
            <col style={{ width: '13%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '25%' }} />
            <col style={{ width: '10%' }} />
          </colgroup>
          <thead><tr>
            <th style={{ ...DB_TH, boxShadow: `inset 0 -1px 0 ${DB_BC}, inset 1px 0 0 ${DB_BC}` }}>Name</th>
            <th style={DB_TH}>Phone</th>
            <th style={DB_TH}>Type</th>
            <th style={DB_TH}>Date</th>
            <th style={DB_TH}>Subject</th>
            <th style={DB_TH}>Message</th>
            <th style={{ ...DB_TH, boxShadow: `inset 0 -1px 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}` }} />
          </tr></thead>
          <tbody>
            {visibleRows.length === 0 ? (
              <tr><td colSpan={7} style={{
                ...DB_TD, padding: 32, textAlign: 'center', color: TXTSUB,
                boxShadow: `inset 1px 0 0 ${DB_BC}, inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,
                borderRadius: '0 0 8px 8px',
              }}>Inbox Empty</td></tr>
            ) : visibleRows.map(({ item, c }, i) => {
              const isLast = i === visibleRows.length - 1 && !hasFooter;
              const tdFirst  = { boxShadow: `inset 1px 0 0 ${DB_BC}, inset 0 -1px 0 #e5e7eb` };
              const tdLast   = { boxShadow: `inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 #e5e7eb` };
              const tdFirstL = { boxShadow: `inset 1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,  borderRadius: '0 0 0 8px' };
              const tdLastL  = { boxShadow: `inset -1px 0 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`, borderRadius: '0 0 8px 0' };
              const tdMidL   = { boxShadow: `inset 0 -1px 0 ${DB_BC}` };
              const dispName = c.displayAs === 'company' && c.company ? c.company : c.name;
              const isEmail = item.channel === 'email';
              const isChat = item.channel === 'chat';
              const subtype = item.subtype || 'Received';
              return (
                <tr key={item.id} data-inbox-row={item.id} className="db-trow" style={{ background: i % 2 ? '#f9fafb' : '#fff' }}>
                  <td style={{ ...DB_TD, ...(isLast ? tdFirstL : tdFirst) }} className="name-cell">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, cursor: 'pointer' }}
                         onClick={() => onViewContact?.(c, null, 'activity')}>
                      <div className="nav" style={{
                        width: 30, height: 30, borderRadius: '50%',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 11, fontWeight: 600, color: '#c0c8d4',
                        flexShrink: 0, border: '1.5px solid #e2e8f0', lineHeight: 1,
                        transition: 'background .15s,border-color .15s,color .15s',
                      }}>
                        {dispName ? dispName.split(' ').map((w) => w[0]).join('').slice(0, 2) : '?'}
                      </div>
                      <span className="cname" style={{
                        fontSize: 12, fontWeight: 500, color: TXTNAME,
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                        minWidth: 0, flex: 1,
                      }}>{dispName}</span>
                    </div>
                  </td>
                  <td style={{ ...DB_TD, ...(isLast ? tdMidL : {}), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {/* TODO: amber mismatched-phone display — deferred */}
                    {c.phone1
                      ? <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                          <PhI type={c.phone1Type as string} />{c.phone1 as string}
                        </span>
                      : ''}
                  </td>
                  <td style={{ ...DB_TD, ...(isLast ? tdMidL : {}), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6, color: TXT }}>
                      <span style={{ opacity: .5, display: 'inline-flex', alignItems: 'center', flexShrink: 0, width: 14, height: 14 }}>
                        {isChat
                          ? <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
                          : subtype === 'Lead'
                              ? <ActIc type="Web" size={14} style={{ color: 'currentColor' }} />
                              : <ActIc type={isEmail ? 'Email' : 'Text'} size={14} style={{ color: 'currentColor' }} />}
                      </span>
                      <span style={{ fontSize: 12 }}>{isChat ? 'Chat' : (subtype === 'Lead' ? 'Lead' : (isEmail ? 'Email' : 'Text'))}</span>
                    </span>
                  </td>
                  <td style={{ ...DB_TD, ...(isLast ? tdMidL : {}), whiteSpace: 'nowrap', fontSize: 12 }}>
                    {(() => {
                      const { date, time } = splitInboxDateTime(item.dt);
                      return <>{date}{time && <span style={{ color: TXTSUB, marginLeft: 6 }}>{time}</span>}</>;
                    })()}
                  </td>
                  <td style={{ ...DB_TD, ...(isLast ? tdMidL : {}), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {/* TODO: ListingLink for Lead+listing rows — deferred */}
                    {isEmail ? (item.subject || '') : (subtype === 'Lead' ? (item.listing || item.subject || '') : '')}
                  </td>
                  <td style={{ ...DB_TD, ...(isLast ? tdMidL : {}) }}>
                    {/* TODO: EmailReader popup on click — deferred */}
                    <OverflowCell text={item.snippet || ''} />
                  </td>
                  <td style={{ ...DB_TD, ...(isLast ? tdLastL : tdLast), padding: '6px 14px 6px 0' }}>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
                      <Tip text="Mark Handled" pos="top">
                        <button className="aicon" onClick={() => dismiss(item.id)}>
                          <Ic name="CheckSquare" size={13} />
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
