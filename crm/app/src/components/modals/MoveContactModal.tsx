// MoveContactModal — moves a sub-person out of their current parent
// contact. Two destinations:
//   • "Make standalone"  → creates a new parent contact whose primary
//                          is this person. Person's contactId becomes
//                          the new contact's id.
//   • "Move to existing" → search + pick another contact; the person's
//                          contactId updates to that contact's id and
//                          their role defaults to "Family Member" (the
//                          target contact's primary stays Primary).
//
// PORTED from crm/js/detail-page.jsx's MoveContactModal — keeps the
// same two-column layout (search left, results right) but simplified
// (no multi-tab presets, no role-picker UI; defaults are sane).

import { useEffect, useState, useMemo, useRef } from 'react';
import { Ic } from '../Ic';
import AV from '../AV';
import { TXT, TXTSUB, TXTNAME } from '../../lib/constants';

export interface MoveContactPerson {
  id: string;
  name: string;
  email?: string;
  phone1?: string;
  role?: string;
}

export interface MoveContactTarget {
  id: string;
  name: string;
  company?: string;
  displayAs?: string;
  peopleCount?: number;
}

export interface MoveResult {
  mode: 'makeStandalone' | 'moveToContact';
  person: MoveContactPerson;
  targetContactId?: string;   // only for moveToContact
}

export interface MoveContactModalProps {
  person: MoveContactPerson;
  contacts: MoveContactTarget[];   // available targets (excluding the current contact)
  currentContactName: string;       // for the "Moving from …" header
  onClose: () => void;
  onConfirm: (r: MoveResult) => void;
}

export default function MoveContactModal({
  person, contacts, currentContactName, onClose, onConfirm,
}: MoveContactModalProps) {
  const [mounted, setMounted] = useState(false);
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<MoveContactTarget | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    requestAnimationFrame(() => setMounted(true));
    setTimeout(() => inputRef.current?.focus(), 80);
  }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = contacts.slice().sort((a, b) => a.name.localeCompare(b.name));
    if (!q) return list.slice(0, 25);
    return list.filter((c) => c.name.toLowerCase().includes(q) || (c.company || '').toLowerCase().includes(q)).slice(0, 25);
  }, [contacts, search]);

  const submit = () => {
    if (picked) onConfirm({ mode: 'moveToContact', person, targetContactId: picked.id });
  };
  const submitStandalone = () => onConfirm({ mode: 'makeStandalone', person });

  return (
    <div onClick={onClose} style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.45)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1500, padding: 24,
      opacity: mounted ? 1 : 0, transition: 'opacity .25s ease-out',
    }}>
      <div onClick={(e) => e.stopPropagation()} style={{
        background: '#fff', borderRadius: 14, width: '100%', maxWidth: 560,
        maxHeight: 'calc(100vh - 48px)', display: 'flex', flexDirection: 'column',
        overflow: 'hidden', boxShadow: '0 30px 80px rgba(0,0,0,.35)',
        transform: mounted ? 'scale(1)' : 'scale(.96) translateY(-8px)',
        transition: 'transform .3s cubic-bezier(.2,.9,.3,1.05)',
      }}>
        {/* Header */}
        <div style={{
          padding: '14px 18px', background: '#5a52e0', color: '#fff',
          display: 'flex', alignItems: 'center', gap: 8,
        }}>
          <Ic name="Link" size={16} />
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '.3px', textTransform: 'uppercase' }}>Move Contact</span>
          <div style={{ flex: 1 }} />
          <div onClick={onClose} style={{ cursor: 'pointer', opacity: .85, display: 'flex', padding: 2 }}>
            <Ic name="X" size={15} />
          </div>
        </div>

        {/* Person being moved */}
        <div style={{ padding: '14px 18px', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: 12 }}>
          <AV name={person.name} size={36} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: TXTNAME }}>{person.name}</div>
            <div style={{ fontSize: 11, color: TXTSUB }}>
              Moving from <strong style={{ color: TXT }}>{currentContactName}</strong>
              {person.role && <> · <span>{person.role}</span></>}
            </div>
          </div>
        </div>

        {/* Make Standalone option */}
        <div onClick={submitStandalone} style={{
          padding: '12px 18px', borderBottom: '1px solid #e2e8f0', display: 'flex',
          alignItems: 'center', gap: 10, cursor: 'pointer',
          transition: 'background .12s',
        }}
          onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
          <div style={{
            width: 32, height: 32, borderRadius: '50%', background: '#eef0ff',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            flexShrink: 0,
          }}>
            <Ic name="User" size={16} style={{ color: '#5a52e0' }} />
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: TXTNAME }}>Make standalone contact</div>
            <div style={{ fontSize: 11, color: TXTSUB, marginTop: 2 }}>Creates a new contact with {person.name} as primary.</div>
          </div>
          <Ic name="ChevronRight" size={14} style={{ color: TXTSUB }} />
        </div>

        {/* Search */}
        <div style={{ padding: '12px 18px 8px', background: '#f8fafc' }}>
          <div style={{ fontSize: 10, color: TXTSUB, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '.3px', marginBottom: 8 }}>
            Or move to existing contact
          </div>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            background: '#fff', border: '1px solid #d4d4e8', borderRadius: 6, padding: '0 10px', height: 32,
          }}>
            <Ic name="Search" size={14} style={{ color: TXTSUB }} />
            <input ref={inputRef} value={search} onChange={(e) => setSearch(e.target.value)}
                   placeholder="Search contacts…"
                   style={{ flex: 1, border: 'none', outline: 'none', fontSize: 13, color: TXT, background: 'transparent' }} />
          </div>
        </div>

        {/* Results */}
        <div style={{ flex: 1, overflowY: 'auto', minHeight: 120, maxHeight: 320 }}>
          {filtered.length === 0 && (
            <div style={{ padding: 30, textAlign: 'center', color: TXTSUB, fontSize: 12 }}>
              {search ? `No contacts match "${search}"` : 'No other contacts available.'}
            </div>
          )}
          {filtered.map((t) => {
            const isPicked = picked?.id === t.id;
            return (
              <div key={t.id} onClick={() => setPicked(t)} style={{
                padding: '10px 18px', display: 'flex', alignItems: 'center', gap: 10,
                cursor: 'pointer', background: isPicked ? '#eef0ff' : 'transparent',
                borderBottom: '1px solid #f1f5f9',
                transition: 'background .12s',
              }}
                onMouseEnter={(e) => { if (!isPicked) e.currentTarget.style.background = '#f8fafc'; }}
                onMouseLeave={(e) => { if (!isPicked) e.currentTarget.style.background = 'transparent'; }}>
                <AV name={t.displayAs === 'company' && t.company ? t.company : t.name} size={28} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: TXTNAME }}>
                    {t.displayAs === 'company' && t.company ? t.company : t.name}
                  </div>
                  <div style={{ fontSize: 10.5, color: TXTSUB }}>
                    {t.displayAs === 'company' && t.company ? t.name : ''}
                    {t.peopleCount && t.peopleCount > 1 ? `${t.displayAs === 'company' ? ' · ' : ''}${t.peopleCount} people` : ''}
                  </div>
                </div>
                {isPicked && <Ic name="CheckCircle" size={16} style={{ color: '#5a52e0' }} />}
              </div>
            );
          })}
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
          <button onClick={submit} disabled={!picked} style={{
            height: 32, padding: '0 16px', borderRadius: 6,
            background: picked ? '#5a52e0' : '#cbd5e1', border: 'none', color: '#fff',
            fontSize: 12, fontWeight: 700, cursor: picked ? 'pointer' : 'not-allowed',
            letterSpacing: '.3px',
          }}>Move</button>
        </div>
      </div>
    </div>
  );
}
