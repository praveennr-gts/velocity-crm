// BulkPickModal — single-select picker + explicit confirm for bulk
// Status / Type changes on the contacts list view.
//
// DESIGN NOTE: a deliberate enhancement BEYOND the :8000 original (which
// applied instantly from a dropdown). Bulk actions touch many contacts,
// so the flow mirrors the Tags batch flow: pick a value, Apply, then a
// final ConfirmModal confirms the multi-contact change.
//
// Row styling matches the Status / Type filter dropdowns: each row uses
// the `.fopt` class (height / #f5f3ff hover / horizontal separators),
// a radio on the left, then the SDot colour dot (Status only) + label,
// all left-justified. Footer is the app's standard centered Cancel /
// Apply buttons (ConfirmModal style).
import { useEffect, useState } from 'react';
import { Ic, type IcName } from '../Ic';
import SDot from '../SDot';
import ConfirmModal from './ConfirmModal';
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
  confirmTitle?: string;
  confirmMessage?: (value: string) => string;
}

export default function BulkPickModal({
  open, onClose, title, iconName, count, options, onApply, applyLabel = 'Apply',
  showStatusDot, confirmTitle, confirmMessage,
}: BulkPickModalProps) {
  const [sel, setSel] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  useEffect(() => { if (!open) { setSel(null); setConfirmOpen(false); } });
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  const label = count + ' Contact' + (count !== 1 ? 's' : '');
  const btnBase: React.CSSProperties = {
    height: 32, minWidth: 80, padding: '0 16px', borderRadius: 6,
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    border: '1px solid #d5d9e2', background: '#fff', fontSize: 11, fontWeight: 700,
    letterSpacing: '.04em', textTransform: 'uppercase',
    color: TXT, cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s',
  };
  return (
    <>
      <div style={{ position: 'fixed', inset: 0, zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,.35)' }} onClick={onClose}>
        <div style={{ width: 340, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,.2)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
          <div style={{ background: '#5a52e0', padding: '16px 18px', display: 'flex', alignItems: 'center', flexShrink: 0, position: 'relative', WebkitFontSmoothing: 'antialiased' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {iconName && <Ic name={iconName} size={15} style={{ color: '#fff' }} />}
              <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>{title}</span>
            </div>
            <span style={{ position: 'absolute', left: 0, right: 0, textAlign: 'center', fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,.85)', pointerEvents: 'none' }}>{label}</span>
            <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s' }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }} onClick={onClose}><Ic name="X" size={15} /></div>
          </div>
          {/* Rows left-aligned in a shrink-to-fit column; the column is
              centered as a group, so the radios line up vertically while
              the whole block sits centered in the modal. */}
          <div style={{ maxHeight: 360, overflowY: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '6px 0' }}>
            <div style={{ width: 'fit-content', minWidth: 150 }}>
              {options.map((o) => {
                const on = sel === o;
                return (
                  <div key={o} className="fopt" onClick={() => setSel(o)} style={{ width: '100%' }}>
                    <span style={{ width: 15, height: 15, borderRadius: '50%', border: `1.5px solid ${on ? '#5a52e0' : '#cbd5e1'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'border-color .12s' }}>{on && <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#5a52e0' }} />}</span>
                    {showStatusDot && <SDot status={o} size={12} />}
                    <span style={{ color: on ? TXTNAME : TXT, fontWeight: on ? 600 : 400 }}>{o}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 12px 12px', padding: '0 20px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <button
              style={{ ...btnBase, color: sel ? TXT : '#c0c8d4', cursor: sel ? 'pointer' : 'default' }}
              onMouseEnter={(e) => { if (sel) { e.currentTarget.style.background = '#5a52e0'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = '#5a52e0'; } }}
              onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = sel ? TXT : '#c0c8d4'; e.currentTarget.style.borderColor = '#d5d9e2'; }}
              onClick={() => { if (sel) setConfirmOpen(true); }}
            >{applyLabel}</button>
          </div>
        </div>
      </div>
      {confirmOpen && sel && (
        <ConfirmModal
          open
          zIndex={1300}
          iconName={iconName}
          title={confirmTitle || title}
          itemName={label}
          message={confirmMessage ? confirmMessage(sel) : `Apply "${sel}" to ${label}?`}
          onClose={() => setConfirmOpen(false)}
          onConfirm={() => onApply(sel)}
        />
      )}
    </>
  );
}
