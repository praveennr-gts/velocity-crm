// DeletePrimaryModal — opens when the user deletes the PRIMARY person
// in a multi-person contact group. Asks them to choose:
//   • Delete just this person → must pick another to promote to Primary
//   • Delete the whole contact + every other person attached
//
// Matches the original at crm/js/detail-page.jsx's DeletePrimaryModal.
// The dual-action UX is necessary because the parent contact requires
// a Primary; you can't just remove the current Primary and orphan it.

import { useEffect, useState } from 'react';
import { Ic } from '../Ic';
import AV from '../AV';
import { TXT, TXTSUB, TXTNAME } from '../../lib/constants';

export interface DeletePrimaryPerson {
  id: string;
  name: string;
  role?: string;
}

export interface DeletePrimaryModalProps {
  primaryName: string;            // current Primary's name (the one being deleted)
  people: DeletePrimaryPerson[];   // all people in the contact group (incl primary)
  onClose: () => void;
  onDeletePerson: (newPrimaryId: string) => void;
  onDeleteContact: () => void;
}

export default function DeletePrimaryModal({
  primaryName, people, onClose, onDeletePerson, onDeleteContact,
}: DeletePrimaryModalProps) {
  const [mounted, setMounted] = useState(false);
  const [mode, setMode] = useState<'person' | 'contact'>('person');
  const [newPrimaryId, setNewPrimaryId] = useState<string>(() => {
    const first = people.find((p) => p.role !== 'Primary');
    return first?.id || '';
  });

  useEffect(() => {
    requestAnimationFrame(() => setMounted(true));
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  const others = people.filter((p) => p.role !== 'Primary');
  const canDeletePerson = others.length > 0 && !!newPrimaryId;

  const confirm = () => {
    if (mode === 'contact') onDeleteContact();
    else if (canDeletePerson) onDeletePerson(newPrimaryId);
  };

  return (
    <div onClick={onClose} style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1500, padding: 24,
      opacity: mounted ? 1 : 0, transition: 'opacity .25s ease-out',
    }}>
      <div onClick={(e) => e.stopPropagation()} style={{
        background: '#fff', borderRadius: 14, width: '100%', maxWidth: 480,
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
        boxShadow: '0 30px 80px rgba(0,0,0,.35)',
        transform: mounted ? 'scale(1)' : 'scale(.96) translateY(-8px)',
        transition: 'transform .3s cubic-bezier(.2,.9,.3,1.05)',
      }}>
        {/* Header — red because destructive */}
        <div style={{
          padding: '14px 18px', background: '#dc2626', color: '#fff',
          display: 'flex', alignItems: 'center', gap: 8,
        }}>
          <Ic name="AlertTriangle" size={16} />
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.3px', textTransform: 'uppercase' }}>
            Delete {mode === 'contact' ? 'Contact' : 'Primary Person'}
          </span>
          <div style={{ flex: 1 }} />
          <div onClick={onClose} style={{ cursor: 'pointer', opacity: .85, display: 'flex', padding: 2 }}>
            <Ic name="X" size={15} />
          </div>
        </div>

        <div style={{ padding: '16px 18px' }}>
          <div style={{ fontSize: 13, color: TXTNAME, fontWeight: 600, marginBottom: 6 }}>
            What should happen to <span style={{ color: '#dc2626' }}>{primaryName}</span>?
          </div>
          <div style={{ fontSize: 12, color: TXTSUB, lineHeight: 1.5, marginBottom: 14 }}>
            This contact has {people.length} people attached. Choose how to delete the Primary —
            you can either keep the contact alive by promoting another person, or delete the whole
            contact and every person on it.
          </div>

          {/* Mode 1: Delete just this person */}
          <div style={{
            border: '1px solid ' + (mode === 'person' ? '#5a52e0' : '#e2e8f0'),
            background: mode === 'person' ? '#f5f3ff' : '#fff',
            borderRadius: 8, padding: 12, marginBottom: 10, cursor: 'pointer',
            transition: 'all .12s',
          }}
            onClick={() => setMode('person')}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <div style={{
                width: 16, height: 16, borderRadius: '50%',
                border: '2px solid ' + (mode === 'person' ? '#5a52e0' : '#cbd5e1'),
                background: mode === 'person' ? '#5a52e0' : 'transparent',
                flexShrink: 0,
              }} />
              <span style={{ fontSize: 12, fontWeight: 700, color: TXTNAME }}>Delete just {primaryName}</span>
            </div>
            <div style={{ fontSize: 11, color: TXTSUB, lineHeight: 1.5, marginBottom: mode === 'person' && others.length > 0 ? 8 : 0 }}>
              Promote another person to Primary so the contact stays alive.
            </div>
            {mode === 'person' && others.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <div style={{ fontSize: 10, color: TXTSUB, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.3px', marginBottom: 6 }}>
                  New Primary
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {others.map((p) => {
                    const isSel = newPrimaryId === p.id;
                    return (
                      <div key={p.id} onClick={(e) => { e.stopPropagation(); setNewPrimaryId(p.id); }} style={{
                        display: 'flex', alignItems: 'center', gap: 8,
                        padding: '6px 8px', borderRadius: 5, cursor: 'pointer',
                        background: isSel ? 'rgba(90,82,224,.10)' : 'transparent',
                      }}>
                        <div style={{
                          width: 14, height: 14, borderRadius: '50%',
                          border: '2px solid ' + (isSel ? '#5a52e0' : '#cbd5e1'),
                          background: isSel ? '#5a52e0' : 'transparent',
                          flexShrink: 0,
                          boxShadow: isSel ? 'inset 0 0 0 2px #fff' : 'none',
                        }} />
                        <AV name={p.name} size={22} />
                        <span style={{ fontSize: 12, color: TXTNAME }}>{p.name}</span>
                        {p.role && <span style={{ fontSize: 10, color: TXTSUB, fontWeight: 500 }}>{p.role}</span>}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {mode === 'person' && others.length === 0 && (
              <div style={{ fontSize: 11, color: '#dc2626', marginTop: 6 }}>
                No other people on this contact — can't promote a new Primary. Use "Delete whole contact" instead.
              </div>
            )}
          </div>

          {/* Mode 2: Delete whole contact */}
          <div style={{
            border: '1px solid ' + (mode === 'contact' ? '#dc2626' : '#e2e8f0'),
            background: mode === 'contact' ? '#fef2f2' : '#fff',
            borderRadius: 8, padding: 12, cursor: 'pointer',
            transition: 'all .12s',
          }}
            onClick={() => setMode('contact')}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <div style={{
                width: 16, height: 16, borderRadius: '50%',
                border: '2px solid ' + (mode === 'contact' ? '#dc2626' : '#cbd5e1'),
                background: mode === 'contact' ? '#dc2626' : 'transparent',
                flexShrink: 0,
              }} />
              <span style={{ fontSize: 12, fontWeight: 700, color: TXTNAME }}>Delete the whole contact</span>
            </div>
            <div style={{ fontSize: 11, color: TXTSUB, lineHeight: 1.5 }}>
              Permanently removes this contact and all {people.length} people (and any activities tied to them). Cannot be undone.
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{
          padding: '12px 18px', display: 'flex', gap: 8, alignItems: 'center',
          borderTop: '1px solid #e2e8f0', background: '#f8fafc',
        }}>
          <div style={{ flex: 1 }} />
          <button onClick={onClose} style={{
            height: 32, padding: '0 14px', borderRadius: 6,
            background: 'transparent', border: '1px solid #d4d4e8', color: TXTNAME,
            fontSize: 12, fontWeight: 600, cursor: 'pointer',
          }}>Cancel</button>
          <button onClick={confirm} disabled={mode === 'person' && !canDeletePerson} style={{
            height: 32, padding: '0 16px', borderRadius: 6,
            background: mode === 'contact' ? '#dc2626' : (canDeletePerson ? '#5a52e0' : '#cbd5e1'),
            border: 'none', color: '#fff',
            fontSize: 12, fontWeight: 700, cursor: (mode === 'contact' || canDeletePerson) ? 'pointer' : 'not-allowed',
            letterSpacing: '.3px',
          }}>
            {mode === 'contact' ? 'Delete Contact' : 'Delete Person'}
          </button>
        </div>
      </div>
    </div>
  );
}
