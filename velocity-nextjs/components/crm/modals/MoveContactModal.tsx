"use client";
// MoveContactModal — verbatim port of crm/js/contact-form.jsx
// MoveContactModal (lines 268-326). Renders the New Contact / Join
// Contact flow for moving a person out of a group. Auto-collapses to a
// simple "dissolve" view when the source group has exactly 2 people,
// and shows a new-primary promotion dropdown when the Primary is being
// moved out of a 3+ person group.

import { useEffect, useRef, useState } from 'react';
import { Ic } from '../Ic';
import { TXT, TXTNAME } from '@/lib/crm/constants';
import { CF_STAR, CfLinkSearch, type CfContact } from './cfShared';

export interface MoveContactPerson {
  id: string;
  name: string;
  email?: string;
  phone1?: string;
  role?: string;
}

// Kept for back-compat with existing imports.
export interface MoveContactTarget {
  id: string;
  name: string;
  company?: string;
  displayAs?: string;
  peopleCount?: number;
}

export interface MoveResult {
  action: 'makeStandalone' | 'moveToContact';
  person: MoveContactPerson;
  targetContactId?: string;
  newPrimaryId?: string | null;
}

export interface MoveContactModalProps {
  contact: CfContact;            // source contact (with people[])
  person: MoveContactPerson;     // the person being moved
  contacts: CfContact[];         // all contacts (for the Join search)
  onClose: () => void;
  onConfirm: (r: MoveResult) => void;
}

export default function MoveContactModal({ contact, person, contacts, onClose, onConfirm }: MoveContactModalProps) {
  const [moveMode, setMoveMode] = useState<'standalone' | 'attach'>('standalone');
  const [moveTarget, setMoveTarget] = useState<CfContact | null>(null);
  const [newPrimary, setNewPrimary] = useState<string | null>(null);
  const [primaryMenuOpen, setPrimaryMenuOpen] = useState(false);
  const primaryMenuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose && onClose(); } };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);
  useEffect(() => {
    if (!primaryMenuOpen) return;
    const h = (e: MouseEvent) => { if (primaryMenuRef.current && !primaryMenuRef.current.contains(e.target as Node)) setPrimaryMenuOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [primaryMenuOpen]);
  const people = (contact && contact.people) || [];
  const movingPrimary = person.role === 'Primary';
  const totalPeople = people.length;
  const needsPromotion = movingPrimary && totalPeople > 2;
  const isDissolve = totalPeople === 2;
  const remainingEligible = people.filter((p) => p.id !== person.id && p.role !== 'Primary');
  const otherPerson = people.find((p) => p.id !== person.id);
  const canConfirm = isDissolve || ((moveMode === 'standalone' || (moveMode === 'attach' && moveTarget)) && (!needsPromotion || newPrimary));
  const handleConfirm = () => {
    if (!canConfirm) return;
    if (isDissolve || moveMode === 'standalone') onConfirm({ action: 'makeStandalone', person, newPrimaryId: newPrimary });
    else if (moveTarget) onConfirm({ action: 'moveToContact', person, targetContactId: moveTarget.id, newPrimaryId: newPrimary });
  };
  const HC = '#94a3b8';
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1200, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', background: 'rgba(0,0,0,.35)', paddingTop: 'max(16px, calc(50vh - 160px))' }} onClick={onClose}>
      <div style={{ width: 400, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'visible' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ background: 'var(--primary)', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 8, borderRadius: '12px 12px 0 0' }}>
          <Ic name="LogOut" size={16} style={{ color: '#fff' }} />
          <span style={{ fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '.5px', textTransform: 'uppercase' }}>Move Contact</span>
          <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2 }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }} onClick={onClose}><Ic name="X" size={15} /></div>
        </div>
        {!isDissolve && (
          <div style={{ display: 'flex', borderBottom: '1px solid #b0b8c4', flexShrink: 0 }}>
            {([
              { key: 'standalone', label: 'New Contact', icon: 'TabUser', iconSize: 13, filled: true },
              { key: 'attach', label: 'Join Contact', icon: 'Link', iconSize: 12, filled: false },
            ] as const).map((t, idx, arr) => {
              const a = moveMode === t.key;
              const iconEl = t.filled
                ? <Ic name={t.icon} size={t.iconSize} />
                : <svg width={t.iconSize} height={t.iconSize} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={a ? '2.8' : '2'} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M10 13a5 5 0 007.54.54l3-3a5 5 0 00-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 00-7.54-.54l-3 3a5 5 0 007.07 7.07l1.71-1.71" /></svg>;
              return (
                <div key={t.key} onClick={() => setMoveMode(t.key)} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '12px 8px', cursor: 'pointer', fontSize: 10, fontWeight: a ? 700 : 600, color: a ? 'var(--primary)' : '#64748b', background: a ? '#ede9fe' : '#eceef2', letterSpacing: '.3px', textTransform: 'uppercase', transition: 'all .15s', borderRight: idx < arr.length - 1 ? '1px solid #b0b8c4' : 'none', gap: 6, lineHeight: 1 }} onMouseEnter={(e) => { if (!a) e.currentTarget.style.background = '#e2e5eb'; }} onMouseLeave={(e) => { if (!a) e.currentTarget.style.background = '#eceef2'; }}>{iconEl}{t.label}</div>
              );
            })}
          </div>
        )}
        <div style={{ padding: '20px 24px', textAlign: 'center', boxSizing: 'border-box' }}>
          {isDissolve ? (
            <>
              <div style={{ display: 'inline-block', textAlign: 'left', marginBottom: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}><span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 14, flexShrink: 0 }}>{CF_STAR}</span><div style={{ fontSize: 12, fontWeight: 600, color: HC, letterSpacing: '.3px' }}>{person.name || 'Contact'}</div></div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 14, flexShrink: 0, color: '#94a3b8' }}><Ic name="Link" size={12} /></span><div style={{ fontSize: 12, fontWeight: 600, color: HC, letterSpacing: '.3px' }}>{otherPerson?.name || 'Contact'}</div></div>
              </div>
              <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5 }}>Dissolve Group &amp; Create Two Separate Contacts?</div>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 14 }}>{movingPrimary && CF_STAR}<div style={{ fontSize: 12, fontWeight: 700, color: 'var(--primary)', letterSpacing: '.3px' }}>{person.name || 'Contact'}</div></div>
              {moveMode === 'standalone'
                ? <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.5 }}>Move from this Group &amp; Create a New Contact?</div>
                : <div style={{ textAlign: 'left', maxWidth: 260, margin: '0 auto' }}><div style={{ fontSize: 12, color: '#64748b', marginBottom: 8, textAlign: 'center' }}>Move from this Group to Selected Contact</div><CfLinkSearch contacts={(contacts || []).filter((cc) => cc.id !== contact.id)} onSelect={(cc) => setMoveTarget(cc)} linkContact={moveTarget} onClear={() => setMoveTarget(null)} /></div>}
            </>
          )}
          {needsPromotion && (() => {
            const sel = remainingEligible.find((p) => p.id === newPrimary);
            return (
              <div style={{ textAlign: 'left', maxWidth: 260, margin: '16px auto 0' }}>
                <div style={{ fontSize: 12, color: '#64748b', marginBottom: 6, textAlign: 'center' }}>Select New Primary Contact for the Group</div>
                <div className="fdd" ref={primaryMenuRef} style={{ position: 'relative' }}>
                  <div className={'ftrig' + (primaryMenuOpen ? ' open' : '')} onClick={() => setPrimaryMenuOpen(!primaryMenuOpen)} style={{ cursor: 'pointer' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, overflow: 'hidden', flex: 1 }}>{sel ? CF_STAR : <Ic name="TabUser" size={13} style={{ color: '#94a3b8' }} />}<span style={{ fontSize: 12, color: sel ? TXTNAME : '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sel ? sel.name : 'Select'}</span></div>
                    <Ic name="ChevronDown" size={13} style={{ color: '#94a3b8', flexShrink: 0, transform: primaryMenuOpen ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }} />
                  </div>
                  {primaryMenuOpen && <div className="fmenu">{remainingEligible.map((p) => <div key={p.id} className="fopt" onClick={() => { setNewPrimary(p.id); setPrimaryMenuOpen(false); }} style={{ color: newPrimary === p.id ? 'var(--violet)' : TXT, fontWeight: newPrimary === p.id ? 600 : 400, display: 'flex', alignItems: 'center', gap: 6 }}><span style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0, color: '#94a3b8' }}><Ic name="Link" size={12} /></span><span style={{ flex: 1 }}>{p.name || 'Unnamed'}</span>{p.role && <span style={{ fontSize: 10, fontWeight: 600, color: '#94a3b8', flexShrink: 0 }}>{p.role}</span>}</div>)}</div>}
                </div>
              </div>
            );
          })()}
        </div>
        <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 12px 12px', padding: '0 20px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <button disabled={!canConfirm} style={{ height: 32, width: 96, padding: 0, borderRadius: 6, border: '1px solid ' + (canConfirm ? '#d4d4e8' : '#eceef3'), background: '#fff', fontSize: 11, fontWeight: 600, color: canConfirm ? '#a0a8b8' : '#cbd5e1', cursor: canConfirm ? 'pointer' : 'not-allowed', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s', letterSpacing: '.04em', textTransform: 'uppercase', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} onMouseEnter={(e) => { if (!canConfirm) return; e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = canConfirm ? '#a0a8b8' : '#cbd5e1'; e.currentTarget.style.borderColor = canConfirm ? '#d4d4e8' : '#eceef3'; }} onClick={handleConfirm}>{isDissolve ? 'Move' : (moveMode === 'standalone' ? 'Move' : 'Join')}</button>
        </div>
      </div>
    </div>
  );
}
