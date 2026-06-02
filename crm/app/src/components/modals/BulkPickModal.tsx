// BulkPickModal — single-select picker + explicit confirm for bulk
// Status / Type changes on the contacts list view.
//
// DESIGN NOTE: this is a deliberate enhancement BEYOND the :8000 original
// (which used a lightweight dropdown and applied instantly). Because bulk
// actions affect many contacts at once, we require an explicit
// confirmation. Visual language matches TwoColModal / ConfirmModal
// (purple header, centered "N Contacts" subtitle, Cancel / Apply footer).
import { useEffect, useState } from 'react';
import { Ic, type IcName } from '../Ic';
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
}

export default function BulkPickModal({
  open, onClose, title, iconName, count, options, onApply, applyLabel = 'Apply',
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
        <div style={{ padding: '14px 14px', maxHeight: 340, overflowY: 'auto' }}>
          {options.map((o) => {
            const on = sel === o;
            return (
              <div key={o} onClick={() => setSel(o)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 12px', borderRadius: 7, cursor: 'pointer', background: on ? '#f5f3ff' : 'transparent', transition: 'background .12s' }} onMouseEnter={(e) => { if (!on) e.currentTarget.style.background = '#f7f8fa'; }} onMouseLeave={(e) => { if (!on) e.currentTarget.style.background = 'transparent'; }}>
                <span style={{ width: 16, height: 16, borderRadius: '50%', border: `2px solid ${on ? '#5a52e0' : '#cbd5e1'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'border-color .12s' }}>{on && <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#5a52e0' }} />}</span>
                <span style={{ fontSize: 13, fontWeight: on ? 600 : 400, color: on ? TXTNAME : TXT }}>{o}</span>
              </div>
            );
          })}
        </div>
        <div style={{ borderTop: '1px solid #e6e9f0', background: '#f7f8fb', padding: '12px 16px', display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button onClick={onClose} style={{ height: 34, padding: '0 16px', borderRadius: 6, border: '1px solid #d5d9e2', background: '#fff', fontSize: 12, fontWeight: 600, color: TXT, cursor: 'pointer' }}>Cancel</button>
          <button disabled={!sel} onClick={() => { if (sel) onApply(sel); }} style={{ height: 34, padding: '0 18px', borderRadius: 6, border: 'none', background: sel ? '#5a52e0' : '#c7c3ee', color: '#fff', fontSize: 12, fontWeight: 700, letterSpacing: '.02em', cursor: sel ? 'pointer' : 'default', transition: 'background .15s' }}>{applyLabel}</button>
        </div>
      </div>
    </div>
  );
}
