"use client";
// TwoColModal — two-column "Available / Assigned" picker with inline
// add + delete, and an optional batch mode (Replace / Append) used by
// the contacts bulk bar's Tags button. Ported verbatim from
// crm/js/cells.jsx (TwoColModal, line 182).
//
// Adapted only where the new app differs: the shared ConfirmModal takes
// `iconName` (an Ic name) instead of a raw `icon` node, so the confirm
// dialogs pass `iconName` through while this modal's own header still
// renders the raw `icon` node for a pixel-identical title bar.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Ic, type IcName } from '../Ic';
import Tip from '../Tip';
import ConfirmModal from './ConfirmModal';
import { TXTSUB, TXTNAME } from '@/lib/crm/constants';

export interface TwoColModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  icon?: ReactNode;
  iconName?: IcName | string;
  contactName?: string;
  allItems: string[];
  assigned: string[];
  onToggle?: (item: string) => void;
  onAddNew: (val: string) => void;
  onDelete?: (val: string) => void;
  singularLabel?: string;
  searchPlaceholder?: string;
  newPlaceholder?: string;
  batchMode?: boolean;
  onBulkApply?: (items: string[]) => void;
  onBulkReplace?: (items: string[]) => void;
  zIndex?: number;
}

export default function TwoColModal({
  open, onClose, title, icon, iconName, contactName, allItems, assigned, onToggle,
  onAddNew, onDelete, singularLabel, newPlaceholder, batchMode, onBulkApply, onBulkReplace, zIndex: zIndexProp,
}: TwoColModalProps) {
  const [search, setSearch] = useState('');
  const [newVal, setNewVal] = useState('');
  const [sFoc, setSFoc] = useState(false);
  const [nFoc, setNFoc] = useState(false);
  const [delTarget, setDelTarget] = useState<string | null>(null);
  const [localAssigned, setLocalAssigned] = useState<string[]>([]);
  const [confirmAction, setConfirmAction] = useState<'replace' | 'add' | null>(null);
  const addRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { if (!open) { setSearch(''); setNewVal(''); setSFoc(false); setNFoc(false); setDelTarget(null); setLocalAssigned([]); setConfirmAction(null); } });
  if (!open) return null;
  const curAssigned = batchMode ? localAssigned : assigned;
  const handleToggle = batchMode
    ? (g: string) => setLocalAssigned((p) => (p.includes(g) ? p.filter((x) => x !== g) : [...p, g]))
    : (onToggle || (() => {}));
  const available = allItems.filter((g) => !curAssigned.includes(g));
  const filtered = search ? available.filter((g) => g.toLowerCase().includes(search.toLowerCase())) : available;
  const doAdd = () => { const v = newVal.trim(); if (!v) return; onAddNew(v); if (batchMode && !localAssigned.includes(v)) setLocalAssigned((p) => [...p, v]); setNewVal(''); setNFoc(false); if (addRef.current) { const inp = addRef.current.querySelector('input'); if (inp) inp.blur(); } };
  const ROW_H = 41; const LIST_H = ROW_H * 10; const SBG = 5; const LP = 14;
  const BC = '#d4d4e8'; const P = 22;
  const CHEAD: React.CSSProperties = { fontSize: 11, fontWeight: 600, color: TXTSUB, textTransform: 'uppercase', letterSpacing: '.5px' };
  const INPUT_S: React.CSSProperties = { width: '100%', padding: '7px 10px', border: `1px solid ${BC}`, borderRadius: 5, fontSize: 12, fontWeight: 400, outline: 'none', color: '#334155', fontFamily: "'Open Sans',sans-serif", boxSizing: 'border-box' };
  const IC_CLR = 'var(--icon-indigo)';
  const SEARCH_IC = sFoc ? null : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={IC_CLR} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}><circle cx="10.5" cy="10.5" r="7" /><line x1="21" y1="21" x2="15.5" y2="15.5" /></svg>;
  const PLUS_IC = (nFoc || newVal) ? null : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={IC_CLR} strokeWidth="2" strokeLinecap="round" style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>;
  const SLASHCIRCLE = <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><circle cx="12" cy="12" r="10" /><line x1="4.93" y1="4.93" x2="19.07" y2="19.07" /></svg>;
  const ADDPLUS = <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>;
  const showAddCancel = nFoc || newVal;
  const IW = 30;
  const ADD_ICN_S = (active: boolean): React.CSSProperties => ({ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: IW, cursor: active ? 'pointer' : 'default', color: active ? '#b0b8c4' : '#d4d4e8', transition: 'color .12s', flexShrink: 0 });
  const cancelAdd = () => { setNewVal(''); setNFoc(false); if (addRef.current) { const inp = addRef.current.querySelector('input'); if (inp) inp.blur(); } };
  const TRASH_IC = <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 002 2h8a2 2 0 002-2l1-12M9 7V4a1 1 0 011-1h4a1 1 0 011 1v3" /></svg>;
  const ARROW = <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" /></svg>;
  const XSVG = <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>;
  const itemBase: React.CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, padding: `12px ${LP}px`, background: '#fff', cursor: 'pointer', transition: 'all .15s', fontSize: 12, color: '#a0a8b8', boxShadow: `inset 0 -1px 0 ${BC}, inset 1px 0 0 ${BC}, inset -1px 0 0 ${BC}` };
  const itemFirst: React.CSSProperties = { boxShadow: `inset 0 -1px 0 ${BC}, inset 1px 0 0 ${BC}, inset -1px 0 0 ${BC}, inset 0 1px 0 ${BC}`, borderRadius: '6px 6px 0 0' };
  const itemLast: React.CSSProperties = { borderRadius: '0 0 6px 6px' };
  const itemOnly: React.CSSProperties = { boxShadow: `inset 0 -1px 0 ${BC}, inset 1px 0 0 ${BC}, inset -1px 0 0 ${BC}, inset 0 1px 0 ${BC}`, borderRadius: 6 };
  const itemStyle = (i: number, len: number): React.CSSProperties => { if (len === 1) return itemOnly; if (i === 0) return itemFirst; if (i === len - 1) return itemLast; return {}; };
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: zIndexProp || 300, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,.35)' }} onClick={onClose}>
      <div style={{ width: 580, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,.2)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ background: 'var(--primary)', padding: '16px 18px', display: 'flex', alignItems: 'center', flexShrink: 0, position: 'relative', WebkitFontSmoothing: 'antialiased' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {icon}
            <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>{title}</span>
          </div>
          <span style={{ position: 'absolute', left: 0, right: 0, textAlign: 'center', fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,.85)', pointerEvents: 'none' }}>{contactName}</span>
          <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s' }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }} onClick={onClose}><Ic name="X" size={15} /></div>
        </div>
        <div style={{ display: 'flex' }}>
          <div style={{ flex: 1, background: '#eceef2', padding: 12, borderBottom: `1px solid ${BC}` }}>
            <div style={{ position: 'relative' }}>{SEARCH_IC}<input style={{ ...INPUT_S, paddingLeft: sFoc ? 10 : 26, paddingRight: search ? 26 : 8 }} placeholder={sFoc ? '' : 'Search'} value={search} onChange={(e) => setSearch(e.target.value)} onFocus={() => setSFoc(true)} onBlur={() => setSFoc(false)} />{search && <span style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', cursor: 'pointer', color: '#c0c8d4', display: 'inline-flex', transition: 'color .15s' }} onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--danger)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#c0c8d4'; }} onMouseDown={(e) => { e.preventDefault(); setSearch(''); setSFoc(false); const inp = (e.currentTarget.parentElement?.querySelector('input')) as HTMLInputElement | null; if (inp) inp.blur(); }}><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg></span>}</div>
          </div>
          <div style={{ width: 1, background: BC, flexShrink: 0 }} />
          <div style={{ flex: 1, background: '#eceef2', padding: 12, borderBottom: `1px solid ${BC}` }}>
            <div ref={addRef} style={{ position: 'relative' }}>{PLUS_IC}
              <div style={{ display: 'flex', height: 32, background: '#fff', borderRadius: 5, overflow: 'hidden', border: `1px solid ${BC}`, transition: 'border-color .3s' }}>
                {showAddCancel && <span style={{ ...ADD_ICN_S(true), cursor: 'pointer' }} onMouseDown={(e) => e.preventDefault()} onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--primary)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#b0b8c4'; }} onClick={() => { cancelAdd(); }}>{SLASHCIRCLE}</span>}
                <input style={{ flex: 1, border: 'none', outline: 'none', fontSize: 12, padding: showAddCancel ? '0 4px' : '0 10px', paddingLeft: (!nFoc && !newVal) ? 26 : showAddCancel ? 4 : 10, background: '#fff', color: '#334155', fontFamily: "'Open Sans',sans-serif", minWidth: 0 }} value={newVal} onChange={(e) => setNewVal(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') doAdd(); if (e.key === 'Escape') { cancelAdd(); } }} onFocus={() => setNFoc(true)} onBlur={() => { if (!newVal) setNFoc(false); }} placeholder={nFoc ? '' : newPlaceholder || 'New'} />
                {newVal.trim() && <span style={{ ...ADD_ICN_S(true), cursor: 'pointer' }} onMouseDown={(e) => e.preventDefault()} onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--primary)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#b0b8c4'; }} onClick={doAdd}>{ADDPLUS}</span>}
              </div>
            </div>
          </div>
        </div>
        <div style={{ display: 'flex' }}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <div style={{ padding: `${P - 4}px ${P}px ${P - 10}px ${P}px` }}><div style={CHEAD}>Available</div></div>
            <div className="tcm-list" style={{ overflowY: 'auto', height: LIST_H + P, padding: `0 ${P - SBG}px ${P}px ${P}px`, scrollbarGutter: 'stable' }}>
              {filtered.map((g, i) => (
                <div key={g} style={{ ...itemBase, ...itemStyle(i, filtered.length), position: 'relative' }} onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; (e.currentTarget.querySelector('.tcm-arrow') as HTMLElement).style.color = 'var(--primary)'; const del = e.currentTarget.querySelector('.tcm-del') as HTMLElement | null; if (del) del.style.opacity = '1'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; (e.currentTarget.querySelector('.tcm-arrow') as HTMLElement).style.color = '#cbd5e1'; const del = e.currentTarget.querySelector('.tcm-del') as HTMLElement | null; if (del) del.style.opacity = '0'; }} onClick={() => handleToggle(g)}>
                  {onDelete && <span className="tcm-del" style={{ position: 'absolute', left: -P / 2 + 1, top: '50%', transform: 'translate(-50%,-50%)', opacity: 0, color: '#c0c8d4', display: 'inline-flex', transition: 'all .15s', cursor: 'pointer', padding: 2, borderRadius: 3 }} onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--danger)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#c0c8d4'; }} onClick={(e) => { e.stopPropagation(); setDelTarget(g); }}>{TRASH_IC}</span>}
                  <span style={{ flex: 1 }}>{g}</span>
                  <span className="tcm-arrow" style={{ color: '#cbd5e1', display: 'inline-flex', transition: 'color .15s' }}>{ARROW}</span>
                </div>
              ))}
              {filtered.length === 0 && available.length > 0 && <div style={{ fontSize: 12, color: TXTSUB, padding: '12px 0' }}>No Matches</div>}
              {available.length === 0 && <div style={{ fontSize: 12, color: TXTSUB, padding: '12px 0' }}>All Assigned</div>}
            </div>
          </div>
          <div style={{ width: 1, background: BC, flexShrink: 0 }} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <div style={{ padding: `${P - 4}px ${P}px ${P - 10}px ${P}px` }}><div style={CHEAD}>Assigned</div></div>
            <div className="tcm-list" style={{ overflowY: 'auto', height: LIST_H + P, padding: `0 ${P - SBG}px ${P}px ${P}px`, scrollbarGutter: 'stable' }}>
              {curAssigned.map((g, i) => (
                <div key={g} style={{ ...itemBase, background: '#f9f8fd', ...itemStyle(i, curAssigned.length) }} onMouseEnter={(e) => { (e.currentTarget.querySelector('.tcm-x') as HTMLElement).style.color = '#64748b'; }} onMouseLeave={(e) => { (e.currentTarget.querySelector('.tcm-x') as HTMLElement).style.color = '#cbd5e1'; }} onClick={() => handleToggle(g)}>
                  <span style={{ flex: 1 }}>{g}</span>
                  <span className="tcm-x" style={{ color: '#cbd5e1', display: 'inline-flex', transition: 'color .15s' }}>{XSVG}</span>
                </div>
              ))}
              {curAssigned.length === 0 && <div style={{ fontSize: 12, color: TXTSUB, padding: '12px 0' }}>None Assigned</div>}
            </div>
          </div>
        </div>
        {batchMode && (
          <div style={{ borderTop: '1px solid #d4d4e8', background: '#e6e9f0', borderRadius: '0 0 12px 12px', padding: '0 20px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            <Tip text={`Replace Existing ${title}`} pos="top"><button style={{ height: 34, padding: '0 18px', borderRadius: 5, border: '1px solid #d4d4e8', background: '#f9fafb', fontSize: 11, fontWeight: 600, letterSpacing: '.04em', color: '#a0a8b8', cursor: localAssigned.length ? 'pointer' : 'default', transition: 'all .15s', opacity: localAssigned.length ? 1 : .45 }} onMouseEnter={(e) => { if (localAssigned.length) { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; } }} onMouseLeave={(e) => { e.currentTarget.style.background = '#f9fafb'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; }} onClick={() => { if (localAssigned.length) setConfirmAction('replace'); }}>REPLACE</button></Tip>
            <Tip text={`Add to Existing ${title}`} pos="top"><button style={{ height: 34, padding: '0 18px', borderRadius: 5, border: '1px solid #d4d4e8', background: '#f9fafb', fontSize: 11, fontWeight: 600, letterSpacing: '.04em', color: '#a0a8b8', cursor: localAssigned.length ? 'pointer' : 'default', transition: 'all .15s', opacity: localAssigned.length ? 1 : .45 }} onMouseEnter={(e) => { if (localAssigned.length) { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; } }} onMouseLeave={(e) => { e.currentTarget.style.background = '#f9fafb'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; }} onClick={() => { if (localAssigned.length) setConfirmAction('add'); }}>APPEND</button></Tip>
          </div>
        )}
      </div>
      {delTarget && <ConfirmModal open={!!delTarget} onClose={() => setDelTarget(null)} onConfirm={() => { onDelete?.(delTarget); setDelTarget(null); }} iconName={iconName} zIndex={(zIndexProp || 300) + 100} title={`Delete ${singularLabel}`} itemName={delTarget} message={`Remove All Assigned Contacts & Delete This ${singularLabel}?`} destructive />}
      {confirmAction === 'replace' && <ConfirmModal open onClose={() => setConfirmAction(null)} onConfirm={() => { if (onBulkReplace) { onBulkReplace(localAssigned); onClose(); } }} iconName={iconName} zIndex={(zIndexProp || 300) + 100} title={`Replace ${title}`} itemName={contactName} message={`Replace Existing ${title} with Selected ${title}?`} />}
      {confirmAction === 'add' && <ConfirmModal open onClose={() => setConfirmAction(null)} onConfirm={() => { if (onBulkApply) { onBulkApply(localAssigned); onClose(); } }} iconName={iconName} zIndex={(zIndexProp || 300) + 100} title={`Add ${title}`} itemName={contactName} message={`Add Selected ${title} to Existing ${title}?`} />}
    </div>
  );
}
