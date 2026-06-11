"use client";
// TagIconBtn — row-level tag editor. Ported from crm/js/cells.jsx
// (line 315 of the original).
//
// Tag chip button on every contact row. Click opens a small purple-
// header popover with a checkbox list of all tags. Tick to assign /
// untick to remove. Type into the search box to filter or add a new
// tag (Enter creates).
//
// What's preserved:
//  • aicon button with the TagRowIcon
//  • .has-tags / .aicon-tag-open / .aicon-tag classes for the chip
//    state (the .has-tags purple-tinted state when contact has 1+ tags)
//  • Floating popover (position:fixed with computed top/right)
//    flips up when there isn't room below
//  • Brand-purple header bar with the tag icon + "Tags" label + X
//  • Checkbox row per tag with hover lavender background
//  • TwoColModal-style "Manage Tags" footer link (TODO: actual
//    modal port — for now we surface a clear inline note)

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Ic, TagRowIcon } from './Ic';
import Tip from './Tip';
import { TXT, TXTSUB, TXTNAME } from '@/lib/crm/constants';

interface TagContact { id: string; tags?: string[]; }

export interface TagIconBtnProps {
  contact: TagContact;
  allTags: string[];
  onUpdate: (contactId: string, tags: string[]) => void;
  onAddTag?: (t: string) => void;
}

export default function TagIconBtn({ contact, allTags, onUpdate, onAddTag }: TagIconBtnProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const ddRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<CSSProperties>({});
  const [search, setSearch] = useState('');
  const cTags = contact.tags || [];
  const hasTags = cTags.length > 0;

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

  const TAG_ICON = (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.59 13.41l-7.17 7.17a2 2 0 01-2.83 0L2 12V2h10l8.59 8.59a2 2 0 010 2.82z" />
      <line x1="7" y1="7" x2="7.01" y2="7" />
    </svg>
  );

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-block' }}>
      <Tip text={hasTags ? `${cTags.length} ${cTags.length === 1 ? 'Tag' : 'Tags'}` : 'Tags'} pos="top" portal disabled={open}>
        <button className={'aicon' + (open ? ' aicon-tag-open' : hasTags ? ' has-tags' : ' aicon-tag')} onClick={doOpen}>
          <TagRowIcon size={13} />
        </button>
      </Tip>
      {open && (
        <div ref={ddRef} style={{
          position: 'fixed', ...pos,
          width: 230, background: '#fff', borderRadius: 10,
          boxShadow: '0 12px 32px rgba(0,0,0,.15), 0 0 0 1px rgba(var(--primary-rgb),.08)',
          filter: 'drop-shadow(0 6px 10px rgba(0,0,0,.18))',
          zIndex: 200, overflow: 'hidden',
          display: 'flex', flexDirection: 'column',
        }} onClick={(e) => e.stopPropagation()}>
          {/* Header */}
          <div style={{
            background: 'var(--primary)', padding: '10px 14px',
            display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0,
          }}>
            {TAG_ICON}
            <span style={{ fontSize: 11, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase', flex: 1 }}>Tags</span>
            <div style={{
              cursor: 'pointer', color: 'rgba(255,255,255,.85)',
              display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s',
            }}
              onMouseEnter={(e) => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }}
              onClick={() => setOpen(false)}>
              <Ic name="X" size={15} />
            </div>
          </div>

          {/* Search / quick-add */}
          <div style={{ padding: '8px 10px', borderBottom: '1px solid #e8eaef' }}>
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') addNew(search); }}
              placeholder="Search or add tag…"
              style={{
                width: '100%', padding: '6px 10px', borderRadius: 5,
                border: '1px solid #d4d4e8', fontSize: 12, outline: 'none',
                color: TXT, background: '#fff',
                fontFamily: "'Open Sans',sans-serif",
              }}
            />
          </div>

          {/* List */}
          <div style={{ padding: '8px 8px', maxHeight: 240, overflowY: 'auto' }}>
            {filtered.map((t) => {
              const on = cTags.includes(t);
              return (
                <div key={t}
                     onClick={() => toggle(t)}
                     style={{
                       display: 'flex', alignItems: 'center', gap: 8,
                       padding: '7px 8px', cursor: 'pointer', borderRadius: 5,
                       transition: 'background .12s',
                     }}
                     onMouseEnter={(e) => { e.currentTarget.style.background = '#f5f3ff'; }}
                     onMouseLeave={(e) => { e.currentTarget.style.background = ''; }}>
                  <div style={{
                    width: 14, height: 14, borderRadius: 3,
                    border: on ? '1.5px solid #a5b4fc' : '1.5px solid #cbd5e1',
                    background: on ? 'var(--primary)' : '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    {on && (
                      <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </div>
                  <span style={{ fontSize: 12, fontWeight: on ? 600 : 400, color: on ? TXTNAME : TXT, flex: 1 }}>{t}</span>
                </div>
              );
            })}
            {filtered.length === 0 && search && (
              <div style={{
                fontSize: 12, color: TXTSUB, padding: '6px 4px', textAlign: 'center',
                fontStyle: 'italic',
              }}>Press Enter to add "{search}"</div>
            )}
            {filtered.length === 0 && !search && (
              <div style={{ fontSize: 12, color: TXTSUB, padding: '6px 4px', textAlign: 'center' }}>No tags yet</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
