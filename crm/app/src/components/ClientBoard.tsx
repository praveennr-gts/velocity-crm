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
import { ACTIVE_STATUSES } from '../lib/constants';
import { sColor } from '../lib/helpers';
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

// 1x1 transparent GIF — set as the native drag image so the browser draws
// nothing, leaving us to render our own full-opacity clone that follows the
// cursor (see onCardDragStart / handleDrag). The native default image is dimmed
// by Chrome whenever the pointer is over a non-droppable area (placeholder
// columns, the gaps between columns), which made the pipeline ghost look
// barely-there; the clone stays solid everywhere, matching the Sync board.
const GHOST_HIDE_IMG = typeof Image !== 'undefined'
  ? (() => { const i = new Image(); i.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'; return i; })()
  : null;

export default function ClientBoard(props: ClientBoardProps) {
  const {
    contacts, search = '', onChangeStatus, sortKey = 'name', sortDir = 'asc',
    activities, statusFilter = [], onChangeStatusFilter,
  } = props;
  const [did, setDid] = useState<string | null>(null);   // id being dragged
  const [oc,  setOc]  = useState<string | null>(null);   // lane under cursor
  const [jd,  setJd]  = useState<string | null>(null);   // just-dropped (flash)
  const [exp, setExp] = useState<Record<string, boolean>>({});
  const wrapRef = useRef<HTMLDivElement | null>(null);
  // Custom drag ghost — a full-opacity clone of the card that follows the
  // cursor (the native drag image is hidden via GHOST_HIDE_IMG). grabX/grabY
  // hold where inside the card the pointer grabbed it, so the clone tracks 1:1.
  const ghostRef = useRef<HTMLElement | null>(null);
  const grabX = useRef(0);
  const grabY = useRef(0);
  // Native (non-React) drag listeners: `dragover` on document fires far more
  // frequently than React's onDrag, so the ghost tracks the cursor smoothly.
  const docMoveRef = useRef<((e: DragEvent) => void) | null>(null);
  const docEndRef = useRef<(() => void) | null>(null);
  const removeGhost = () => { if (ghostRef.current) { ghostRef.current.remove(); ghostRef.current = null; } };
  // Safety net: if the board unmounts mid-drag, tear down the document
  // listeners and any orphaned ghost.
  useEffect(() => () => {
    if (docMoveRef.current) document.removeEventListener('dragover', docMoveRef.current);
    if (docEndRef.current) { document.removeEventListener('dragend', docEndRef.current); document.removeEventListener('drop', docEndRef.current); }
    if (ghostRef.current) ghostRef.current.remove();
  }, []);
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
  // Tear down a drag: stop tracking the cursor, drop the ghost, clear state.
  const endDrag = () => {
    if (docMoveRef.current) { document.removeEventListener('dragover', docMoveRef.current); docMoveRef.current = null; }
    if (docEndRef.current) { document.removeEventListener('dragend', docEndRef.current); document.removeEventListener('drop', docEndRef.current); docEndRef.current = null; }
    removeGhost();
    setDid(null); setOc(null);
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
        e.dataTransfer.effectAllowed = 'move';
        // Solid, always-visible ghost: hide the native drag image (which Chrome
        // dims over the placeholder columns + gaps) and float our own clone that
        // tracks the cursor via a high-frequency document `dragover` listener
        // (smoother than React's onDrag) on a GPU-composited transform.
        const card = e.currentTarget as HTMLElement;
        const r = card.getBoundingClientRect();
        grabX.current = e.clientX - r.left;
        grabY.current = e.clientY - r.top;
        removeGhost();
        const clone = card.cloneNode(true) as HTMLElement;
        clone.querySelector('.gc-actions-bare')?.remove();
        clone.classList.remove('dragging', 'just-dropped');
        // Match the Sync ghost: opacity .85 (Chrome renders its native image
        // semi-transparently) + the purple border the Sync card shows on hover
        // (.kb-card:hover -> var(--kb-col,#a78bfa)); our clone is a cloneNode so
        // it loses the :hover state, hence we set it explicitly. transition:none
        // + will-change keep the JS-driven moves instant and GPU-composited.
        clone.style.cssText = `position:fixed;left:0;top:0;width:${r.width}px;margin:0;opacity:.85;pointer-events:none;z-index:2147483647;border:1px solid #a5b4fc;border-radius:10px;box-shadow:0 4px 14px rgba(15,23,32,.12);transition:none;will-change:transform;transform:translate3d(${r.left}px,${r.top}px,0)`;
        document.body.appendChild(clone);
        ghostRef.current = clone;
        if (GHOST_HIDE_IMG) { try { e.dataTransfer.setDragImage(GHOST_HIDE_IMG, 0, 0); } catch { /* older browsers */ } }
        const move = (ev: DragEvent) => {
          const g = ghostRef.current; if (!g) return;
          if (ev.clientX === 0 && ev.clientY === 0) return; // ignore the final (0,0)
          g.style.transform = `translate3d(${ev.clientX - grabX.current}px,${ev.clientY - grabY.current}px,0)`;
        };
        docMoveRef.current = move;
        docEndRef.current = endDrag;
        document.addEventListener('dragover', move);
        document.addEventListener('dragend', endDrag);
        document.addEventListener('drop', endDrag);
        setDid(c.id);
      }}
      cardClass={[did === c.id ? 'dragging' : '', jd === c.id ? 'just-dropped' : ''].filter(Boolean).join(' ')}
    />
  );

  // Real lane (a status column, or the Contacts/None column).
  const renderReal = (lane: Lane) => {
    const isContacts = lane.kind === 'contacts';
    const st = lane.status || '';
    const cc = isContacts ? '#94a3b8' : sColor(st);
    const full = surface(groups[lane.key] || []);
    const tot = (groups[lane.key] || []).length;
    const open = exp[lane.key];
    const vis = open ? full : full.slice(0, 15);
    return (
      <div key={lane.key} className="kb-col kb-col-status">
        <div className="kb-hdr">
          {isContacts
            ? <span style={{ color: '#94a3b8', display: 'flex' }}><Ic name="TabUser" size={13} /></span>
            : <div className="kb-hdr-dot" style={{ background: cc }} />}
          <span className="kb-hdr-label" style={isContacts ? { color: '#64748b' } : undefined}>{isContacts ? 'Contacts' : st}</span>
          <span className="kb-hdr-count" style={{ marginLeft: 'auto' }}>{tot}</span>
        </div>
        <div className="kb-cards"
             onDragOver={(e) => { e.preventDefault(); setOc(lane.key); }}
             onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOc(null); }}
             onDrop={(e) => dropTo(isContacts ? 'None' : st, e)}>
          <div className={'kb-drop-line' + (oc === lane.key ? ' visible' : '')} style={{ background: cc }} />
          {vis.length === 0 && !did ? (
            <div style={{ padding: 20, textAlign: 'center', fontSize: 11, color: '#c0c8d0' }}>{searching ? 'No matches' : 'No contacts'}</div>
          ) : vis.map(renderCard)}
          {tot > 15 && !open && (
            <button onClick={() => setExp((p) => ({ ...p, [lane.key]: true }))} style={{ background: 'none', border: 'none', color: '#5a52e0', fontSize: 11, fontWeight: 600, cursor: 'pointer', padding: 8, width: '100%' }}>Show {tot - 15} more</button>
          )}
        </div>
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
           onDragOver={(e) => { e.preventDefault(); setOc(st); }}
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
    <div ref={wrapRef} className="kb-wrap kb-pipeline">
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
