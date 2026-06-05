// ClientBoard — the Client Pipeline: the agent's ACTIVE book of business.
//
// Cards are the EXACT Grid card (reused GridCard) — same Status / Type /
// Source cells, Last Action, group popover, and hover action cluster — with
// only the avatar omitted (saves vertical space; the column color carries
// the status identity). The board itself focuses on active clients:
//   • Four active stage columns: New / Warm / Hot / Cold (drag to restage).
//   • A first "lens" column whose dropdown shows an off-board segment —
//     Unsorted (No Status) / Closed / Inactive — and auto-switches to Search
//     when there's a query. Drag from here into a stage to bring a contact on.
//   • Dropping an active card onto the lens column opens a Quick-Mode exit
//     picker (Closed / Inactive / None, pre-set to the current lens).

import { useMemo, useState, useRef, useEffect } from 'react';
import { Ic } from './Ic';
import { GridCard, type GridViewProps } from './GridView';
import { ACTIVE_STATUSES, KB_DEF, KB_SORTS } from '../lib/constants';
import { sColor, sortC } from '../lib/helpers';
import type { ContactRow } from './dashboard/ScheduleSection';

interface GroupPerson { id: string; name?: string; company?: string }

const ACTIVE = ACTIVE_STATUSES as readonly string[];
type Lens = 'unsorted' | 'closed' | 'inactive';
const LENS_OPTS: { key: Lens; label: string }[] = [
  { key: 'unsorted', label: 'Unsorted' },
  { key: 'closed',   label: 'Closed' },
  { key: 'inactive', label: 'Inactive' },
];
const EXIT_OPTS: { label: string; status: string; color: string }[] = [
  { label: 'Closed',   status: 'Closed',   color: sColor('Closed') },
  { label: 'Inactive', status: 'Inactive', color: '#94a3b8' },
  { label: 'None',     status: 'None',     color: '#cbd5e1' },
];

// Cards are the reused GridCard, so ClientBoard takes the SAME props GridView
// does (forwarded straight through) plus the pipeline's search query.
export interface ClientBoardProps extends GridViewProps {
  search?: string;
}

export default function ClientBoard(props: ClientBoardProps) {
  const { contacts, search = '', onChangeStatus } = props;
  const [did, setDid] = useState<string | null>(null);   // id being dragged
  const [oc,  setOc]  = useState<string | null>(null);   // column under cursor
  const [jd,  setJd]  = useState<string | null>(null);   // just-dropped (flash)
  const [exp, setExp] = useState<Record<string, boolean>>({});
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

  const matchQ = (c: ContactRow): boolean => {
    if (!q) return true;
    const nm = (c.displayAs === 'company' && c.company ? c.company : c.name) || '';
    const company = (c as { company?: string }).company || '';
    const email = (c as { email?: string }).email || '';
    const phone = (c as { phone1?: string }).phone1 || '';
    const pm = (((c as { people?: GroupPerson[] }).people) || []).some((p) => (p.name || '').toLowerCase().includes(q) || (p.company || '').toLowerCase().includes(q));
    return nm.toLowerCase().includes(q) || company.toLowerCase().includes(q) || email.toLowerCase().includes(q) || phone.toLowerCase().includes(q) || pm;
  };

  const cyc = (col: string) => {
    const keys = KB_SORTS.map((s) => s.key as string);
    const k = keys[(keys.indexOf(cs[col]?.key || 'name') + 1) % keys.length];
    setCs((p) => ({ ...p, [col]: { key: k, dir: k === 'name' ? 'asc' : 'desc' } }));
  };
  const sortBy = (list: ContactRow[], col: string): ContactRow[] => {
    const x = cs[col]; return x ? (sortC(list as never, x.key, x.dir) as ContactRow[]) : list;
  };

  const status = (c: ContactRow) => (c as { status?: string }).status || '';

  const activeGroups = useMemo(() => {
    const g: Record<string, ContactRow[]> = {};
    ACTIVE.forEach((s) => { g[s] = []; });
    contacts.forEach((c) => { const st = status(c); if (ACTIVE.includes(st) && matchQ(c)) g[st].push(c); });
    ACTIVE.forEach((s) => { g[s] = sortBy(g[s], s); });
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contacts, cs, q]);

  const lensList = useMemo(() => {
    let list: ContactRow[];
    if (effLens === 'search')        list = contacts.filter((c) => matchQ(c) && !ACTIVE.includes(status(c)));
    else if (effLens === 'closed')   list = contacts.filter((c) => status(c) === 'Closed');
    else if (effLens === 'inactive') list = contacts.filter((c) => status(c) === 'Inactive');
    else                             list = contacts.filter((c) => { const s = status(c); return !s || s === 'None'; });
    return sortBy(list, '__lens');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contacts, effLens, q, cs]);

  const surface = (list: ContactRow[]): ContactRow[] => {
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
    if (dragged && ACTIVE.includes(status(dragged))) {
      setPendingExit({ id: dragged.id, name: (dragged.displayAs === 'company' && dragged.company ? dragged.company : dragged.name) || 'this contact' });
    }
  };
  const applyExit = (st: string) => {
    if (pendingExit) { onChangeStatus(pendingExit.id, st); setJd(pendingExit.id); setTimeout(() => setJd(null), 1200); }
    setPendingExit(null);
  };

  // Each card is the reused GridCard — avatar hidden, made a drag source.
  const renderCard = (c: ContactRow) => (
    <GridCard
      key={c.id}
      {...props}
      contact={c}
      hideAvatar
      pipeline
      draggable
      onCardDragStart={(e) => { setDid(c.id); e.dataTransfer.setData('text/plain', c.id); }}
      cardClass={[did === c.id ? 'dragging' : '', jd === c.id ? 'just-dropped' : ''].filter(Boolean).join(' ')}
    />
  );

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
    <div className="kb-wrap kb-pipeline">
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
          ) : lensVis.map((c) => renderCard(c))}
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
              ) : vis.map((c) => renderCard(c))}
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
