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
import type { ContactRow, ActivityRow, ActivityMap } from './ScheduleSection';
import EmailComposer, { type EmailActivityRecord } from '../modals/EmailComposer';
import ActivityModal, { type ActivityRecord } from '../modals/ActivityModal';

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
  // Inbound email/text/chat rows are synthesized from here so the
  // dashboard queue matches the Contacts › Inbox page (which also reads
  // the activity feed). Without it the dashboard would only show the
  // inbox[] queue (leads/Gmail) and miss real chat/SMS messages.
  activities?: ActivityMap;
  onViewContact?: (c: ContactRow, p: unknown, tab?: string) => void;
  // Reply / Call / message-click open the EmailComposer or ActivityModal
  // INSIDE this section (matching the original InboxSection). A logged
  // reply/call bubbles up here to be persisted, after which this section
  // auto-dismisses the answered inbox row.
  onLogActivity?: (rec: ActivityRecord) => void;
  pinToggle?: (setter: (v: boolean) => void) => void;
}

const COLLAPSED_LIMIT = 6;
const HDR_H = 35;
const SCROLL_ROWS = 10;
const ROW_PX = 42;
const SCROLL_MAX = HDR_H + ROW_PX * SCROLL_ROWS;

// Email reply button — the envelope flap color swaps on hover so the
// icon reads crisply at rest (gray rect / white flap) and over the
// purple .aicon hover state (white rect / dark flap). Ported from the
// original's EmailReplyBtn (dashboard-page.jsx:927) via ActIc's `dark`.
function EmailReplyBtn({ label, onClick }: { label: string; onClick: () => void }) {
  const [h, setH] = useState(false);
  return (
    <Tip text={label} pos="top">
      <button className="aicon" onClick={onClick} onMouseEnter={() => setH(true)} onMouseLeave={() => setH(false)}>
        <ActIc type="Email" size={13} dark={h} />
      </button>
    </Tip>
  );
}

// Read-state shared with the Contacts › Inbox page (same localStorage
// keys). The dashboard's "Unread Inbox" shows ONLY unread messages, so a
// message marked read on EITHER surface drops off here.
const READ_KEY = 'velocity:inbox-last-opened';  // per-contact last-opened baseline
const MSG_KEY = 'velocity:inbox-msg-state';      // per-message read/unread overrides
function readReadMap(): Record<string, { _c?: string }> {
  try {
    const raw = (JSON.parse(localStorage.getItem(READ_KEY) || '{}') || {}) as Record<string, unknown>;
    const out: Record<string, { _c?: string }> = {};
    for (const cid in raw) { const v = raw[cid]; out[cid] = typeof v === 'string' ? { _c: v } : ((v as { _c?: string }) || {}); }
    return out;
  } catch { return {}; }
}
function readMsgState(): Record<string, string> {
  try { return (JSON.parse(localStorage.getItem(MSG_KEY) || '{}') || {}) as Record<string, string>; } catch { return {}; }
}

export default function InboxSection({
  inbox, setInbox, contacts, activities = {}, onViewContact, onLogActivity, pinToggle,
}: InboxSectionProps) {
  const [expanded, setExpanded] = useState(false);
  const chevronRef = useRef<HTMLButtonElement | null>(null);
  // Reply / call / read modal. Carries the inbox item id so a logged
  // response auto-dismisses that row (mirrors the original's actModal).
  const [actModal, setActModal] = useState<
    { contact: ContactRow; itemId: string; action: 'email' | 'sms' | 'call'; origItem: InboxItem; defaultTab?: string } | null
  >(null);
  // Read-state mirrors the Inbox page (localStorage). readMap = per-contact
  // last-opened baseline (read-only here); msgState = per-message overrides,
  // written when this section marks a message handled / logs a reply.
  const [readMap] = useState(readReadMap);
  const [msgState, setMsgState] = useState(readMsgState);
  // Date sort — newest-first by default; the Date header toggles it.
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // FLIP reorder animation refs — declared at the top so dismiss()
  // can refresh the captured positions before mutating state. See
  // ScheduleSection for the same pattern.
  const prevRectsRef = useRef<Record<string, { top: number }>>({});
  const prevOrderRef = useRef<string[]>([]);
  const skipFlipRef  = useRef(false);
  const mountedRef   = useRef(false);

  // Build the unread queue from BOTH the inbound activity feed (email /
  // text / chat) AND the inbox[] queue (leads + Gmail) — the SAME way the
  // Contacts › Inbox page does, so the two surfaces show the same
  // messages. Gmail inbox[] rows dedupe against activity rows by msgId.
  const rows = useMemo(() => {
    const out: Array<{ item: InboxItem; c: ContactRow }> = [];
    const isInbound = (a: ActivityRow) =>
      a.sub === 'Received'
      || (a.t === 'Chat' && ((a as { direction?: string }).direction === 'inbound' || a.sub === 'inbound'));
    for (const c of contacts) {
      for (const a of (activities[c.id] || [])) {
        if (a.t !== 'Email' && a.t !== 'Text' && a.t !== 'Chat') continue;
        if (!isInbound(a)) continue;
        out.push({ c, item: {
          id: a.id,
          dt: a.dt || a.d || '',
          channel: a.t.toLowerCase(),
          subtype: a.sub || '',
          contactName: c.displayAs === 'company' && c.company ? c.company : c.name,
          subject: a.subject || '',
          snippet: a.m || '',
          msgId: a.msgId,
          source: (a as { synced?: boolean }).synced ? 'gmail' : 'local',
        } });
      }
    }
    const seenMsgIds = new Set(out.map((o) => o.item.msgId).filter(Boolean));
    for (const item of (inbox || [])) {
      const isLead = item.subtype === 'Lead';
      const isGmail = item.source === 'gmail';
      if (!isLead && !isGmail) continue;
      if (isGmail && item.msgId && seenMsgIds.has(item.msgId)) continue;
      const c = contacts.find(
        (x) => x.name === item.contactName
          || (x.people || []).some((p) => p.name === item.contactName)
          || (!!(x as { email?: string }).email && !!item.email && (x as { email?: string }).email!.toLowerCase() === item.email.toLowerCase())
      );
      if (c) out.push({ item, c });
    }
    // Show ONLY unread rows — same rule the Inbox page uses: a per-message
    // override wins, otherwise the message is unread when its timestamp is
    // newer than the contact's last-opened baseline.
    const isUnread = (id: string, cid: string, dt: string) => {
      const ov = msgState[id];
      if (ov) return ov === 'unread';
      const lastOpened = readMap[cid]?._c;
      return !!(dt && (!lastOpened || dt > lastOpened));
    };
    const dir = sortDir === 'asc' ? 1 : -1;
    return out
      .filter((o) => isUnread(o.item.id, o.c.id, o.item.dt || ''))
      .sort((a, b) => dir * (a.item.dt || '').localeCompare(b.item.dt || ''));
  }, [inbox, contacts, activities, msgState, readMap, sortDir]);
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
    refreshFlipBaseline();
    // Gmail inbox[] rows: persist msgId so the bridge doesn't re-add them.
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
    // Mark the message read in the shared store (same key the Inbox page
    // uses) → it leaves the unread queue here AND reads as read there.
    setMsgState((p) => {
      const next = { ...p, [itemId]: 'read' };
      try { localStorage.setItem(MSG_KEY, JSON.stringify(next)); } catch { /* quota */ }
      return next;
    });
    if (setInbox) setInbox((p) => (p || []).filter((i) => i.id !== itemId));
  };

  // Message-click → open the right surface for the channel (matches the
  // original openMessage): text → activity log on the Received tab so
  // the agent sees the incoming SMS; email/lead → EmailComposer (the
  // original opened a read-only EmailReader, not yet ported, so we open
  // the reply composer); chat → contact view (chat panel not ported).
  const openMessage = (item: InboxItem, c: ContactRow) => {
    if (!item.snippet) return;
    if (item.channel === 'chat') { onViewContact?.(c, null, 'activity'); return; }
    if (item.channel === 'text') { setActModal({ contact: c, itemId: item.id, action: 'sms', origItem: item, defaultTab: 'Received' }); return; }
    setActModal({ contact: c, itemId: item.id, action: 'email', origItem: item });
  };

  // After a reply/call is logged: persist it (bubbles up to the
  // dashboard) AND dismiss the now-answered inbox row, then close the
  // modal. Mirrors the original's handleActivityLog (dashboard-page.jsx:1039).
  const handleActivityLog = (rec: ActivityRecord) => {
    if (!actModal) return;
    onLogActivity?.({ ...rec, cid: actModal.contact.id });
    dismiss(actModal.itemId);
    setActModal(null);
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
    <>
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
            <th style={{ ...DB_TH, cursor: 'pointer', userSelect: 'none' }}
                onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                Date
                <span className="th-arrow" style={{ display: 'inline-flex', color: '#5a52e0', transform: sortDir === 'desc' ? 'rotate(180deg)' : '', transition: 'transform .15s' }}>
                  <Ic name="ChevronDown" size={11} />
                </span>
              </div>
            </th>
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
                  <td style={{ ...DB_TD, ...(isLast ? tdMidL : {}), cursor: item.snippet ? 'pointer' : 'default' }}
                      onClick={() => openMessage(item, c)}>
                    <OverflowCell text={item.snippet || ''} />
                  </td>
                  <td style={{ ...DB_TD, ...(isLast ? tdLastL : tdLast), padding: '6px 14px 6px 0' }}>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
                      {/* Reply — channel-specific, matching the original:
                          Email + Lead reply via email (envelope), Text via
                          SMS, Chat opens the contact (chat panel unported). */}
                      {isChat ? (
                        <Tip text="Open Chat" pos="top">
                          <button className="aicon" onClick={() => onViewContact?.(c, null, 'activity')}>
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
                          </button>
                        </Tip>
                      ) : (isEmail || subtype === 'Lead') ? (
                        <EmailReplyBtn label="Reply" onClick={() => setActModal({ contact: c, itemId: item.id, action: 'email', origItem: item })} />
                      ) : (
                        <Tip text="Reply Text" pos="top">
                          <button className="aicon" onClick={() => setActModal({ contact: c, itemId: item.id, action: 'sms', origItem: item })}>
                            <ActIc type="Text" size={13} />
                          </button>
                        </Tip>
                      )}
                      {/* Call — shown for every type so the agent can pick up
                          the phone instead of replying in-channel. */}
                      <Tip text="Call" pos="top">
                        <button className="aicon" onClick={() => setActModal({ contact: c, itemId: item.id, action: 'call', origItem: item })}>
                          <ActIc type="Call" size={13} />
                        </button>
                      </Tip>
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
      {actModal && actModal.action === 'email' && (
        <EmailComposer
          contact={actModal.contact as { id: string; name: string; email?: string }}
          replyTo={actModal.origItem.email || (actModal.contact as { email?: string }).email}
          replySubject={actModal.origItem.subject ? (actModal.origItem.subject.startsWith('Re:') ? actModal.origItem.subject : 'Re: ' + actModal.origItem.subject) : ''}
          origFrom={actModal.origItem.contactName || actModal.contact.name}
          origDate={actModal.origItem.dt}
          origBody={actModal.origItem.snippet}
          onClose={() => setActModal(null)}
          onLog={(rec: EmailActivityRecord) => handleActivityLog(rec as unknown as ActivityRecord)}
        />
      )}
      {actModal && actModal.action !== 'email' && (
        <ActivityModal
          contact={actModal.contact as { id: string; name: string }}
          action={actModal.action as 'call' | 'sms'}
          defaultTab={actModal.defaultTab}
          prefillSubject={actModal.origItem.subject}
          prefillMessage={actModal.origItem.snippet}
          onClose={() => setActModal(null)}
          onLog={handleActivityLog}
        />
      )}
    </>
  );
}
