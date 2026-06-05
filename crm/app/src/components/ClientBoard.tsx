// ClientBoard — verbatim port of crm/js/client-board.jsx.
//
// Kanban-style pipeline view for the Contacts page. Five status
// columns (None + New + Warm + Hot + Cold + Closed). Drag any
// card between columns → onChangeStatus(contactId, newStatus).
// Per-column sort cycle (Name → Last Contact → Newest → Score).
// "Show N more" pagination at 15 visible cards per column.
//
// What's preserved verbatim:
//  • .kb-wrap / .kb-col / .kb-hdr / .kb-cards / .kb-card CSS classes
//    from global.css (the original's styles are already there)
//  • HTML5 native drag-and-drop (draggable + setData + onDragOver +
//    onDrop). No external DnD library — same as the original
//  • The "just-dropped" visual flash (1200ms then clears)
//  • Per-column header sort cycle with hover preview
//  • Default per-column sort from KB_DEF (Warm/Cold = lastContact
//    asc so the oldest-contact rises to the top — that's the
//    "needs attention" semantic)

import { useMemo, useState } from 'react';
import { Ic } from './Ic';
import PhI from './PhI';
import { KB_COLS, KB_DEF, KB_SORTS } from '../lib/constants';
import { sColor, sortC } from '../lib/helpers';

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
  contacts: BoardContact[];
  onChangeStatus: (id: string, newStatus: string) => void;
  onClickContact: (c: BoardContact) => void;
}

export default function ClientBoard({ contacts, onChangeStatus, onClickContact }: ClientBoardProps) {
  // did = id being dragged. oc = column the cursor is hovering over
  // during drag. jd = id just dropped (flash). exp = per-column expand.
  const [did, setDid] = useState<string | null>(null);
  const [oc,  setOc]  = useState<string | null>(null);
  const [jd,  setJd]  = useState<string | null>(null);
  const [exp, setExp] = useState<Record<string, boolean>>({});
  // openId = the multi-person card whose member list is expanded inline
  // (one at a time). Mirrors the original kanban's inline group reveal —
  // the +N toggles a slide-down .kb-card-person-list inside the card.
  const [openId, setOpenId] = useState<string | null>(null);
  const [cs,  setCs]  = useState<Record<string, { key: string; dir: 'asc' | 'desc' }>>({
    None: { key: 'newest', dir: 'desc' }, ...KB_DEF,
  });
  const cyc = (col: string) => {
    const keys = KB_SORTS.map((s) => s.key as string);
    const next = (keys.indexOf(cs[col].key) + 1) % keys.length;
    const k = keys[next];
    setCs((p) => ({ ...p, [col]: { key: k, dir: k === 'name' ? 'asc' : 'desc' } }));
  };
  const allCols = ['None', ...KB_COLS];

  // Group by status, sort each group per its column's settings.
  const gr = useMemo(() => {
    const g: Record<string, BoardContact[]> = {};
    allCols.forEach((s) => { g[s] = []; });
    contacts.forEach((c) => {
      const st = c.status || 'None';
      if (g[st]) g[st].push(c);
      else if (g['None']) g['None'].push(c);
    });
    allCols.forEach((s) => {
      const x = cs[s];
      if (x) g[s] = sortC(g[s] as never, x.key, x.dir) as BoardContact[];
    });
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contacts, cs]);

  // When a card was just dropped into this column, surface it at the top.
  const gc = (col: string): BoardContact[] => {
    const c = gr[col] || [];
    if (!jd || !c.find((x) => x.id === jd)) return c;
    const dropped = c.find((x) => x.id === jd)!;
    return [dropped, ...c.filter((x) => x.id !== jd)];
  };

  const handleDrop = (col: string, e: React.DragEvent) => {
    e.preventDefault();
    setOc(null);
    if (did) {
      // "None" column maps to empty status, matching the original.
      const newStatus = col === 'None' ? 'None' : col;
      onChangeStatus(did, newStatus);
      setJd(did);
      setDid(null);
      setTimeout(() => setJd(null), 1200);
    }
  };

  return (
    <div className="kb-wrap">
      {allCols.map((col) => {
        const ac = gc(col);
        const tot = ac.length;
        const ie = exp[col];
        const vis = ie ? ac : ac.slice(0, 15);
        const hm = tot > 15 && !ie;
        const isNone = col === 'None';
        const cc = isNone ? '#94a3b8' : sColor(col);
        const cx = cs[col];
        const cl = KB_SORTS.find((s) => s.key === cx.key)?.label || 'Name';
        return (
          <div key={col} className={'kb-col ' + (isNone ? 'kb-col-nostatus' : 'kb-col-status')}>
            <div className="kb-hdr">
              {isNone
                ? <span style={{ color: '#94a3b8', display: 'flex' }}><Ic name="MinusCircle" size={13} /></span>
                : <div className="kb-hdr-dot" style={{ background: cc }} />}
              <span className="kb-hdr-label" style={isNone ? { color: '#94a3b8' } : undefined}>{isNone ? 'No Status' : col}</span>
              <span className="kb-hdr-count">{tot}</span>
              <div style={{
                display: 'flex', alignItems: 'center', gap: 3,
                marginLeft: 'auto', cursor: 'pointer',
                padding: '2px 4px', borderRadius: 4,
              }}
                onClick={() => cyc(col)}
                onMouseEnter={(e) => {
                  const ksl = e.currentTarget.querySelector('.ksl') as HTMLElement | null;
                  const ksi = e.currentTarget.querySelector('.ksi') as HTMLElement | null;
                  if (ksl) ksl.style.color = '#7c3aed';
                  if (ksi) ksi.style.color = '#7c3aed';
                }}
                onMouseLeave={(e) => {
                  const ksl = e.currentTarget.querySelector('.ksl') as HTMLElement | null;
                  const ksi = e.currentTarget.querySelector('.ksi') as HTMLElement | null;
                  if (ksl) ksl.style.color = '#c0c8d4';
                  if (ksi) ksi.style.color = '#94a3b8';
                }}>
                <span className="ksl" style={{ fontSize: 9, color: '#c0c8d4', fontWeight: 600, letterSpacing: '.3px', transition: 'color .15s' }}>{cl}</span>
                <span className="ksi" style={{ display: 'inline-flex', color: '#94a3b8', transition: 'color .15s' }}><Ic name="Sort" size={11} /></span>
              </div>
            </div>
            <div className="kb-cards"
                 onDragOver={(e) => { e.preventDefault(); setOc(col); }}
                 onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOc(null); }}
                 onDrop={(e) => handleDrop(col, e)}>
              <div className={'kb-drop-line' + (oc === col ? ' visible' : '')} style={{ background: cc }} />
              {vis.length === 0 && !did ? (
                <div style={{ padding: 20, textAlign: 'center', fontSize: 11, color: '#c0c8d0' }}>
                  {isNone ? 'No unassigned contacts' : 'No contacts'}
                </div>
              ) : vis.map((c) => {
                const people = ((c as unknown as { people?: Array<{ id: string; name?: string; role?: string; phone1?: string; phone1Type?: string }> }).people) || [];
                const isGroup = people.length > 1;
                const extra = isGroup ? people.length - 1 : 0;
                const open = openId === c.id;
                const subPeople = people
                  .filter((p) => p.role !== 'Primary')
                  .slice()
                  .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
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
                      {c.source && <span className="kb-card-tag" style={{ background: cc + '14', color: cc }}>{c.source}</span>}
                    </div>
                  )}
                  {isGroup && open && subPeople.length > 0 && (
                    <div className="kb-card-person-list">
                      {subPeople.map((p) => (
                        <div key={p.id} className="kb-card-person"
                             onClick={(e) => { e.stopPropagation(); onClickContact(c); }}>
                          <div style={{ fontSize: 12, fontWeight: 600, color: '#334155', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name || 'Unnamed'}</div>
                          {p.phone1 && <div style={{ fontSize: 11, color: '#94a3b8', display: 'flex', alignItems: 'center', gap: 4, marginTop: 2 }}><PhI type={p.phone1Type} />{p.phone1}</div>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                );
              })}
              {hm && (
                <button
                  onClick={() => setExp((p) => ({ ...p, [col]: true }))}
                  style={{ background: 'none', border: 'none', color: '#5a52e0', fontSize: 11, fontWeight: 600, cursor: 'pointer', padding: 8, width: '100%' }}
                >Show {tot - 15} more</button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
