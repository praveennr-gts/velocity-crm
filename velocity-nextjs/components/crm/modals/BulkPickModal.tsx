"use client";
// BulkPickModal — bulk Status / Type changes on the contacts list view.
//
// Two modes, same lightweight single-column picker:
//   • single (Status): radio list + one APPLY button.
//   • multi  (Type): checkbox list + APPEND / REPLACE buttons — Type is
//     multi-value, so you can add the selected types to each contact, or
//     replace their types, without the heavier two-column TwoColModal.
// Either mode confirms the multi-contact change with a ConfirmModal.
//
// Rows use the `.fopt` class so height / #f5f3ff hover / separators match
// the Status / Type filter dropdowns.
import { useEffect, useState } from 'react';
import { Ic, type IcName } from '../Ic';
import SDot from '@/components/crm/SDot';
import ConfirmModal from './ConfirmModal';
import { TXT, TXTNAME } from '@/lib/crm/constants';

const CHK = (
  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
);

export interface BulkPickModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  iconName?: IcName;
  count: number;
  options: readonly string[] | string[];
  showStatusDot?: boolean;
  confirmTitle?: string;
  pluralNoun?: string; // noun used in Append/Replace confirm copy (e.g. 'Types')
  // single-select mode (Status)
  onApply?: (value: string) => void;
  applyLabel?: string;
  confirmMessage?: (value: string) => string;
  // multi-select mode (Type) — adds Append / Replace
  multiSelect?: boolean;
  onAppend?: (values: string[]) => void;
  onReplace?: (values: string[]) => void;
}

export default function BulkPickModal({
  open, onClose, title, iconName, count, options, showStatusDot, confirmTitle, pluralNoun,
  onApply, applyLabel = 'Apply', confirmMessage, multiSelect, onAppend, onReplace,
}: BulkPickModalProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const [confirmKind, setConfirmKind] = useState<'apply' | 'append' | 'replace' | null>(null);
  useEffect(() => { if (!open) { setSelected([]); setConfirmKind(null); } });
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  const label = count + ' Contact' + (count !== 1 ? 's' : '');
  const has = selected.length > 0;
  const toggle = (o: string) => {
    if (multiSelect) setSelected((p) => (p.includes(o) ? p.filter((x) => x !== o) : [...p, o]));
    else setSelected([o]);
  };
  const btnStyle: React.CSSProperties = {
    minWidth: 80, padding: '9px 18px', borderRadius: 6, boxSizing: 'border-box',
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1,
    border: '1px solid #d5d9e2', background: '#fff', fontSize: 11, fontWeight: 700,
    letterSpacing: '.04em', textTransform: 'uppercase',
    color: has ? '#a0a8b8' : '#c0c8d4', cursor: has ? 'pointer' : 'default',
    fontFamily: "'Open Sans',sans-serif", transition: 'all .15s',
  };
  const overIn = (e: React.MouseEvent<HTMLButtonElement>) => { if (has) { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; } };
  const overOut = (e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = has ? '#a0a8b8' : '#c0c8d4'; e.currentTarget.style.borderColor = '#d5d9e2'; };

  const noun = pluralNoun || title;
  let confirm: { title: string; message: string; onConfirm: () => void } | null = null;
  if (confirmKind === 'apply' && selected[0]) {
    confirm = { title: confirmTitle || title, message: confirmMessage ? confirmMessage(selected[0]) : `Apply "${selected[0]}" to ${label}?`, onConfirm: () => onApply && onApply(selected[0]) };
  } else if (confirmKind === 'append') {
    confirm = { title: `Add ${noun}`, message: `Add Selected ${noun} to Existing ${noun}?`, onConfirm: () => onAppend && onAppend(selected) };
  } else if (confirmKind === 'replace') {
    confirm = { title: `Replace ${noun}`, message: `Replace Existing ${noun} with Selected ${noun}?`, onConfirm: () => onReplace && onReplace(selected) };
  }

  return (
    <>
      <div style={{ position: 'fixed', inset: 0, zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,.35)' }}>
        <div style={{ width: multiSelect ? 250 : 200, background: '#fff', borderRadius: 12, boxShadow: '0 20px 60px rgba(0,0,0,.2)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ background: 'var(--primary)', padding: '13px 16px', display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, WebkitFontSmoothing: 'antialiased' }}>
            {iconName && <Ic name={iconName} size={15} style={{ color: '#fff' }} />}
            <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>{title}</span>
            <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s' }} onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }} onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }} onClick={onClose}><Ic name="X" size={15} /></div>
          </div>
          <div style={{ maxHeight: 360, overflowY: 'auto' }}>
            {options.map((o) => {
              const on = selected.includes(o);
              return (
                <div key={o} className="fopt" onClick={() => toggle(o)} style={{ paddingLeft: 16 }}>
                  {multiSelect
                    ? <div className={'fchk' + (on ? ' checked' : '')}>{on && CHK}</div>
                    : <span style={{ width: 15, height: 15, borderRadius: '50%', border: '1.5px solid #cbd5e1', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{on && <span style={{ width: 7, height: 7, borderRadius: '50%', background: 'var(--primary)' }} />}</span>}
                  {showStatusDot && <SDot status={o} size={12} />}
                  <span style={{ color: on ? TXTNAME : TXT, fontWeight: on ? 600 : 400 }}>{o}</span>
                </div>
              );
            })}
          </div>
          <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 12px 12px', padding: '0 20px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            {multiSelect ? (
              <>
                <button style={btnStyle} onMouseEnter={overIn} onMouseLeave={overOut} onClick={() => { if (has) setConfirmKind('append'); }}>Append</button>
                <button style={btnStyle} onMouseEnter={overIn} onMouseLeave={overOut} onClick={() => { if (has) setConfirmKind('replace'); }}>Replace</button>
              </>
            ) : (
              <button style={btnStyle} onMouseEnter={overIn} onMouseLeave={overOut} onClick={() => { if (has) setConfirmKind('apply'); }}>{applyLabel}</button>
            )}
          </div>
        </div>
      </div>
      {confirm && (
        <ConfirmModal open zIndex={1300} iconName={iconName} title={confirm.title} itemName={label} message={confirm.message} onClose={() => setConfirmKind(null)} onConfirm={confirm.onConfirm}>
          {showStatusDot && confirmKind === 'apply' && selected[0] && (
            <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <SDot status={selected[0]} size={12} />
              <span style={{ fontSize: 12, fontWeight: 600, color: TXTNAME }}>{selected[0]}</span>
            </div>
          )}
        </ConfirmModal>
      )}
    </>
  );
}
