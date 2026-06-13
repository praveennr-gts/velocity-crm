"use client";
// ClientBoard — the Client Pipeline: the agent's ACTIVE book of business.
//
// Columns are driven by the shared Status filter:
//   • The 4 active stages (New / Warm / Hot / Cold) are a permanent frame:
//     a stage that's selected in the filter (or when the filter is empty)
//     renders as a REAL lane; a deselected stage renders as a faint GHOST
//     slot — click it, or drop a card on it, to re-activate. The board never
//     collapses below those 4 positions.
//   • Closed / Inactive are on-demand REAL lanes, appended in order to the
//     right of Cold, shown only when selected in the filter.
//   • A "Contacts" (None) lane appears on the far LEFT when None is selected
//     or while searching — holding no-status contacts (and search matches).
//     Drag a card here to clear its status; drag from here onto a stage to set.
//
// Moving a contact to a hidden status is done via the card's Edit modal (its
// Status field) or by adding that lane (filter, or drop onto its ghost). The
// card is the reused GridCard with the avatar hidden.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Ic } from './Ic';
import { GridCard, type GridViewProps } from './GridView';
import { ACTIVE_STATUSES, KANBAN_COLUMN_LIMIT } from '@/lib/crm/constants';
import { sColor } from '@/lib/crm/helpers';
import type { ContactRow } from './dashboard/ScheduleSection';

interface GroupPerson { id: string; name?: string; company?: string }

const ACTIVE = ACTIVE_STATUSES as readonly string[];      // New / Warm / Hot / Cold
const EXTRA = ['Closed', 'Inactive'] as const;            // on-demand lanes
const NONE_KEY = '__none';
// Toggle: false = a deselected active stage simply reflows away (the lanes
// close the gap); true = it's held as a faint ghost slot in place. Trying
// reflow first to compare — flip to true to bring the ghosts back.
const SHOW_GHOSTS = false;

// Cards are the reused GridCard, so ClientBoard takes the SAME props GridView
// does (forwarded straight through) plus the pipeline's search + sort + the
// shared status filter (which drives lane visibility).
export interface ClientBoardProps extends GridViewProps {
  search?: string;
  sortKey?: string;
  sortDir?: 'asc' | 'desc';
  statusFilter?: string[];
  onChangeStatusFilter?: (next: string[]) => void;
}

type Lane = { key: string; kind: 'contacts' | 'real' | 'ghost'; status?: string };

export default function ClientBoard(props: ClientBoardProps) {
  const {
    contacts, search = '', onChangeStatus, sortKey = 'name', sortDir = 'asc',
    activities, statusFilter = [], onChangeStatusFilter,
  } = props;
  const [did, setDid] = useState<string | null>(null);   // id being dragged
  const [oc,  setOc]  = useState<string | null>(null);   // lane under cursor
  const [jd,  setJd]  = useState<string | null>(null);   // just-dropped (flash)
  const [exp, setExp] = useState<Record<string, boolean>>({});
  // Per-column "at bottom": each lane's Load-More chevron fades in only when that
  // column is scrolled to its bottom — matches the Sync board / col-1 rail tab.
  // Keyed by lane via data-col on each .kb-cards; the inline onScroll keeps it
  // live, this layout effect (re)initialises on every render (guarded, no-op
  // unless the value changed).
  const [colAtBottom, setColAtBottom] = useState<Record<string, boolean>>({});
  const checkColAtBottom = (key: string, el: HTMLElement) => { const hasScroll = el.scrollHeight > el.clientHeight + 1; const atB = !hasScroll || (el.scrollTop + el.clientHeight >= el.scrollHeight - 48); setColAtBottom((p) => (p[key] === atB ? p : { ...p, [key]: atB })); };
  useLayoutEffect(() => { document.querySelectorAll<HTMLElement>('.kb-cards[data-col]').forEach((el) => checkColAtBottom(el.dataset.col as string, el)); });
  // "Show more" expands a column in place — the already-visible cards must NOT
  // jump. On expand we capture the cards' scroll offset and restore it in a
  // layout effect after the new cards render, so the new ones simply appear
  // below. (Columns use proximity scroll-snap, which holds the offset without
  // force-jumping on the content resize.)
  const pendingScrollRef = useRef<{ el: HTMLElement; top: number } | null>(null);
  useLayoutEffect(() => {
    const pend = pendingScrollRef.current;
    if (!pend || !pend.el) return;
    pendingScrollRef.current = null;
    const el = pend.el;
    // Pause snap, restore the exact offset (so the new cards just append with no
    // re-align), and resume snap on the user's NEXT real scroll — skipping the
    // scroll our own scrollTop set fires (armed after a tick). Net: 0px shift on
    // "show more", but normal snap-to-align returns the moment they scroll.
    el.style.scrollSnapType = 'none';
    el.scrollTop = pend.top;
    let armed = false;
    const armT = setTimeout(() => { armed = true; }, 60);
    const onScroll = () => { if (!armed) return; el.style.scrollSnapType = ''; clearTimeout(armT); el.removeEventListener('scroll', onScroll); };
    el.addEventListener('scroll', onScroll, { passive: true });
  }, [exp]);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  // FLIP drop animation — same technique as the Sync Contacts board. Before a
  // drop changes a card's status (which reflows the columns), we snapshot every
  // card's position; the layout effect below then inverts each card to its old
  // spot and animates the transform back to 0, so cards slide into place
  // instead of snapping.
  const prevRectsRef = useRef<Record<string, DOMRect>>({});
  const capturePositions = () => {
    const cards = document.querySelectorAll<HTMLElement>('.kb-pipeline [data-card-id]');
    const r: Record<string, DOMRect> = {};
    cards.forEach((c) => { r[c.dataset.cardId as string] = c.getBoundingClientRect(); });
    prevRectsRef.current = r;
    // Suspend scroll-snap + scroll-anchoring on every column while the drop
    // reflows. Without this the destination column's browser scroll-anchoring
    // holds its existing cards visually still as the new card is inserted (and
    // scroll-snap re-snaps), so those cards barely move and the FLIP has almost
    // nothing to animate — the reflow looks like it only happens in the origin
    // column. With anchoring/snap off, the cards actually shift to their new
    // slots so the FLIP can slide them. Set imperatively (not via the React
    // className/style props) so the upcoming re-render doesn't clear it.
    document.querySelectorAll<HTMLElement>('.kb-pipeline .kb-cards').forEach((el) => {
      el.style.scrollSnapType = 'none';
      el.style.overflowAnchor = 'none';
    });
  };
  // How many columns the board can show at a comfortable width — used to pad
  // the real lanes with subtle filler columns so the board fills the width.
  const [fillCount, setFillCount] = useState(4);

  const q = search.trim().toLowerCase();
  const searching = q.length > 0;
  const hasFilter = statusFilter.length > 0;

  // Reveal a column's (subtle) vertical scrollbar on hover / while scrolling
  // and hide it otherwise, so the full-height columns scroll independently —
  // mirrors the Sync Contacts board.
  useEffect(() => {
    const cols = document.querySelectorAll('.kb-pipeline .kb-col');
    const hoverT = new Map<Element, number>();
    const scrollT = new Map<Element, number>();
    const canScroll = (c: Element) => { const cards = c.querySelector('.kb-cards'); return !!cards && cards.scrollHeight > cards.clientHeight + 1; };
    const enter = (e: Event) => { const c = e.currentTarget as Element; if (!canScroll(c)) return; clearTimeout(hoverT.get(c)); hoverT.set(c, window.setTimeout(() => c.classList.add('show-scroll'), 500)); };
    const leave = (e: Event) => { const c = e.currentTarget as Element; clearTimeout(hoverT.get(c)); c.classList.remove('show-scroll'); };
    const onScroll = (e: Event) => { const cards = e.currentTarget as Element; if (cards.scrollTop > 8) cards.classList.add('scrolled'); else cards.classList.remove('scrolled'); const col = cards.closest('.kb-col'); if (!col) return; col.classList.add('show-scroll'); clearTimeout(scrollT.get(col)); scrollT.set(col, window.setTimeout(() => { if (!col.matches(':hover')) col.classList.remove('show-scroll'); }, 800)); };
    cols.forEach((c) => { c.addEventListener('mouseenter', enter); c.addEventListener('mouseleave', leave); const cards = c.querySelector('.kb-cards'); if (cards) cards.addEventListener('scroll', onScroll, { passive: true }); });
    return () => { cols.forEach((c) => { c.removeEventListener('mouseenter', enter); c.removeEventListener('mouseleave', leave); clearTimeout(hoverT.get(c)); clearTimeout(scrollT.get(c)); const cards = c.querySelector('.kb-cards'); if (cards) cards.removeEventListener('scroll', onScroll); }); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contacts, statusFilter, q, exp]);

  // Measure the board and decide how many columns comfortably fill its width
  // (~one per 460px lane + 12px gap, minus the 41px side padding). Re-measures
  // on resize so the filler count tracks the monitor / window size.
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const compute = () => setFillCount(Math.max(1, Math.round((el.clientWidth - 29) / 472)));
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // FLIP: after a render where positions were captured (a drop), invert each
  // card to its previous position and animate the transform back to 0. Runs on
  // every render but no-ops unless capturePositions() populated the snapshot.
  // Mirrors the Sync board, plus a horizontal delta so a card dropped into a
  // different column slides diagonally to its new spot (the pipeline has more
  // columns than Sync's two, so cross-column moves are common).
  useLayoutEffect(() => {
    const prev = prevRectsRef.current;
    if (!Object.keys(prev).length) return;
    const cards = document.querySelectorAll<HTMLElement>('.kb-pipeline [data-card-id]');
    cards.forEach((c) => {
      const id = c.dataset.cardId as string;
      const old = prev[id];
      if (!old) return;
      // Skip the just-dropped card: it should appear where it was dropped (with
      // its flash), NOT fly in from its origin column. FLIP inverts each card to
      // its OLD spot first, so animating this one makes it flash back into the
      // source lane and slide across — reads as a wrong-direction move. The
      // other cards still FLIP to open/close the gap.
      if (jd && id === jd) return;
      const nw = c.getBoundingClientRect();
      const dx = old.left - nw.left;
      const dy = old.top - nw.top;
      if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
      c.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      c.style.transition = 'none';
      requestAnimationFrame(() => { requestAnimationFrame(() => {
        c.style.transition = 'transform .35s ease';
        c.style.transform = '';
      }); });
    });
    prevRectsRef.current = {};
    // Re-enable scroll-snap + anchoring once the slide is done.
    window.setTimeout(() => {
      document.querySelectorAll<HTMLElement>('.kb-pipeline .kb-cards').forEach((el) => {
        el.style.scrollSnapType = '';
        el.style.overflowAnchor = '';
      });
    }, 420);
  });

  const matchQ = (c: ContactRow): boolean => {
    if (!q) return true;
    const nm = (c.displayAs === 'company' && c.company ? c.company : c.name) || '';
    const company = (c as { company?: string }).company || '';
    const email = (c as { email?: string }).email || '';
    const phone = (c as { phone1?: string }).phone1 || '';
    const pm = (((c as { people?: GroupPerson[] }).people) || []).some((p) => (p.name || '').toLowerCase().includes(q) || (p.company || '').toLowerCase().includes(q));
    return nm.toLowerCase().includes(q) || company.toLowerCase().includes(q) || email.toLowerCase().includes(q) || phone.toLowerCase().includes(q) || pm;
  };

  // Last-action timestamp — most recent non-planned activity, falling back to
  // the lastContact field. Matches the Grid/List "lastContact" sort exactly.
  const lastTs = (c: ContactRow): string => {
    const ca = activities?.[c.id];
    if (ca && ca.length) {
      const la = [...ca]
        .filter((a) => a.status !== 'planned')
        .sort((x, y) => (y.dt || y.d || '').localeCompare(x.dt || x.d || ''))[0];
      if (la) return la.dt || la.d || '';
    }
    return (c as { lastContact?: string }).lastContact || '';
  };
  const sortBy = (list: ContactRow[]): ContactRow[] => {
    const d = sortDir === 'asc' ? 1 : -1;
    const val = (c: ContactRow): string => sortKey === 'lastContact'
      ? lastTs(c)
      : ((c.displayAs === 'company' && c.company ? c.company : c.name) || '').toLowerCase();
    return [...list].sort((a, b) => d * val(a).localeCompare(val(b)));
  };

  const status = (c: ContactRow) => (c as { status?: string }).status || '';

  // Bucket every (search-filtered) contact by status; no-status → __none.
  const groups = useMemo(() => {
    const g: Record<string, ContactRow[]> = { [NONE_KEY]: [] };
    [...ACTIVE, ...EXTRA].forEach((s) => { g[s] = []; });
    contacts.forEach((c) => {
      if (!matchQ(c)) return;
      const st = status(c);
      if (!st || st === 'None') g[NONE_KEY].push(c);
      else if (g[st]) g[st].push(c);
    });
    Object.keys(g).forEach((k) => { g[k] = sortBy(g[k]); });
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contacts, sortKey, sortDir, q]);

  // Keep a just-dropped card pinned to the top of its lane briefly.
  const surface = (list: ContactRow[]): ContactRow[] => {
    if (!jd) return list; const d = list.find((x) => x.id === jd); if (!d) return list; return [d, ...list.filter((x) => x.id !== jd)];
  };

  // Lane list, in canonical order.
  const lanes: Lane[] = useMemo(() => {
    const out: Lane[] = [];
    if (statusFilter.includes('None') || searching) out.push({ key: NONE_KEY, kind: 'contacts' });
    ACTIVE.forEach((s) => {
      if (!hasFilter || statusFilter.includes(s)) out.push({ key: s, status: s, kind: 'real' });
      else if (SHOW_GHOSTS) out.push({ key: s, status: s, kind: 'ghost' });
    });
    EXTRA.forEach((s) => { if (statusFilter.includes(s)) out.push({ key: s, status: s, kind: 'real' }); });
    return out;
  }, [statusFilter, searching, hasFilter]);

  const dropTo = (st: string, e: React.DragEvent) => {
    e.preventDefault(); setOc(null);
    if (!did) return;
    capturePositions();
    onChangeStatus(did, st);
    setJd(did); setDid(null); setTimeout(() => setJd(null), 1200);
  };
  const reveal = (st: string) => {
    if (onChangeStatusFilter && !statusFilter.includes(st)) onChangeStatusFilter([...statusFilter, st]);
  };
  const dropGhost = (st: string, e: React.DragEvent) => {
    e.preventDefault(); setOc(null);
    reveal(st);
    if (did) { capturePositions(); onChangeStatus(did, st); setJd(did); setDid(null); setTimeout(() => setJd(null), 1200); }
  };

  const renderCard = (c: ContactRow) => (
    <GridCard
      key={c.id}
      {...props}
      contact={c}
      hideAvatar
      pipeline
      draggable
      onCardDragStart={(e) => {
        e.dataTransfer.setData('text/plain', c.id);
        // Declare this a MOVE so the cursor shows the plain move/grab feedback
        // instead of the browser's copy/no-drop "+box" badge.
        e.dataTransfer.effectAllowed = 'move';
        // Native drag image = compositor-smooth (like Sync, no JS to starve).
        // Chrome fades native drag images wider than ~300px and our cards are
        // ~440px, so we snapshot a clone capped at Sync's 280px width: narrow =>
        // crisp, native => smooth. (Full width is crisp only via a JS-moved
        // clone, which is choppy.) The clone sits in a fixed host over the source
        // just long enough to be captured. Lavender border, hover cluster gone.
        const card = e.currentTarget as HTMLElement;
        const r = card.getBoundingClientRect();
        const GW = 280;
        const clone = card.cloneNode(true) as HTMLElement;
        clone.querySelector('.gc-actions-bare')?.remove();
        clone.classList.remove('dragging', 'just-dropped');
        clone.style.cssText = `position:static;width:${GW}px;margin:0;border:1px solid #c4b5fd;border-radius:6px;box-shadow:none`;
        const host = document.createElement('div');
        host.style.cssText = `position:fixed;top:${r.top}px;left:${r.left}px;pointer-events:none`;
        host.appendChild(clone);
        document.body.appendChild(host);
        void host.offsetHeight; // force paint before the snapshot
        const ox = Math.min(Math.max(0, e.clientX - r.left) * (GW / r.width), GW - 12);
        try { e.dataTransfer.setDragImage(clone, ox, Math.max(0, e.clientY - r.top)); } catch { /* older browsers */ }
        setTimeout(() => host.remove(), 0);
        // Reset drag state when the drag ends without a drop (cancel).
        const clearDrag = () => { setDid(null); setOc(null); document.removeEventListener('dragend', clearDrag); };
        document.addEventListener('dragend', clearDrag);
        setDid(c.id);
      }}
      cardClass={[did === c.id ? 'dragging' : '', jd === c.id ? 'just-dropped' : ''].filter(Boolean).join(' ')}
    />
  );

  // Real lane (a status column, or the Contacts/None column).
  const renderReal = (lane: Lane) => {
    const isContacts = lane.kind === 'contacts';
    const st = lane.status || '';
    // Only the active pipeline stages (New/Warm/Hot/Cold) get their status
    // color; the non-active "holding" columns (Contacts, Closed, Inactive)
    // share one neutral treatment so the active stages stand out.
    const isActiveStage = !isContacts && ACTIVE.includes(st);
    const cc = isActiveStage ? sColor(st) : '#94a3b8';
    const full = surface(groups[lane.key] || []);
    const tot = (groups[lane.key] || []).length;
    const open = exp[lane.key];
    const vis = open ? full : full.slice(0, KANBAN_COLUMN_LIMIT);
    return (
      <div key={lane.key} className={'kb-col ' + (isActiveStage ? 'kb-col-status' : 'kb-col-general')}>
        {/* Drop indicator sits centered in the gap below the header — anchored
            to the header (which never scrolls) and painted above the scroll
            area, so it stays visible at any scroll position. */}
        <div className="kb-hdr" style={{ position: 'relative' }}>
          {isContacts
            ? <span style={{ color: '#94a3b8', display: 'flex' }}><Ic name="TabUser" size={13} /></span>
            : <div className="kb-hdr-dot" style={{ background: cc }} />}
          <span className="kb-hdr-label" style={!isActiveStage ? { color: '#64748b' } : undefined}>{isContacts ? 'Contacts' : st}</span>
          <span className="kb-hdr-count" style={{ marginLeft: 'auto' }}>{tot}</span>
          {oc === lane.key && <div style={{ position: 'absolute', left: 10, right: 10, top: '100%', marginTop: '3.5px', height: 3, borderRadius: 2, background: cc, zIndex: 5, pointerEvents: 'none' }} />}
        </div>
        <div className="kb-cards"
             data-col={lane.key}
             onScroll={(e) => checkColAtBottom(lane.key, e.currentTarget)}
             onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOc(lane.key); }}
             onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOc(null); }}
             onDrop={(e) => dropTo(isContacts ? 'None' : st, e)}>
          {vis.length === 0 && !did ? (
            <div style={{ padding: 20, textAlign: 'center', fontSize: 11, color: '#c0c8d0' }}>{searching ? 'No matches' : 'No contacts'}</div>
          ) : vis.map(renderCard)}
        </div>
        {/* Load-more footer pinned at the column bottom (outside .kb-cards),
            blended with the column background, chevron in the lane color, fading
            in only when scrolled to the bottom — same as the Sync board. The
            strip is ALWAYS rendered (even when there's nothing more) so every
            column reserves the same height and their card areas stay aligned;
            the chevron/hover/click only activate on columns that have more. */}
        {(() => {
          const more = tot > KANBAN_COLUMN_LIMIT && !open;
          const show = more && (colAtBottom[lane.key] ?? true);
          return (
            <button onClick={more ? (e) => { const cards = (e.currentTarget as HTMLElement).closest('.kb-col')?.querySelector('.kb-cards') as HTMLElement | null; if (cards) pendingScrollRef.current = { el: cards, top: cards.scrollTop }; setExp((p) => ({ ...p, [lane.key]: true })); } : undefined} aria-label={more ? 'Show ' + (tot - KANBAN_COLUMN_LIMIT) + ' more' : undefined} aria-hidden={!more} tabIndex={more ? 0 : -1} className="kb-loadmore-tab" style={{ background: 'transparent', color: cc, opacity: show ? 1 : 0, pointerEvents: show ? 'auto' : 'none', cursor: more ? 'pointer' : 'default', transition: 'opacity .25s, background .15s' }} onMouseEnter={more ? (e) => { e.currentTarget.style.background = 'color-mix(in srgb, ' + cc + ' 12%, transparent)'; } : undefined} onMouseLeave={more ? (e) => { e.currentTarget.style.background = 'transparent'; } : undefined}><Ic name="ChevronDown" size={14} /></button>
          );
        })()}
      </div>
    );
  };

  // Ghost lane — a deselected active stage. Click (or drop a card) to activate.
  const renderGhost = (lane: Lane) => {
    const st = lane.status || '';
    const cc = sColor(st);
    const tot = (groups[st] || []).length;
    return (
      <div key={st} className={'kb-col kb-col-ghost' + (oc === st ? ' kb-ghost-over' : '')}
           title={`Show ${st}`}
           onClick={() => reveal(st)}
           onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOc(st); }}
           onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOc(null); }}
           onDrop={(e) => dropGhost(st, e)}>
        <div className="kb-hdr">
          <div className="kb-hdr-dot" style={{ background: cc, opacity: .4 }} />
          <span className="kb-hdr-label" style={{ color: '#aab2bd' }}>{st}</span>
          {tot > 0 && <span className="kb-hdr-count" style={{ marginLeft: 'auto', color: '#c0c8d4' }}>{tot}</span>}
        </div>
        <div className="kb-cards kb-ghost-body">
          <span className="kb-ghost-hint">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
            Show {st}
          </span>
        </div>
      </div>
    );
  };

  // Subtle, empty filler columns to pad the real lanes out to the board width
  // (no header text — purely a placeholder so the board reads as a full grid).
  const fillers = Math.max(0, fillCount - lanes.length);

  return (
    <div ref={wrapRef} className="kb-wrap kb-pipeline"
         // Make the whole board (incl. the gaps between columns) a valid MOVE
         // target while dragging a card, so the cursor never flips to the 🚫
         // cancel/"+box" badge between lanes. Real drops are still handled by
         // each column; a drop in a gap is a harmless no-op (card stays).
         onDragEnter={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
         onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
         onDrop={(e) => { e.preventDefault(); }}>
      {lanes.map((lane) => (lane.kind === 'ghost' ? renderGhost(lane) : renderReal(lane)))}
      {Array.from({ length: fillers }).map((_, i) => (
        <div key={'filler-' + i} className="kb-col kb-col-filler" aria-hidden="true">
          {/* Same header bar + colors as a real column, just no text — a hidden
              dot + blank label give the header its normal height. */}
          <div className="kb-hdr"><div className="kb-hdr-dot" style={{ visibility: 'hidden' }} /><span className="kb-hdr-label">{' '}</span></div>
        </div>
      ))}
    </div>
  );
}
