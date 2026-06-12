"use client";
// SortMenu — compact sort control for the Grid + Client Pipeline toolbars.
// Those views have no column headers of their own (unlike List), so this
// dropdown is how the user picks the sort. It drives the SAME URL-backed
// sort (sortKey / sortDir) the List view uses, so all three stay in sync.
//
// Interaction mirrors the List/dashboard column headers: click a field to
// sort by it (ascending); click the field that's already active to flip the
// direction. The chevron points down for asc and flips up for desc — the
// same convention as the List header arrows.
import { useEffect, useRef, useState } from 'react';
import { Ic } from './Ic';
import Tip from './Tip';
import { TXT, TXTSUB } from '@/lib/crm/constants';

export interface SortOption { key: string; label: string }

export default function SortMenu({
  options, sortKey, sortDir, onChange,
}: {
  options: SortOption[];
  sortKey: string;
  sortDir: 'asc' | 'desc';
  onChange: (key: string, dir: 'asc' | 'desc') => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  const cur = options.find((o) => o.key === sortKey) || options[0];
  const pick = (k: string) => {
    if (k === sortKey) onChange(k, sortDir === 'asc' ? 'desc' : 'asc');
    else onChange(k, 'asc');
    setOpen(false);
  };
  const arrow = (active: boolean) => (
    <span style={{ display: 'inline-flex', transform: sortDir === 'desc' ? 'rotate(180deg)' : '', transition: 'transform .15s', opacity: active ? 1 : 0 }}>
      <Ic name="ChevronDown" size={12} />
    </span>
  );

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <Tip text="Sort" pos="top" disabled={open}>
        <button
          className={'vbtn' + (open ? ' on' : '')}
          onClick={() => setOpen((o) => !o)}
          style={{ width: 'auto', padding: '0 10px', display: 'inline-flex', alignItems: 'center', gap: 5 }}
        >
          <Ic name="Sort" size={13} />
          <span style={{ fontSize: 12, fontWeight: 600 }}>{cur.label}</span>
          {arrow(true)}
        </button>
      </Tip>
      {open && (
        <div style={{
          position: 'absolute', top: '100%', right: 0, marginTop: 6,
          background: '#fff', border: '1px solid #d4d4e8', borderRadius: 8,
          boxShadow: '0 8px 20px rgba(0,0,0,.12)', zIndex: 200, minWidth: 160, overflow: 'hidden',
        }}>
          {options.map((o) => {
            const active = o.key === sortKey;
            return (
              <div key={o.key}
                   onClick={() => pick(o.key)}
                   style={{
                     display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px',
                     cursor: 'pointer', fontSize: 12, color: active ? TXT : TXTSUB,
                     fontWeight: active ? 600 : 400, background: active ? '#f5f3ff' : '#fff',
                     transition: 'background .12s',
                   }}
                   onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }}
                   onMouseLeave={(e) => { e.currentTarget.style.background = active ? '#f5f3ff' : '#fff'; }}>
                <span style={{ flex: 1 }}>{o.label}</span>
                {arrow(active)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
