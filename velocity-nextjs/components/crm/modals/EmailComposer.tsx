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
import { TXT, TXTSUB, TXTNAME } from '@/lib/crm/constants';
import { vDotnetApi } from '@/lib/crm/client';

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

// Agent signature (matches the 8000 original). Wire to real agent profile later.
const AGENT_SIG = { name: 'Michael Gabriel', title: 'Real Estate Salesperson', phone: '917-747-7735', company: 'Affinity Real Estate', address: '44 East 74th Street', cityStateZip: 'New York, NY 10021' };
function buildSigHtml(sig: typeof AGENT_SIG): string {
  return '<br><br><div style="border-top:1px solid #e2e8f0;padding-top:12px;margin-top:8px;font-family:\'Open Sans\',Arial,sans-serif">'
    + '<div style="font-size:13px;font-weight:700;color:#1e293b">' + sig.name + '</div>'
    + '<div style="font-size:12px;color:#64748b;margin-top:2px">' + sig.title + '</div>'
    + '<div style="font-size:12px;color:#5a52e0;margin-top:4px">' + sig.phone + '</div>'
    + '<div style="font-size:12px;font-weight:600;color:#374151;margin-top:6px">' + sig.company + '</div>'
    + '<div style="font-size:11px;color:#94a3b8;margin-top:1px">' + sig.address + '</div>'
    + '<div style="font-size:11px;color:#94a3b8">' + sig.cityStateZip + '</div></div>';
}

// Rich-text toolbar buttons — execCommand-driven (deprecated but universally
// supported; matches the 8000 composer exactly).
type EtItem = { cmd: string; t: string; icon: React.ReactNode } | { sep: true };
const ET: EtItem[] = [
  { cmd: 'bold', t: 'Bold', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M15.6 10.79c.97-.67 1.65-1.77 1.65-2.79 0-2.26-1.75-4-4-4H7v14h7.04c2.09 0 3.71-1.7 3.71-3.79 0-1.47-.84-2.71-2.15-3.42zM10 6.5h3c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5h-3v-3zm3.5 9H10v-3h3.5c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5z" /></svg> },
  { cmd: 'italic', t: 'Italic', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M10 4v3h2.21l-3.42 8H6v3h8v-3h-2.21l3.42-8H18V4z" /></svg> },
  { cmd: 'underline', t: 'Underline', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 17c3.31 0 6-2.69 6-6V3h-2.5v8c0 1.93-1.57 3.5-3.5 3.5S8.5 12.93 8.5 11V3H6v8c0 3.31 2.69 6 6 6zm-7 2v2h14v-2H5z" /></svg> },
  { sep: true },
  { cmd: 'justifyLeft', t: 'Left', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M15 15H3v2h12v-2zm0-8H3v2h12V7zM3 13h18v-2H3v2zm0 8h18v-2H3v2zM3 3v2h18V3H3z" /></svg> },
  { cmd: 'justifyCenter', t: 'Center', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7 15v2h10v-2H7zm-4 6h18v-2H3v2zm0-8h18v-2H3v2zm4-6v2h10V7H7zM3 3v2h18V3H3z" /></svg> },
  { sep: true },
  { cmd: 'insertUnorderedList', t: 'List', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M4 10.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm0-6c-.83 0-1.5.67-1.5 1.5S3.17 7.5 4 7.5 5.5 6.83 5.5 6 4.83 4.5 4 4.5zm0 12c-.83 0-1.5.68-1.5 1.5s.68 1.5 1.5 1.5 1.5-.68 1.5-1.5-.67-1.5-1.5-1.5zM7 19h14v-2H7v2zm0-6h14v-2H7v2zm0-8v2h14V5H7z" /></svg> },
  { sep: true },
  { cmd: 'undo', t: 'Undo', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12.5 8c-2.65 0-5.05 1-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z" /></svg> },
  { cmd: 'redo', t: 'Redo', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M18.4 10.6C16.55 9 14.15 8 11.5 8c-4.65 0-8.58 3.03-9.96 7.22L3.9 16c1.05-3.19 4.05-5.5 7.6-5.5 1.95 0 3.73.72 5.12 1.88L13 16h9V7l-3.6 3.6z" /></svg> },
];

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

  // Keep To in sync with the people selection (unless this is a reply).
  useEffect(() => { if (!replyTo) setTo(deriveTo()); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [selPeople]);
  // Seed the editor with the agent signature on open.
  useEffect(() => { if (edRef.current) edRef.current.innerHTML = buildSigHtml(AGENT_SIG); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);

  const exec = (cmd: string) => { document.execCommand(cmd, false); edRef.current?.focus(); };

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
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 24 }} onClick={onClose}>
      <div style={{ background: '#fff', borderRadius: 12, width: '100%', maxWidth: 700, height: 'min(85vh, 680px)', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 60px rgba(0,0,0,.2)', overflow: 'hidden' }} onClick={(e) => e.stopPropagation()}>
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

        {/* Rich-text toolbar */}
        <div style={{ display: 'flex', alignItems: 'center', padding: '0 14px', minHeight: 44, borderBottom: '1px solid #e8eaef', background: '#f8f9fb', gap: 2, flexShrink: 0 }}>
          {ET.map((t, i) => 'sep' in t
            ? <div key={'s' + i} style={{ width: 1, height: 20, background: '#e2e8f0', margin: '0 4px', flexShrink: 0 }} />
            : (
              <button key={t.cmd} title={t.t} onMouseDown={(e) => e.preventDefault()} onClick={() => exec(t.cmd)}
                style={{ width: 30, height: 30, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: 'none', background: 'transparent', borderRadius: 4, cursor: 'pointer', color: '#64748b', flexShrink: 0 }}
                onMouseEnter={(e) => { e.currentTarget.style.background = '#eee8ff'; e.currentTarget.style.color = '#5a52e0'; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#64748b'; }}>{t.icon}</button>
            ))}
        </div>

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

        {/* Footer — centered Send with a caption line (status / Outbox note). */}
        <div style={{ borderTop: '1px solid #e2e8f0', background: '#eef1f6', borderRadius: '0 0 12px 12px', padding: '0 20px', minHeight: 64, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 5, flexShrink: 0 }}>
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
          <div style={{ fontSize: 10.5, color: sendError ? '#dc2626' : (sent ? '#16a34a' : TXTSUB), fontStyle: (sendError || sent) ? 'normal' : 'italic', fontWeight: sent ? 600 : 400, textAlign: 'center' }}>
            {sendError || (sent ? '✓ Queued — appears in your Outbox' : 'Sent mail goes to your CRM Outbox, not your email client')}
          </div>
        </div>
      </div>
    </div>
  );
}
