"use client";
// StatusPick — single-select status dropdown used as the Active Clients
// header filter. Ported verbatim from crm/js/dashboard-page.jsx (line 97).
// Styled to blend with the module's dark header bar (dark navy bg, subtle
// border, white text) so it reads as part of the header rather than a
// separate floating control.
//
// "All" is the sentinel that means "any non-blank status from the active
// follow-up set" — used as the default so newly imported leads are
// visible without the user needing to switch filter.
//
// Closed/Inactive are NOT in this dropdown by design — those statuses
// aren't active follow-up targets. The user can still filter for them
// on the List View where the full status set applies.

import { useRef } from 'react';
import { ACTIVE_STATUSES } from '@/lib/crm/constants';
import { useDrop } from '@/lib/crm/useDrop';
import SDot from '@/components/crm/SDot';

export default function StatusPick({
  value, onChange,
}: { value: string; onChange: (s: string) => void }) {
  const r = useRef<HTMLDivElement | null>(null);
  const [o, setO] = useDrop(r);
  const bg = o ? '#1a2029' : '#1f2935';
  const bdr = '#3a4a63';
  const opts = ['All', ...ACTIVE_STATUSES];
  return (
    <div ref={r} style={{ position: 'relative', width: 130, flexShrink: 0 }}>
      <div onClick={() => setO(!o)} style={{
        display: 'flex', alignItems: 'center', gap: 6,
        height: 28, boxSizing: 'border-box', padding: '0 8px 0 10px',
        background: bg, border: '1px solid ' + bdr,
        borderRadius: o ? '5px 5px 0 0' : 5, cursor: 'pointer',
        transition: 'background .15s',
      }}>
        {value !== 'All' && <SDot status={value} size={9} />}
        <span style={{
          fontSize: 11, fontWeight: 600, color: '#fff',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', flex: 1,
        }}>{value === 'All' ? 'All Status' : value}</span>
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,.55)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, transform: o ? 'rotate(180deg)' : 'none', transition: 'transform .15s' }}>
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </div>
      {o && (
        <div style={{
          position: 'absolute', top: '100%', left: 0, right: 0,
          background: '#1a2029', border: '1px solid ' + bdr, borderTop: 'none',
          borderRadius: '0 0 6px 6px', boxShadow: '0 8px 24px rgba(0,0,0,.35)',
          zIndex: 100, overflow: 'hidden',
        }}>
          {opts.filter((s) => s !== value).map((s, i, arr) => (
            <div key={s} onClick={() => { onChange(s); setO(false); }} style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px',
              cursor: 'pointer',
              borderBottom: i < arr.length - 1 ? '1px solid rgba(255,255,255,.12)' : 'none',
              transition: 'background .12s',
            }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,.08)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
              {s !== 'All' && <SDot status={s} size={9} />}
              {s === 'All' && <span style={{ width: 9, height: 9, flexShrink: 0 }} />}
              <span style={{ fontSize: 11, color: 'rgba(255,255,255,.8)' }}>{s === 'All' ? 'All Status' : s}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
