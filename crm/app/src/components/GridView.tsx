// GridView — card-grid layout for the Contacts page. Verbatim port
// of crm/js/contacts-page.jsx's GridView (line 189).
//
// What's preserved:
//  • CSS Grid: repeat(auto-fill, minmax(260px, 1fr)) so cards reflow
//    naturally as the page width changes
//  • .grid-card / .gc-* classes already in global.css from the
//    verbatim CSS port, so the visual is byte-identical
//  • Avatar + checkbox flip on hover (.sel-av .sel-chk pattern from
//    the original — selection state shows the check, hover state
//    shows it ready)
//  • Status dot + status label + dot separator + source
//  • Type pills row (only when contact has types)
//  • Score progress bar in the tier color
//  • Footer: "Score: NN" + last action timeline mini-strip
//
// DEFERRED: PresenceDot overlay on the avatar — needs window.vRealtime
// port (same as everywhere else PresenceDot would render).

import { Ic } from './Ic';
import PhI from './PhI';
import SDot from './SDot';
import AV from './AV';
import { ActIc } from './Ic';
import { TXTSUB } from '../lib/constants';
import { fmtD, sColor } from '../lib/helpers';
import type { ContactRow, ActivityMap, ActivityRow } from './dashboard/ScheduleSection';

// Helper: most-recent completed activity for a contact. Shared
// pattern with the rest of the app — kept local here so this file
// doesn't import from /pages.
function getLastAction(cid: string, activities: ActivityMap): ActivityRow | null {
  const ca = activities[cid]; if (!ca || !ca.length) return null;
  return [...ca]
    .filter((a) => a.status !== 'planned')
    .sort((a, b) => {
      const at = a.dt || a.d || '';
      const bt = b.dt || b.d || '';
      return bt.localeCompare(at);
    })[0] || null;
}

export interface GridViewProps {
  contacts: ContactRow[];
  activities: ActivityMap;
  onViewContact: (c: ContactRow) => void;
  sel?: Set<string>;
  togSel?: (id: string) => void;
}

export default function GridView({ contacts, activities, onViewContact, sel, togSel }: GridViewProps) {
  void Ic; // ActIc imported from same module; keeps TS happy on unused-import paths
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
      gap: 14, padding: '0 24px 24px',
    }}>
      {contacts.map((c) => {
        const isCo = c.displayAs === 'company' && c.company;
        const dispName = isCo ? c.company : c.name;
        const cEmail = (c as { email?: string }).email;
        const dispSub = isCo ? c.name : (cEmail || '');
        const people = (c as { people?: unknown[] }).people || [];
        const isGroup = people.length > 1;
        const extra = isGroup ? people.length - 1 : 0;
        const cStatus = (c as { status?: string }).status || '';
        const cPhone1 = (c as { phone1?: string }).phone1;
        const cPhone1Type = (c as { phone1Type?: string }).phone1Type;
        const cTypes = ((c as { types?: string[] }).types) || [];
        const cSource = (c as { source?: string }).source || '';
        const cScore = (c as { score?: number }).score ?? 0;
        const cLastContact = (c as { lastContact?: string }).lastContact;
        const sc = sColor(cStatus);
        const la = getLastAction(c.id, activities);
        const isSel = sel && sel.has(c.id);
        return (
          <div
            key={c.id}
            className="grid-card"
            onClick={() => onViewContact(c)}
            style={isSel ? { outline: '2px solid #5a52e0', outlineOffset: -2 } : undefined}
          >
            <div className="gc-top">
              <div className={'sel-av' + (isSel ? ' sel-on' : '')}
                   onClick={(e) => { e.stopPropagation(); togSel && togSel(c.id); }}
                   style={{ position: 'relative', width: 36, height: 36, flexShrink: 0, cursor: 'pointer' }}>
                <AV name={dispName} size={36} />
                {isGroup && (
                  <div style={{
                    position: 'absolute', right: -3, bottom: -3,
                    width: 18, height: 18, borderRadius: '50%',
                    background: '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    boxShadow: '0 1px 3px rgba(0,0,0,.18)',
                  }}>
                    <Ic name="UsersFilled" size={12} style={{ color: '#64748b' }} />
                  </div>
                )}
                <div className="sel-chk" style={{
                  position: 'absolute', inset: 0, borderRadius: '50%',
                  background: '#5a52e0', display: 'flex',
                  alignItems: 'center', justifyContent: 'center',
                }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </div>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="gc-name">
                  {dispName}
                  {extra > 0 && <span style={{ color: TXTSUB, fontWeight: 500, fontSize: 11, marginLeft: 6 }}>+{extra}</span>}
                </div>
                <div className="gc-email">{dispSub}</div>
              </div>
            </div>
            <div className="gc-row">
              {cPhone1 ? <PhI type={cPhone1Type} /> : null}{cPhone1}
            </div>
            <div className="gc-row" style={{ gap: 8 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <SDot status={cStatus} size={8} />
                <span style={{ fontSize: 10.5, fontWeight: 600 }}>{cStatus || '——'}</span>
              </span>
              <span style={{ color: '#cbd5e1' }}>·</span>
              <span style={{ fontSize: 11 }}>{cSource}</span>
            </div>
            {cTypes.length > 0 && (
              <div className="gc-tags">
                {cTypes.map((t) => <span key={t} className="gc-tag">{t}</span>)}
              </div>
            )}
            <div className="gc-score-bar">
              <div className="gc-score-fill" style={{ width: cScore + '%', background: sc }} />
            </div>
            <div className="gc-footer">
              <span style={{ fontSize: 10, color: TXTSUB }}>Score: {cScore}</span>
              <span style={{ fontSize: 10, color: TXTSUB }}>
                {la
                  ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      <ActIc type={la.t} size={10} style={{ color: TXTSUB }} />
                      {la.sub} · {fmtD(la.d)}
                    </span>
                  : fmtD(cLastContact)}
              </span>
            </div>
          </div>
        );
      })}
      {contacts.length === 0 && (
        <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: 60, color: TXTSUB }}>
          No contacts found
        </div>
      )}
    </div>
  );
}
