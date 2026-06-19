"use client";
// SignatureEditor — edit the email signature inserted into new emails (the
// "like Outlook" signature settings). Rich-text contentEditable + the shared
// EmailToolbar; Save persists to localStorage (lib/crm/emailSignature), Reset
// restores the default. Does NOT close on backdrop click (avoid losing edits).
import { useEffect, useRef } from 'react';
import { Ic } from '../Ic';
import EmailToolbar from '../EmailToolbar';
import { getSignature, setSignature, resetSignature, DEFAULT_SIGNATURE_HTML } from '@/lib/crm/emailSignature';

export default function SignatureEditor({ onClose, onSaved }: { onClose: () => void; onSaved?: () => void }) {
  const edRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { if (edRef.current) edRef.current.innerHTML = getSignature(); }, []);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);

  const save = () => { setSignature(edRef.current?.innerHTML || ''); onSaved?.(); onClose(); };
  const reset = () => { resetSignature(); if (edRef.current) edRef.current.innerHTML = DEFAULT_SIGNATURE_HTML; };

  const btn: React.CSSProperties = { height: 32, padding: '0 16px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#64748b', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s' };

  return (
    // No backdrop onClick — clicking outside must not discard signature edits.
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100, padding: 24 }}>
      <div style={{ background: '#fff', borderRadius: 12, width: '100%', maxWidth: 560, height: 'min(70vh, 460px)', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'hidden' }}>
        <div style={{ background: 'var(--primary)', padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <Ic name="Edit" size={15} style={{ color: '#fff' }} />
          <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>Edit Signature</span>
          <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2 }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }}
            onClick={onClose}><Ic name="X" size={15} /></div>
        </div>
        <EmailToolbar edRef={edRef} />
        <div ref={edRef} contentEditable suppressContentEditableWarning
          style={{ flex: 1, padding: '18px 24px', fontSize: 13.5, lineHeight: 1.7, color: '#334155', background: '#fff', outline: 'none', overflow: 'auto', fontFamily: "'Open Sans',sans-serif", cursor: 'text' }} />
        <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 12px 12px', padding: '0 20px', height: 60, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
          <button style={btn} onClick={reset} onMouseEnter={(e) => { e.currentTarget.style.color = '#5a52e0'; e.currentTarget.style.borderColor = '#c7c2f0'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#64748b'; e.currentTarget.style.borderColor = '#d4d4e8'; }}>Reset to default</button>
          <div style={{ display: 'flex', gap: 10 }}>
            <button style={btn} onClick={onClose} onMouseEnter={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.color = '#a0a8b8'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#64748b'; }}>Cancel</button>
            <button style={{ ...btn, border: '1px solid var(--primary)', background: 'var(--primary)', color: '#fff', fontWeight: 700 }} onClick={save}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#4940c8'; e.currentTarget.style.borderColor = '#4940c8'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.borderColor = 'var(--primary)'; }}>Save</button>
          </div>
        </div>
      </div>
    </div>
  );
}
