"use client";
// SyncBoard — verbatim port of crm/js/sync-board.jsx.
//
// The two-column-plus-kanban "Sync Contacts" view: a left rail of
// Synced (or Dismissed) provider cards you drag into the five status
// columns (General / Warm / Hot / Cold / Closed) to import them into
// the CRM. Four import modes (Detailed / Quick / Instant / Batch).
//
// What's preserved verbatim from the original:
//  • .kb-wrap / .kb-col / .kb-col-import / .kb-col-general /
//    .kb-col-status / .kb-cards / .kb-card / .kb-sync-card CSS classes
//    (already present in global.css).
//  • HTML5 native drag-and-drop, no DnD lib.
//  • FLIP animation (capturePositions + useLayoutEffect rect deltas).
//  • flyCardBack ghost-clone fly-back to the synced rail (and the
//    window.__crmFlyBack hook the ContactForm uses on cancel).
//  • Fresh-card slide-in via the seen-id ledgers.
//  • Bulk Import modal, delete-from-provider confirm, quick-mode
//    Settings popup with Type/Source dropdowns.
//
// Only changes vs the original: TS types + ES imports instead of
// window globals, and a self-contained DdManageFooter (the original
// pulled it from ui.jsx). Logic is byte-identical.

import { useState, useMemo, useLayoutEffect, useRef, useEffect } from 'react';
import { Ic } from './Ic';
import { FmtMulti } from './cells';
import DeleteContactModal, { type DeleteResult } from './modals/DeleteContactModal';
import { sColor, sortC } from '@/lib/crm/helpers';
import { TYPES, KANBAN_COLUMN_LIMIT, SYNC_RAIL_PAGE_SIZE } from '@/lib/crm/constants';

// ── Types ──────────────────────────────────────────────────
export interface SyncPerson {
  id: string;
  name?: string;
  role?: string;
  company?: string;
  phone1?: string;
  phone1Type?: string;
  resourceName?: string;
  [k: string]: unknown;
}
export interface SyncContact {
  id: string;
  name?: string;
  company?: string;
  displayAs?: string;
  status?: string;
  source?: string;
  types?: string[];
  phone1?: string;
  phone?: string;
  people?: SyncPerson[];
  updatedAt?: string;
  fromSync?: boolean;
  syncId?: string;
  resourceName?: string;
  _draft?: boolean;
  personId?: string;
  [k: string]: unknown;
}

type ImportFn = (id: string, status: string, type: string, source: string, groups?: string[], tags?: string[]) => SyncContact | null | undefined;

export interface SyncBoardProps {
  contacts: SyncContact[];
  onChangeStatus: (id: string, status: string) => void;
  onClickContact?: (c: SyncContact) => void;
  syncContacts: SyncContact[];
  onOpenImport?: (c: SyncContact) => void;
  onDismissSync: (id: string) => void;
  onDeleteSync?: (id: string) => void;
  onDeleteCrmContact?: (id: string) => void;
  onContactAction?: (r: DeleteResult) => void;
  onImportSync: ImportFn;
  onCreateDraftImport?: (id: string, status: string, type: string, source: string) => SyncContact | null | undefined;
  onCommitDraftImport?: (id: string) => void;
  draftImportId?: string | null;
  draftSyncId?: string | null;
  onCancelImport?: (id: string) => void;
  onMarkPendingImport?: (id: string) => void;
  onUpdateImported?: (id: string, type: string, source: string) => void;
  onMergeSync?: (syncId: string, crmId: string) => void;
  syncLoading?: boolean;
  syncNextPage?: boolean | string | number | null;
  onLoadMoreSync?: () => void;
  emailUser?: { provider?: string } | null;
  seenSyncIdsRef?: { current: Set<string> };
  seenDismissedIdsRef?: { current: Set<string> };
  dismissedContacts?: SyncContact[];
  dismissedCount?: number;
  showDismissed?: boolean;
  onToggleDismissed?: () => void;
  onRestoreSync: (id: string) => void;
  syncSearch?: string;
  onSyncSearchChange?: (v: string) => void;
  syncApiSearching?: boolean;
  onOpenEditModal?: (c: SyncContact, anchor?: number) => void;
  editModalContact?: SyncContact | null;
  groups?: string[];
  tags?: string[];
  sources?: string[];
  types?: string[];
  mode: string;
  onModeReset?: () => void;
  onManageTypes?: () => void;
  onManageSources?: () => void;
  onAddTag?: (t: string) => void;
}

export const SYNC_COLS = ['General', 'Warm', 'Hot', 'Cold', 'Closed'];
export const SYNC_DEF: Record<string, { key: string; dir: 'asc' | 'desc' }> = {
  General: { key: 'name', dir: 'asc' }, Warm: { key: 'name', dir: 'asc' }, Hot: { key: 'name', dir: 'asc' }, Cold: { key: 'name', dir: 'asc' }, Closed: { key: 'name', dir: 'asc' },
};
export const SYNC_MODES = [
  { key: 'detailed', label: 'Detailed', icon: 'Edit', desc: 'Drop & Edit', size: 15 },
  { key: 'quick', label: 'Quick', icon: 'Timer', desc: 'Set Type & Source', size: 15 },
  { key: 'fast', label: 'Instant', icon: 'Bolt', desc: 'Drop & Edit Later', size: 16 },
  { key: 'bulk', label: 'Batch Import', icon: 'Database', desc: '', size: 15 },
];

// Source fallback — only used if no `sources` prop is supplied. Mirrors
// the original's IS array in crm/js/data.js.
const IS = ['Zillow', 'Referral', 'Website', 'LinkedIn', 'Open House', 'Realtor.com', 'Social Media', 'Cold Call'];

// DdManageFooter — self-contained version of ui.jsx's footer. Gear icon
// + label; calls back on click. Used in the quick-mode Settings popup
// dropdowns so the user can jump to the Manage-types / Manage-sources modal.
function DdManageFooter({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div style={{ flexShrink: 0, borderTop: '1px solid #e2e8f0', background: '#f9fafb', borderRadius: '0 0 6px 6px', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', height: 34, cursor: 'pointer', fontSize: 12, color: '#94a3b8' }}
        onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--primary)'; }}
        onMouseLeave={(e) => { e.currentTarget.style.color = '#94a3b8'; }}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClick(); }}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
        </svg>
        <span style={{ fontSize: 12, lineHeight: 1 }}>{label}</span>
      </div>
    </div>
  );
}

export default function SyncBoard({ contacts, onChangeStatus, onClickContact, syncContacts, onOpenImport, onDismissSync, onDeleteSync, onDeleteCrmContact, onContactAction, onImportSync, onCreateDraftImport, onCommitDraftImport, draftImportId, draftSyncId, onCancelImport, onMarkPendingImport, onUpdateImported, onMergeSync, syncLoading, syncNextPage, onLoadMoreSync, emailUser, seenSyncIdsRef, seenDismissedIdsRef, dismissedContacts, dismissedCount, showDismissed, onToggleDismissed, onRestoreSync, syncSearch, onSyncSearchChange, syncApiSearching, onOpenEditModal, editModalContact, groups, tags, sources, types, mode, onModeReset, onManageTypes, onManageSources, onAddTag }: SyncBoardProps) {
  void onClickContact; void onOpenImport; void onSyncSearchChange; void groups; void tags; void onAddTag; void dismissedCount;
  // "Has the user seen this card before in this view?" — separate ledgers for
  // the Sync and Dismissed columns so cards moving between them animate in
  // each destination. Cards NOT in the relevant set get .kb-sync-fresh
  // (slide-in animation); cards already in the set render plain. After each
  // render, mark every visible id as seen so subsequent renders/remounts
  // don't re-animate.
  const isFreshSyncCard = (id: string) => !(seenSyncIdsRef && seenSyncIdsRef.current && seenSyncIdsRef.current.has(id));
  const isFreshDismissedCard = (id: string) => !(seenDismissedIdsRef && seenDismissedIdsRef.current && seenDismissedIdsRef.current.has(id));
  useEffect(() => {
    if (seenSyncIdsRef && seenSyncIdsRef.current) {
      (syncContacts || []).forEach((c) => seenSyncIdsRef.current.add(c.id));
    }
    if (seenDismissedIdsRef && seenDismissedIdsRef.current) {
      (dismissedContacts || []).forEach((c) => seenDismissedIdsRef.current.add(c.id));
    }
  });
  const [did, setDid] = useState<string | null>(null); const [dfr, setDfr] = useState<string | null>(null); const [oc, setOc] = useState<string | null>(null); const [jd, setJd] = useState<string | null>(null); const [exp, setExp] = useState<Record<string, boolean>>({}); const [hcId, setHcId] = useState<string | null>(null); const [lingerSyncId, setLingerSyncId] = useState<string | null>(null);
  const [dropPop, setDropPop] = useState<{ cid: string; col: string; x: number; y: number; initType: string; initSource: string } | null>(null); const [dpType, setDpType] = useState('Buyer'); const [dpSource, setDpSource] = useState(''); const [dpTypeOpen, setDpTypeOpen] = useState(false); const [dpSourceOpen, setDpSourceOpen] = useState(false); const dpRef = useRef<HTMLDivElement | null>(null);
  const lastTypeRef = useRef('Buyer');
  const [editingId, setEditingId] = useState<string | null>(null); const [highlightId, setHighlightId] = useState<string | null>(null);
  const fmtSyncDate = (iso?: string) => { if (!iso) return ''; const d = new Date(iso); const now = new Date(); const sd = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const sn = new Date(now.getFullYear(), now.getMonth(), now.getDate()); const diff = Math.round((sn.getTime() - sd.getTime()) / 86400000); if (diff === 0) return 'Today'; if (diff === 1) return 'Yesterday'; return (d.getMonth() + 1) + '/' + d.getDate() + '/' + String(d.getFullYear()).slice(-2); };
  const importCardsRef = useRef<HTMLDivElement | null>(null); const [atBottom, setAtBottom] = useState(true);
  // Client-side display cap for the Synced rail (ports 8000's RECENT_PAGE_SIZE).
  // Show the first `recentLimit`, reveal another page on "Load More". Reset when
  // the search term or the Synced/Dismissed toggle changes so a new view starts
  // fresh at the first page.
  const [recentLimit, setRecentLimit] = useState(SYNC_RAIL_PAGE_SIZE);
  useEffect(() => { setRecentLimit(SYNC_RAIL_PAGE_SIZE); }, [syncSearch, showDismissed]);
  const [delConfirm, setDelConfirm] = useState<SyncContact | null>(null);
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
  const [groupDelConfirm, setGroupDelConfirm] = useState<SyncContact | null>(null);
  const confirmDelete = (c: SyncContact) => { if (onDeleteSync) onDeleteSync(c.id); setDelConfirm(null); };
  // Delete-from-provider is destructive and irreversible — we always show the
  // confirmation modal. Earlier versions had a "Don't ask again this session"
  // shortcut, but suppressing confirmation on a destructive action is the kind
  // of UX shortcut that bites users hard the first time they misclick. The
  // inconvenience of one extra click is worth the safety net.
  const handleDelClick = (c: SyncContact) => { setDelConfirm(c); };
  const checkAtBottom = () => { const el = importCardsRef.current; if (!el) { setAtBottom(true); return; } const hasScroll = el.scrollHeight > el.clientHeight + 1; if (!hasScroll) { setAtBottom(true); return; } setAtBottom(el.scrollTop + el.clientHeight >= el.scrollHeight - 48); };
  useLayoutEffect(() => { checkAtBottom(); }, [syncContacts, showDismissed, syncSearch, dismissedContacts, recentLimit]);
  useEffect(() => { const el = importCardsRef.current; if (!el) return; const h = () => checkAtBottom(); el.addEventListener('scroll', h, { passive: true }); return () => el.removeEventListener('scroll', h); }, []);
  // Per-status-column "at bottom" — each column's Load-More chevron fades in only
  // when that column is scrolled to its bottom (matches the rail tab). Keyed by
  // column name via data-col on each .kb-cards; the inline onScroll keeps it live,
  // this layout effect (re)initialises it whenever column contents change.
  const [colAtBottom, setColAtBottom] = useState<Record<string, boolean>>({});
  const checkColAtBottom = (col: string, el: HTMLElement) => { const hasScroll = el.scrollHeight > el.clientHeight + 1; const atB = !hasScroll || (el.scrollTop + el.clientHeight >= el.scrollHeight - 48); setColAtBottom((p) => (p[col] === atB ? p : { ...p, [col]: atB })); };
  useLayoutEffect(() => { document.querySelectorAll<HTMLElement>('.kb-cards[data-col]').forEach((el) => checkColAtBottom(el.dataset.col as string, el)); }, [contacts, exp, showDismissed, syncContacts.length]);
  // "Show more" expands a column in place — keep the already-visible cards from
  // jumping. Capture the scroll offset on expand and restore it after the new
  // cards render; the new cards appear below. (Proximity snap holds the offset.)
  const pendingScrollRef = useRef<{ el: HTMLElement; top: number } | null>(null);
  useLayoutEffect(() => {
    const pend = pendingScrollRef.current;
    if (!pend || !pend.el) return;
    pendingScrollRef.current = null;
    const el = pend.el;
    // Pause snap, restore the exact offset (so the new cards just append with no
    // re-align), and resume snap on the user's NEXT real scroll — skipping the
    // scroll our own scrollTop set fires (armed after a tick). Net: 0px shift on
    // "load more", but normal snap-to-align returns the moment they scroll.
    el.style.scrollSnapType = 'none';
    el.scrollTop = pend.top;
    let armed = false;
    const armT = setTimeout(() => { armed = true; }, 60);
    const onScroll = () => { if (!armed) return; el.style.scrollSnapType = ''; clearTimeout(armT); el.removeEventListener('scroll', onScroll); };
    el.addEventListener('scroll', onScroll, { passive: true });
  }, [exp, recentLimit]);
  const prevModalRef = useRef<SyncContact | null | undefined>(null);
  useEffect(() => {
    const was = prevModalRef.current; prevModalRef.current = editModalContact; if (was && !editModalContact && editingId) {
      const id = editingId; const ec = contacts.find((c) => c.id === id);
      // Cancel path: draft still flagged. flyCardBack will handle the visual cleanup;
      // running capturePositions+setEditingId here would trigger a FLIP animation that
      // makes the card visibly slide to its non-editing slot before the ghost takes off.
      if (ec && ec._draft) return; if (ec && ec.types && ec.types[0]) lastTypeRef.current = ec.types[0]; capturePositions(); setEditingId(null); setHighlightId(id); setTimeout(() => setHighlightId(null), 1500);
    }
  }, [editModalContact, editingId]);
  const prevPeopleCountsRef = useRef<Record<string, number>>({});
  useEffect(() => { const prev = prevPeopleCountsRef.current; const next: Record<string, number> = {}; let grown: string | null = null; contacts.forEach((c) => { const n = (c.people || []).length; next[c.id] = n; const old = prev[c.id]; if (old !== undefined && n > old) grown = c.id; }); prevPeopleCountsRef.current = next; if (grown) setExpandedCardId(grown); }, [contacts]);
  useEffect(() => { const cols = document.querySelectorAll('.kb-col'); const timers = new Map<Element, number>(); const scrollTimers = new Map<Element, number>(); const canScroll = (c: Element) => { const cards = c.querySelector('.kb-cards'); return cards && cards.scrollHeight > cards.clientHeight + 1; }; const enter = (e: Event) => { const c = e.currentTarget as Element; if (!canScroll(c)) return; clearTimeout(timers.get(c)); timers.set(c, window.setTimeout(() => c.classList.add('show-scroll'), 1000)); }; const leave = (e: Event) => { const c = e.currentTarget as Element; clearTimeout(timers.get(c)); c.classList.remove('show-scroll'); }; const onScroll = (e: Event) => { const cards = e.currentTarget as Element; const col = cards.closest('.kb-col'); if (!col) return; col.classList.add('show-scroll'); clearTimeout(scrollTimers.get(col)); scrollTimers.set(col, window.setTimeout(() => { if (!col.matches(':hover')) col.classList.remove('show-scroll'); }, 1000)); }; cols.forEach((c) => { c.addEventListener('mouseenter', enter); c.addEventListener('mouseleave', leave); const cards = c.querySelector('.kb-cards'); if (cards) cards.addEventListener('scroll', onScroll, { passive: true }); }); return () => { cols.forEach((c) => { c.removeEventListener('mouseenter', enter); c.removeEventListener('mouseleave', leave); clearTimeout(timers.get(c)); clearTimeout(scrollTimers.get(c)); const cards = c.querySelector('.kb-cards'); if (cards) cards.removeEventListener('scroll', onScroll); }); }; }, [syncContacts.length, showDismissed, contacts.length]);
  useEffect(() => { const els = document.querySelectorAll('.kb-col-status .kb-cards, .kb-col-general .kb-cards, .kb-col-import .kb-cards'); const stopTimers = new Map<Element, number>(); const update = (el: Element) => { if (el.scrollTop > 10) el.classList.add('scrolled'); else el.classList.remove('scrolled'); }; const h = (e: Event) => { const el = e.currentTarget as Element; update(el); clearTimeout(stopTimers.get(el)); stopTimers.set(el, window.setTimeout(() => update(el), 350)); }; const hEnd = (e: Event) => { update(e.currentTarget as Element); }; els.forEach((el) => { requestAnimationFrame(() => requestAnimationFrame(() => update(el))); el.addEventListener('scroll', h, { passive: true }); el.addEventListener('scrollend', hEnd, { passive: true }); }); return () => els.forEach((el) => { el.removeEventListener('scroll', h); el.removeEventListener('scrollend', hEnd); clearTimeout(stopTimers.get(el)); }); }, [contacts.length, syncContacts.length, showDismissed, editingId, highlightId]);
  // Bulk import state (simplified — modal no longer has dropdowns)
  const prevRectsRef = useRef<Record<string, DOMRect>>({});
  const capturePositions = () => { const cards = document.querySelectorAll<HTMLElement>('[data-card-id]'); const r: Record<string, DOMRect> = {}; cards.forEach((c) => { r[c.dataset.cardId as string] = c.getBoundingClientRect(); }); prevRectsRef.current = r; };
  const finishEdit = (cid: string | null) => { if (!cid) { setEditingId(null); setDropPop(null); return; } capturePositions(); setEditingId(null); setDropPop(null); setHighlightId(cid); setTimeout(() => setHighlightId(null), 1500); };
  // Animates a card "flying back" from its current kanban column position to
  // the synced rail. Used by:
  //   1. Quick / Detailed view cancel — cancels the in-progress draft import
  //   2. Delete of an already-imported contact (CRM-only, leave provider record
  //      intact) — the imported card's syncSource gets re-added to the rail.
  //
  // `opts.commit` is called once the source rect has been captured but before
  // the animation runs — it should mutate state to remove the source card
  // (cancel the draft, or delete the CRM contact). Defaults to onCancelImport
  // so existing call sites keep working unchanged.
  //
  // `opts.syncId` lets the caller specify which sync row to land on; useful
  // for the delete-imported case where contacts.find(...).syncId is what we
  // want, but the contact may already be partly torn down by the time we
  // resolve it.
  const flyCardBack = (cid: string | null, opts?: { commit?: () => void; syncId?: string }) => {
    opts = opts || {};
    const commit = opts.commit || (() => { if (onCancelImport && cid) onCancelImport(cid); });
    if (!cid) { commit(); return; }
    const src = document.querySelector<HTMLElement>('[data-card-id="' + cid + '"]');
    const rail = document.querySelector<HTMLElement>('.kb-col-import .kb-cards');
    if (!src || !rail) { commit(); return; }
    // Try to land on the source sync row (the dashed-ghost card the user dragged from).
    // Fall back to the rail top if we can't find it (legacy path or scrolled out of view).
    const draftContact = contacts.find((c) => c.id === cid);
    const targetSyncId = opts.syncId || (draftContact && draftContact.syncId) || null;
    const syncRowSel = targetSyncId ? '.kb-col-import .kb-cards [data-card-id="' + targetSyncId + '"]' : null;
    const syncRow = syncRowSel ? document.querySelector<HTMLElement>(syncRowSel) : null;
    const sr = src.getBoundingClientRect();
    const rr = rail.getBoundingClientRect();
    // Prefer the actual ghost row's position so the card flies back to where it came from.
    const tgtRect = syncRow ? syncRow.getBoundingClientRect() : null;
    const targetX = tgtRect ? tgtRect.left : rr.left + 10;
    const targetY = tgtRect ? tgtRect.top : rr.top + 10;
    const targetW = tgtRect ? tgtRect.width : Math.max(60, rr.width - 20);
    // Build a visual clone
    const ghost = src.cloneNode(true) as HTMLElement;
    ghost.style.position = 'fixed';
    ghost.style.left = sr.left + 'px';
    ghost.style.top = sr.top + 'px';
    ghost.style.width = sr.width + 'px';
    ghost.style.height = sr.height + 'px';
    ghost.style.margin = '0';
    ghost.style.zIndex = '999';
    ghost.style.pointerEvents = 'none';
    ghost.style.transition = 'transform .38s cubic-bezier(.4,.0,.2,1), box-shadow .38s ease';
    ghost.style.boxShadow = '0 12px 28px rgba(15,23,32,.18)';
    ghost.style.willChange = 'transform';
    ghost.style.transformOrigin = 'top left';
    document.body.appendChild(ghost);
    // Keep the synced source row in ghost (kb-sync-pending) state until the flying card lands.
    if (targetSyncId) setLingerSyncId(targetSyncId);
    // Run caller-provided commit (cancel draft / delete imported contact). The
    // source kanban card disappears from the destination column. The synced
    // source row stays visible in ghost (kb-sync-pending) state via lingerSyncId.
    // Clear editingId in the same batch so the layout reverts in one commit
    // (no card-editing→non-editing flicker mid-flight).
    setEditingId(null);
    commit();
    // Animate on next frame — ghost flies and lands on top of the still-visible source row.
    const dx = targetX - sr.left;
    const dy = targetY - sr.top;
    const sx = targetW / sr.width;
    requestAnimationFrame(() => { requestAnimationFrame(() => {
      ghost.style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',1)';
      ghost.style.boxShadow = '0 1px 2px rgba(15,23,32,.06)';
    }); });
    let done = false; const cleanup = () => {
      if (done) return; done = true;
      if (ghost.parentNode) ghost.parentNode.removeChild(ghost);
      // Now that the flying card has landed, drop the ghost styling on the source row.
      setLingerSyncId(null);
    };
    ghost.addEventListener('transitionend', cleanup, { once: true });
    setTimeout(cleanup, 520);
  };
  useEffect(() => { (window as unknown as { __crmFlyBack?: typeof flyCardBack }).__crmFlyBack = flyCardBack; return () => { if ((window as unknown as { __crmFlyBack?: typeof flyCardBack }).__crmFlyBack === flyCardBack) delete (window as unknown as { __crmFlyBack?: typeof flyCardBack }).__crmFlyBack; }; });
  useLayoutEffect(() => { const prev = prevRectsRef.current; if (!Object.keys(prev).length) return; const cards = document.querySelectorAll<HTMLElement>('[data-card-id]'); cards.forEach((c) => { const id = c.dataset.cardId as string; const old = prev[id]; if (!old) return; const nw = c.getBoundingClientRect(); const dy = old.top - nw.top; if (Math.abs(dy) < 2) return; c.style.transform = 'translateY(' + dy + 'px)'; c.style.transition = 'none'; requestAnimationFrame(() => { requestAnimationFrame(() => { c.style.transition = 'transform .35s ease'; c.style.transform = ''; }); }); }); prevRectsRef.current = {}; const el = document.querySelector('[data-card-id="' + highlightId + '"]'); if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 380); });
  useEffect(() => { if (!dropPop) return; const h = (e: MouseEvent) => { if (dpRef.current && !dpRef.current.contains(e.target as Node)) { setDpTypeOpen(false); setDpSourceOpen(false); } }; document.addEventListener('mousedown', h); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { const cid = dropPop.cid; setDropPop(null); setEditingId(null); flyCardBack(cid); } }; document.addEventListener('keydown', k); return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); }; }, [dropPop]);
  // Only show sync-imported contacts in status columns
  const syncImported = useMemo(() => contacts.filter((c) => c.fromSync), [contacts]);
  const matchesSearch = (c: SyncContact, q: string) => { const name = ((c.people && c.people[0] && c.people[0].name) || c.name || '').toLowerCase(); const company = ((c.people && c.people[0] && c.people[0].company) || c.company || '').toLowerCase(); return name.includes(q) || company.includes(q); };
  const MIN_SEARCH = 3;
  const hasSearch = !!syncSearch && syncSearch.length >= MIN_SEARCH;
  const prevHasSearchRef = useRef(hasSearch);
  useEffect(() => { if (prevHasSearchRef.current && !hasSearch) { document.querySelectorAll('.kb-col .kb-cards').forEach((el) => { el.scrollTop = 0; }); } prevHasSearchRef.current = hasSearch; }, [hasSearch]);
  const gr = useMemo(() => { const g: Record<string, SyncContact[]> = {}; SYNC_COLS.forEach((s) => g[s] = []); syncImported.forEach((c) => { const st = (c.status === '' || c.status === 'General') ? 'General' : (g[c.status as string] ? c.status as string : null); if (st) g[st].push(c); }); SYNC_COLS.forEach((s) => { const x = SYNC_DEF[s]; if (x) g[s] = sortC(g[s] as never, x.key, x.dir) as SyncContact[]; }); return g; }, [syncImported]);
  const gc = (col: string) => { let c = gr[col] || []; if (hasSearch) { const q = (syncSearch as string).toLowerCase(); c = c.filter((x) => matchesSearch(x, q)); } if (!editingId || !c.find((x) => x.id === editingId)) return c; const d = c.find((x) => x.id === editingId)!; return [d, ...c.filter((x) => x.id !== editingId)]; };
  // Filter sync contacts by search (name, company only)
  const filteredSync = useMemo(() => { if (!hasSearch) return syncContacts; const q = (syncSearch as string).toLowerCase(); return syncContacts.filter((c) => matchesSearch(c, q)); }, [syncContacts, syncSearch, hasSearch]);
  const filteredDismissed = useMemo(() => { if (!hasSearch) return dismissedContacts || []; const q = (syncSearch as string).toLowerCase(); return (dismissedContacts || []).filter((c) => matchesSearch(c, q)); }, [dismissedContacts, syncSearch, hasSearch]);
  // Count CRM (kanban) matches across all columns
  const kanbanMatchCount = useMemo(() => { if (!hasSearch) return 0; const q = (syncSearch as string).toLowerCase(); return syncImported.filter((c) => matchesSearch(c, q)).length; }, [syncImported, syncSearch, hasSearch]);
  // Auto-switch to Dismissed when active view has no matches anywhere but dismissed does.
  // Remember whether we flipped automatically, so clearing the query flips back.
  const autoDismissedRef = useRef(false);
  useEffect(() => {
    if (!hasSearch) {
      if (autoDismissedRef.current && showDismissed && onToggleDismissed) { autoDismissedRef.current = false; onToggleDismissed(); }
      return;
    }
    if (!showDismissed && !syncApiSearching && filteredSync.length === 0 && kanbanMatchCount === 0 && filteredDismissed.length > 0) {
      autoDismissedRef.current = true;
      if (onToggleDismissed) onToggleDismissed();
    }
  }, [hasSearch, showDismissed, syncApiSearching, filteredSync.length, kanbanMatchCount, filteredDismissed.length]);

  // Handle drop based on mode
  const handleDrop = (e: React.DragEvent, col: string) => {
    e.preventDefault(); setOc(null);
    if (!did) return;
    if (dfr === 'sync') {
      const colStatus = col === 'General' ? '' : col;
      if (mode === 'detailed') {
        const defType = col === 'General' ? '' : lastTypeRef.current;
        // Draft path: contact lives in `draftImport` only; commits when modal Save fires.
        const draftFn: (id: string, status: string, type: string, source: string) => SyncContact | null | undefined = onCreateDraftImport || onImportSync;
        const nc = draftFn(did, colStatus, defType, '');
        const colEl = (e.currentTarget as HTMLElement).closest('.kb-col');
        const cardsEl = colEl ? colEl.querySelector('.kb-cards') : null;
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        // Anchor at the first-card slot inside .kb-cards (after the drop zone).
        const anchorY = Math.round(cardsEl ? cardsEl.getBoundingClientRect().top : rect.top);
        setDid(null); setDfr(null);
        if (nc) { setEditingId(nc.id); if (onMarkPendingImport) onMarkPendingImport(nc.id); setTimeout(() => { if (onOpenEditModal) onOpenEditModal(nc, anchorY); }, 250); }
      } else if (mode === 'quick') {
        // Current behavior — settings popup
        const defType = col === 'General' ? '' : lastTypeRef.current;
        setDpType(defType);
        // Draft path: contact lives in `draftImport`; commits when popup is confirmed.
        const draftFn: (id: string, status: string, type: string, source: string) => SyncContact | null | undefined = onCreateDraftImport || onImportSync;
        const nc = draftFn(did, colStatus, defType, dpSource);
        if (!nc) { setDid(null); setDfr(null); return; }
        setEditingId(nc.id);
        const colEl = (e.currentTarget as HTMLElement).closest('.kb-col');
        const cardsEl = colEl ? colEl.querySelector('.kb-cards') : null;
        const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        // Anchor at the first-card slot inside .kb-cards (after the drop zone).
        const cardY = cardsEl ? cardsEl.getBoundingClientRect().top : rect.top;
        setDropPop({ cid: nc.id, col, x: rect.left + rect.width / 2, y: cardY, initType: defType, initSource: dpSource });
        setDpTypeOpen(false); setDpSourceOpen(false); setDid(null); setDfr(null);
      } else if (mode === 'fast') {
        // Instant import, no popup
        const defType = col === 'General' ? '' : lastTypeRef.current;
        const nc = onImportSync(did, colStatus, defType, '');
        if (nc) { capturePositions(); setHighlightId(nc.id); setTimeout(() => setHighlightId(null), 1500); }
        setDid(null); setDfr(null);
      }
    } else {
      onChangeStatus(did, col === 'General' ? '' : col); setJd(did); setDid(null); setDfr(null); setTimeout(() => setJd(null), 1200);
    }
  };

  // Bulk import handler — all contacts get Status=None, Type=None, Source=None,
  // plus an auto-applied "Imported <Mon D, YYYY>" tag for filter-and-cleanup later
  // Auto-open bulk modal when mode switches to bulk
  const [bulkOpen, setBulkOpen] = useState(false);
  useEffect(() => { if (mode === 'bulk') setBulkOpen(true); }, [mode]);
  const closeBulk = () => { setBulkOpen(false); if (onModeReset) onModeReset(); };
  // Today's import-tag label, shown in the modal copy and applied to every
  // imported contact so the user can filter/cleanup the batch later.
  const _mn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const _td = new Date();
  const importTagLabel = 'Imported ' + _mn[_td.getMonth()] + ' ' + _td.getDate() + ', ' + _td.getFullYear();
  // Batch-import every visible sync card. No Status/Type/Source — the modal
  // copy promises that — and every imported contact gets the date-stamped
  // tag for easy filtering. The ContactsPage `impSync` handler does the heavy
  // lifting (buildSyncContact + setContacts + dismissed-set marking).
  const doBulkImport = () => {
    const cards = [...filteredSync];
    if (!cards.length || !onImportSync) return;
    cards.forEach((c) => {
      onImportSync(c.id, '', '', '', [], [importTagLabel]);
    });
  };

  return <div className="kb-wrap"
    onDragEnter={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
    onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
    onDrop={(e) => { e.preventDefault(); }}>
    {/* Bulk Import Modal — simplified: no dropdowns, auto-tag with today's date */}
    {bulkOpen && <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 300 }} onClick={closeBulk}>
      <div style={{ background: '#fff', borderRadius: 12, width: 420, boxShadow: '0 16px 48px rgba(0,0,0,.25)', overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ background: 'var(--primary)', padding: '14px 20px', display: 'flex', alignItems: 'center', gap: 8, borderRadius: '12px 12px 0 0' }}>
          <Ic name="Database" size={20} style={{ color: '#fff' }} />
          <span style={{ fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '.5px', textTransform: 'uppercase', lineHeight: 1 }}>Batch Import</span>
          <button onClick={closeBulk} style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', color: 'rgba(255,255,255,.7)' }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.7)'; }}><Ic name="X" size={14} /></button>
        </div>
        <div style={{ padding: '24px 28px', background: '#f9fafb' }}>
          <div style={{ textAlign: 'center', marginBottom: 18 }}>
            {/* Title in brand purple — matches DeleteContactModal / ConfirmModal
               body-title pattern: 12px, bold, slight letter-spacing, no uppercase
               (Title Case is reserved for Yes/No buttons per the global style). */}
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', letterSpacing: '.3px', marginBottom: 12 }}>Import {filteredSync.length} Contact{filteredSync.length !== 1 ? 's' : ''}</div>
            <div style={{ fontSize: 12, fontWeight: 400, color: '#64748b', lineHeight: 1.6 }}>Contacts will be Imported with No Status, Type or Source</div>
          </div>
          {/* Centered two-line callout. The body line is hand-split so the two
             lines have roughly the same width — read better as a centered block
             than wrapping organically (which leaves one short orphan line). */}
          <div style={{ background: '#f5f3ff', border: '1px solid #e0dcfb', borderRadius: 6, padding: '16px 20px', textAlign: 'center' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 700, color: '#4a42d0', marginBottom: 8 }}>
              {/* The Tag icon defaults to a light periwinkle (var(--icon-indigo)) — override
                 so it matches the surrounding text color exactly. */}
              <Ic name="Tag" size={14} style={{ color: '#4a42d0' }} />
              <span>{importTagLabel}</span>
            </div>
            <div style={{ fontSize: 11, fontWeight: 400, color: '#4a42d0', lineHeight: 1.55 }}>
              All contacts will be assigned this Tag<br />
              so you can easily filter and update them later.
            </div>
          </div>
        </div>
        <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 12px 12px', padding: '0 20px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {/* Single action button — the header X handles dismiss, no Cancel
             needed. Style mirrors the contact-form Save button exactly:
             h:32 w:96, light-gray bg, gray text, uppercase letter-spaced.
             Hover transitions to brand purple with white text. */}
          <button disabled={filteredSync.length === 0} onClick={() => { doBulkImport(); closeBulk(); }} style={{ height: 32, width: 96, padding: 0, fontSize: 11, fontWeight: 600, letterSpacing: '.04em', border: '1px solid ' + (filteredSync.length === 0 ? '#d4d4e8' : '#b0b8c4'), borderRadius: 5, background: filteredSync.length === 0 ? '#f0f0f4' : '#f9fafb', color: filteredSync.length === 0 ? '#c8ccd4' : '#a0a8b8', cursor: filteredSync.length === 0 ? 'not-allowed' : 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', transition: 'all .15s', textTransform: 'uppercase', opacity: filteredSync.length === 0 ? .5 : 1, fontFamily: "'Open Sans',sans-serif" }} onMouseEnter={(e) => { if (filteredSync.length === 0) return; e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; }} onMouseLeave={(e) => { if (filteredSync.length === 0) return; e.currentTarget.style.background = '#f9fafb'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#b0b8c4'; }}>Import</button>
        </div>
      </div>
    </div>}
    {/* Normal drag-and-drop columns — always visible */}
    <div className={'kb-col kb-col-import'} style={showDismissed ? { background: 'var(--amber-50)', borderColor: 'var(--amber-200)' } : {}}>
      <div className="kb-hdr" style={showDismissed ? { background: 'var(--amber-100)' } : {}}><span style={{ color: showDismissed ? 'var(--warning)' : 'var(--violet)', display: 'inline-flex', alignItems: 'center', lineHeight: 1 }}><Ic name={showDismissed ? 'Ban' : 'Sync'} size={12} /></span><span className="kb-hdr-label" style={{ color: showDismissed ? 'var(--warning)' : 'var(--violet)' }}>{showDismissed ? 'Dismissed' : 'Synced'}</span><span className="kb-hdr-count" style={{ color: showDismissed ? 'var(--amber-600)' : '#a78bfa', marginLeft: 'auto' }}>{showDismissed ? filteredDismissed.length : filteredSync.length}</span></div>
      {/* No spacer here: .kb-cards already has a 10px top padding, which gives
          the same single gap the status columns get from their box margin — so
          the rail's first card / "All Contacts Synced" text lines up with the
          other columns' text. (A spacer here would double the gap.) */}
      <div className="kb-cards" ref={importCardsRef}>
        {showDismissed ? (filteredDismissed.length === 0 ? <div style={{ minHeight: 83, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 500, color: syncSearch ? '#c4b5fd' : 'var(--warning)', lineHeight: 1.4, margin: '0 10px 6px' }}>{syncSearch ? 'No Matches' : 'No Dismissed Contacts'}</div> : filteredDismissed.map((c) => <div key={c.id} className={'kb-sync-card kb-sync-card-dismissed' + (isFreshDismissedCard(c.id) ? ' kb-sync-fresh' : '')}><div style={{ display: 'flex', alignItems: 'baseline', gap: 6, minWidth: 0 }}><div className="kb-card-name" style={{ flex: 1, minWidth: 0, marginBottom: 0, lineHeight: '18px' }}>{c.name}</div>{c.updatedAt && <div style={{ fontSize: 10, color: '#94a3b8', whiteSpace: 'nowrap', flexShrink: 0, lineHeight: 1, position: 'relative', top: -1 }}>{fmtSyncDate(c.updatedAt)}</div>}</div><div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, minWidth: 0, minHeight: 18 }}><div className="kb-card-sub" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', lineHeight: '18px' }}>{c.phone1 || c.phone || ''}</div><button className="kb-sync-restore" onClick={() => onRestoreSync(c.id)}><Ic name="RotateCcw" size={14} /></button></div><div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, minWidth: 0, minHeight: 18 }}><div style={{ flex: 1, minWidth: 0, fontSize: 11, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', lineHeight: '18px' }}>{c.company || ''}</div><button className="kb-sync-del" onClick={() => handleDelClick(c)}><Ic name="Trash" size={15} /></button></div></div>))
          : (syncLoading && syncContacts.length === 0 ? <div style={{ padding: 20, textAlign: 'center', fontSize: 11, color: '#a78bfa' }}><div style={{ marginBottom: 6 }}>Syncing Contacts...</div><div style={{ width: 20, height: 20, border: '2px solid #c4b5fd', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto' }} /></div>
            : filteredSync.length === 0 ? <div style={{ minHeight: 83, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 500, color: '#a78bfa', lineHeight: 1.4, margin: '0 10px 6px' }}>{syncSearch ? (syncApiSearching ? 'Searching...' : 'No Matches') : 'All Contacts Synced'}</div>
              : filteredSync.slice(0, recentLimit).map((c) => <div key={c.id} data-card-id={c.id} className={'kb-sync-card' + (isFreshSyncCard(c.id) ? ' kb-sync-fresh' : '') + (did === c.id ? ' dragging' : '') + ((draftSyncId === c.id || lingerSyncId === c.id) ? ' kb-sync-pending' : '')} draggable onDragStart={(e) => { setDid(c.id); setDfr('sync'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.id); }} onDragEnd={() => { setDid(null); setDfr(null); setOc(null); setHcId(null); }}><div style={{ display: 'flex', alignItems: 'baseline', gap: 6, minWidth: 0 }}><div className="kb-card-name" style={{ flex: 1, minWidth: 0, marginBottom: 0, lineHeight: '18px' }}>{c.name}</div>{c.updatedAt && <div style={{ fontSize: 10, color: '#94a3b8', whiteSpace: 'nowrap', flexShrink: 0, lineHeight: 1, position: 'relative', top: -1 }}>{fmtSyncDate(c.updatedAt)}</div>}</div><div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, minWidth: 0, minHeight: 18 }}><div className="kb-card-sub" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', lineHeight: '18px' }}>{c.phone1 || c.phone || ''}</div><button className="kb-sync-dismiss" onClick={() => onDismissSync(c.id)}><Ic name="Ban" size={13} /></button></div><div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, minWidth: 0, minHeight: 18 }}><div style={{ flex: 1, minWidth: 0, fontSize: 11, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', lineHeight: '18px' }}>{c.company || ''}</div><button className="kb-sync-del" onClick={() => handleDelClick(c)}><Ic name="Trash" size={15} /></button></div></div>))}
        {!showDismissed && syncLoading && syncContacts.length > 0 && <div style={{ padding: 10, textAlign: 'center' }}><div style={{ width: 16, height: 16, border: '2px solid #c4b5fd', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto' }} /></div>}
      </div>{!showDismissed && (filteredSync.length > recentLimit || syncNextPage) && !syncLoading && <button onClick={() => { const el = importCardsRef.current; if (el) pendingScrollRef.current = { el, top: el.scrollTop }; if (filteredSync.length > recentLimit) setRecentLimit((n) => n + SYNC_RAIL_PAGE_SIZE); else onLoadMoreSync?.(); }} aria-label="Load more" className="kb-loadmore-tab" style={{ opacity: atBottom ? 1 : 0, pointerEvents: atBottom ? 'auto' : 'none', transition: 'opacity .25s' }}><Ic name="ChevronDown" size={14} /></button>}</div>
    {SYNC_COLS.map((col) => {
      const ac = gc(col); const tot = ac.length; const ie = exp[col]; const vis = ie ? ac : ac.slice(0, KANBAN_COLUMN_LIMIT); const hm = tot > KANBAN_COLUMN_LIMIT && !ie; const isGen = col === 'General'; const cc = isGen ? '#64748b' : sColor(col);
      return <div key={col} className={'kb-col ' + (isGen ? 'kb-col-general' : 'kb-col-status')}>
        <div className="kb-hdr">
          {isGen ? <span style={{ color: '#94a3b8', display: 'inline-flex', alignItems: 'center', lineHeight: 1 }}><Ic name="TabUser" size={15} /></span> : <div className="kb-hdr-dot" style={{ background: cc }} />}
          <span className="kb-hdr-label" style={isGen ? { color: '#64748b' } : {}}>{isGen ? 'Contacts' : col}</span>
          <span className="kb-hdr-count" style={{ marginLeft: 'auto' }}>{tot}</span>
        </div>
        {!(editingId && ac.find((x) => x.id === editingId)) && <div onDragOver={(e) => { e.preventDefault(); setOc(col); }} onDragLeave={(e) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOc(null); }} onDrop={(e) => handleDrop(e, col)} style={{ border: '1.5px dashed ' + (oc === col ? cc : '#d4d4e8'), borderRadius: 6, minHeight: 84, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, color: oc === col ? cc : '#b0b8c4', lineHeight: 1.4, transition: 'all .15s', background: oc === col ? cc + '0a' : 'transparent', margin: '10px 10px 6px', flexShrink: 0 }}>{'Drag & Drop' + (col === 'Closed' ? ' Closed Clients' : col === 'General' ? ' Other Contacts' : ' ' + col + ' Clients')}</div>}
        {/* When the dashed line is shown, zero the cards' top padding (the line's
            margin already spaces them) so the first real card aligns with the rail's
            2nd card. Keep the 10px only when editing (line hidden). */}
        <div className="kb-cards" data-col={col} onScroll={(e) => checkColAtBottom(col, e.currentTarget)} style={editingId && ac.find((x) => x.id === editingId) ? { paddingTop: 10 } : { paddingTop: 0 }} onDragOver={(e) => { e.preventDefault(); setOc(col); }} onDragLeave={(e) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOc(null); }} onDrop={(e) => handleDrop(e, col)}>
          {vis.map((c) => <div key={c.id} data-card-id={c.id} className={'kb-card' + (did === c.id ? ' dragging' : '') + (jd === c.id ? ' just-dropped' : '') + (editingId === c.id ? ' card-editing' : '') + (highlightId === c.id ? ' card-settled' : '') + (hcId === c.id && dfr === 'sync' ? ' merge-target' : '')} style={editingId === c.id ? { ['--kb-col' as string]: cc, ['--kb-col-shadow' as string]: cc + '26', minHeight: 83, boxSizing: 'border-box' } as React.CSSProperties : { ['--kb-col' as string]: cc, ['--kb-col-shadow' as string]: cc + '26' } as React.CSSProperties} draggable onDragStart={(e) => { setDid(c.id); setDfr('crm'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', c.id); }} onDragEnd={() => { setDid(null); setDfr(null); setOc(null); setHcId(null); }} onDragOver={dfr === 'sync' ? (e) => { e.preventDefault(); e.stopPropagation(); setHcId(c.id); setOc(null); } : undefined} onDragLeave={dfr === 'sync' ? (e) => { if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setHcId(null); } : undefined} onDrop={dfr === 'sync' ? (e) => { e.preventDefault(); e.stopPropagation(); setOc(null); setHcId(null); if (did && onMergeSync) { onMergeSync(did, c.id); setDid(null); setDfr(null); } } : undefined}>
            {(() => { const peeps = c.people || []; const isGrp = peeps.length > 1; const extra = isGrp ? peeps.length - 1 : 0; const expanded = expandedCardId === c.id; const others = isGrp ? peeps.filter((p) => p.role !== 'Primary') : []; return <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>{isGrp && <span className="kb-card-grp" onClick={(e) => { e.stopPropagation(); setExpandedCardId(expanded ? null : c.id); }} style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', color: expanded ? 'var(--violet)' : '#94a3b8', cursor: 'pointer', flexShrink: 0, transition: 'color .12s' }}><Ic name="UsersFilled" size={19} /></span>}<div className="kb-card-titleblock" style={{ display: 'flex', alignItems: 'baseline', gap: 4, flex: 1, minWidth: 0, cursor: 'pointer' }} onClick={(e) => { e.stopPropagation(); if (onOpenEditModal) onOpenEditModal(c); }}><div className="kb-card-name" style={{ minWidth: 0, lineHeight: '18px', marginBottom: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.displayAs === 'company' && c.company ? c.company : c.name}</div>{isGrp && <span style={{ fontSize: 11, color: '#94a3b8', flexShrink: 0, fontWeight: 600 }}>+{extra}</span>}</div><button className="kb-card-edit" onClick={(e) => { e.stopPropagation(); if (onOpenEditModal) onOpenEditModal(c); }}><Ic name="Edit" size={13} /></button></div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, minHeight: 18, minWidth: 0 }}><div className="kb-card-sub" style={{ flex: 1, minWidth: 0, lineHeight: '18px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.displayAs === 'company' && c.company ? (c.name || '') : (c.phone1 || '')}</div><button className="kb-card-del" onClick={(e) => { e.stopPropagation(); setGroupDelConfirm(c); }}><Ic name="Trash" size={15} /></button></div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 6, minHeight: 18, minWidth: 0 }}><div style={{ flex: 1, minWidth: 0, fontSize: 11, color: '#64748b', lineHeight: '18px' }}><FmtMulti items={c.types || []} countColor="#64748b" /></div>{c.source && <span style={{ fontSize: 11, color: cc, flexShrink: 0, lineHeight: '18px' }}>{c.source}</span>}</div>
              {expanded && others.length > 0 && <div className="kb-card-person-list" style={{ borderTop: '1px solid #e2e8f0' }}>{others.map((p) => <div key={p.id} className="kb-card-person" onClick={(e) => { e.stopPropagation(); if (onOpenEditModal) onOpenEditModal({ ...c, personId: p.id }); }} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, lineHeight: '18px' }}><div className="kb-card-person-name" style={{ flex: 1, minWidth: 0, color: '#334155', fontWeight: 600, fontSize: 11, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</div>{p.role && p.role !== 'Primary' && <div style={{ color: '#94a3b8', flexShrink: 0, fontSize: 10, fontWeight: 600 }}>{p.role}</div>}</div>)}</div>}
            </>; })()}
          </div>)}
        </div>
        {/* Load-more footer pinned at the column BOTTOM (outside .kb-cards, like
            the col-1 rail tab). Background blends with the column (transparent →
            shows the column bg, matching how col-1's #f5f3ff equals its bg); only
            the chevron carries the per-column color. The strip is ALWAYS rendered
            (even with nothing more) so every status column reserves the same
            height and their card areas stay aligned; the chevron/hover/click only
            activate on columns that have more. */}
        {(() => {
          const show = hm && (colAtBottom[col] ?? true);
          return (
            <button onClick={hm ? (e) => { const cards = (e.currentTarget as HTMLElement).closest('.kb-col')?.querySelector('.kb-cards') as HTMLElement | null; if (cards) pendingScrollRef.current = { el: cards, top: cards.scrollTop }; setExp((p) => ({ ...p, [col]: true })); } : undefined} aria-label={hm ? 'Show ' + (tot - KANBAN_COLUMN_LIMIT) + ' more' : undefined} aria-hidden={!hm} tabIndex={hm ? 0 : -1} className="kb-loadmore-tab" style={{ background: 'transparent', color: cc, opacity: show ? 1 : 0, pointerEvents: show ? 'auto' : 'none', cursor: hm ? 'pointer' : 'default', transition: 'opacity .25s, background .15s' }} onMouseEnter={hm ? (e) => { e.currentTarget.style.background = 'color-mix(in srgb, ' + cc + ' 12%, transparent)'; } : undefined} onMouseLeave={hm ? (e) => { e.currentTarget.style.background = 'transparent'; } : undefined}><Ic name="ChevronDown" size={14} /></button>
          );
        })()}
      </div>;
    })}
    {groupDelConfirm && <DeleteContactModal contact={groupDelConfirm} person={null} onClose={() => setGroupDelConfirm(null)} onConfirm={(r) => { setGroupDelConfirm(null); if (onContactAction) onContactAction(r); else if (r.action === 'deleteContact' && onDeleteCrmContact) onDeleteCrmContact(r.contactId); }} />}
    {delConfirm && (() => {
      // Match the standard DeleteContactModal pattern from cells.jsx — red header
      // bar with provider-themed copy, contact name in red as the emphasis, body
      // copy explaining the action, No/Yes footer with the same hover treatment.
      // No "don't ask again" shortcut: every delete-from-provider goes through
      // an explicit confirmation, by design.
      const providerName = emailUser ? (emailUser.provider === 'gmail' ? 'Google' : 'Microsoft 365') : 'Provider';
      const PERSON_ICON = <svg width="20" height="20" viewBox="0 0 24 24" fill="#fff" stroke="none" style={{ flexShrink: 0 }}><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" /></svg>;
      return <div style={{ position: 'fixed', inset: 0, zIndex: 1200, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', background: 'rgba(0,0,0,.35)', paddingTop: 'max(16px, calc(50vh - 180px))' }} onClick={() => setDelConfirm(null)}>
        <div style={{ width: 400, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'visible' }} onClick={(e) => e.stopPropagation()}>
          <div style={{ background: 'var(--danger)', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 8, borderRadius: '12px 12px 0 0' }}>
            {PERSON_ICON}
            <span style={{ fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '.5px', textTransform: 'uppercase' }}>Delete from {providerName}</span>
            <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2 }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }} onClick={() => setDelConfirm(null)}><Ic name="X" size={15} /></div>
          </div>
          <div style={{ padding: '20px 24px', textAlign: 'center' }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--danger)', letterSpacing: '.3px', marginBottom: 12 }}>{delConfirm.name}</div>
            <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5, marginBottom: 10 }}>Permanently Delete this Contact from {providerName}?</div>
            <div style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic', lineHeight: 1.5 }}>This Cannot Be Undone</div>
          </div>
          <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 12px 12px', padding: '0 20px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            <button style={{ height: 32, width: 72, padding: 0, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#a0a8b8', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s' }} onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; }} onClick={() => setDelConfirm(null)}>No</button>
            <button style={{ height: 32, width: 72, padding: 0, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#334155', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s' }} onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--danger)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--danger)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#334155'; e.currentTarget.style.borderColor = '#d4d4e8'; }} onClick={() => confirmDelete(delConfirm)}>Yes</button>
          </div>
        </div>
      </div>;
    })()}
    {dropPop && <div ref={dpRef} onMouseDown={(e) => { const t = e.target as HTMLElement; const inDd = t.closest && t.closest('[data-bulk-dd]'); if (!inDd) { setDpTypeOpen(false); setDpSourceOpen(false); } }} className="drop-pop-anim" style={{ position: 'fixed', left: dropPop.x, top: dropPop.y, transform: 'translate(-50%,0)', background: '#fff', borderRadius: 10, boxShadow: '0 12px 32px rgba(0,0,0,.18), 0 0 0 1px rgba(var(--primary-rgb),.08)', zIndex: 200, width: 220, overflow: 'visible' }}><div style={{ background: 'var(--primary)', padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 8, borderRadius: '10px 10px 0 0' }}><Ic name="Settings" size={13} style={{ color: '#fff' }} /><span style={{ fontSize: 11, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>Settings</span><button onClick={() => { const cid = dropPop.cid; setDropPop(null); setEditingId(null); flyCardBack(cid); }} style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', color: 'rgba(255,255,255,.7)' }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.7)'; }}><Ic name="X" size={14} /></button></div><div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}><div data-bulk-dd style={{ position: 'relative' }}><div style={{ fontSize: 10, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '.4px', marginBottom: 4 }}>Type</div><div onClick={() => { setDpTypeOpen(!dpTypeOpen); setDpSourceOpen(false); }} style={{ width: '100%', padding: '7px 10px', borderRadius: dpTypeOpen ? '5px 5px 0 0' : '5px', border: '1px solid #d4d4e8', borderBottomColor: dpTypeOpen ? '#e2e8f0' : '#d4d4e8', fontSize: 12, color: '#334155', background: dpTypeOpen ? '#f5f3ff' : '#fff', fontFamily: "'Open Sans',sans-serif", cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxSizing: 'border-box' }}><span>{dpType}</span><span style={{ color: '#94a3b8', transition: 'transform .2s', transform: dpTypeOpen ? 'rotate(180deg)' : '', display: 'flex' }}><Ic name="ChevronDown" size={13} /></span></div>{dpTypeOpen && <div style={{ position: 'absolute', left: 0, right: 0, background: '#fff', border: '1px solid #d4d4e8', borderTop: 'none', borderRadius: '0 0 6px 6px', boxShadow: '0 8px 20px rgba(0,0,0,.1)', zIndex: 10, maxHeight: 204, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}><div style={{ overflow: 'auto', maxHeight: 170, flex: '0 1 auto' }}>{[...(types || TYPES)].filter((t) => t !== dpType).map((t, i, arr) => <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px', height: 34, cursor: 'pointer', fontSize: 12, color: '#64748b', fontWeight: 400, borderBottom: i < arr.length - 1 ? '1px solid #e2e8f0' : 'none', transition: 'background .1s' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }} onClick={() => { setDpType(t); lastTypeRef.current = t; setDpTypeOpen(false); }}>{t}</div>)}</div>{onManageTypes && <DdManageFooter label="Manage" onClick={() => { setDpTypeOpen(false); onManageTypes(); }} />}</div>}</div><div data-bulk-dd style={{ position: 'relative' }}><div style={{ fontSize: 10, fontWeight: 600, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '.4px', marginBottom: 4 }}>Source</div><div onClick={() => { setDpSourceOpen(!dpSourceOpen); setDpTypeOpen(false); }} style={{ width: '100%', padding: '7px 10px', borderRadius: dpSourceOpen ? '5px 5px 0 0' : '5px', border: '1px solid #d4d4e8', borderBottomColor: dpSourceOpen ? '#e2e8f0' : '#d4d4e8', fontSize: 12, color: dpSource ? '#334155' : '#94a3b8', background: dpSourceOpen ? '#f5f3ff' : '#fff', fontFamily: "'Open Sans',sans-serif", cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxSizing: 'border-box' }}><span>{dpSource || 'Select'}</span><span style={{ color: '#94a3b8', transition: 'transform .2s', transform: dpSourceOpen ? 'rotate(180deg)' : '', display: 'flex' }}><Ic name="ChevronDown" size={13} /></span></div>{dpSourceOpen && <div style={{ position: 'absolute', left: 0, right: 0, background: '#fff', border: '1px solid #d4d4e8', borderTop: 'none', borderRadius: '0 0 6px 6px', boxShadow: '0 8px 20px rgba(0,0,0,.1)', zIndex: 10, maxHeight: 204, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}><div style={{ overflow: 'auto', maxHeight: 170, flex: '0 1 auto' }}>{(sources || IS).filter((s) => !dpSource || s !== dpSource).map((s, i, arr) => <div key={s} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px', height: 34, cursor: 'pointer', fontSize: 12, color: '#64748b', fontWeight: 400, borderBottom: i < arr.length - 1 ? '1px solid #e2e8f0' : 'none', transition: 'background .1s' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }} onClick={() => { setDpSource(s); setDpSourceOpen(false); }}>{s}</div>)}</div>{onManageSources && <DdManageFooter label="Manage" onClick={() => { setDpSourceOpen(false); onManageSources(); }} />}</div>}</div></div><div style={{ borderTop: '1px solid #d4d4e8', padding: '10px 14px', display: 'flex', justifyContent: 'center', background: '#e6e9f0', borderRadius: '0 0 10px 10px' }}><button onClick={() => { if (dropPop.cid && onUpdateImported && (dpType !== dropPop.initType || dpSource !== dropPop.initSource)) { onUpdateImported(dropPop.cid, dpType, dpSource); } if (onCommitDraftImport && dropPop.cid === draftImportId) onCommitDraftImport(dropPop.cid); finishEdit(dropPop.cid); }} style={{ height: 30, padding: '0 24px', fontSize: 11, fontWeight: 600, letterSpacing: '.04em', border: '1px solid #b0b8c4', borderRadius: 5, background: '#f9fafb', color: '#a0a8b8', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', transition: 'all .15s', textTransform: 'uppercase' }} onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#f9fafb'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#b0b8c4'; }}>Save</button></div></div>}
  </div>;
}
