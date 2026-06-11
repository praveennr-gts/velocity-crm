"use client";
// ManageListModal — add / rename / delete entries in a small editable
// list (contact Types, Sources, Tags, Groups). Ported verbatim from
// crm/js/cells.jsx (ReassignDropdown line 353, ManageListModal line 373).
//
// When `contacts` + `contactKey` are supplied (the Contact Results list
// passes both), deleting an entry that is still in use opens a reassign
// step: single-value axes (Type / Source) offer a ReassignDropdown to move
// the affected contacts onto another value, while multi-value axes (Tags /
// Groups) simply warn it will be removed from N contacts. Omit those props
// (e.g. the detail-page hero) for a plain "Delete this <thing>?" confirm.

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ic, type IcName } from '../Ic';
import ConfirmModal from './ConfirmModal';
import Tip from '../Tip';
import { useDrop } from '@/lib/crm/useDrop';
import { TXTSUB } from '@/lib/crm/constants';

const PENCIL = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" /><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" /></svg>
);
const TRASH = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 002 2h8a2 2 0 002-2l1-12M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3" /></svg>
);
const CHKICON = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
);
const LOCK = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 17a2 2 0 002-2 2 2 0 00-2-2 2 2 0 00-2 2 2 2 0 002 2m6-9a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V10a2 2 0 012-2h1V6a5 5 0 015-5 5 5 0 015 5v2h1m-6-5a3 3 0 00-3 3v2h6V6a3 3 0 00-3-3z" /></svg>
);
const ADDPLUS = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>
);

// Reassign-target picker shown when deleting a single-value Type/Source that
// is still assigned to contacts. Ported from crm/js/cells.jsx (line 353).
function ReassignDropdown({ value, onChange, options, singLabel }: { value: string; onChange: (v: string) => void; options: string[]; singLabel: string }) {
  const r = useRef<HTMLDivElement | null>(null);
  const [o, setO] = useDrop(r);
  const display = value || ('No ' + singLabel);
  const LP = 10; const RH = 34;
  const allItems = [{ v: '', label: 'No ' + singLabel }, ...options.map((x) => ({ v: x, label: x }))];
  const filtered = allItems.filter((item) => item.v !== value);
  return (
    <div ref={r} style={{ position: 'relative', width: '100%', maxWidth: 220, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', height: RH, border: '1px solid #d4d4e8', borderRadius: o ? '5px 5px 0 0' : 5, background: '#fff', cursor: 'pointer', fontSize: 12, color: '#a0a8b8', fontFamily: "'Open Sans',sans-serif", transition: 'border-radius .15s', textAlign: 'left' }} onClick={() => setO(!o)}>
        <span style={{ flex: 1, padding: '0 ' + LP + 'px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{display}</span>
        <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 30, flexShrink: 0, color: '#94a3b8', transition: 'transform .2s', transform: o ? 'rotate(180deg)' : '' }}><Ic name="ChevronDown" size={13} /></span>
      </div>
      {o && (
        <div style={{ position: 'absolute', left: 0, right: 0, top: '100%', background: '#fff', border: '1px solid #d4d4e8', borderTop: 'none', borderRadius: '0 0 5px 5px', zIndex: 10, maxHeight: 209, overflowY: 'auto', boxShadow: '0 4px 12px rgba(0,0,0,.08)' }}>
          {filtered.map((item, idx, arr) => (
            <div key={item.v}>
              <div style={{ display: 'flex', alignItems: 'center', height: RH, padding: '0 ' + LP + 'px', fontSize: 12, color: '#a0a8b8', cursor: 'pointer', transition: 'background .15s' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }} onMouseLeave={(e) => { e.currentTarget.style.background = ''; }} onClick={() => { onChange(item.v); setO(false); }}>{item.label}</div>
              {idx < arr.length - 1 && <div style={{ height: 1, background: '#e8eaef' }} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Which contact field this list manages — drives the "N affected" count and
// whether delete offers a reassign (single-value) or a removal warning (multi).
export type ContactKey = 'source' | 'types' | 'tags' | 'groups';
interface ReassignContact { source?: string | null; types?: string[]; tags?: string[]; groups?: string[] }

export interface ManageListModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  items: string[];
  onAdd: (val: string) => void;
  onRename: (oldVal: string, newVal: string) => void;
  onDelete: (val: string, reassignTo?: string) => void;
  icon?: IcName | string;
  contacts?: ReassignContact[];
  contactKey?: ContactKey;
  // Entries that can't be edited or deleted (e.g. the core client types).
  // They render a muted lock on hover instead of the pencil/trash icons.
  lockedItems?: string[];
  zIndex?: number;
}

export default function ManageListModal({
  open, onClose, title, items, onAdd, onRename, onDelete, icon, contacts, contactKey, lockedItems, zIndex,
}: ManageListModalProps) {
  const [nv, setNv] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editVal, setEditVal] = useState('');
  const [confirm, setConfirm] = useState<string | null>(null);
  const [reassignTo, setReassignTo] = useState('');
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
  const countAffected = (item: string) => {
    if (!contacts || !contactKey) return 0;
    return contacts.filter((c) => contactKey === 'source' ? c.source === item
      : contactKey === 'groups' ? (c.groups || []).includes(item)
      : contactKey === 'tags' ? (c.tags || []).includes(item)
      : (c.types || []).includes(item)).length;
  };
  const doDelete = (item: string) => { onDelete(item, reassignTo); setConfirm(null); setReassignTo(''); };
  const changed = editing && editVal.trim() && editVal.trim() !== editing;
  const singLabel = title.replace('Manage ', '').replace(/s$/, '');
  const placeholderText = 'Add New ' + singLabel;

  const LP = 10; const IG = 12; const MAX_VIS = 8; const ROW_H = 38; const IW = 30;
  const HEADER_H = 49; const FOOTER_H = 52; const FULL_LIST_H = MAX_VIS * ROW_H;
  const FULL_H = HEADER_H + FULL_LIST_H + FOOTER_H;
  const FIELD_S: React.CSSProperties = { display: 'flex', alignItems: 'center', height: 32, background: '#fff', borderRadius: 5, overflow: 'hidden', border: '1px solid #d4d4e8', transition: 'border-color .3s' };
  const ICN_S = (active: boolean): React.CSSProperties => ({ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: IW, cursor: active ? 'pointer' : 'default', color: active ? '#b0b8c8' : '#d4d4e8', transition: 'color .12s', flexShrink: 0 });
  const DUP_STYLE: React.CSSProperties = { position: 'relative', background: 'var(--danger)', borderRadius: 4, padding: '4px 10px', fontSize: 10, fontWeight: 600, color: '#fff', boxShadow: '0 2px 8px rgba(0,0,0,.15)', lineHeight: 1.3 };
  const DUP_ARR_DN: React.CSSProperties = { position: 'absolute', left: '50%', transform: 'translateX(-50%)', bottom: -5, borderLeft: '5px solid transparent', borderRight: '5px solid transparent', borderTop: '5px solid var(--danger)' };

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.35)', display: 'flex', justifyContent: 'center', zIndex: zIndex || 1000, padding: 24 }} onClick={guardClose}>
      <div ref={cardRef} style={{ borderRadius: 12, width: '100%', maxWidth: 230, boxShadow: '0 20px 60px rgba(0,0,0,.2)', display: 'flex', flexDirection: 'column', background: '#fff', alignSelf: 'flex-start', marginTop: `calc(50vh - ${FULL_H / 2}px)` }} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={{ background: 'var(--primary)', padding: '16px 18px', display: 'flex', alignItems: 'center', flexShrink: 0, position: 'relative', borderRadius: '12px 12px 0 0', WebkitFontSmoothing: 'antialiased' }}>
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
        <div style={{ flex: '1 1 auto', overflowY: 'auto', maxHeight: FULL_LIST_H, background: '#fff' }}>
          {items.map((item, idx) => {
            const locked = (lockedItems || []).includes(item);
            return (
            <div key={item}>
              {editing === item ? (
                // Edit-in-place: row keeps its height, the field gets a purple
                // outline (matching ContactForm's active-row treatment). No
                // cancel icon — Escape / blur cancels, the check commits.
                <div style={{ display: 'flex', alignItems: 'center', padding: '10px 18px', gap: IG, background: '#fff', outline: '1px solid var(--primary)', outlineOffset: '-1px', position: 'relative' }}>
                  <input value={editVal} onChange={(e) => { setEditVal(e.target.value); setDupMsg(null); }} onKeyDown={(e) => { if (e.key === 'Enter') commitEdit(item, editVal); if (e.key === 'Escape') cancelEdit(); }} onBlur={() => { setTimeout(cancelEdit, 150); }} autoFocus style={{ flex: 1, border: 'none', outline: 'none', fontSize: 12, padding: 0, background: 'transparent', color: '#334155', fontFamily: "'Open Sans',sans-serif", minWidth: 0 }} />
                  {changed && <span style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#b0b8c8', transition: 'color .12s' }} onMouseDown={(e) => e.preventDefault()} onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--primary)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#b0b8c8'; }} onClick={() => commitEdit(item, editVal)}>{CHKICON}</span>}
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', padding: '10px 18px', fontSize: 12, color: '#a0a8b8', gap: IG, transition: 'background .15s, opacity .15s', ...(editing ? { opacity: .45, pointerEvents: 'none' } : {}) }}
                  onMouseDown={() => { if (addFoc || nv) cancelAdd(); }}
                  onMouseEnter={(e) => { if (!editing) { e.currentTarget.querySelectorAll<HTMLElement>('.ml-ic').forEach((i) => { i.style.opacity = '1'; }); } }}
                  onMouseLeave={(e) => { e.currentTarget.querySelectorAll<HTMLElement>('.ml-ic').forEach((i) => { i.style.opacity = '0'; }); }}>
                  <span style={{ flex: 1 }}>{item}</span>
                  {locked ? (
                    // Core type — not editable/deletable. Muted lock on hover.
                    <Tip text="Not Editable" pos="top" portal wrapStyle={{ display: 'inline-flex', alignItems: 'center' }}>
                      <span className="ml-ic" style={{ opacity: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#cbd5e1', cursor: 'default', transition: 'opacity .15s' }}>{LOCK}</span>
                    </Tip>
                  ) : (
                    // Edit + delete grouped with a tighter gap so edit sits a
                    // hair closer to delete (the row's IG gap stays for text).
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 9 }}>
                      <span className="ml-ic" style={{ opacity: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#b0b8c8', transition: 'color .12s, opacity .15s' }} onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--primary)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#b0b8c8'; }} onClick={() => { setEditing(item); setEditVal(item); setDupMsg(null); cancelAdd(); }}>{PENCIL}</span>
                      <span className="ml-ic" style={{ opacity: 0, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#b0b8c8', transition: 'color .12s, opacity .15s' }} onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--danger)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#b0b8c8'; }} onClick={() => { setConfirm(item); setReassignTo(''); }}>{TRASH}</span>
                    </span>
                  )}
                </div>
              )}
              {idx < items.length - 1 && <div style={{ height: 1, background: '#e8eaef' }} />}
            </div>
            );
          })}
        </div>

        {/* Add-new footer */}
        <div style={{ borderTop: '1px solid #d4d4e8', padding: LP, background: '#e6e9f0', borderRadius: '0 0 12px 12px', position: 'relative', overflow: 'visible', transition: 'opacity .15s', ...(editing ? { opacity: .45, pointerEvents: 'none' } : {}) }}>
          <div ref={addRef} style={FIELD_S}>
            <input value={nv} onChange={(e) => { setNv(e.target.value); setDupMsg(null); }} placeholder={addFoc ? '' : placeholderText} onFocus={() => { if (!editing) setAddFoc(true); }} onBlur={() => { if (!nv) setAddFoc(false); }} onKeyDown={(e) => { if (e.key === 'Enter') doAdd(); if (e.key === 'Escape') { cancelAdd(); (e.target as HTMLInputElement).blur(); } }} disabled={!!editing} style={{ flex: 1, border: 'none', outline: 'none', fontSize: 12, padding: '0 10px', background: '#fff', color: '#334155', fontFamily: "'Open Sans',sans-serif", minWidth: 0 }} />
            {nv.trim() && <span style={{ ...ICN_S(true), cursor: 'pointer' }} onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--primary)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#b0b8c8'; }} onClick={doAdd}>{ADDPLUS}</span>}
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

      {/* Delete confirmation — with reassign step when the entry is in use */}
      {confirm && (() => {
        const cnt = countAffected(confirm);
        const others = items.filter((x) => x !== confirm);
        const isMulti = contactKey === 'groups' || contactKey === 'tags';
        return (
          <ConfirmModal
            open
            zIndex={(zIndex || 1000) + 100}
            onClose={() => { setConfirm(null); setReassignTo(''); }}
            onConfirm={() => doDelete(confirm)}
            iconName={icon || 'Trash'}
            title={'Delete ' + singLabel}
            itemName={confirm}
            message={cnt === 0 ? ('Delete this ' + singLabel + '?') : isMulti ? ('Remove from ' + cnt + ' Contact' + (cnt !== 1 ? 's' : '') + ' & Delete this ' + singLabel + '?') : undefined}
            destructive
          >
            {cnt > 0 && !isMulti && (
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 12, color: TXTSUB, lineHeight: 1.5, marginBottom: 6 }}>Delete this {singLabel}?</div>
                <div style={{ fontSize: 12, color: TXTSUB, lineHeight: 1.5, marginBottom: 8 }}>Update {cnt} {cnt === 1 ? 'Contact' : 'Contacts'} Assigned this {singLabel}</div>
                <ReassignDropdown value={reassignTo} onChange={setReassignTo} options={others} singLabel={singLabel} />
              </div>
            )}
          </ConfirmModal>
        );
      })()}
    </div>
  );
}
