// ManageListModal — add / rename / delete entries in a small editable
// list (contact Types, Sources, etc). Ported from crm/js/cells.jsx
// (line 373). The detail-page hero Type/Source dropdowns open this via
// their "Manage" footer.
//
// This port covers the hero use case, which passes NO contacts/contactKey
// (so there's no "reassign N contacts" step) — the delete flow is a simple
// "Delete this <thing>?" confirmation via the shared ConfirmModal. The
// contacts/contactKey props are kept in the signature for parity / future
// reuse, but the reassign dropdown is intentionally omitted here.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ic, type IcName } from '../Ic';
import ConfirmModal from './ConfirmModal';

const PENCIL = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>
);
const TRASH = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 002 2h8a2 2 0 002-2l1-12M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3" /></svg>
);
const CHKICON = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
);
const SLASHCIRCLE = (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><circle cx="12" cy="12" r="10" /><line x1="4.93" y1="4.93" x2="19.07" y2="19.07" /></svg>
);
const ADDPLUS = (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
);

export interface ManageListModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  items: string[];
  onAdd: (val: string) => void;
  onRename: (oldVal: string, newVal: string) => void;
  onDelete: (val: string) => void;
  icon?: IcName | string;
  zIndex?: number;
}

export default function ManageListModal({
  open, onClose, title, items, onAdd, onRename, onDelete, icon, zIndex,
}: ManageListModalProps) {
  const [nv, setNv] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editVal, setEditVal] = useState('');
  const [confirm, setConfirm] = useState<string | null>(null);
  const [addFoc, setAddFoc] = useState(false);
  const [dupMsg, setDupMsg] = useState<'add' | 'edit' | null>(null);
  const addRef = useRef<HTMLDivElement | null>(null);
  const dupTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  // Guard against the open-frame click bleeding through to the backdrop.
  const mounted = useRef(false);
  useEffect(() => {
    if (open) { mounted.current = false; requestAnimationFrame(() => { mounted.current = true; }); }
    return () => { mounted.current = false; };
  }, [open]);
  if (!open) return null;
  const guardClose = () => { if (mounted.current) onClose(); };

  const isDup = (val: string, exclude?: string) => items.some((x) => x !== exclude && x.toLowerCase() === val.trim().toLowerCase());
  const showDup = (loc: 'add' | 'edit') => { if (dupTimer.current) clearTimeout(dupTimer.current); setDupMsg(loc); dupTimer.current = setTimeout(() => setDupMsg(null), 2500); };
  const commitEdit = (oldVal: string, nw: string) => {
    const t = nw.trim();
    if (!t || t === oldVal) { setEditing(null); return; }
    if (isDup(t, oldVal)) { showDup('edit'); return; }
    onRename(oldVal, t); setEditing(null);
  };
  const doAdd = () => {
    const t = nv.trim();
    if (!t) return;
    if (isDup(t)) { showDup('add'); return; }
    onAdd(t); setNv(''); setAddFoc(false);
    const inp = addRef.current?.querySelector('input'); if (inp) inp.blur();
  };
  const cancelEdit = () => setEditing(null);
  const cancelAdd = () => { setNv(''); setAddFoc(false); setDupMsg(null); };
  const doDelete = (item: string) => { onDelete(item); setConfirm(null); };
  const changed = editing && editVal.trim() && editVal.trim() !== editing;
  const singLabel = title.replace('Manage ', '').replace(/s$/, '');
  const placeholderText = 'Add New ' + singLabel;

  const LP = 10; const IG = 12; const MAX_VIS = 8; const ROW_H = 38; const IW = 30;
  const HEADER_H = 49; const FOOTER_H = 52; const FULL_LIST_H = MAX_VIS * ROW_H;
  const FULL_H = HEADER_H + FULL_LIST_H + FOOTER_H;
  const showAddCancel = addFoc || nv;
  const FIELD_S: React.CSSProperties = { display: 'flex', height: 32, background: '#fff', borderRadius: 5, overflow: 'hidden', border: '1px solid #d4d4e8', transition: 'border-color .3s' };
  const ICN_S = (active: boolean): React.CSSProperties => ({ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: IW, cursor: active ? 'pointer' : 'default', color: active ? '#b0b8c8' : '#d4d4e8', transition: 'color .12s', flexShrink: 0 });
  const DUP_STYLE: React.CSSProperties = { position: 'relative', background: '#ef4444', borderRadius: 4, padding: '4px 10px', fontSize: 10, fontWeight: 600, color: '#fff', boxShadow: '0 2px 8px rgba(0,0,0,.15)', lineHeight: 1.3 };
  const DUP_ARR_DN: React.CSSProperties = { position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: -5, borderLeft: '5px solid transparent', borderRight: '5px solid transparent', borderTop: '5px solid #ef4444' };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.35)', display: 'flex', justifyContent: 'center', zIndex: zIndex || 1000, padding: 24 }} onClick={guardClose}>
      <div ref={cardRef} style={{ borderRadius: 12, width: '100%', maxWidth: 274, boxShadow: '0 20px 60px rgba(0,0,0,.2)', display: 'flex', flexDirection: 'column', background: '#fff', alignSelf: 'flex-start', marginTop: `calc(50vh - ${FULL_H / 2}px)` }} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={{ background: '#5a52e0', padding: '16px 18px', display: 'flex', alignItems: 'center', flexShrink: 0, position: 'relative', borderRadius: '12px 12px 0 0', WebkitFontSmoothing: 'antialiased' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Ic name={icon || 'Settings'} size={16} style={{ color: '#fff' }} />
            <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>{title}</span>
          </div>
          <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }}
            onClick={onClose}><Ic name="X" size={15} /></div>
        </div>

        {/* Item list */}
        <div style={{ flex: '1 1 auto', overflowY: 'auto', maxHeight: FULL_LIST_H, background: '#fafbfc' }}>
          {items.map((item, idx) => (
            <div key={item}>
              {editing === item ? (
                <div style={{ padding: LP, background: '#f5f3ff', position: 'relative' }}>
                  <div style={FIELD_S}>
                    <span style={{ ...ICN_S(true), cursor: 'pointer' }} onMouseDown={(e) => e.preventDefault()} onMouseEnter={(e) => { e.currentTarget.style.color = '#5a52e0'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#b0b8c8'; }} onClick={cancelEdit}>{SLASHCIRCLE}</span>
                    <input value={editVal} onChange={(e) => { setEditVal(e.target.value); setDupMsg(null); }} onKeyDown={(e) => { if (e.key === 'Enter') commitEdit(item, editVal); if (e.key === 'Escape') cancelEdit(); }} onBlur={() => { setTimeout(cancelEdit, 150); }} autoFocus style={{ flex: 1, border: 'none', outline: 'none', fontSize: 12, padding: '0 4px', background: 'transparent', color: '#334155', fontFamily: "'Open Sans',sans-serif", minWidth: 0 }} />
                    {changed && <span style={ICN_S(true)} onMouseDown={(e) => e.preventDefault()} onMouseEnter={(e) => { e.currentTarget.style.color = '#5a52e0'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#b0b8c8'; }} onClick={() => commitEdit(item, editVal)}>{CHKICON}</span>}
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', padding: '10px 18px', fontSize: 12, color: '#a0a8b8', gap: IG, transition: 'background .15s, opacity .15s', ...(editing ? { opacity: .45, pointerEvents: 'none' } : {}) }}
                  onMouseDown={() => { if (addFoc || nv) cancelAdd(); }}
                  onMouseEnter={(e) => { if (!editing) { e.currentTarget.style.background = '#f5f3ff'; e.currentTarget.querySelectorAll<HTMLElement>('.ml-ic').forEach((i) => { i.style.opacity = '1'; }); } }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = ''; e.currentTarget.querySelectorAll<HTMLElement>('.ml-ic').forEach((i) => { i.style.opacity = '0'; i.style.color = '#b0b8c8'; }); }}>
                  <span style={{ flex: 1 }}>{item}</span>
                  <span className="ml-ic" style={{ opacity: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#b0b8c8', transition: 'color .12s' }} onMouseEnter={(e) => { e.currentTarget.style.color = '#5a52e0'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#b0b8c8'; }} onClick={() => { setEditing(item); setEditVal(item); setDupMsg(null); cancelAdd(); }}>{PENCIL}</span>
                  <span className="ml-ic" style={{ opacity: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#b0b8c8', transition: 'color .12s' }} onMouseEnter={(e) => { e.currentTarget.style.color = '#ef4444'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#b0b8c8'; }} onClick={() => { setConfirm(item); }}>{TRASH}</span>
                </div>
              )}
              {idx < items.length - 1 && <div style={{ height: 1, background: '#e8eaef' }} />}
            </div>
          ))}
        </div>

        {/* Add-new footer */}
        <div style={{ borderTop: '1px solid #d4d4e8', padding: LP, background: '#e6e9f0', borderRadius: '0 0 12px 12px', position: 'relative', overflow: 'visible', transition: 'opacity .15s', ...(editing ? { opacity: .45, pointerEvents: 'none' } : {}) }}>
          <div ref={addRef} style={FIELD_S}>
            {showAddCancel && !editing && <span style={{ ...ICN_S(true), cursor: 'pointer' }} onMouseEnter={(e) => { e.currentTarget.style.color = '#5a52e0'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#b0b8c8'; }} onClick={() => { cancelAdd(); const inp = addRef.current?.querySelector('input'); if (inp) inp.blur(); }}>{SLASHCIRCLE}</span>}
            <input value={nv} onChange={(e) => { setNv(e.target.value); setDupMsg(null); }} placeholder={addFoc ? '' : placeholderText} onFocus={() => { if (!editing) setAddFoc(true); }} onBlur={() => { if (!nv) setAddFoc(false); }} onKeyDown={(e) => { if (e.key === 'Enter') doAdd(); if (e.key === 'Escape') { cancelAdd(); (e.target as HTMLInputElement).blur(); } }} disabled={!!editing} style={{ flex: 1, border: 'none', outline: 'none', fontSize: 12, padding: showAddCancel && !editing ? '0 4px' : '0 10px', background: '#fff', color: '#334155', fontFamily: "'Open Sans',sans-serif", minWidth: 0 }} />
            {nv.trim() && <span style={{ ...ICN_S(true), cursor: 'pointer' }} onMouseEnter={(e) => { e.currentTarget.style.color = '#5a52e0'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#b0b8c8'; }} onClick={doAdd}>{ADDPLUS}</span>}
          </div>
        </div>
      </div>

      {/* Duplicate-warning tooltip (portaled, points at the card) */}
      {dupMsg && cardRef.current && createPortal((() => {
        const cr = cardRef.current!.getBoundingClientRect();
        return (
          <div style={{ position: 'fixed', left: cr.left + cr.width / 2, top: cr.bottom - FOOTER_H + LP - 6, transform: 'translate(-50%,-100%)', whiteSpace: 'nowrap', pointerEvents: 'none', zIndex: 99999 }}>
            <div style={DUP_STYLE}>Duplicate {singLabel}<div style={DUP_ARR_DN} /></div>
          </div>
        );
      })(), document.body)}

      {/* Delete confirmation */}
      {confirm && (
        <ConfirmModal
          open
          onClose={() => setConfirm(null)}
          onConfirm={() => doDelete(confirm)}
          iconName={icon || 'Trash'}
          title={'Delete ' + singLabel}
          itemName={confirm}
          message={'Delete this ' + singLabel + '?'}
          destructive
        />
      )}
    </div>
  );
}
