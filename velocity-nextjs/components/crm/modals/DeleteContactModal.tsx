"use client";
// DeleteContactModal — ported verbatim from crm/js/cells.jsx (line 103).
// One component handles all three delete modes:
//   • individual  — single-person contact ("Permanently Delete this Contact?")
//   • secondary   — a non-Primary person inside a group
//   • primary     — the Primary of a group; gets two tabs:
//                     "Delete Group"   → deletes the whole contact
//                     "Delete Contact" → transfer Primary to another person
// Emits an action object via onConfirm; the parent wires it to the API.
// Includes the optional "Also Delete in {provider}" sync checkbox (only
// shown when the record is synced — never in the local-only new app, but
// kept so behavior matches the original exactly).

import { useEffect, useRef, useState } from 'react';
import { Ic } from '../Ic';
import Tip from '../Tip';
import { TXT, TXTSUB, TXTNAME } from '@/lib/crm/constants';

export interface DcPerson {
  id: string;
  name?: string;
  role?: string;
  resourceName?: string;
}
export interface DcContact {
  id: string;
  name?: string;
  syncId?: string;
  resourceName?: string;
  people?: DcPerson[];
}
export type DeleteResult =
  | { action: 'deleteContact'; contactId: string; alsoDeleteRemote: boolean }
  | { action: 'deletePerson'; contactId: string; personId: string; alsoDeleteRemote: boolean; resourceName: string }
  | { action: 'transferPrimary'; contactId: string; oldPrimaryId?: string; newPrimaryId: string };

export interface DeleteContactModalProps {
  contact: DcContact;
  person: DcPerson | null;
  onClose: () => void;
  onConfirm: (r: DeleteResult) => void;
}

export default function DeleteContactModal({ contact, person, onClose, onConfirm }: DeleteContactModalProps) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose && onClose(); } };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);
  const people = (contact && contact.people) || [];
  const isGroup = people.length > 1;
  const mode = !isGroup ? 'individual' : (person && person.role !== 'Primary' ? 'secondary' : 'primary');
  const [tab, setTab] = useState<'delete' | 'transfer'>('delete');
  const initialOthers = ((contact && contact.people) || []).filter((p) => p.role !== 'Primary');
  const [newPrimaryId, setNewPrimaryId] = useState<string | null>(initialOthers.length === 1 ? initialOthers[0].id : null);
  const [primaryMenuOpen, setPrimaryMenuOpen] = useState(false);
  const primaryMenuRef = useRef<HTMLDivElement | null>(null);
  // Default CHECKED (then persists the last choice): deleting in the CRM usually
  // means deleting in the provider too, and forcing a re-check each time is
  // friction + error-prone. A user who unchecks it keeps it unchecked next time.
  const [alsoDelRemote, setAlsoDelRemote] = useState<boolean>(() => { try { const v = localStorage.getItem('alsoDelRemote'); return v === null ? true : v === '1'; } catch { return true; } });
  // Hover preview — mirrors the list-view row checkbox (.tbl-chk:hover .chk-ghost):
  // hovering an UNCHECKED box fades in a faint grey check so it reads as clickable.
  const [chkHover, setChkHover] = useState(false);
  const toggleAlsoDelRemote = () => { setAlsoDelRemote((v) => { const n = !v; try { localStorage.setItem('alsoDelRemote', n ? '1' : '0'); } catch { /* ignore */ } return n; }); };
  const ep = (typeof window !== 'undefined' ? (window as unknown as { emailProvider?: { providerLabel?: () => string } }).emailProvider : undefined);
  const providerName = (ep && ep.providerLabel && ep.providerLabel()) || 'Google';
  const isContactSynced = !!(contact && (contact.syncId || contact.resourceName));
  const isPersonSynced = !!(person && person.resourceName);
  const isSynced = mode === 'secondary' ? isPersonSynced : isContactSynced;
  const showRemoteOpt = isSynced && (mode === 'individual' || mode === 'secondary' || (mode === 'primary' && tab === 'delete'));
  useEffect(() => {
    if (!primaryMenuOpen) return;
    const h = (e: MouseEvent) => { if (primaryMenuRef.current && !primaryMenuRef.current.contains(e.target as Node)) setPrimaryMenuOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [primaryMenuOpen]);
  const primaryName = (people.find((p) => p.role === 'Primary') || {} as DcPerson).name || contact?.name || 'Contact';
  const itemName = mode === 'secondary' ? (person?.name || 'Contact') : primaryName;
  const others = people.filter((p) => p.role !== 'Primary');
  const PERSON_ICON = <svg width="20" height="20" viewBox="0 0 24 24" fill="#fff" stroke="none" style={{ flexShrink: 0 }}><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" /></svg>;
  const GRP_ICON = <svg width="20" height="20" viewBox="0 0 24 24" fill="#fff" stroke="none" style={{ flexShrink: 0 }}><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" /></svg>;
  const title = mode === 'primary' ? (tab === 'transfer' ? 'Delete Contact' : 'Delete Contact Group') : 'Delete Contact';
  const icon = mode === 'primary' && tab === 'delete' ? GRP_ICON : PERSON_ICON;
  const STAR = <Ic name="Star" size={14} style={{ color: 'var(--brand-gold)' }} />;
  const canConfirm = mode !== 'primary' || tab === 'delete' || (tab === 'transfer' && !!newPrimaryId);
  const handleConfirm = () => {
    if (!canConfirm) return;
    const remote = showRemoteOpt && alsoDelRemote;
    if (mode === 'individual') onConfirm({ action: 'deleteContact', contactId: contact.id, alsoDeleteRemote: remote });
    else if (mode === 'secondary') onConfirm({ action: 'deletePerson', contactId: contact.id, personId: person!.id, alsoDeleteRemote: remote, resourceName: person?.resourceName || '' });
    else if (tab === 'delete') onConfirm({ action: 'deleteContact', contactId: contact.id, alsoDeleteRemote: remote });
    else onConfirm({ action: 'transferPrimary', contactId: contact.id, oldPrimaryId: (people.find((p) => p.role === 'Primary') || {} as DcPerson).id, newPrimaryId: newPrimaryId! });
  };
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1200, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', background: 'rgba(0,0,0,.35)', paddingTop: 'max(16px, calc(50vh - 180px))' }} onClick={onClose}>
      <div style={{ width: 400, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'visible' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ background: 'var(--danger)', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 8, borderRadius: '12px 12px 0 0' }}>
          {icon}
          <span style={{ fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '.5px', textTransform: 'uppercase' }}>{title}</span>
          <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2 }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }} onClick={onClose}><Ic name="X" size={15} /></div>
        </div>
        {mode === 'primary' && (
          <div style={{ display: 'flex', borderBottom: '1px solid #b0b8c4', flexShrink: 0 }}>
            {([{ key: 'delete', label: 'Delete Group', icon: <Ic name="Trash" size={13} /> }, { key: 'transfer', label: 'Delete Contact', icon: <Ic name="TabUser" size={13} /> }] as const).map((t, idx, arr) => {
              const a = tab === t.key;
              return (
                <div key={t.key} onClick={() => setTab(t.key)} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '12px 8px', cursor: 'pointer', fontSize: 10, fontWeight: a ? 700 : 600, color: a ? 'var(--danger)' : '#64748b', background: a ? '#fef2f2' : '#eceef2', letterSpacing: '.3px', textTransform: 'uppercase', transition: 'all .15s', borderRight: idx < arr.length - 1 ? '1px solid #b0b8c4' : 'none', gap: 6, lineHeight: 1 }} onMouseEnter={(e) => { if (!a) e.currentTarget.style.background = '#e2e5eb'; }} onMouseLeave={(e) => { if (!a) e.currentTarget.style.background = '#eceef2'; }}>{t.icon}{t.label}</div>
              );
            })}
          </div>
        )}
        <div style={{ padding: '20px 24px', textAlign: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 12 }}>{mode === 'primary' && STAR}<div style={{ fontSize: 12, fontWeight: 700, color: 'var(--danger)', letterSpacing: '.3px' }}>{itemName}</div></div>
          {mode === 'individual' && <><div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5, marginBottom: 10 }}>Move this Contact to the Recycle Bin?</div><div style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic', lineHeight: 1.5 }}>You can restore it for 30 days, then it&rsquo;s permanently deleted.</div></>}
          {mode === 'secondary' && <><div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5, marginBottom: 10 }}>Remove this Contact from the Group?</div><div style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic', lineHeight: 1.5 }}>You can restore it from the Recycle Bin within 30 days.</div></>}
          {mode === 'primary' && tab === 'delete' && <><div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5, marginBottom: 10 }}>Move this Contact Group to the Recycle Bin?</div><div style={{ fontSize: 11, color: '#94a3b8', fontStyle: 'italic', lineHeight: 1.5 }}>You can restore it for 30 days, then it&rsquo;s permanently deleted.</div></>}
          {mode === 'primary' && tab === 'transfer' && (() => {
            const sel = others.find((p) => p.id === newPrimaryId);
            return (
              <>
                <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5, marginBottom: 16 }}>Remove this Contact from the Group?</div>
                <div style={{ textAlign: 'left', maxWidth: 260, margin: '0 auto' }}>
                  <div style={{ fontSize: 12, color: '#64748b', marginBottom: 6, textAlign: 'center' }}>Select New Primary Contact for the Group</div>
                  <div className="fdd" ref={primaryMenuRef} style={{ position: 'relative' }}>
                    <div className={'ftrig' + (primaryMenuOpen ? ' open' : '')} onClick={() => setPrimaryMenuOpen(!primaryMenuOpen)} style={{ cursor: 'pointer' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>
                        {sel ? STAR : <Ic name="TabUser" size={13} style={{ color: '#94a3b8' }} />}
                        <span style={{ fontSize: 12, color: sel ? TXTNAME : '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sel ? sel.name : 'Select'}</span>
                      </div>
                      <Ic name="ChevronDown" size={13} style={{ color: '#94a3b8', flexShrink: 0, transform: primaryMenuOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
                    </div>
                    {primaryMenuOpen && <div className="fmenu">{others.map((p) => <div key={p.id} className="fopt" onClick={() => { setNewPrimaryId(p.id); setPrimaryMenuOpen(false); }} style={{ color: newPrimaryId === p.id ? 'var(--violet)' : TXT, fontWeight: newPrimaryId === p.id ? 600 : 400, display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0, color: '#94a3b8' }}><Ic name="Link" size={12} /></span><span style={{ flex: 1 }}>{p.name || 'Unnamed'}</span>{p.role && p.role !== 'Primary' && <span style={{ fontSize: 10, fontWeight: 600, color: '#94a3b8', flexShrink: 0 }}>{p.role}</span>}</div>)}</div>}
                  </div>
                </div>
              </>
            );
          })()}
          {showRemoteOpt && (
            <div style={{ marginTop: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              {/* Checked (default) = standard checkbox, no nag. UNCHECKED = amber
                  border + an info tip warning the contact will only be Dismissed
                  (kept in the provider). */}
              {/* Relative group keeps box+label centered & fixed; the info badge
                  is positioned ABSOLUTELY to its right so showing/hiding it on
                  toggle never shifts the box/label. */}
              <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                <div onClick={toggleAlsoDelRemote} onMouseEnter={() => setChkHover(true)} onMouseLeave={() => setChkHover(false)} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', userSelect: 'none' }}>
                  <div style={{ width: 16, height: 16, borderRadius: 3, border: '1.5px solid ' + (alsoDelRemote ? '#cbd5e1' : 'var(--warning)'), background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'all .15s' }}>
                    {alsoDelRemote
                      ? <Ic name="Check" size={10} strokeWidth={3.5} style={{ color: 'var(--danger)' }} />
                      : <span style={{ opacity: chkHover ? 1 : 0, transition: 'opacity .15s', display: 'inline-flex' }}><Ic name="Check" size={10} strokeWidth={3.5} style={{ color: '#fca5a5' }} /></span>}
                  </div>
                  <span style={{ fontSize: 12, color: '#64748b', fontWeight: 500 }}>Also Delete in {providerName}</span>
                </div>
                {!alsoDelRemote && (
                  <div style={{ position: 'absolute', left: '100%', top: '50%', transform: 'translateY(-50%)', marginLeft: 8 }}>
                    <Tip
                      pos="top" portal persistent
                      // 'pretty' (not the default 'balance' for long tips) fills
                      // each line to the right edge AND avoids a lone last-line
                      // word (widow); wider maxWidth so it reads as a tidy block.
                      tipStyle={{ maxWidth: 360, textWrap: 'pretty' }}
                      text={`Recommended to select so the contact is deleted in both the CRM and ${providerName}. If unchecked the contact is marked Dismissed so it doesn't display on the Sync Contacts page.`}
                    >
                      {/* Same "i" badge as the Sync-title info icon, in amber. */}
                      <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 17, height: 17, borderRadius: '50%', background: 'var(--warning)', color: '#fff', cursor: 'pointer', fontSize: 11, fontWeight: 700, fontFamily: "'Times New Roman', Georgia, serif", lineHeight: 1, fontStyle: 'italic', userSelect: 'none', paddingTop: 1, boxSizing: 'border-box', transition: 'background .15s' }} onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--amber-600)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--warning)'; }}>i</span>
                    </Tip>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
        <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 12px 12px', padding: '0 20px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <button style={{ height: 32, width: 72, padding: 0, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#a0a8b8', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s' }} onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; }} onClick={onClose}>No</button>
          <button disabled={!canConfirm} style={{ height: 32, width: 72, padding: 0, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid ' + (canConfirm ? '#d4d4e8' : '#eceef3'), background: '#fff', fontSize: 12, fontWeight: 600, color: canConfirm ? '#a0a8b8' : '#cbd5e1', cursor: canConfirm ? 'pointer' : 'not-allowed', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s' }} onMouseEnter={(e) => { if (!canConfirm) return; const danger = tab !== 'transfer' || mode !== 'primary'; e.currentTarget.style.background = danger ? 'var(--danger)' : 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = danger ? 'var(--danger)' : 'var(--primary)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = canConfirm ? '#a0a8b8' : '#cbd5e1'; e.currentTarget.style.borderColor = canConfirm ? '#d4d4e8' : '#eceef3'; }} onClick={handleConfirm}>Yes</button>
        </div>
      </div>
    </div>
  );
}
