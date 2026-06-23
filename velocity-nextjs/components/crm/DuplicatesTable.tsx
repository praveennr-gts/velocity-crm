"use client";
// DuplicatesTable — the duplicates overview: the List view's look + full inline
// functionality, but rows are GROUPED by duplicate set (any size, 2+). Each
// group is a white block with a header (Duplicate/Possible chip + what matched +
// Merge + "Compare fields"). Selecting a row marks it as the one to KEEP (blue),
// and Merge folds the rest into it with default field resolution; "Compare
// fields" opens <DuplicateCompare/> in a modal for per-field control.
//
// Built from the SAME reusable cell components the List rows use (StatusCell,
// MultiCell, SourceCell, QuickActions, TagIconBtn) wired to the SAME handlers —
// so editing here behaves identically, with zero changes to the List view.
import { useState } from 'react';
import { Ic } from './Ic';
import AV from './AV';
import PhI from './PhI';
import QuickActions from './QuickActions';
import TagIconBtn from './TagIconBtn';
import { StatusCell, MultiCell, SourceCell } from './cells';
import { suggestSurvivor, type DuplicateGroup, type DedupContact } from '@/lib/crm/dedup';
import type { ContactRow } from './dashboard/ScheduleSection';

type QuickActionKey = 'email' | 'call' | 'tour' | 'meeting' | 'sms' | 'task';

const TXT = '#334155';
const SUB = '#94a3b8';
const BORDER = '#e5e7eb';

const reasonText = (g: DuplicateGroup): string => {
  const parts: string[] = [];
  if (g.reasons.includes('email')) parts.push('email');
  if (g.reasons.includes('phone')) parts.push('phone');
  if (g.reasons.includes('name')) parts.push('name + company');
  return parts.length ? 'Matched on ' + parts.join(', ') : 'Possible match';
};

export interface DuplicatesTableProps {
  groups: DuplicateGroup[];
  statuses: readonly string[] | string[];
  typeOptions: string[];
  sourceOptions: string[];
  allTags: string[];
  onChangeStatus: (id: string, v: string) => void;
  onUpdateTypes: (id: string, v: string[]) => void;
  onManageTypes: () => void;
  onUpdateSource: (id: string, v: string) => void;
  onManageSource: () => void;
  onUpdateTags: (id: string, tags: string[]) => void;
  onAddTag: (t: string) => void;
  onDeleteTag: (t: string) => void;
  onQuickAction: (c: ContactRow, key: QuickActionKey) => void;
  onEdit: (c: ContactRow) => void;
  onDelete: (c: ContactRow) => void;
  onOpenContact: (c: ContactRow) => void;
  onCompare: (group: DuplicateGroup) => void;
  onMerge: (group: DuplicateGroup, survivorId: string) => void;
  busyKey?: string | null;
}

export default function DuplicatesTable(props: DuplicatesTableProps) {
  const {
    groups, statuses, typeOptions, sourceOptions, allTags,
    onChangeStatus, onUpdateTypes, onManageTypes, onUpdateSource, onManageSource,
    onUpdateTags, onAddTag, onDeleteTag, onQuickAction, onEdit, onDelete,
    onOpenContact, onCompare, onMerge, busyKey,
  } = props;

  // Which record in each group is the survivor (the one we KEEP). Defaults to
  // the most-complete record; clicking another row reassigns it.
  const [survivorSel, setSurvivorSel] = useState<Record<string, string>>({});
  const survivorOf = (g: DuplicateGroup) => survivorSel[g.key] ?? suggestSurvivor(g).id;
  const setSurvivor = (g: DuplicateGroup, id: string) => setSurvivorSel((p) => ({ ...p, [g.key]: id }));

  const headerBtn: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', gap: 6, height: 30, padding: '0 12px', borderRadius: 6, border: '1px solid #d4d4e8', background: '#fff', fontSize: 12, fontWeight: 600, color: '#64748b', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", transition: 'all .15s', whiteSpace: 'nowrap' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, padding: '4px 24px 40px', fontFamily: "'Open Sans',sans-serif" }}>
      {groups.map((g) => {
        const sid = survivorOf(g);
        const busy = busyKey === g.key;
        const high = g.confidence === 'high';
        return (
          <div key={g.key} style={{ border: `1px solid ${BORDER}`, borderRadius: 10, overflow: 'hidden', background: '#fff' }}>
            {/* Group header — confidence + what matched + actions */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: '#f8fafc', borderBottom: `1px solid ${BORDER}` }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.4px', textTransform: 'uppercase', color: high ? 'var(--primary)' : 'var(--amber-800)' }}>{high ? 'Duplicate' : 'Possible duplicate'}</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: SUB }}>
                <Ic name="Copy" size={13} style={{ color: high ? 'var(--primary)' : 'var(--amber-700)' }} />
                {reasonText(g)} · {g.contacts.length} contacts
              </span>
              <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
                <button title="Compare fields and merge with full control" onClick={() => onCompare(g)} disabled={busy} style={headerBtn}
                  onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--primary)'; e.currentTarget.style.color = 'var(--primary)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.borderColor = '#d4d4e8'; e.currentTarget.style.color = '#64748b'; }}>
                  <Ic name="Copy" size={13} /> Compare fields
                </button>
                <button title="Merge the rest into the selected contact" onClick={() => onMerge(g, sid)} disabled={busy} style={{ ...headerBtn, background: 'var(--primary)', borderColor: 'var(--primary)', color: '#fff', opacity: busy ? .6 : 1 }}
                  onMouseEnter={(e) => { if (!busy) e.currentTarget.style.filter = 'brightness(1.08)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.filter = 'none'; }}>
                  <Ic name="Users" size={13} /> {busy ? 'Merging…' : 'Merge'}
                </button>
              </div>
            </div>

            {/* Member rows — select one to KEEP (blue); the rest merge into it */}
            <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed' }}>
              <colgroup>
                <col style={{ width: 150 }} />{/* keep toggle */}
                <col />{/* name */}
                <col style={{ width: 150 }} />{/* phone */}
                <col style={{ width: 130 }} />{/* status */}
                <col style={{ width: 165 }} />{/* type */}
                <col style={{ width: 150 }} />{/* source */}
                <col style={{ width: 160 }} />{/* actions */}
              </colgroup>
              <tbody>
                {g.contacts.map((dc, i) => {
                  const c = dc as unknown as ContactRow;
                  const keep = dc.id === sid;
                  const cName = (dc.name as string) || '';
                  const cEmail = (dc.email as string) || '';
                  const cPhone1 = (dc.phone1 as string) || '';
                  const cPhone1Type = (dc as { phone1Type?: string }).phone1Type;
                  const cStatus = (dc as { status?: string }).status || '';
                  const cTypes = ((dc as { types?: string[] }).types) || [];
                  const cSource = (dc as { source?: string }).source || '';
                  const cTags = ((dc as { tags?: string[] }).tags) || [];
                  const td: React.CSSProperties = { padding: '8px 8px', borderBottom: i === g.contacts.length - 1 ? 'none' : `1px solid ${BORDER}`, verticalAlign: 'middle', background: keep ? 'rgba(var(--primary-rgb),.07)' : '#fff' };
                  return (
                    <tr key={dc.id}>
                      {/* Keep / Remove toggle */}
                      <td style={{ ...td, paddingLeft: 14, cursor: 'pointer' }} onClick={() => setSurvivor(g, dc.id)}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <span aria-hidden style={{ flexShrink: 0, width: 15, height: 15, borderRadius: '50%', border: `1.5px solid ${keep ? 'var(--primary)' : '#cbd5e1'}`, background: keep ? 'var(--primary)' : '#fff' }} />
                          <span style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: '.3px', textTransform: 'uppercase', color: keep ? 'var(--primary)' : '#94a3b8' }}>{keep ? 'Keep' : 'Remove'}</span>
                        </span>
                      </td>
                      {/* Name */}
                      <td style={td}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                          <AV name={cName} size={30} />
                          <span style={{ minWidth: 0 }}>
                            <span onClick={() => onOpenContact(c)} style={{ display: 'block', fontSize: 13, fontWeight: 600, color: TXT, cursor: 'pointer', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cName || '—'}</span>
                            {cEmail && <span style={{ display: 'block', fontSize: 11.5, color: SUB, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cEmail}</span>}
                          </span>
                        </span>
                      </td>
                      {/* Phone */}
                      <td style={td}>
                        {cPhone1
                          ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: TXT }}><PhI type={cPhone1Type} />{cPhone1}</span>
                          : <span style={{ color: '#cbd5e1', fontSize: 12 }}>—</span>}
                      </td>
                      {/* Status */}
                      <td style={{ ...td, padding: '8px 4px' }}>
                        <StatusCell value={cStatus} options={statuses} onUpdate={(v) => onChangeStatus(dc.id, v)} />
                      </td>
                      {/* Type */}
                      <td style={{ ...td, padding: '8px 4px' }}>
                        <MultiCell values={cTypes} options={typeOptions} width={165} onUpdate={(v) => onUpdateTypes(dc.id, v)} onManageClick={onManageTypes} />
                      </td>
                      {/* Source */}
                      <td style={{ ...td, padding: '8px 4px' }}>
                        <SourceCell value={cSource} options={sourceOptions} onUpdate={(v) => onUpdateSource(dc.id, v)} onManageClick={onManageSource} />
                      </td>
                      {/* Actions */}
                      <td style={{ ...td, paddingRight: 14 }}>
                        <span style={{ display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'flex-end' }}>
                          <QuickActions contact={c} onAction={onQuickAction} />
                          <TagIconBtn contact={dc as { id: string; tags?: string[] }} allTags={allTags} onUpdate={onUpdateTags} onAddTag={onAddTag} onDeleteTag={onDeleteTag} contactName={cName} />
                          <span title="Open contact" style={{ display: 'inline-flex' }}>
                            <button className="aicon" onClick={() => onOpenContact(c)}><Ic name="ExternalLink" size={13} /></button>
                          </span>
                          <span title="Edit" style={{ display: 'inline-flex' }}>
                            <button className="aicon" onClick={() => onEdit(c)}><Ic name="Edit" size={13} /></button>
                          </span>
                          <span title="Delete" style={{ display: 'inline-flex' }}>
                            <button className="aicon aicon-danger" onClick={() => onDelete(c)}><Ic name="Trash" size={13} /></button>
                          </span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
