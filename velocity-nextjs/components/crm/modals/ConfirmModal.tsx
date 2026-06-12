"use client";
// ConfirmModal — generic confirmation dialog. Ported from
// crm/js/cells.jsx (line 77). Same colored header bar pattern as
// DeleteContactModal / DeleteLeadModal, with the destructive vs.
// non-destructive variants swapping the red/purple header.
//
// Used by:
//  • Delete Contact (destructive=true, red header)
//  • Delete Lead (destructive=true, red header — DeleteLeadModal in
//    the original adds an extra "Block Spam" checkbox; that variant
//    will land as a separate component later if/when needed)
//  • Any future "Are you sure?" flow (e.g. archive contact)

import { useEffect, type ReactNode } from 'react';
import { Ic, type IcName } from '../Ic';
import { TXTSUB } from '@/lib/crm/constants';

export interface ConfirmModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  iconName?: IcName | string;
  title: string;
  itemName?: string;
  message?: string;
  destructive?: boolean;
  children?: ReactNode;
  zIndex?: number;
}

export default function ConfirmModal({
  open, onClose, onConfirm, iconName, title, itemName, message, destructive, children, zIndex,
}: ConfirmModalProps) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  const headerBg = destructive ? 'var(--danger)' : 'var(--primary)';
  const noHover  = destructive ? 'var(--primary)' : 'var(--danger)';
  const yesHover = destructive ? 'var(--danger)' : 'var(--primary)';
  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: zIndex ?? 400,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(0,0,0,.35)',
    }} onClick={onClose}>
      <div style={{
        width: 340, background: '#fff', borderRadius: 12,
        boxShadow: '0 20px 60px rgba(0,0,0,.2)',
      }} onClick={(e) => e.stopPropagation()}>
        {/* Colored header — red for destructive, purple otherwise */}
        <div style={{
          background: headerBg, padding: '12px 16px',
          display: 'flex', alignItems: 'center', gap: 8, position: 'relative',
          borderRadius: '12px 12px 0 0', WebkitFontSmoothing: 'antialiased',
        }}>
          {iconName && <Ic name={iconName} size={16} style={{ color: '#fff' }} />}
          <span style={{
            fontSize: 13, fontWeight: 700, color: '#fff',
            letterSpacing: '.5px', textTransform: 'uppercase',
          }}>{title}</span>
          <div style={{
            marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)',
            display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s',
          }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }}
            onClick={onClose}>
            <Ic name="X" size={15} />
          </div>
        </div>

        {/* Body */}
        <div style={{ padding: '28px 20px', textAlign: 'center' }}>
          {itemName && (
            <div style={{
              fontSize: 12, fontWeight: 700,
              color: destructive ? 'var(--danger)' : 'var(--primary)',
              letterSpacing: '.3px', marginBottom: 12,
            }}>{itemName}</div>
          )}
          {message && (
            <div style={{ fontSize: 12, fontWeight: 400, color: TXTSUB, lineHeight: 1.5 }}>{message}</div>
          )}
          {children}
        </div>

        {/* Footer — No / Yes buttons. Hover colors swap so "No"
            takes the safe (non-destructive) intent and "Yes" takes
            the destructive intent (same as the original's logic). */}
        <div style={{
          borderTop: '1px solid #e2e8f0', background: '#eef1f6',
          borderRadius: '0 0 12px 12px', padding: '0 20px',
          height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
        }}>
          <button style={{
            height: 32, width: 72, padding: 0, borderRadius: 6,
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            border: '1px solid #d4d4e8', background: '#fff',
            fontSize: 12, fontWeight: 600, color: '#a0a8b8',
            cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s',
          }}
            onMouseEnter={(e) => { e.currentTarget.style.background = noHover; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = noHover; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; }}
            onClick={onClose}>No</button>
          <button style={{
            height: 32, width: 72, padding: 0, borderRadius: 6,
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            border: '1px solid #d4d4e8', background: '#fff',
            fontSize: 12, fontWeight: 600, color: '#a0a8b8',
            cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s',
          }}
            onMouseEnter={(e) => { e.currentTarget.style.background = yesHover; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = yesHover; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#d4d4e8'; }}
            onClick={onConfirm}>Yes</button>
        </div>
      </div>
    </div>
  );
}
