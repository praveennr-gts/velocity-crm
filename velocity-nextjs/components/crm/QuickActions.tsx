"use client";
// QuickActions — row action launcher popover. Ported from
// crm/js/activity.jsx (line 4-6). Click opens a small purple-header
// floating menu with Email / Call / Tour / Meeting / Text / Task
// rows. Picking one fires onAction(contact, key) — the parent
// decides whether to open ActivityModal, EmailComposer, etc.
//
// What's preserved:
//  • Button toggles between Activity lightning icon and X (close)
//    when the menu is open — same `aicon-x-open` class
//  • Menu uses position:fixed with explicit top/right (or
//    bottom/right for flip-up) computed from the button's
//    bounding rect — same logic as the original
//  • Hover bold-on-row + brand-purple tint
//  • Closes on outside click (useDrop) and on action pick

import { useRef, useState, type ReactNode } from 'react';
import { Ic, ActIc } from './Ic';
import Tip from './Tip';
import { useDrop } from '@/lib/crm/useDrop';
import { TXT } from '@/lib/crm/constants';

interface QuickAct {
  key: 'email' | 'call' | 'tour' | 'meeting' | 'sms' | 'task';
  label: string;
  icon: () => ReactNode;
}
const QUICK_ACTS: QuickAct[] = [
  { key: 'email',   label: 'Email',   icon: () => <ActIc type="Email"   size={13} style={{ color: '#94a3b8' }} /> },
  { key: 'call',    label: 'Call',    icon: () => <ActIc type="Call"    size={13} style={{ color: '#94a3b8' }} /> },
  { key: 'tour',    label: 'Tour',    icon: () => <ActIc type="Tour"    size={13} style={{ color: '#94a3b8' }} /> },
  { key: 'meeting', label: 'Meeting', icon: () => <ActIc type="Meeting" size={13} style={{ color: '#94a3b8' }} /> },
  { key: 'sms',     label: 'Text',    icon: () => <ActIc type="Text"    size={13} style={{ color: '#94a3b8' }} /> },
  { key: 'task',    label: 'Task',    icon: () => <Ic name="CheckSquare" size={13} style={{ color: '#94a3b8' }} /> },
];

export default function QuickActions<T extends { id: string }>({
  contact, onAction,
}: { contact: T; onAction: (c: T, key: QuickAct['key']) => void }) {
  const r = useRef<HTMLDivElement | null>(null);
  const [o, setO] = useDrop(r);
  const [pos, setPos] = useState<React.CSSProperties>({});
  const doOpen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!o && r.current) {
      const rect = r.current.getBoundingClientRect();
      const flipUp = rect.bottom + 300 > window.innerHeight;
      if (flipUp) {
        setPos({ bottom: window.innerHeight - rect.bottom, right: window.innerWidth - rect.left + 4 });
      } else {
        setPos({ top: rect.top, right: window.innerWidth - rect.left + 4 });
      }
    }
    setO(!o);
  };
  const ACT_IC = (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
  return (
    <div ref={r} style={{ position: 'relative', display: 'inline-block' }}>
      <Tip text="Actions" pos="top" portal disabled={o}>
        <button className={'aicon aicon-act' + (o ? ' aicon-x-open' : '')} onClick={doOpen}>
          {o ? <Ic name="X" size={13} /> : <Ic name="Activity" size={13} />}
        </button>
      </Tip>
      {o && (
        <div style={{
          position: 'fixed', ...pos,
          background: '#fff', borderRadius: 10,
          boxShadow: '0 12px 32px rgba(0,0,0,.15), 0 0 0 1px rgba(var(--primary-rgb),.08)',
          filter: 'drop-shadow(0 6px 10px rgba(0,0,0,.18))',
          zIndex: 200, width: 130, overflow: 'hidden',
        }} onClick={(e) => e.stopPropagation()}>
          <div style={{
            background: 'var(--primary)', padding: '10px 14px',
            display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0,
          }}>
            {ACT_IC}
            <span style={{ fontSize: 11, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>Actions</span>
          </div>
          <div>
            {QUICK_ACTS.map((a, idx) => (
              <div key={a.key} style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px',
                cursor: 'pointer', fontSize: 12, fontWeight: 400, color: TX_FALLBACK,
                transition: 'all .15s',
                borderBottom: idx < QUICK_ACTS.length - 1 ? '1px solid #e8eaef' : 'none',
              }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; e.currentTarget.style.fontWeight = '600'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = ''; e.currentTarget.style.fontWeight = '400'; }}
                onClick={() => { onAction(contact, a.key); setO(false); }}>
                {a.icon()}{a.label}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Local alias to avoid an unused-import lint when TXT is the same value.
const TX_FALLBACK = TXT;
