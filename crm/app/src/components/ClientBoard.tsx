// ClientBoard — the Client Pipeline: the agent's ACTIVE book of business.
//
// Redesigned (was a verbatim all-statuses kanban) to FOCUS on active
// clients — distinct from List/Grid, which browse the full database:
//   • Four active stage columns: New / Warm / Hot / Cold. Drag a card
//     between them → onChangeStatus(id, stage).
//   • A first "lens" column whose dropdown title chooses which off-board
//     segment it shows — Unsorted (No Status) / Closed / Inactive — and
//     which auto-switches to "Search" whenever there's a query (showing
//     matches that aren't already on the board). Drag any of these into a
//     stage to bring them onto the board (intake / reactivate).
//   • Dropping an active card ONTO the lens column opens a Quick-Mode
//     status picker (Closed / Inactive / None, pre-set to the current
//     lens) — the way a client leaves the active board.
//
// Preserved from the original kanban: native HTML5 drag-and-drop, the
// just-dropped flash, per-column sort cycle, "Show N more" pagination,
// and the inline group reveal (.kb-card-person-list).

import { useMemo, useState, useRef, useEffect } from 'react';
import { Ic, ActIc } from './Ic';
import PhI from './PhI';
import Tip from './Tip';
import QuickActions from './QuickActions';
import TagIconBtn from './TagIconBtn';
import { ACTIVE_STATUSES, ACTIVE_THRESHOLDS, ACT_TYPE_TO_KEY, KB_DEF, KB_SORTS } from '../lib/constants';
import { sColor, sortC, fmtD, daysSince } from '../lib/helpers';
import type { ActivityMap, ActivityRow } from './dashboard/ScheduleSection';

interface GroupPerson { id: string; name?: string; role?: string; phone1?: string; phone1Type?: string; company?: string }

type QAKey = 'email' | 'call' | 'tour' | 'meeting' | 'sms' | 'task';

// Most-recent completed activity — mirrors List/Grid/Dashboard getLastAction.
function getLastAction(cid: string, activities?: ActivityMap): ActivityRow | null {
  const ca = activities?.[cid]; if (!ca || !ca.length) return null;
  return [...ca].filter((a) => a.status !== 'planned').sort((a, b) => {
    const at = a.dt || a.d || ''; const bt = b.dt || b.d || '';
    return bt.localeCompare(at);
  })[0] || null;
}

interface BoardContact {
  id: string;
  name: string;
  displayAs?: string;
  company?: string;
  status?: string;
  phone1?: string;
  phone1Type?: string;
  types?: string[];
  source?: string;
  [k: string]: unknown;
}

export interface ClientBoardProps {
  // Base set: filtered by Type/Tags/Source only — ALL statuses, NOT search.
  // The lens column needs the off-board contacts, and search drives it.
  contacts: BoardContact[];
  search?: string;
  onChangeStatus: (id: string, newStatus: string) => void;
  onClickContact: (c: BoardContact) => void;
  // Row-4 footer (Last Action + hover action cluster) — same wiring as Grid.
  activities?: ActivityMap;
  allTags?: string[];
  onQuickAction?: (c: BoardContact, action: QAKey) => void;
  onUpdateTags?: (contactId: string, tags: string[]) => void;
  onAddTag?: (tag: string) => void;
  onEdit?: (c: BoardContact) => void;
  onDelete?: (c: BoardContact) => void;
}

const ACTIVE = ACTIVE_STATUSES as readonly string[];
type Lens = 'unsorted' | 'closed' | 'inactive';
const LENS_OPTS: { key: Lens; label: string }[] = [
  { key: 'unsorted', label: 'Unsorted' },
  { key: 'closed',   label: 'Closed' },
  { key: 'inactive', label: 'Inactive' },
];
// Exit choices when an active card is dropped on the lens column.
const EXIT_OPTS: { label: string; status: string; color: string }[] = [
  { label: 'Closed',   status: 'Closed',   color: sColor('Closed') },
  { label: 'Inactive', status: 'Inactive', color: '#94a3b8' },
  { label: 'None',     status: 'None',     color: '#cbd5e1' },
];

export default function ClientBoard({ contacts, search = '', onChangeStatus, onClickContact, activities, allTags, onQuickAction, onUpdateTags, onAddTag, onEdit, onDelete }: ClientBoardProps) {
  const [did, setDid] = useState<string | null>(null);   // id being dragged
  const [oc,  setOc]  = useState<string | null>(null);   // column under cursor
  const [jd,  setJd]  = useState<string | null>(null);   // just-dropped (flash)
  const [exp, setExp] = useState<Record<string, boolean>>({});
  const [openId, setOpenId] = useState<string | null>(null);   // expanded group card
  const [lens, setLens] = useState<Lens>('unsorted');
  const [lensMenu, setLensMenu] = useState(false);
  const [pendingExit, setPendingExit] = useState<{ id: string; name: string } | null>(null);
  const [cs, setCs] = useState<Record<string, { key: string; dir: 'asc' | 'desc' }>>({ __lens: { key: 'name', dir: 'asc' }, ...KB_DEF });
  const lensMenuRef = useRef<HTMLDivElement | null>(null);

  const q = search.trim().toLowerCase();
  const searching = q.length > 0;
  const effLens: Lens | 'search' = searching ? 'search' : lens;
  const exitDefault = effLens === 'closed' ? 'Closed' : effLens === 'inactive' ? 'Inactive' : 'None';

  useEffect(() => {
    if (!lensMenu) return;
    const h = (e: MouseEvent) => { if (lensMenuRef.current && !lensMenuRef.current.contains(e.target as Node)) setLensMenu(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [lensMenu]);

  const matchQ = (c: BoardContact): boolean => {
    if (!q) return true;
    const nm = (c.displayAs === 'company' && c.company ? c.company : c.name) || '';
    const company = c.company || '';
    const email = (c as { email?: string }).email || '';
    const phone = c.phone1 || '';
    const pm = (((c as { people?: GroupPerson[] }).people) || []).some((p) => (p.name || '').toLowerCase().includes(q) || (p.company || '').toLowerCase().includes(q));
    return nm.toLowerCase().includes(q) || company.toLowerCase().includes(q) || email.toLowerCase().includes(q) || phone.toLowerCase().includes(q) || pm;
  };

  const cyc = (col: string) => {
    const keys = KB_SORTS.map((s) => s.key as string);
    const k = keys[(keys.indexOf(cs[col]?.key || 'name') + 1) % keys.length];
    setCs((p) => ({ ...p, [col]: { key: k, dir: k === 'name' ? 'asc' : 'desc' } }));
  };
  const sortBy = (list: BoardContact[], col: string): BoardContact[] => {
    const x = cs[col]; return x ? (sortC(list as never, x.key, x.dir) as BoardContact[]) : list;
  };

  // Active-column groups (status-grouped; filtered to search matches while searching).
  const activeGroups = useMemo(() => {
    const g: Record<string, BoardContact[]> = {};
    ACTIVE.forEach((s) => { g[s] = []; });
    contacts.forEach((c) => { const st = c.status || ''; if (ACTIVE.includes(st) && matchQ(c)) g[st].push(c); });
    ACTIVE.forEach((s) => { g[s] = sortBy(g[s], s); });
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contacts, cs, q]);

  // Lens column content per the effective mode.
  const lensList = useMemo(() => {
    let list: BoardContact[];
    if (effLens === 'search')        list = contacts.filter((c) => matchQ(c) && !ACTIVE.includes(c.status || ''));
    else if (effLens === 'closed')   list = contacts.filter((c) => (c.status || '') === 'Closed');
    else if (effLens === 'inactive') list = contacts.filter((c) => (c.status || '') === 'Inactive');
    else                             list = contacts.filter((c) => { const s = c.status || ''; return !s || s === 'None'; });
    return sortBy(list, '__lens');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contacts, effLens, q, cs]);

  // Surface a just-dropped card at the top of its (new) column.
  const surface = (list: BoardContact[]): BoardContact[] => {
    if (!jd) return list; const d = list.find((x) => x.id === jd); if (!d) return list; return [d, ...list.filter((x) => x.id !== jd)];
  };

  const dropActive = (col: string, e: React.DragEvent) => {
    e.preventDefault(); setOc(null);
    if (did) { onChangeStatus(did, col); setJd(did); setDid(null); setTimeout(() => setJd(null), 1200); }
  };
  const dropLens = (e: React.DragEvent) => {
    e.preventDefault(); setOc(null);
    if (!did) return;
    const dragged = contacts.find((c) => c.id === did);
    setDid(null);
    // Only active cards trigger the exit picker; dragging an off-board card
    // around within the lens is a no-op.
    if (dragged && ACTIVE.includes(dragged.status || '')) {
      setPendingExit({ id: dragged.id, name: (dragged.displayAs === 'company' && dragged.company ? dragged.company : dragged.name) || 'this contact' });
    }
  };
  const applyExit = (status: string) => {
    if (pendingExit) { onChangeStatus(pendingExit.id, status); setJd(pendingExit.id); setTimeout(() => setJd(null), 1200); }
    setPendingExit(null);
  };

  // ── Shared card renderer (active + lens columns) ──
  const renderCard = (c: BoardContact, accent: string) => {
    const people = (((c as { people?: GroupPerson[] }).people) || []);
    const isGroup = people.length > 1;
    const extra = isGroup ? people.length - 1 : 0;
    const open = openId === c.id;
    const subPeople = people.filter((p) => p.role !== 'Primary').slice().sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    const dName = c.displayAs === 'company' && c.company ? c.company : c.name;
    return (
      <div key={c.id}
           className={'kb-card' + (did === c.id ? ' dragging' : '') + (jd === c.id ? ' just-dropped' : '')}
           draggable
           onDragStart={(e) => { setDid(c.id); e.dataTransfer.setData('text/plain', c.id); }}
           onClick={() => onClickContact(c)}>
        <div className="kb-card-name" style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{dName}</span>
          {isGroup && (
            <span className="kb-card-grp"
                  onClick={(e) => { e.stopPropagation(); setOpenId(open ? null : c.id); }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 1, flexShrink: 0, cursor: 'pointer', fontSize: 11, fontWeight: 600, color: open ? '#8b5cf6' : '#94a3b8', transition: 'color .12s' }}>
              +{extra}
              <span style={{ display: 'inline-flex', alignItems: 'center', transform: open ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }}><Ic name="ChevronDown" size={11} /></span>
            </span>
          )}
        </div>
        <div className="kb-card-sub"><PhI type={c.phone1Type} />{c.phone1}</div>
        {((c.types || []).length > 0 || c.source) && (
          <div className="kb-card-tags">
            {(c.types || []).map((t) => <span key={t} className="kb-card-tag">{t}</span>)}
            {c.source && <span className="kb-card-tag" style={{ background: accent + '14', color: accent }}>{c.source}</span>}
          </div>
        )}
        {/* Row 4 — Last Action (red when overdue) + hover-reveal action cluster (Grid-style). */}
        {(() => {
          const la = getLastAction(c.id, activities);
          const lastStr = la ? la.d : ((c as { lastContact?: string }).lastContact || '');
          const th = ACTIVE_THRESHOLDS[c.status || ''];
          const days = daysSince(la ? la.d : (c as { lastContact?: string }).lastContact);
          const overdue = th != null && days != null && days >= th;
          return (
            <div className="kb-card-foot" style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 5, marginTop: 8, minHeight: 18 }}>
              <span onClick={(e) => { e.stopPropagation(); if (la && ACT_TYPE_TO_KEY[la.t]) onQuickAction?.(c, ACT_TYPE_TO_KEY[la.t] as QAKey); }}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5, minWidth: 0, overflow: 'hidden', fontSize: 11, lineHeight: '18px', color: overdue ? '#dc2626' : '#94a3b8', cursor: la ? 'pointer' : 'default' }}>
                <span style={{ display: 'inline-flex', flexShrink: 0, width: 13, height: 13, color: overdue ? '#dc2626' : '#b0b8c4' }}><ActIc type={la ? la.t : 'Created'} size={13} style={{ color: 'currentColor' }} /></span>
                <span style={{ flexShrink: 0 }}>{lastStr ? fmtD(lastStr) : '—'}</span>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: overdue ? '#dc2626' : '#cbd5e1' }}>{la ? (la.sub || la.t) : 'No activity'}</span>
              </span>
              <div className="kb-card-actions" onClick={(e) => e.stopPropagation()} style={{ position: 'absolute', right: 0, bottom: 0, display: 'flex', alignItems: 'center', gap: 4 }}>
                {onQuickAction && <QuickActions contact={c} onAction={(ct, key) => onQuickAction(ct, key)} />}
                {onUpdateTags && <TagIconBtn contact={c as { id: string; tags?: string[] }} allTags={allTags || []} onUpdate={onUpdateTags} onAddTag={onAddTag} />}
                {onEdit && <Tip text="Edit" pos="top"><button className="aicon" onClick={() => onEdit(c)}><Ic name="Edit" size={13} /></button></Tip>}
                {onDelete && <Tip text="Delete" pos="top"><button className="aicon aicon-danger" onClick={() => onDelete(c)}><Ic name="Trash" size={13} /></button></Tip>}
              </div>
            </div>
          );
        })()}
        {isGroup && open && subPeople.length > 0 && (
          <div className="kb-card-person-list">
            {subPeople.map((p) => (
              <div key={p.id} className="kb-card-person" onClick={(e) => { e.stopPropagation(); onClickContact(c); }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#334155', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name || 'Unnamed'}</div>
                {p.phone1 && <div style={{ fontSize: 11, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}><PhI type={p.phone1Type} />{p.phone1}</div>}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  // ── Shared per-column sort header ──
  const sortHdr = (col: string) => {
    const cl = KB_SORTS.find((s) => s.key === cs[col]?.key)?.label || 'Name';
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: 3, marginLeft: 'auto', cursor: 'pointer', padding: '2px 4px', borderRadius: 4 }}
           onClick={() => cyc(col)}
           onMouseEnter={(e) => { const l = e.currentTarget.querySelector('.ksl') as HTMLElement | null; const i = e.currentTarget.querySelector('.ksi') as HTMLElement | null; if (l) l.style.color = '#7c3aed'; if (i) i.style.color = '#7c3aed'; }}
           onMouseLeave={(e) => { const l = e.currentTarget.querySelector('.ksl') as HTMLElement | null; const i = e.currentTarget.querySelector('.ksi') as HTMLElement | null; if (l) l.style.color = '#c0c8d4'; if (i) i.style.color = '#94a3b8'; }}>
        <span className="ksl" style={{ fontSize: 9, color: '#c0c8d4', fontWeight: 600, letterSpacing: '.3px', transition: 'color .15s' }}>{cl}</span>
        <span className="ksi" style={{ display: 'inline-flex', color: '#94a3b8', transition: 'color .15s' }}><Ic name="Sort" size={11} /></span>
      </div>
    );
  };

  const lensLabel = searching ? 'Search' : (LENS_OPTS.find((o) => o.key === lens)?.label || 'Unsorted');
  const lensVis = surface(lensList).slice(0, exp.__lens ? lensList.length : 15);

  return (
    <div className="kb-wrap">
      {/* ── Lens column: off-board source + exit airlock ── */}
      <div className="kb-col kb-col-nostatus">
        <div className="kb-hdr">
          <span style={{ color: '#94a3b8', display: 'flex' }}><Ic name={searching ? 'Search' : 'Layers'} size={13} /></span>
          <div ref={lensMenuRef} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <span className="kb-hdr-label"
                  onClick={() => { if (!searching) setLensMenu((v) => !v); }}
                  style={{ color: '#64748b', cursor: searching ? 'default' : 'pointer', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              {lensLabel}
              {!searching && <span style={{ display: 'inline-flex', transform: lensMenu ? 'rotate(180deg)' : undefined, transition: 'transform .2s', color: '#94a3b8' }}><Ic name="ChevronDown" size={11} /></span>}
            </span>
            {lensMenu && !searching && (
              <div style={{ position: 'absolute', top: '100%', left: 0, marginTop: 5, zIndex: 100, background: '#fff', border: '1px solid #d4d4e8', borderRadius: 8, boxShadow: '0 10px 24px rgba(0,0,0,.16)', overflow: 'hidden', minWidth: 132 }}>
                {LENS_OPTS.map((o) => (
                  <div key={o.key} onClick={() => { setLens(o.key); setLensMenu(false); }}
                       style={{ padding: '8px 12px', fontSize: 12, cursor: 'pointer', fontWeight: lens === o.key ? 700 : 500, color: lens === o.key ? '#5a52e0' : '#334155', background: lens === o.key ? '#f5f3ff' : '#fff' }}
                       onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }}
                       onMouseLeave={(e) => { e.currentTarget.style.background = lens === o.key ? '#f5f3ff' : '#fff'; }}>
                    {o.label}
                  </div>
                ))}
              </div>
            )}
          </div>
          <span className="kb-hdr-count">{lensList.length}</span>
          {sortHdr('__lens')}
        </div>
        <div className="kb-cards"
             onDragOver={(e) => { e.preventDefault(); setOc('__lens'); }}
             onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOc(null); }}
             onDrop={dropLens}>
          <div className={'kb-drop-line' + (oc === '__lens' ? ' visible' : '')} style={{ background: '#94a3b8' }} />
          {pendingExit && (
            <div style={{ background: '#fff', border: '1px solid #d4d4e8', borderRadius: 8, boxShadow: '0 8px 20px rgba(0,0,0,.14)', padding: 10, marginBottom: 6 }}>
              <div style={{ fontSize: 11, color: '#64748b', marginBottom: 8 }}>Move <b style={{ color: '#334155' }}>{pendingExit.name}</b> to:</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {EXIT_OPTS.map((o) => (
                  <button key={o.status} onClick={() => applyExit(o.status)}
                          style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '6px 8px', border: '1px solid ' + (exitDefault === o.status ? '#5a52e0' : '#e2e8f0'), background: exitDefault === o.status ? '#f5f3ff' : '#fff', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 600, color: '#334155', textAlign: 'left' }}>
                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: o.color, flexShrink: 0 }} />
                    {o.label}
                  </button>
                ))}
                <button onClick={() => setPendingExit(null)} style={{ marginTop: 2, padding: 4, border: 'none', background: 'none', color: '#94a3b8', fontSize: 11, cursor: 'pointer' }}>Cancel</button>
              </div>
            </div>
          )}
          {lensVis.length === 0 && !did && !pendingExit ? (
            <div style={{ padding: 20, textAlign: 'center', fontSize: 11, color: '#c0c8d0' }}>
              {searching ? 'No matches' : effLens === 'closed' ? 'No closed contacts' : effLens === 'inactive' ? 'No inactive contacts' : 'No unsorted contacts'}
            </div>
          ) : lensVis.map((c) => renderCard(c, '#94a3b8'))}
          {lensList.length > 15 && !exp.__lens && (
            <button onClick={() => setExp((p) => ({ ...p, __lens: true }))} style={{ background: 'none', border: 'none', color: '#5a52e0', fontSize: 11, fontWeight: 600, cursor: 'pointer', padding: 8, width: '100%' }}>Show {lensList.length - 15} more</button>
          )}
        </div>
      </div>

      {/* ── Active stage columns ── */}
      {ACTIVE.map((col) => {
        const list = surface(activeGroups[col] || []);
        const tot = (activeGroups[col] || []).length;
        const ie = exp[col];
        const vis = ie ? list : list.slice(0, 15);
        const hm = tot > 15 && !ie;
        const cc = sColor(col);
        return (
          <div key={col} className="kb-col kb-col-status">
            <div className="kb-hdr">
              <div className="kb-hdr-dot" style={{ background: cc }} />
              <span className="kb-hdr-label">{col}</span>
              <span className="kb-hdr-count">{tot}</span>
              {sortHdr(col)}
            </div>
            <div className="kb-cards"
                 onDragOver={(e) => { e.preventDefault(); setOc(col); }}
                 onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOc(null); }}
                 onDrop={(e) => dropActive(col, e)}>
              <div className={'kb-drop-line' + (oc === col ? ' visible' : '')} style={{ background: cc }} />
              {vis.length === 0 && !did ? (
                <div style={{ padding: 20, textAlign: 'center', fontSize: 11, color: '#c0c8d0' }}>{searching ? 'No matches' : 'No contacts'}</div>
              ) : vis.map((c) => renderCard(c, cc))}
              {hm && (
                <button onClick={() => setExp((p) => ({ ...p, [col]: true }))} style={{ background: 'none', border: 'none', color: '#5a52e0', fontSize: 11, fontWeight: 600, cursor: 'pointer', padding: 8, width: '100%' }}>Show {tot - 15} more</button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
