"use client";
// TagIconBtn — row-level tag editor (grid + Active Clients card actions).
// Standard white dropdown to match the app's list dropdowns: a checkbox list
// with horizontal separators and a "Manage Tags" footer (cog aligned under the
// checkboxes, label under the tag names). The search box only appears when
// there are MORE than 10 tags — at 10 or fewer every option is visible with no
// scroll and no search. Adapted from crm/js/cells.jsx.

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Ic, TagRowIcon } from './Ic';
import Tip from './Tip';
import TwoColModal from './modals/TwoColModal';
import { TXT, TXTSUB, TXTNAME } from '@/lib/crm/constants';

interface TagContact { id: string; tags?: string[]; name?: string; company?: string; }

export interface TagIconBtnProps {
  contact: TagContact;
  allTags: string[];
  onUpdate: (contactId: string, tags: string[]) => void;
  onAddTag?: (t: string) => void;
  // Deletes a tag everywhere (used by the "Manage Tags" two-column modal).
  onDeleteTag?: (t: string) => void;
  // Display name shown in the Manage Tags modal header (matches the row/card).
  contactName?: string;
}

// White tag glyph for the Manage Tags modal header (matches the bulk bar).
const TAG_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z" /><line x1="7" y1="7" x2="7.01" y2="7" /></svg>
);

// At/under this count we show every tag with no search field and no scroll.
const SEARCH_THRESHOLD = 10;
// Shared row geometry so the footer cog lines up with the checkboxes and the
// "Manage Tags" label lines up with the tag names.
const ROW_PAD = '9px 12px';
const CHK = 14;
const GAP = 9;

export default function TagIconBtn({ contact, allTags, onUpdate, onAddTag, onDeleteTag, contactName }: TagIconBtnProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const ddRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [pos, setPos] = useState<CSSProperties>({});
  const [search, setSearch] = useState('');
  const cTags = contact.tags || [];
  const hasTags = cTags.length > 0;
  const showSearch = allTags.length > SEARCH_THRESHOLD;

  useEffect(() => { if (!open) setSearch(''); }, [open]);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      if (ref.current && ref.current.contains(e.target as Node)) return;
      if (ddRef.current && ddRef.current.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);

  const doOpen = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!open && ref.current) {
      const r = ref.current.getBoundingClientRect();
      const flipUp = r.bottom + 340 > window.innerHeight;
      if (flipUp) setPos({ bottom: window.innerHeight - r.bottom, right: window.innerWidth - r.left + 4 });
      else        setPos({ top: r.top, right: window.innerWidth - r.left + 4 });
    }
    setOpen((o) => !o);
  };

  const toggle = (t: string) => {
    const next = cTags.includes(t) ? cTags.filter((x) => x !== t) : [...cTags, t];
    onUpdate(contact.id, next);
  };
  const addNew = (v: string) => {
    const trimmed = v.trim();
    if (!trimmed) return;
    if (!allTags.includes(trimmed) && onAddTag) onAddTag(trimmed);
    if (!cTags.includes(trimmed)) onUpdate(contact.id, [...cTags, trimmed]);
    setSearch('');
  };
  const filtered = search ? allTags.filter((t) => t.toLowerCase().includes(search.toLowerCase())) : allTags;

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-block' }}>
      <Tip text={hasTags ? `${cTags.length} ${cTags.length === 1 ? 'Tag' : 'Tags'}` : 'No Tags'} pos="top" portal disabled={open}>
        <button className={'aicon' + (open ? ' aicon-tag-open' : hasTags ? ' has-tags' : ' aicon-tag')} onClick={doOpen}>
          <TagRowIcon size={13} />
        </button>
      </Tip>
      {open && (
        <div ref={ddRef} style={{
          position: 'fixed', ...pos,
          width: 230, background: '#fff', borderRadius: 8,
          boxShadow: '0 12px 32px rgba(0,0,0,.15), 0 0 0 1px rgba(var(--primary-rgb),.08)',
          filter: 'drop-shadow(0 6px 10px rgba(0,0,0,.18))',
          zIndex: 200, overflow: 'hidden',
          display: 'flex', flexDirection: 'column',
        }} onClick={(e) => e.stopPropagation()}>
          {/* Header — brand bar matching the standard modals. */}
          <div style={{ background: 'var(--primary)', padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            {TAG_ICON}
            <span style={{ fontSize: 11, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase', flex: 1 }}>Tags</span>
            <div style={{ cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s' }}
              onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }}
              onClick={() => setOpen(false)}><Ic name="X" size={15} /></div>
          </div>

          {/* Search filter — only when there are more than 10 tags. Search icon
              (no placeholder) + a clear X on the right, matching our other
              search fields. (New tags are created via Manage Tags below.) */}
          {showSearch && (
            <div style={{ padding: '8px 10px', borderBottom: '1px solid #e2e8f0' }}>
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <span style={{ position: 'absolute', left: 8, display: 'flex', color: 'var(--icon-indigo)', pointerEvents: 'none' }}><Ic name="Search" size={14} /></span>
                <input
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') addNew(search); }}
                  style={{
                    width: '100%', padding: '6px 26px', borderRadius: 5,
                    border: '1px solid #d4d4e8', fontSize: 12, outline: 'none',
                    color: TXT, background: '#fff', fontFamily: "'Open Sans',sans-serif",
                    boxSizing: 'border-box',
                  }}
                />
                {search && (
                  <span
                    onClick={() => setSearch('')}
                    style={{ position: 'absolute', right: 8, display: 'flex', cursor: 'pointer', color: '#c0c8d4', transition: 'color .15s' }}
                    onMouseEnter={(e) => { e.currentTarget.style.color = '#64748b'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.color = '#c0c8d4'; }}
                  ><Ic name="X" size={14} /></span>
                )}
              </div>
            </div>
          )}

          {/* Tag list — horizontal separators between rows; scrolls only when
              searchable (>10), otherwise sizes to its content. */}
          <div style={{ overflowY: showSearch ? 'auto' : 'visible', maxHeight: showSearch ? 320 : undefined }}>
            {filtered.map((t, i) => {
              const on = cTags.includes(t);
              return (
                <div key={t}
                     onClick={() => toggle(t)}
                     style={{
                       display: 'flex', alignItems: 'center', gap: GAP,
                       padding: ROW_PAD, cursor: 'pointer',
                       borderBottom: i < filtered.length - 1 ? '1px solid #f0f1f5' : 'none',
                       transition: 'background .12s',
                     }}
                     onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }}
                     onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}>
                  <div style={{
                    width: CHK, height: CHK, borderRadius: 3,
                    border: on ? '1.5px solid #a5b4fc' : '1.5px solid #cbd5e1',
                    background: on ? 'var(--primary)' : '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                  }}>
                    {on && <Ic name="Check" size={9} strokeWidth={3} style={{ color: '#fff' }} />}
                  </div>
                  <span style={{ fontSize: 12, fontWeight: on ? 600 : 400, color: on ? TXTNAME : TXT, flex: 1 }}>{t}</span>
                </div>
              );
            })}
            {filtered.length === 0 && search && (
              <div style={{ fontSize: 12, color: TXTSUB, padding: '9px 12px', fontStyle: 'italic' }}>Press Enter to add "{search}"</div>
            )}
            {allTags.length === 0 && (
              <div style={{ fontSize: 12, color: TXTSUB, padding: '9px 12px' }}>No tags yet</div>
            )}
          </div>

          {/* Manage Tags footer — cog under the checkbox column, label under the names. */}
          <div
            onClick={() => { setOpen(false); setManageOpen(true); }}
            style={{
              display: 'flex', alignItems: 'center', gap: GAP, padding: ROW_PAD,
              cursor: 'pointer', borderTop: '1px solid #e2e8f0', color: TXTSUB,
              background: '#eef1f6', transition: 'color .12s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--primary)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.color = TXTSUB; }}>
            <span style={{ width: CHK, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Ic name="Settings" size={13} /></span>
            <span style={{ fontSize: 12, fontWeight: 600 }}>Manage Tags</span>
          </div>
        </div>
      )}
      {manageOpen && createPortal(
        <TwoColModal
          open
          onClose={() => setManageOpen(false)}
          title="Tags"
          icon={TAG_ICON}
          iconName="Tag"
          contactName={contactName || contact.name || ''}
          allItems={allTags}
          assigned={cTags}
          onToggle={toggle}
          onAddNew={addNew}
          onDelete={onDeleteTag}
          singularLabel="Tag"
          newPlaceholder="Add Tag"
          zIndex={1200}
        />,
        document.body,
      )}
    </div>
  );
}
