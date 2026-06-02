// BulkPickModal — single-select picker + explicit confirm for bulk
// Status / Type changes on the contacts list view.
//
// DESIGN NOTE: a deliberate enhancement BEYOND the :8000 original (which
// applied instantly from a dropdown). Bulk actions touch many contacts,
// so we require an explicit confirm.
//
// Styling matches the app's conventions for consistency:
//  • Option rows reuse the `.fopt` class (same height / hover #f5f3ff /
//    horizontal separators as the Status & Type filter dropdowns).
//  • `showStatusDot` renders the SDot colour dot per row (Status), so the
//    body mirrors the Status filter dropdown exactly.
//  • Footer is the app's STANDARD footer: centered Cancel / Apply buttons
//    in the ConfirmModal style (72×32, fill-on-hover).
import { useEffect, useState } from 'react';
import { Ic, type IcName } from '../Ic';
import SDot from '../SDot';
import { TXT, TXTNAME } from '../../lib/constants';

export interface BulkPickModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  iconName?: IcName;
  count: number;
  options: readonly string[] | string[];
  onApply: (value: string) => void;
  applyLabel?: string;
  showStatusDot?: boolean;
}

const CHECK = (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#5a52e0" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
);

export default function BulkPickModal({
  open, onClose, title, iconName, count, options, onApply, applyLabel = 'Apply', showStatusDot,
}: BulkPickModalProps) {
  const [sel, setSel] = useState<string | null>(null);
  useEffect(() => { if (!open) setSel(null); });
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  const label = count + ' Contact' + (count !== 1 ? 's' : '');
  const btnBase: React.CSSProperties = {
    height: 32, width: 80, padding: 0, borderRadius: 6,
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    border: '1px solid #d5d9e2', background: '#fff', fontSize: 12, fontWeight: 600,
    color: TXT, cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s',
  };
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,.35)' }} onClick={onClose}>
      <div style={{ width: 420, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,.2)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ background: '#5a52e0', padding: '16px 18px', display: 'flex', alignItems: 'center', flexShrink: 0, position: 'relative', WebkitFontSmoothing: 'antialiased' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {iconName && <Ic name={iconName} size={15} style={{ color: '#fff' }} />}
            <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>{title}</span>
          </div>
          <span style={{ position: 'absolute', left: 0, right: 0, textAlign: 'center', fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,.85)', pointerEvents: 'none' }}>{label}</span>
          <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s' }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }} onClick={onClose}><Ic name="X" size={15} /></div>
        </div>
        <div style={{ maxHeight: 360, overflowY: 'auto' }}>
          {options.map((o) => {
            const on = sel === o;
            return (
              <div key={o} className="fopt" onClick={() => setSel(o)}>
                {showStatusDot && <SDot status={o} size={12} />}
                <span style={{ flex: 1, color: on ? TXTNAME : TXT, fontWeight: on ? 600 : 400 }}>{o}</span>
                {on && <span style={{ display: 'inline-flex', flexShrink: 0 }}>{CHECK}</span>}
              </div>
            );
          })}
        </div>
        <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 12px 12px', padding: '0 20px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <button
            style={btnBase}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#94a3b8'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = '#94a3b8'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = TXT; e.currentTarget.style.borderColor = '#d5d9e2'; }}
            onClick={onClose}
          >Cancel</button>
          <button
            style={{ ...btnBase, color: sel ? TXT : '#c0c8d4', cursor: sel ? 'pointer' : 'default' }}
            onMouseEnter={(e) => { if (sel) { e.currentTarget.style.background = '#5a52e0'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = '#5a52e0'; } }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = sel ? TXT : '#c0c8d4'; e.currentTarget.style.borderColor = '#d5d9e2'; }}
            onClick={() => { if (sel) onApply(sel); }}
          >{applyLabel}</button>
        </div>
      </div>
    </div>
  );
}
