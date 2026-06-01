// ActivityModal — shape-correct port of crm/js/activity.jsx's
// ActivityModalShared (~466 lines in the original; ~250 here).
//
// What's preserved from the original verbatim:
//  • Dark purple header (#5a52e0) with the activity-type icon + label
//  • Tab strip across the top: each activity action gets its own set
//    (Call: Connected/Voicemail/Scheduled; Tour: Schedule/Toured;
//    Meeting: Scheduled/Attended/Cancelled; Text: Sent/Received/
//    Scheduled; Task: New/Completed)
//  • Date + time fields (HTML5 inputs here — custom calendar/time
//    picker port comes later)
//  • Subject + Message fields
//  • Listings field (Tour only)
//  • Tour ↔ outcome status mapping (sub determines status: planned /
//    completed / cancelled — same deriveActivityStatus rule)
//  • Save button writes a properly-shaped activity record with id,
//    cid, n, d, dt, t, sub, status, l, subject, m
//  • Calls onLog(record) + onClose() — same surface the dashboard
//    sections were stubbed against
//
// What's DEFERRED (will land in a follow-up commit):
//  • Custom calendar grid + 15-min time picker (replaced with HTML5
//    <input type="date"> / <input type="time"> for now)
//  • Attachments grid (Meeting only)
//  • Invitees chip grid (Meeting only)
//  • Location + Duration fields (Meeting only)
//  • Task-name field (Task only)
//  • Multi-person submenu in the header (when a contact has >1 person)
//  • Follow-up action chips below the form (Schedule Email/Call/Tour
//    after logging an outcome)
//  • Dual date/time mode (currently disabled in the original too)

import { useState, useEffect, type ReactNode } from 'react';
import { Ic, ActIc } from '../Ic';
import { TXT, TXTSUB } from '../../lib/constants';

// ── Action config ──────────────────────────────────────────
// Mirrors the CFGS object in crm/js/activity.jsx line 60.
// Each tab is [subKey, label, iconKey]. iconKey is rendered as a
// small SVG inside the tab (see mkIc below).
interface ActionCfg {
  label: 'Email' | 'Call' | 'Tour' | 'Meeting' | 'Text' | 'Task';
  tabs: Array<[string, string, IconKey]>;
  fields: Array<'date' | 'time' | 'subject' | 'message' | 'listings'>;
  save: string;
}
type IconKey = 'check' | 'cal' | 'nope' | 'send' | 'msg' | 'plus';
const CFGS: Record<string, ActionCfg> = {
  call:    { label: 'Call',    tabs: [['Connected', 'Connected', 'check'], ['Voicemail', 'Voicemail', 'msg'], ['Scheduled', 'Scheduled', 'cal']], fields: ['date', 'time', 'subject', 'message'],            save: 'SAVE' },
  tour:    { label: 'Tour',    tabs: [['Scheduled', 'Schedule', 'cal'],     ['Toured', 'Toured', 'check']],                                       fields: ['date', 'time', 'message', 'listings'],          save: 'SAVE' },
  meeting: { label: 'Meeting', tabs: [['Scheduled', 'Scheduled', 'cal'],    ['Attended', 'Attended', 'check'], ['Cancelled', 'Cancelled', 'nope']], fields: ['date', 'time', 'subject', 'message'],         save: 'SAVE' },
  sms:     { label: 'Text',    tabs: [['Sent', 'Sent', 'send'],             ['Received', 'Received', 'msg'], ['Scheduled', 'Scheduled', 'cal']], fields: ['date', 'time', 'subject', 'message'],            save: 'SEND' },
  task:    { label: 'Task',    tabs: [['New', 'New Task', 'plus'],          ['Completed', 'Completed', 'check']],                                fields: ['date', 'time', 'subject', 'message'],            save: 'SAVE' },
};

// Mirrors crm/js/data.js deriveActivityStatus — sub value drives the
// activity's lifecycle status (planned / completed / cancelled).
function deriveActivityStatus(sub: string): 'planned' | 'completed' | 'cancelled' {
  if (sub === 'Scheduled' || sub === 'New') return 'planned';
  if (sub === 'Cancelled') return 'cancelled';
  return 'completed';
}

// Real UUID v4. crypto.randomUUID exists in all modern browsers; the
// fallback matches the original shim in crm/js/data.js for parity.
function uid(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

// Tab-strip icon — same paths as the original mkIc helper inside the
// modal. Kept as a small switch so the bundle doesn't have to import
// six separate icons.
function tabIcon(name: IconKey): ReactNode {
  const p = { width: 13, height: 13, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: '2', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (name === 'check') return <svg {...p} strokeWidth="2.2"><polyline points="20 6 9 17 4 12" /></svg>;
  if (name === 'cal')   return <svg {...p}><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>;
  if (name === 'nope')  return <svg {...p}><circle cx="12" cy="12" r="10" /><line x1="4.93" y1="4.93" x2="19.07" y2="19.07" /></svg>;
  if (name === 'send')  return <svg {...p}><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></svg>;
  if (name === 'msg')   return <svg {...p}><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" /></svg>;
  return <svg {...p}><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>;
}

// ── Public type ────────────────────────────────────────────
export interface ActivityRecord {
  id: string;
  cid: string;
  personId: string | null;
  n: string;
  d: string;
  dt: string;
  t: string;
  sub: string;
  status: 'planned' | 'completed' | 'cancelled';
  l: string;
  subject: string;
  m: string;
}

export interface ActivityModalProps {
  contact: { id: string; name: string; people?: Array<{ id: string; name: string; role?: string }> };
  action: 'call' | 'tour' | 'meeting' | 'sms' | 'task';
  existing?: Partial<ActivityRecord> | null;
  defaultTab?: string;
  prefillSubject?: string;
  prefillMessage?: string;
  onClose: () => void;
  onLog: (rec: ActivityRecord) => void;
}

const BC = '#5a52e0';

export default function ActivityModal({
  contact, action, existing, defaultTab, prefillSubject, prefillMessage,
  onClose, onLog,
}: ActivityModalProps) {
  const cfg = CFGS[action];
  const nowD = new Date().toISOString().slice(0, 10);
  const nw = new Date();
  const nowT = String(nw.getHours()).padStart(2, '0') + ':' + String(nw.getMinutes()).padStart(2, '0');
  // Extract HH:MM from existing.dt if present
  const exTm = (existing && existing.dt && existing.dt.includes('T')) ? existing.dt.split('T')[1].slice(0, 5) : '';
  const isSchedNew = !existing && defaultTab === 'Scheduled';

  const [tab,  setTab]  = useState<string>(existing?.sub || defaultTab || cfg.tabs[0][0]);
  const [dt,   setDt]   = useState<string>(existing?.d || nowD);
  const [tm,   setTm]   = useState<string>(existing ? (exTm || nowT) : (isSchedNew ? '' : nowT));
  const [subj, setSubj] = useState<string>(existing?.subject || prefillSubject || '');
  const [ms,   setMs]   = useState<string>(existing?.m || prefillMessage || '');
  const [ls,   setLs]   = useState<string>(existing?.l || '');

  // Escape key closes the modal — same as the original.
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);

  if (!cfg) return null;

  const hasF = (f: string): boolean => cfg.fields.includes(f as never);

  const doSave = () => {
    const actType = cfg.label;
    const dStr = dt || nowD;
    const tStr = (hasF('time') && tm) ? tm : nowT;
    // Append save-time seconds so two activities logged in the same
    // minute have distinct dt for sort tie-breaking (per the original).
    const sec = String(new Date().getSeconds()).padStart(2, '0');
    const dtStr = dStr + 'T' + tStr + ':' + sec + 'Z';
    const msgText = ms.trim() || 'Activity logged';
    const rec: ActivityRecord = {
      id:        existing?.id || uid(),
      cid:       contact.id,
      personId:  null,
      n:         contact.name,
      d:         dStr,
      dt:        dtStr,
      t:         actType,
      sub:       tab,
      status:    deriveActivityStatus(tab),
      l:         ls.trim(),
      subject:   subj.trim(),
      m:         msgText,
    };
    onLog(rec);
    onClose();
  };

  const I2: React.CSSProperties = {
    width: '100%', padding: '9px 12px', borderRadius: 6,
    border: '1px solid #d4d4e8', fontSize: 13, outline: 'none',
    color: '#555', background: '#fff', fontFamily: "'Open Sans',sans-serif",
  };
  const L: React.CSSProperties = {
    fontSize: 11, fontWeight: 600, color: '#94a3b8',
    marginBottom: 8, display: 'block', letterSpacing: '.5px', textTransform: 'uppercase',
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,.35)',
      display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
      zIndex: 1000, padding: 24, paddingTop: 'max(16px, calc(50vh - 320px))',
    }} onClick={onClose}>
      <div style={{
        borderRadius: 12, width: '100%', maxWidth: 480, background: '#fff',
        boxShadow: '0 20px 60px rgba(0,0,0,.2)',
        border: '1px solid #d4d4e8',
        display: 'flex', flexDirection: 'column',
        maxHeight: '90vh', overflow: 'hidden',
      }} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={{
          background: BC, padding: '16px 18px',
          display: 'flex', alignItems: 'center',
          flexShrink: 0, position: 'relative', WebkitFontSmoothing: 'antialiased',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ActIc type={cfg.label} size={16} style={{ color: '#fff' }} />
            <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase' }}>{cfg.label}</span>
          </div>
          <span style={{
            position: 'absolute', left: 0, right: 0, textAlign: 'center',
            fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,.85)', pointerEvents: 'none',
          }}>{contact.name}</span>
          <div style={{
            marginLeft: 'auto', cursor: 'pointer', color: 'rgba(255,255,255,.85)',
            display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s',
          }}
            onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }}
            onClick={onClose}>
            <Ic name="X" size={15} />
          </div>
        </div>

        {/* Tab strip */}
        <div style={{ display: 'flex', flexShrink: 0, borderBottom: '1px solid #b0b8c4' }}>
          {cfg.tabs.map((t, idx) => {
            const a = tab === t[0];
            return (
              <div key={t[0]} onClick={() => setTab(t[0])} style={{
                flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
                padding: '13px 8px', cursor: 'pointer',
                fontSize: 9.5, fontWeight: a ? 700 : 600,
                color: a ? BC : TXTSUB,
                background: a ? '#ede9fe' : '#eceef2',
                letterSpacing: '.3px', textTransform: 'uppercase',
                transition: 'all .15s',
                borderRight: idx < cfg.tabs.length - 1 ? '1px solid #b0b8c4' : 'none',
                gap: 6,
              }}
                onMouseEnter={(e) => { if (!a) e.currentTarget.style.background = '#e2e5eb'; }}
                onMouseLeave={(e) => { if (!a) e.currentTarget.style.background = '#eceef2'; }}>
                {tabIcon(t[2])}<span>{t[1]}</span>
              </div>
            );
          })}
        </div>

        {/* Body */}
        <div style={{ padding: 20, overflowY: 'auto' }}>
          {hasF('date') && hasF('time') && (
            <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
              <div style={{ flex: 1 }}>
                <label style={L}>Date</label>
                <input type="date" value={dt} onChange={(e) => setDt(e.target.value)} style={I2} />
              </div>
              <div style={{ flex: 1 }}>
                <label style={L}>Time</label>
                <input type="time" value={tm} onChange={(e) => setTm(e.target.value)} style={I2} />
              </div>
            </div>
          )}
          {hasF('listings') && (
            <div style={{ marginBottom: 16 }}>
              <label style={L}>Listings</label>
              <input value={ls} onChange={(e) => setLs(e.target.value)} placeholder="e.g. 250 Collins Ave 25C" style={I2} />
            </div>
          )}
          {hasF('subject') && (
            <div style={{ marginBottom: 16 }}>
              <label style={L}>Subject</label>
              <input value={subj} onChange={(e) => setSubj(e.target.value)} style={I2} />
            </div>
          )}
          {hasF('message') && (
            <div style={{ marginBottom: 0 }}>
              <label style={L}>Message / Notes</label>
              <textarea value={ms} onChange={(e) => setMs(e.target.value)} rows={5}
                style={{ ...I2, fontFamily: "'Open Sans',sans-serif", resize: 'vertical' }} />
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{
          borderTop: '1px solid #d4d4e8', background: '#e6e9f0',
          padding: '14px 24px', display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexShrink: 0, borderRadius: '0 0 12px 12px',
        }}>
          <button onClick={doSave} style={{
            height: 34, padding: '0 28px', fontSize: 11, fontWeight: 600,
            letterSpacing: '.04em', border: '1px solid #b0b8c4', borderRadius: 5,
            background: '#f8f9fb', color: TXT, cursor: 'pointer',
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            transition: 'all .15s', textTransform: 'uppercase',
          }}
            onMouseEnter={(e) => { e.currentTarget.style.background = BC; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = BC; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#f8f9fb'; e.currentTarget.style.color = TXT; e.currentTarget.style.borderColor = '#b0b8c4'; }}>
            {cfg.save}
          </button>
        </div>
      </div>
    </div>
  );
}
