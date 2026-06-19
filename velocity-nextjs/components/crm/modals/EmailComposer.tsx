"use client";
// EmailComposer — shape-correct port of crm/js/activity.jsx's
// EmailComposer (lines 299-405 of the original).
//
// Triggers from: any QuickActions "Email" pick across the app.
//
// What's preserved:
//  • Purple header (var(--primary)) with "New Email" / "Reply" title
//    centered on the contact's name, same as the original
//  • Field rows: To / Cc (toggle) / Subject — same single-line
//    look, same fl/fi style, .42px min-height row
//  • Body — large textarea (the original uses a contentEditable
//    rich-text surface; deferred — see header for what that
//    unlocks)
//  • Footer with SEND button — same brand-purple shape as the
//    other modals in this family (ContactForm, ActivityModal)
//  • Send fires onLog with a properly-shaped Email activity record
//    (id, cid, n, d, dt, t='Email', sub='Sent', status='completed',
//    subject, m=body preview, l='')
//
// What's DEFERRED:
//  • Rich-text editor (bold/italic/lists/links/etc.) — uses a
//    plain <textarea> here. Per-format toolbar lands later.
//  • Attachments grid (upload + remove)
//  • Signature insertion (the AGENT_SIG buildSigHtml flow)
//  • Reply-mode collapsible "Original Message" preview
//  • Multi-person submenu in the header (when a contact has
//    multiple people, the user picks which one(s) to email)
//
// Send goes through the SERVER-SIDE outbox (SendGrid) — vDotnetApi.sendEmail
// enqueues the message (POST /api/email/send → 'queued'); it is NOT gated on a
// Gmail/Outlook connection (Decision #5: Gmail OAuth is pull-only now). The CRM
// "email_sent" activity is logged SERVER-SIDE on confirmed delivery, so the
// composer does not write an optimistic activity here (that would double-log
// once delivery confirms, and "Sent" would be wrong if it later bounces). In-
// flight mail shows in the Outbox (components/crm/EmailOutbox.tsx) until sent.
// Cc/Bcc are sent as string[] in the payload; the backend must add support
// (not in Jeya's spec yet — flagged). Until then they're accepted + ignored.

import { useEffect, useState } from 'react';
import { Ic } from '../Ic';
import { TXTSUB } from '@/lib/crm/constants';
import { vDotnetApi } from '@/lib/crm/client';

export interface EmailActivityRecord {
  id: string;
  cid: string;
  personId: null;
  n: string;       // sender name (agent)
  d: string;       // YYYY-MM-DD
  dt: string;      // ISO with seconds
  t: 'Email';
  sub: 'Sent';
  status: 'completed';
  l: '';
  subject: string;
  m: string;
  // Cc'd recipients — API invitee shape ({email, name?, source?}); the
  // activities route rejects bare strings.
  invitees?: Array<{ email: string; name?: string; source?: string }>;
  externalId?: string;   // provider message id when actually sent
  source?: 'gmail' | 'outlook';
  direction?: 'outbound';
}

export interface EmailComposerProps {
  contact: { id: string; name: string; email?: string };
  agentName?: string;
  replyTo?: string;
  replySubject?: string;
  // Reply mode — the original message shown in a collapsible quote below
  // the body (ported from the original EmailComposer). Plain text only.
  origFrom?: string;
  origDate?: string;
  origBody?: string;
  onClose: () => void;
  onLog: (rec: EmailActivityRecord) => void;
}

export default function EmailComposer({
  contact, replyTo, replySubject, origFrom, origDate, origBody, onClose,
}: EmailComposerProps) {
  // Original-message quote expanded by default (matches the original).
  const [origExpanded, setOrigExpanded] = useState(true);
  const extractEmails = (raw: string): string => {
    if (!raw) return '';
    const matches = raw.match(/[\w.-]+@[\w.-]+\.\w+/g);
    return matches ? matches.join(', ') : raw;
  };
  const [to, setTo]             = useState<string>(replyTo ? extractEmails(replyTo) : (contact.email || ''));
  const [showCc, setShowCc]     = useState(false);
  const [cc, setCc]             = useState('');
  const [showBcc, setShowBcc]   = useState(false);
  const [bcc, setBcc]           = useState('');
  const [subject, setSubject]   = useState(replySubject || '');
  const [body, setBody]         = useState('');
  const [sending, setSending]   = useState(false);
  const [sent, setSent]         = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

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
    // The composer body is plain text (rich-text editor ports later); wrap it as
    // minimal HTML for bodyHtml and send the raw text as bodyText.
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const text = body.trim();
    const bodyHtml = `<div>${text ? esc(text).replace(/\n/g, '<br>') : '&nbsp;'}</div>`;
    // Cc/Bcc → arrays of valid emails (omitted when empty).
    const parseList = (s: string) => s.split(',').map((x) => x.trim()).filter((x) => /\S+@\S+\.\S+/.test(x));
    const ccList = parseList(cc);
    const bccList = parseList(bcc);
    try {
      await vDotnetApi.sendEmail({
        toAddress: to.trim(),
        subject: subject.trim(),
        bodyHtml,
        bodyText: text,
        contactId: contact.id || null,
        ...(ccList.length ? { cc: ccList } : {}),
        ...(bccList.length ? { bcc: bccList } : {}),
      });
      // Queued — the server sends async and logs the CRM "email_sent" activity on
      // confirmed delivery (so we don't log here). Show a brief confirmation,
      // then close. In-flight mail lives in the Outbox until it sends.
      setSending(false);
      setSent(true);
      setTimeout(() => onClose(), 1400);
    } catch (e) {
      setSending(false);
      const msg = e instanceof Error ? e.message : String(e);
      setSendError('Send failed: ' + msg);
    }
  };

  // Field row styles — same fl (label) / fi (input) constants the
  // original uses on lines 320 of activity.jsx.
  const fr: React.CSSProperties = {
    display: 'flex', alignItems: 'center',
    padding: '0 24px', minHeight: 42,
    borderBottom: '1px solid #eef0f4',
  };
  const fl: React.CSSProperties = { fontSize: 11, fontWeight: 600, color: '#94a3b8', width: 52, flexShrink: 0 };
  const fi: React.CSSProperties = {
    flex: 1, border: 'none', outline: 'none',
    fontSize: 13, color: '#334155',
    background: 'transparent', padding: '8px 0',
    fontFamily: "'Open Sans',sans-serif",
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 1000, padding: 24,
    }} onClick={onClose}>
      <div style={{
        background: '#fff', borderRadius: 12, width: '100%', maxWidth: 700,
        height: 'min(85vh, 680px)',
        display: 'flex', flexDirection: 'column',
        boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'hidden',
      }} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={{
          background: 'var(--primary)', padding: '16px 18px',
          display: 'flex', alignItems: 'center',
          flexShrink: 0, position: 'relative', WebkitFontSmoothing: 'antialiased',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Ic name="Mail" size={16} style={{ color: '#fff' }} />
            <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>
              {(replySubject || origBody) ? 'Reply' : 'New Email'}
            </span>
          </div>
          <div style={{
            position: 'absolute', left: 0, right: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            pointerEvents: 'none',
          }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,.85)' }}>{contact.name}</span>
          </div>
          <div style={{
            marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)',
            display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s',
            position: 'relative', zIndex: 2,
          }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }}
            onClick={onClose}>
            <Ic name="X" size={15} />
          </div>
        </div>

        {/* To */}
        <div style={fr}>
          <span style={fl}>To</span>
          <input style={fi} value={to} onChange={(e) => setTo(e.target.value)} placeholder="recipient@email.com" />
          <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
            {!showCc && (
              <span style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', cursor: 'pointer', padding: '2px 6px', borderRadius: 3 }}
                    onClick={() => setShowCc(true)}>Cc</span>
            )}
            {!showBcc && (
              <span style={{ fontSize: 11, fontWeight: 600, color: '#94a3b8', cursor: 'pointer', padding: '2px 6px', borderRadius: 3 }}
                    onClick={() => setShowBcc(true)}>Bcc</span>
            )}
          </div>
        </div>
        {showCc && (
          <div style={fr}>
            <span style={fl}>Cc</span>
            <input style={fi} value={cc} onChange={(e) => setCc(e.target.value)} placeholder="cc@email.com" autoFocus />
            <span style={{ cursor: 'pointer', color: '#cbd5e1', display: 'flex' }} onClick={() => { setShowCc(false); setCc(''); }}>
              <Ic name="X" size={14} />
            </span>
          </div>
        )}
        {showBcc && (
          <div style={fr}>
            <span style={fl}>Bcc</span>
            <input style={fi} value={bcc} onChange={(e) => setBcc(e.target.value)} placeholder="bcc@email.com" autoFocus />
            <span style={{ cursor: 'pointer', color: '#cbd5e1', display: 'flex' }} onClick={() => { setShowBcc(false); setBcc(''); }}>
              <Ic name="X" size={14} />
            </span>
          </div>
        )}
        {/* Subject */}
        <div style={{ ...fr, borderBottom: '1px solid #e2e8f0' }}>
          <span style={fl}>Subject</span>
          <input style={{ ...fi, fontWeight: 500 }} value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>

        {/* Body — plain textarea for now (rich-text editor ports later) */}
        <textarea
          value={body} onChange={(e) => setBody(e.target.value)}
          placeholder="Write your message…"
          style={{
            flex: 1, padding: '18px 24px', fontSize: 13.5, lineHeight: 1.7,
            color: '#334155', border: 'none', outline: 'none', overflow: 'auto',
            fontFamily: "'Open Sans',sans-serif", resize: 'none',
          }}
        />

        {/* Reply mode — collapsible "Original message" quote, ported from
            the original EmailComposer (activity.jsx:347). Plain text only
            (the new composer body is a textarea, not rich HTML). */}
        {origBody && (
          <div style={{ borderTop: '1px solid #e2e8f0', flexShrink: 0, maxHeight: origExpanded ? 260 : 36, transition: 'max-height .2s ease', overflow: 'hidden', background: '#fafbfd' }}>
            <div
              onClick={() => setOrigExpanded((p) => !p)}
              style={{ height: 36, padding: '0 20px', display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', userSelect: 'none', borderBottom: origExpanded ? '1px solid #eef0f4' : 'none', background: '#fafbfd' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = '#f1f3f8'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = '#fafbfd'; }}
            >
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

        {/* Footer */}
        <div style={{
          borderTop: '1px solid #e2e8f0', background: '#eef1f6',
          borderRadius: '0 0 12px 12px',
          padding: '0 20px', height: 60,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          flexShrink: 0,
        }}>
          <div style={{ fontSize: 11, color: sendError ? '#dc2626' : (sent ? '#16a34a' : TXTSUB), fontStyle: (sendError || sent) ? 'normal' : 'italic', fontWeight: sent ? 600 : 400, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', paddingRight: 12 }}>
            {sendError || (sent
              ? '✓ Queued — it’ll send shortly and appear in your Outbox.'
              : 'Sent emails appear in your CRM Outbox, not your email client.')}
          </div>
          <button onClick={doSend} disabled={sending || sent} style={{
            height: 34, padding: '0 22px', borderRadius: 6,
            border: '1px solid ' + (sent ? '#16a34a' : 'var(--primary)'), background: sent ? '#16a34a' : 'var(--primary)',
            fontSize: 12, fontWeight: 700, color: '#fff',
            cursor: (sending || sent) ? 'default' : 'pointer', opacity: sending ? 0.7 : 1,
            letterSpacing: '.4px', textTransform: 'uppercase', transition: 'all .15s', flexShrink: 0,
          }}
            onMouseEnter={(e) => { if (!sending && !sent) { e.currentTarget.style.background = '#4940c8'; e.currentTarget.style.borderColor = '#4940c8'; } }}
            onMouseLeave={(e) => { if (!sent) { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.borderColor = 'var(--primary)'; } }}
          >{sent ? 'Queued' : sending ? 'Sending…' : 'Send'}</button>
        </div>
      </div>
    </div>
  );
}

