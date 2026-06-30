"use client";
// GridView — card-grid layout for the Contacts page. Card-shaped
// presentation of the SAME data + functionality as the List view:
//  • Selection (avatar ↔ check), click-to-open
//  • Group (multi-person) badge + "+N" popover of secondary people,
//    each navigating straight to that person
//  • Inline Status / Type / Source editors (with the Manage footer)
//  • Phone + type icon
//  • Last Action with the "Created" fallback
//  • Action cluster: QuickActions, Tags, Edit, Delete (revealed on hover)
//
// Score is intentionally omitted (deferred until functionality is complete).
//
// DEFERRED: PresenceDot overlay on the avatar — needs window.vRealtime
// (same as everywhere else PresenceDot would render).

import { Ic, ActIc } from './Ic';
import PhI from './PhI';
import SDot from './SDot';
import AV from './AV';
import Tip from './Tip';
import QuickActions from './QuickActions';
import TagIconBtn from './TagIconBtn';
import ProviderGlyph from './ProviderGlyph';
import { StatusCell, MultiCell, SourceCell } from './cells';
import { TXT, TXTSUB, TXTNAME, ACT_TYPE_TO_KEY, ACTIVE_THRESHOLDS } from '@/lib/crm/constants';
import { fmtD, daysSince, sColor, fmtPhone } from '@/lib/crm/helpers';
import type { ContactRow, ActivityMap, ActivityRow } from './dashboard/ScheduleSection';

type GroupPerson = { id: string; name?: string; company?: string; role?: string; phone1?: string; phone1Type?: string };
type QuickActionKey = 'email' | 'call' | 'tour' | 'meeting' | 'sms' | 'task';

// Most-recent completed activity for a contact (shared pattern; kept local
// so this file doesn't import from /pages).
function getLastAction(cid: string, activities: ActivityMap): ActivityRow | null {
  const ca = activities[cid]; if (!ca || !ca.length) return null;
  return [...ca]
    .filter((a) => a.status !== 'planned')
    .sort((a, b) => (b.dt || b.d || '').localeCompare(a.dt || a.d || ''))[0] || null;
}

export interface GridViewProps {
  contacts: ContactRow[];
  activities: ActivityMap;
  sel?: Set<string>;
  togSel?: (id: string) => void;
  onViewContact: (c: ContactRow) => void;
  onViewPerson?: (cid: string, personId: string) => void;
  statuses: readonly string[] | string[];
  onChangeStatus: (id: string, v: string) => void;
  typeOptions: string[];
  onUpdateTypes: (id: string, v: string[]) => void;
  onManageTypes: () => void;
  sourceOptions: string[];
  onUpdateSource: (id: string, v: string) => void;
  onManageSource: () => void;
  allTags: string[];
  onUpdateTags: (id: string, tags: string[]) => void;
  onAddTag: (t: string) => void;
  onDeleteTag: (t: string) => void;
  onQuickAction: (c: ContactRow, key: QuickActionKey) => void;
  onEdit: (c: ContactRow) => void;
  onDelete: (c: ContactRow) => void;
  // "Deleted in provider" lens — when showKeep, each card gets a leading Keep
  // button (clears the providerRemovedAt flag). keepProvider picks the glyph.
  showKeep?: boolean;
  onKeep?: (c: ContactRow) => void;
  keepProvider?: string | null;
  // Shared group-popover state (same mechanism as List view) so a search
  // selection for a sub-person opens the right card's popover.
  peopleOpen: PeopleOpen;
  setPeopleOpen: (v: PeopleOpen) => void;
  peopleRef: React.RefObject<HTMLDivElement | null>;
}

type PeopleOpen = { cid: string; mode: 'click' | 'search'; personId?: string } | null;

// Exported so the Client Pipeline (ClientBoard) can render the EXACT same
// card. Optional extras let the kanban hide the avatar and make the card a
// drag source without forking the component.
export type GridCardProps = GridViewProps & {
  contact: ContactRow;
  hideAvatar?: boolean;
  draggable?: boolean;
  onCardDragStart?: (e: React.DragEvent) => void;
  cardClass?: string;
  // Pipeline (ClientBoard) variant: drop the Status cell (the column is the
  // status), put Last Action in its slot (red when overdue), and move the
  // action cluster to the name row as compact bare icons.
  pipeline?: boolean;
};

export function GridCard(props: GridCardProps) {
  const {
    contact: c, activities, sel, togSel, onViewContact, onViewPerson,
    statuses, onChangeStatus, typeOptions, onUpdateTypes, onManageTypes,
    sourceOptions, onUpdateSource, onManageSource,
    allTags, onUpdateTags, onAddTag, onDeleteTag, onQuickAction, onEdit, onDelete,
    showKeep, onKeep, keepProvider,
    peopleOpen, setPeopleOpen, peopleRef,
    hideAvatar, draggable, onCardDragStart, cardClass, pipeline,
  } = props;

  const isCo = c.displayAs === 'company' && c.company;
  const dispName = isCo ? c.company! : c.name;
  const cEmail = (c as { email?: string }).email;
  const dispSub = isCo ? c.name : (cEmail || '');
  const people = (((c as { people?: GroupPerson[] }).people) || []);
  const isGroup = people.length > 1;
  const extra = isGroup ? people.length - 1 : 0;
  // Shared popover state (mirrors List): click shows all secondary people;
  // a search match shows just that person, focused.
  const po = peopleOpen && peopleOpen.cid === c.id ? peopleOpen : null;
  const grpOpen = !!po;
  const subPeople = po && po.mode === 'search'
    ? people.filter((p) => p.id === po.personId)
    : people
        .filter((p) => p.role !== 'Primary')
        .slice()
        .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const cStatus = (c as { status?: string }).status || '';
  const cPhone1 = (c as { phone1?: string }).phone1;
  const cPhone1Type = (c as { phone1Type?: string }).phone1Type;
  const cTypes = [...(((c as { types?: string[] }).types) || [])].sort((a, b) => a.localeCompare(b)); // alpha — matches list/dup
  const cSource = (c as { source?: string }).source || '';
  const cLastContact = (c as { lastContact?: string }).lastContact;
  const cCreated = (c as { created?: string }).created;
  const la = getLastAction(c.id, activities);
  const isSel = !!(sel && sel.has(c.id));

  const stop = (e: React.MouseEvent) => e.stopPropagation();

  // Shared action cluster — Grid footer renders these full-size; the pipeline
  // renders the SAME four as compact bare (Sync-style) icons on the name row.
  const actionBtns = (
    <>
      {showKeep && onKeep && !pipeline && (
        <Tip text="Keep contact" pos="top" portal>
          <button className="aicon" onClick={() => onKeep(c)} style={{ borderColor: '#BA7517' }}>
            <ProviderGlyph provider={keepProvider} size={13} />
          </button>
        </Tip>
      )}
      <QuickActions contact={c} onAction={(ct, key) => onQuickAction(ct, key)} />
      <TagIconBtn contact={c as { id: string; tags?: string[]; name?: string; company?: string }} allTags={allTags} onUpdate={onUpdateTags} onAddTag={onAddTag} onDeleteTag={onDeleteTag} contactName={dispName} />
      <Tip text="Edit" pos="top" portal><button className="aicon" onClick={() => onEdit(c)}><Ic name="Edit" size={13} /></button></Tip>
      <Tip text="Delete" pos="top" portal><button className="aicon aicon-danger" onClick={() => onDelete(c)}><Ic name="Trash" size={13} /></button></Tip>
    </>
  );

  // Last Action (pipeline) — neutral; mirrors the phone row's icon (13/#b0b8c4)
  // + gap (6) + text (11.5px/#64748b) so its icon sits under the phone icon and
  // its date under the phone number.
  const lastActionEl = (
    // Outer span is the flex slot (keeps column alignment); the inner span is
    // the actual hotspot, sized to its content so the rest of the slot stays
    // free for drag-and-drop.
    <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', overflow: 'hidden' }}>
      <span
        className={la ? 'gc-la' : undefined}
        onClick={(e) => { e.stopPropagation(); if (la && ACT_TYPE_TO_KEY[la.t]) onQuickAction(c, ACT_TYPE_TO_KEY[la.t] as QuickActionKey); }}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%', fontSize: 11.5, color: '#64748b', overflow: 'hidden', cursor: la ? 'pointer' : 'inherit', transition: 'color .15s', padding: '9px 0', margin: '-9px 0' }}>
        <span className="la-ic" style={{ display: 'inline-flex', alignItems: 'center', flexShrink: 0, color: '#b0b8c4', transition: 'color .15s' }}><ActIc type={la ? la.t : 'Created'} size={13} style={{ color: 'currentColor' }} /></span>
        <span style={{ flexShrink: 0 }}>{la ? fmtD(la.d) : fmtD(cCreated || cLastContact || '')}</span>
        <span className="la-sub" style={{ color: TXTSUB, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{la ? (la.sub || la.t) : 'Created'}</span>
      </span>
    </span>
  );

  // Days-since-last-action badge (pipeline, top-right of the name) — same logic
  // + custom tooltip as the dashboard Active Clients "Days" column. This is
  // where the red urgency lives now (the Last Action row stays neutral).
  const laDays = daysSince(la ? la.d : cLastContact);
  const dueTh = ACTIVE_THRESHOLDS[cStatus];
  const isOverdue = dueTh != null && laDays != null && laDays >= dueTh;
  // Shared tooltip for the gutter swatch + days count (they go hand in hand):
  // the action-cadence warning when overdue, else the days-since context.
  const daysTip = laDays == null ? null : (isOverdue ? (
    <div style={{ textAlign: 'center' }}>
      {dueTh != null && <div style={{ color: sColor(cStatus), fontWeight: 500 }}>{`${cStatus} Clients Require Action Within ${dueTh} ${dueTh === 1 ? 'Day' : 'Days'}`}</div>}
      <div style={{ marginTop: dueTh != null ? 6 : 0 }}>Update Status Accordingly</div>
    </div>
  ) : (
    <div style={{ textAlign: 'center' }}>Days Last Action</div>
  ));
  const daysNum = <span style={{ fontSize: 10, fontWeight: 600, color: isOverdue ? '#dc2626' : '#94a3b8', fontVariantNumeric: 'tabular-nums' }}>{laDays}</span>;
  // Single gutter element spanning the name + email lines: status swatch
  // (10px, matches the column-header dot — aligned to the name line) over the
  // days count (aligned to the email line). ONE Tip wraps both so moving the
  // cursor swatch->count keeps the tooltip up (no blink). Lives in the gutter
  // the avatar vacated.
  const swatchEl = <span style={{ width: 10, height: 10, borderRadius: 3, background: cStatus ? sColor(cStatus) : '#cbd5e1', display: 'block', flexShrink: 0 }} />;
  const gutterInner = (
    <span style={{ width: 13, flexShrink: 0, alignSelf: 'stretch', display: 'flex', flexDirection: 'column', cursor: daysTip ? 'pointer' : 'default', transform: 'translateY(1px)' }}>
      <span style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{swatchEl}</span>
      <span style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{laDays != null ? daysNum : null}</span>
    </span>
  );
  const gutterEl = !pipeline ? null : (daysTip
    ? <Tip pos="top" persistent portal tipStyle={{ padding: '9px 12px', fontSize: 12 }} text={daysTip}>{gutterInner}</Tip>
    : gutterInner);

  return (
    <div
      className={'grid-card' + (cardClass ? ' ' + cardClass : '')}
      data-card-id={c.id}
      draggable={draggable}
      onDragStart={onCardDragStart}
      // Rest cursor (move) comes from CSS; on press we add .gc-grabbing so the
      // closed-hand shows (inline cursor would override the press state, and
      // :active is unreliable on draggable elements).
      onMouseDown={draggable ? (e) => e.currentTarget.classList.add('gc-grabbing') : undefined}
      onMouseUp={draggable ? (e) => e.currentTarget.classList.remove('gc-grabbing') : undefined}
      onMouseLeave={draggable ? (e) => e.currentTarget.classList.remove('gc-grabbing') : undefined}
      onDragEnd={draggable ? (e) => e.currentTarget.classList.remove('gc-grabbing') : undefined}
      style={isSel ? { outline: '2px solid var(--primary)', outlineOffset: -2 } : undefined}
    >
      <div className="gc-top">
        {!hideAvatar && (
        // For a group, the avatar doubles as the members toggle (a bigger target than the +N chevron).
        <div onClick={isGroup ? (e) => { e.stopPropagation(); setPeopleOpen(grpOpen ? null : { cid: c.id, mode: 'click' }); } : undefined}
             className={isGroup ? 'grp-av-toggle' : undefined}
             style={{ width: 36, height: 36, flexShrink: 0, cursor: isGroup ? 'pointer' : undefined }}>
          <AV name={dispName} size={36} group={isGroup} />
        </div>
        )}
        <div style={{ flex: 1, minWidth: 0, ...(pipeline ? { display: 'flex', gap: 10, alignItems: 'stretch' } : {}) }}>
          {/* Pipeline gutter (swatch over count) — in-flow so its single Tip
              positions correctly; the text column sits to its right. */}
          {gutterEl}
          <div style={{ minWidth: 0, ...(pipeline ? { flex: 1, position: 'relative' } : {}) }}>
            <div className="gc-idblock">
            <div className="gc-name" style={{ display: 'flex', alignItems: 'center', gap: 2, lineHeight: 1.3, ...(pipeline ? { position: 'relative' } : {}) }}>
              <span className="cname-name" onClick={() => onViewContact(c)} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0, transition: 'color .12s', cursor: 'pointer' }}>{dispName}</span>
              {isGroup && (
                <span
                  className={'grp-trig' + (grpOpen ? ' is-open' : '')}
                  onClick={(e) => { e.stopPropagation(); setPeopleOpen(grpOpen ? null : { cid: c.id, mode: 'click' }); }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 1, flexShrink: 0, padding: '1px 5px', borderRadius: 6, cursor: 'pointer', fontSize: 11, fontWeight: 600, lineHeight: 1 }}
                >
                  <span className="gt-ct" style={{ fontSize: 11, lineHeight: 1 }}>+{extra}</span>
                  <span className="gt-ic" style={{ display: 'inline-flex', alignItems: 'center', transform: grpOpen ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }}><Ic name="ChevronDown" size={12} /></span>
                </span>
              )}
            </div>
            <div className="gc-email" style={{ lineHeight: 1.3, ...(pipeline ? { marginTop: 2 } : {}) }}>
              <span onClick={() => dispSub && onViewContact(c)} style={{ display: 'inline-block', maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', verticalAlign: 'bottom', cursor: dispSub ? 'pointer' : 'inherit' }}>{dispSub}</span>
            </div>
            </div>{/* /gc-idblock */}
            {/* Pipeline action cluster — absolutely positioned over the name+email
                block, vertically centered between the card top and the divider.
                Lives here (not inside .gc-name) so the 24px buttons + hover grow
                aren't clipped by .gc-name's overflow:hidden. The left fade-mask
                gradient handles long names/emails on hover. */}
            {pipeline && <div className="gc-actions gc-actions-bare" onClick={stop} style={{ position: 'absolute', left: 'round(calc(50% - 37px), 1px)', top: 0, bottom: 0, display: 'flex', alignItems: 'center' }}>{actionBtns}</div>}
            {/* Pipeline select check — styled like an action icon (bare grey 14px
                check), right-aligned on the same icon row. Reveals on card hover;
                grey ring on its own hover; filled purple + white check when selected. */}
            {pipeline && (
              <div className={'gc-selcheck' + (isSel ? ' on' : '')} onClick={(e) => { e.stopPropagation(); togSel && togSel(c.id); }}
                   style={{ position: 'absolute', right: 0, top: 0, bottom: 0, display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                <span className="gc-selcheck-btn" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, borderRadius: '50%' }}>
                  <Ic name="Check" size={14} strokeWidth={3} />
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Group popover — full card width, dropping just below the header. Each
          row mirrors gc-top (avatar centered under the main avatar at the same
          x, name aligned) so it reads like the List view's inline group popup.
          top:52 = card padding-top (16) + avatar (36). */}
      {isGroup && grpOpen && subPeople.length > 0 && (
        <div ref={peopleRef} onClick={stop} style={{ position: 'absolute', left: 0, right: 0, top: 52, zIndex: 100, background: '#fff', border: '1px solid #d4d4e8', borderRadius: '0 0 10px 10px', boxShadow: '0 12px 28px rgba(0,0,0,.18)', overflow: 'hidden' }}>
          {subPeople.map((p, pi, arr) => (
            <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 16px', cursor: 'pointer', fontSize: 12, borderBottom: pi < arr.length - 1 ? '1px solid #e2e8f0' : 'none' }}
                 onClick={(e) => { e.stopPropagation(); setPeopleOpen(null); (onViewPerson || (() => onViewContact(c)))(c.id, p.id); }}
                 onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }}
                 onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}>
              <div style={{ width: 36, display: 'flex', justifyContent: 'center', flexShrink: 0 }}><AV name={p.name || 'Unnamed'} size={30} /></div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, color: TXTNAME, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name || 'Unnamed'}</div>
                {p.phone1 && <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: TXT }}><PhI type={p.phone1Type} />{fmtPhone(p.phone1)}</div>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Two 2-field rows: Phone + Type, then Status + Source (which pair
          naturally). Columns align vertically (Phone over Status, Type over
          Source). The card body is not a navigation target — only the name
          (see gc-name above) opens the contact, matching List view; the cells
          handle their own edit clicks. */}
      <div className="gc-meta" style={{ borderTop: '1px solid #edf0f4', paddingTop: 5 }}>
        <span className="gc-phone">
          {cPhone1 ? <PhI type={cPhone1Type} /> : null}
          {cPhone1
            ? <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{fmtPhone(cPhone1)}</span>
            : <span style={{ color: '#cbd5e1' }}>No phone</span>}
        </span>
        <MultiCell compact icon="TabUser" placeholder="Type" values={cTypes} options={typeOptions} onUpdate={(v) => onUpdateTypes(c.id, v)} onManageClick={onManageTypes} />
      </div>
      {/* Pull the Status row up: the two editor rows are taller than their
          centered text, so the row gap visually doubles the inner half-space.
          The negative margin trims the inter-row gap to match the spacing
          above the phone row and below the status row. */}
      <div className="gc-meta" style={{ marginTop: -10 }}>
        {/* Pipeline drops the Status cell (the column IS the status) and puts
            Last Action here instead; Grid keeps the editable Status cell. */}
        {pipeline
          ? lastActionEl
          : <StatusCell compact icon="Signal" placeholder="Status" value={cStatus} options={statuses} onUpdate={(v) => onChangeStatus(c.id, v)} />}
        <SourceCell compact icon="Globe" placeholder="Source" value={cSource} options={sourceOptions} onUpdate={(v) => onUpdateSource(c.id, v)} onManageClick={onManageSource} />
      </div>

      {/* Grid footer (Last Action + full-size action cluster). The pipeline
          omits it — Last Action moved into the Status slot, actions to the
          name row. */}
      {!pipeline && (
      <div className="gc-footer" style={{ position: 'relative' }}>
        <span
          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, lineHeight: 1, color: TXT, minWidth: 0, overflow: 'hidden', cursor: la ? 'pointer' : 'default' }}
          onClick={(e) => { e.stopPropagation(); if (la && ACT_TYPE_TO_KEY[la.t]) onQuickAction(c, ACT_TYPE_TO_KEY[la.t] as QuickActionKey); }}
          onMouseEnter={(e) => { if (!la) return; e.currentTarget.style.color = 'var(--primary)'; const ic = e.currentTarget.querySelector('.la-ic') as HTMLElement | null; if (ic) ic.style.color = 'var(--primary)'; }}
          onMouseLeave={(e) => { e.currentTarget.style.color = TXT; const ic = e.currentTarget.querySelector('.la-ic') as HTMLElement | null; if (ic) ic.style.color = '#b0b8c4'; }}
        >
          <span className="la-ic" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 13, height: 13, flexShrink: 0, color: '#b0b8c4', transition: 'color .15s' }}>
            <ActIc type={la ? la.t : 'Created'} size={13} style={{ color: 'currentColor' }} />
          </span>
          {la
            ? <>
                <span style={{ lineHeight: 1 }}>{fmtD(la.d)}</span>
                <span className="la-sub" style={{ color: TXTSUB, lineHeight: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', transition: 'color .15s' }}>{la.sub || la.t}</span>
              </>
            : <>
                <span style={{ lineHeight: 1 }}>{fmtD(cCreated || cLastContact || '')}</span>
                <span className="la-sub" style={{ color: TXTSUB, lineHeight: 1 }}>Created</span>
              </>}
        </span>
        <div className="gc-actions gc-actions-bare" onClick={stop} style={{ position: 'absolute', left: 'round(calc(50% - 25px), 1px)', top: 8, bottom: 0, display: 'flex', alignItems: 'center' }}>{actionBtns}</div>
        <div className={'gc-selcheck' + (isSel ? ' on' : '')} onClick={(e) => { e.stopPropagation(); togSel && togSel(c.id); }} style={{ position: 'absolute', right: 0, top: 8, bottom: 0, display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
          <span className="gc-selcheck-btn" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, borderRadius: '50%' }}>
            <Ic name="Check" size={14} strokeWidth={3} />
          </span>
        </div>
      </div>
      )}
    </div>
  );
}

export default function GridView(props: GridViewProps) {
  const { contacts } = props;
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
      // Right pad is 18 (not 24) so 18 + the 6px scroll-gutter = 24px of
      // visual margin — matching the 24px left pad and the toolbar's Add/Sort
      // buttons, so the rightmost column lines up under the Add button.
      gap: 14, padding: '0 18px 24px 24px', alignItems: 'start',
    }}>
      {contacts.map((c) => <GridCard key={c.id} {...props} contact={c} />)}
      {contacts.length === 0 && (
        <div style={{ gridColumn: '1/-1', textAlign: 'center', padding: 60, color: TXTSUB }}>
          No contacts found
        </div>
      )}
    </div>
  );
}
