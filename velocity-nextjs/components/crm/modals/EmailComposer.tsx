"use client";
// EmailComposer — full-featured email composer (ported from crm/js/activity.jsx,
// the port-8000 original) on top of the SERVER-SIDE SendGrid outbox.
//
// Send goes through vDotnetApi.sendEmail (POST /api/email/send → 'queued'); it is
// NOT gated on a Gmail/Outlook connection (Decision #5: Gmail OAuth is pull-only
// now). The CRM "email_sent" activity is logged SERVER-SIDE on confirmed delivery,
// so the composer does not write an optimistic activity here. In-flight mail shows
// in the Outbox (components/crm/EmailOutbox.tsx) until sent.
//
// Restored from the 8000 original (were deferred in the first port):
//  • Rich-text toolbar (bold/italic/underline/align/list/undo/redo) over a
//    contentEditable body — bodyHtml = innerHTML, bodyText = innerText.
//  • Agent signature auto-inserted on open.
//  • Multi-person recipient picker: for a group/household contact, pick which
//    members go in To (star = Primary), Select All / Remove All.
//  • Cc / Bcc rows (sent as string[]; backend support flagged — see client.ts).
//  • Reply-mode collapsible "Original message" quote.
//
// Still deferred: attachments (no backend field yet).

import { useEffect, useRef, useState } from 'react';
import { Ic } from '../Ic';
import Tip from '../Tip';
import EmailToolbar from '../EmailToolbar';
import { TXT, TXTSUB, TXTNAME } from '@/lib/crm/constants';
import { vDotnetApi } from '@/lib/crm/client';
import { newEmailBodyHtml } from '@/lib/crm/emailSignature';
import SignatureEditor from './SignatureEditor';

// Kept exported for callers that import the type (their onLog handlers); the
// composer no longer emits it (server logs the activity on delivery).
export interface EmailActivityRecord {
  id: string;
  cid: string;
  personId: null;
  n: string;
  d: string;
  dt: string;
  t: 'Email';
  sub: 'Sent';
  status: 'completed';
  l: '';
  subject: string;
  m: string;
  invitees?: Array<{ email: string; name?: string; source?: string }>;
  externalId?: string;
  source?: 'gmail' | 'outlook';
  direction?: 'outbound';
}

interface DcPerson { id: string; name?: string; email?: string; role?: string }

export interface EmailComposerProps {
  contact: { id: string; name: string; email?: string; people?: DcPerson[] };
  agentName?: string;
  replyTo?: string;
  replySubject?: string;
  origFrom?: string;
  origDate?: string;
  origBody?: string;
  onClose: () => void;
  onLog?: (rec: EmailActivityRecord) => void;
}

const STAR_IC = <svg width="12" height="12" viewBox="0 0 24 24" fill="#F4BD58" stroke="none" style={{ flexShrink: 0 }}><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" /></svg>;
const CHK = <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#5a52e0" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>;

function PplSubmenu({ sortedPeople, selPeople, togglePerson, onSelectAll, menuRef }: { sortedPeople: DcPerson[]; selPeople: string[]; togglePerson: (id: string) => void; onSelectAll: () => void; menuRef: React.RefObject<HTMLDivElement | null> }) {
  const allSel = selPeople.length === sortedPeople.length;
  const GRP_IC = <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" style={{ display: 'block' }}><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" /></svg>;
  return (
    <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, marginTop: 0, overflow: 'hidden', padding: '0 20px 24px 20px', zIndex: 1001, display: 'flex', justifyContent: 'center' }}>
      <div ref={menuRef as React.RefObject<HTMLDivElement>} style={{ background: '#fff', border: '1px solid #d4d4e8', borderRadius: '0 0 6px 6px', boxShadow: '0 10px 24px rgba(0,0,0,.18)', minWidth: 220, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <div style={{ maxHeight: 216, overflowY: 'auto' }}>
          {sortedPeople.map((p, pi, arr) => {
            const checked = selPeople.includes(p.id);
            const isPri = p.role === 'Primary';
            return (
              <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px', height: 36, cursor: 'pointer', fontSize: 12, transition: 'background .1s', borderBottom: pi < arr.length - 1 ? '1px solid #e8eaef' : 'none' }}
                   onClick={() => togglePerson(p.id)} onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }} onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}>
                <div style={{ width: 15, height: 15, borderRadius: 3, border: '1.5px solid #cbd5e1', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, background: '#fff' }}>{checked && CHK}</div>
                {isPri ? STAR_IC : <Ic name="Link" size={12} style={{ color: '#b0b8c4' }} />}
                <span style={{ color: checked ? TXTNAME : TXT, fontWeight: checked ? 600 : 400 }}>{p.name || 'Unnamed'}</span>
              </div>
            );
          })}
        </div>
        <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 6px 6px', display: 'flex', alignItems: 'center', padding: '0 12px', height: 36, cursor: 'pointer', fontSize: 11, fontWeight: 600, color: '#94a3b8', transition: 'color .15s', flexShrink: 0 }}
             onClick={onSelectAll} onMouseEnter={(e) => { e.currentTarget.style.color = '#5a52e0'; }} onMouseLeave={(e) => { e.currentTarget.style.color = '#94a3b8'; }}>
          <div style={{ width: 15, flexShrink: 0, marginRight: 8 }} />{GRP_IC}<span style={{ marginLeft: 8 }}>{allSel ? 'Remove All' : 'Select All'}</span>
        </div>
      </div>
    </div>
  );
}

export default function EmailComposer({
  contact, replyTo, replySubject, origFrom, origDate, origBody, onClose,
}: EmailComposerProps) {
  const edRef = useRef<HTMLDivElement | null>(null);
  const seededRef = useRef('');   // what we injected on open (to detect "untouched")
  const [origExpanded, setOrigExpanded] = useState(true);

  // Multi-person (group/household) recipient selection.
  const people = contact.people || [];
  const hasMulti = people.length > 1;
  const sortedPeople: DcPerson[] = hasMulti
    ? [...people.filter((p) => p.role === 'Primary'), ...people.filter((p) => p.role !== 'Primary').sort((a, b) => (a.name || '').localeCompare(b.name || ''))]
    : [];
  const [selPeople, setSelPeople] = useState<string[]>(() => {
    if (!hasMulti) return [];
    const pri = people.find((p) => p.role === 'Primary');
    return pri ? [pri.id] : (people.length ? [people[0].id] : []);
  });
  const [pplOpen, setPplOpen] = useState(false);
  const pplRef = useRef<HTMLDivElement | null>(null);
  const peopleMenuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!pplOpen) return;
    const h = (e: MouseEvent) => {
      if (pplRef.current && !pplRef.current.contains(e.target as Node) && peopleMenuRef.current && !peopleMenuRef.current.contains(e.target as Node)) setPplOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [pplOpen]);
  const togglePerson = (pid: string) => setSelPeople((prev) => {
    if (prev.includes(pid)) { if (prev.length <= 1) return prev; return prev.filter((id) => id !== pid); }
    return [...prev, pid];
  });
  const deriveTo = () => hasMulti ? sortedPeople.filter((p) => selPeople.includes(p.id)).map((p) => p.email).filter(Boolean).join(', ') : (contact.email || '');
  const displayName = (() => {
    if (!hasMulti) return contact.name;
    const first = sortedPeople.find((p) => selPeople.includes(p.id));
    if (!first) return contact.name;
    const extra = selPeople.length - 1;
    return extra > 0 ? `${first.name} +${extra}` : (first.name || contact.name);
  })();

  const extractEmails = (raw: string): string => {
    if (!raw) return '';
    const matches = raw.match(/[\w.-]+@[\w.-]+\.\w+/g);
    return matches ? matches.join(', ') : raw;
  };
  const [to, setTo]             = useState<string>(replyTo ? extractEmails(replyTo) : (hasMulti ? deriveTo() : (contact.email || '')));
  const [showCc, setShowCc]     = useState(false);
  const [cc, setCc]             = useState('');
  const [showBcc, setShowBcc]   = useState(false);
  const [bcc, setBcc]           = useState('');
  const [subject, setSubject]   = useState(replySubject || '');
  const [sending, setSending]   = useState(false);
  const [sent, setSent]         = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sigOpen, setSigOpen]   = useState(false);

  // Keep To in sync with the people selection (unless this is a reply).
  useEffect(() => { if (!replyTo) setTo(deriveTo()); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [selPeople]);
  // Seed the editor with blank lines + the saved signature on open.
  useEffect(() => { if (edRef.current) { const h = newEmailBodyHtml(); edRef.current.innerHTML = h; seededRef.current = h; } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  // After editing the signature: if the draft is still untouched, re-seed it
  // with the new signature so the change is visible; otherwise leave it alone.
  const onSignatureSaved = () => {
    if (edRef.current && edRef.current.innerHTML === seededRef.current) {
      const h = newEmailBodyHtml(); edRef.current.innerHTML = h; seededRef.current = h;
    }
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);

  const doSend = async () => {
    if (sending || sent) return;
    if (!to.trim()) { setSendError('Add a recipient first.'); return; }
    setSending(true);
    setSendError(null);
    const bodyHtml = edRef.current?.innerHTML || '';
    const bodyText = edRef.current?.innerText || '';
    const parseList = (s: string) => s.split(',').map((x) => x.trim()).filter((x) => /\S+@\S+\.\S+/.test(x));
    const ccList = parseList(cc);
    const bccList = parseList(bcc);
    try {
      await vDotnetApi.sendEmail({
        toAddress: to.trim(),
        subject: subject.trim(),
        bodyHtml,
        bodyText,
        contactId: contact.id || null,
        ...(ccList.length ? { cc: ccList } : {}),
        ...(bccList.length ? { bcc: bccList } : {}),
      });
      // Queued — server sends async + logs the CRM activity on confirmed
      // delivery. Show a brief confirmation, then close.
      setSending(false);
      setSent(true);
      setTimeout(() => onClose(), 1400);
    } catch (e) {
      setSending(false);
      const msg = e instanceof Error ? e.message : String(e);
      setSendError('Send failed: ' + msg);
    }
  };

  const fr: React.CSSProperties = { display: 'flex', alignItems: 'center', padding: '0 24px', minHeight: 42, borderBottom: '1px solid #eef0f4' };
  const fl: React.CSSProperties = { fontSize: 11, fontWeight: 600, color: '#94a3b8', width: 52, flexShrink: 0 };
  const fi: React.CSSProperties = { flex: 1, border: 'none', outline: 'none', fontSize: 13, color: '#334155', background: 'transparent', padding: '8px 0', fontFamily: "'Open Sans',sans-serif" };
  const ccToggle: React.CSSProperties = { fontSize: 11, fontWeight: 600, color: '#94a3b8', cursor: 'pointer', padding: '2px 6px', borderRadius: 3 };

  return (
    // No backdrop onClick — clicking outside must not discard a draft (use X / Esc).
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 24 }}>
      <div style={{ background: '#fff', borderRadius: 12, width: '100%', maxWidth: 700, height: 'min(85vh, 680px)', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'hidden' }}>
        {/* Header */}
        <div style={{ background: 'var(--primary)', padding: '16px 18px', display: 'flex', alignItems: 'center', flexShrink: 0, position: 'relative', WebkitFontSmoothing: 'antialiased' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Ic name="Mail" size={16} style={{ color: '#fff' }} />
            <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>
              {(replySubject || origBody) ? 'Reply' : 'New Email'}
            </span>
          </div>
          <div style={{ position: 'absolute', left: 0, right: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
            {hasMulti ? (
              <div ref={pplRef} style={{ display: 'inline-flex', position: 'relative', pointerEvents: 'auto' }}>
                <div onClick={() => setPplOpen(!pplOpen)} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', padding: '4px 10px', borderRadius: 6, transition: 'all .15s' }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: pplOpen ? '#fff' : 'rgba(255,255,255,.85)', transition: 'color .15s' }}>{displayName}</span>
                  <Ic name="ChevronDown" size={11} style={{ color: pplOpen ? '#fff' : 'rgba(255,255,255,.85)', transform: pplOpen ? 'rotate(180deg)' : '', transition: 'all .15s' }} />
                </div>
                {pplOpen && (
                  <PplSubmenu sortedPeople={sortedPeople} selPeople={selPeople} togglePerson={togglePerson} menuRef={peopleMenuRef}
                    onSelectAll={() => {
                      const allSel = selPeople.length === sortedPeople.length;
                      if (allSel) { const pri = sortedPeople.find((p) => p.role === 'Primary'); setSelPeople(pri ? [pri.id] : [sortedPeople[0].id]); }
                      else setSelPeople(sortedPeople.map((p) => p.id));
                      setPplOpen(false);
                    }} />
                )}
              </div>
            ) : (
              <span style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,.85)' }}>{contact.name}</span>
            )}
          </div>
          <div style={{ marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s', position: 'relative', zIndex: 2 }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }}
            onClick={onClose}>
            <Ic name="X" size={15} />
          </div>
        </div>

        {/* To + Cc/Bcc toggles */}
        <div style={fr}>
          <span style={fl}>To</span>
          <input style={fi} value={to} onChange={(e) => setTo(e.target.value)} placeholder="recipient@email.com" />
          <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
            {!showCc && <span style={ccToggle} onClick={() => setShowCc(true)}>Cc</span>}
            {!showBcc && <span style={ccToggle} onClick={() => setShowBcc(true)}>Bcc</span>}
          </div>
        </div>
        {showCc && (
          <div style={fr}>
            <span style={fl}>Cc</span>
            <input style={fi} value={cc} onChange={(e) => setCc(e.target.value)} placeholder="cc@email.com" autoFocus />
            <span style={{ cursor: 'pointer', color: '#cbd5e1', display: 'flex' }} onClick={() => { setShowCc(false); setCc(''); }}><Ic name="X" size={14} /></span>
          </div>
        )}
        {showBcc && (
          <div style={fr}>
            <span style={fl}>Bcc</span>
            <input style={fi} value={bcc} onChange={(e) => setBcc(e.target.value)} placeholder="bcc@email.com" autoFocus />
            <span style={{ cursor: 'pointer', color: '#cbd5e1', display: 'flex' }} onClick={() => { setShowBcc(false); setBcc(''); }}><Ic name="X" size={14} /></span>
          </div>
        )}
        {/* Subject */}
        <div style={{ ...fr, borderBottom: '1px solid #e2e8f0' }}>
          <span style={fl}>Subject</span>
          <input style={{ ...fi, fontWeight: 500 }} value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>

        {/* Rich-text toolbar (shared with the signature editor) */}
        <EmailToolbar edRef={edRef} />

        {/* Body — contentEditable rich-text surface (white) */}
        <div ref={edRef} contentEditable suppressContentEditableWarning
          style={{ flex: 1, padding: '18px 24px', fontSize: 13.5, lineHeight: 1.7, color: '#334155', background: '#fff', outline: 'none', overflow: 'auto', fontFamily: "'Open Sans',sans-serif", cursor: 'text', minHeight: 120 }} />

        {/* Reply mode — collapsible "Original message" quote */}
        {origBody && (
          <div style={{ borderTop: '1px solid #e2e8f0', flexShrink: 0, maxHeight: origExpanded ? 260 : 36, transition: 'max-height .2s ease', overflow: 'hidden', background: '#fafbfd' }}>
            <div onClick={() => setOrigExpanded((p) => !p)} style={{ height: 36, padding: '0 20px', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', userSelect: 'none', borderBottom: origExpanded ? '1px solid #eef0f4' : 'none', background: '#fafbfd' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#f1f3f8'; }} onMouseLeave={(e) => { e.currentTarget.style.background = '#fafbfd'; }}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ transform: origExpanded ? 'none' : 'rotate(180deg)', transition: 'transform .15s', flexShrink: 0 }}><polyline points="6 9 12 15 18 9" /></svg>
              <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b', letterSpacing: '.04em', textTransform: 'uppercase' }}>Original message</span>
              {origFrom && <span style={{ fontSize: 11, color: '#94a3b8', marginLeft: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>— {origFrom}</span>}
              {origDate && (
                <span style={{ fontSize: 10, color: '#cbd5e1', marginLeft: 'auto', flexShrink: 0 }}>
                  {(() => { try { return new Date(origDate).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return origDate; } })()}
                </span>
              )}
            </div>
            {origExpanded && (
              <div style={{ padding: '12px 24px', fontSize: 12.5, lineHeight: 1.6, color: '#64748b', overflow: 'auto', maxHeight: 220, fontFamily: "'Open Sans',sans-serif", whiteSpace: 'pre-wrap' }}>{origBody}</div>
            )}
          </div>
        )}

        {/* Footer — Send centered; Signature (left) + Outbox-info tip (right)
            absolutely positioned so they don't shift the centered button. The
            caption appears only for transient status (queued / error). */}
        <div style={{ position: 'relative', borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 12px 12px', padding: '0 20px', minHeight: 60, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, flexShrink: 0 }}>
          {/* Signature editor opener (Outlook-style) */}
          <button onClick={() => setSigOpen(true)} title="Edit signature" style={{ position: 'absolute', left: 18, top: '50%', transform: 'translateY(-50%)', display: 'inline-flex', alignItems: 'center', gap: 5, border: '1px solid #d4d4e8', background: '#fff', borderRadius: 6, padding: '5px 10px', fontSize: 11, fontWeight: 600, color: '#64748b', cursor: 'pointer', transition: 'all .15s' }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#5a52e0'; e.currentTarget.style.borderColor = '#c7c2f0'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = '#64748b'; e.currentTarget.style.borderColor = '#d4d4e8'; }}>
            <Ic name="Edit" size={12} />Signature
          </button>
          <button onClick={doSend} disabled={sending || sent} style={{
            height: 34, padding: '0 30px', borderRadius: 6,
            border: '1px solid ' + (sent ? '#16a34a' : 'var(--primary)'), background: sent ? '#16a34a' : 'var(--primary)',
            fontSize: 12, fontWeight: 700, color: '#fff',
            cursor: (sending || sent) ? 'default' : 'pointer', opacity: sending ? 0.7 : 1,
            letterSpacing: '.4px', textTransform: 'uppercase', transition: 'all .15s',
          }}
            onMouseEnter={(e) => { if (!sending && !sent) { e.currentTarget.style.background = '#4940c8'; e.currentTarget.style.borderColor = '#4940c8'; } }}
            onMouseLeave={(e) => { if (!sent) { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.borderColor = 'var(--primary)'; } }}
          >{sent ? 'Queued' : sending ? 'Sending…' : 'Send'}</button>
          {(sendError || sent) && (
            <div style={{ fontSize: 10.5, color: sendError ? '#dc2626' : '#16a34a', fontWeight: 600, textAlign: 'center' }}>
              {sendError || '✓ Queued — appears in your Outbox'}
            </div>
          )}
          {/* Outbox info — replaces the old persistent note; on-hover only. */}
          <div style={{ position: 'absolute', right: 18, top: '50%', transform: 'translateY(-50%)' }}>
            <Tip pos="top" portal text="Sent mail is saved to your CRM Outbox — it won't appear in your email client's Sent folder." tipStyle={{ maxWidth: 240 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 17, height: 17, borderRadius: '50%', border: '1.5px solid #c2c8d4', color: '#94a3b8', cursor: 'help', fontSize: 11, fontWeight: 700, fontFamily: "'Times New Roman', Georgia, serif", fontStyle: 'italic', lineHeight: 1 }}>i</span>
            </Tip>
          </div>
        </div>
      </div>
      {sigOpen && <SignatureEditor onClose={() => setSigOpen(false)} onSaved={onSignatureSaved} />}
    </div>
  );
}
