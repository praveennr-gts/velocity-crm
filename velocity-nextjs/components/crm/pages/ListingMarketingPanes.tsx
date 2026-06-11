"use client";
// ListingMarketingPanes — VERBATIM TypeScript port of the three listing
// marketing panes from crm/js/listings.jsx (Suggest / Email / Print).
// Markup and logic are copied byte-for-byte; only JS→TS conversion and
// import rewiring (window globals → ES imports) were applied.
import { Fragment, useState, useEffect, useMemo, useRef } from 'react';
import type { CSSProperties } from 'react';
import L from 'leaflet';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { Ic } from '@/components/crm/Ic';
import { TXT, TXTSUB, TXTNAME } from '@/lib/crm/constants';
import {
  LISTING_DATA,
  LISTING_IMGS,
  LISTING_IMGS_LG,
  PFLIO_CFG,
  type Listing,
} from '@/lib/crm/listingData';
import type { ContactRow, ActivityRow } from '@/components/crm/dashboard/ScheduleSection';
import type { PortfolioUser, SavedEntry } from '@/lib/crm/client';

interface MarketingPaneProps {
  contact: ContactRow;
  selectedListings: Listing[];
  onRemove: (id: string) => void;
  onAdd: (id: string) => void;
  onClose: () => void;
}

// Silence noUnusedLocals for the brand-color constants imported per spec.
void TXT; void TXTSUB; void TXTNAME;

const SUGGEST_EMAIL_THEMES: Record<string, { shell: string; accent: string; button: string; footer: string }> = {
  Navy: { shell: '#1e3a5f', accent: '#0d315d', button: '#172a72', footer: '#05080f' },
  Slate: { shell: '#32415e', accent: '#32415e', button: '#44537d', footer: '#111827' },
  Emerald: { shell: '#114b43', accent: '#114b43', button: '#0f766e', footer: '#0b1210' },
};
const SUGGEST_EMAIL_COPY: Record<string, { intro: string; followup: string }> = {
  Professional: {
    intro: 'I searched properties for sale in {location} based on your search criteria and selected these listings for you to review.',
    followup: 'Let me know which homes stand out and I can schedule a private tour or send additional comparables.',
  },
  Warm: {
    intro: "I pulled together a fresh set of homes in {location} that I think align well with what you're looking for.",
    followup: 'Tell me which ones you like most and I will line up next steps, from extra details to in-person tours.',
  },
  Concise: {
    intro: 'Here are the listings in {location} that best match your current search.',
    followup: 'Reply with your favorites and I will take it from there.',
  },
};

function PreviewDropdown({ value, options, onChange, minWidth = 120, maxFlex = 180, label }: { value: string; options: string[]; onChange: (v: string) => void; minWidth?: number; maxFlex?: number; label?: string }) {
  const r = useRef<HTMLDivElement>(null); const [o, setO] = useState(false);
  useEffect(() => { const h = (e: MouseEvent) => { r.current && !r.current.contains(e.target as Node) && setO(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, []);
  return <div ref={r} style={{ position: 'relative', flex: '0 1 ' + maxFlex + 'px', minWidth }}>
    <button type="button" onClick={() => setO(!o)} style={{ width: '100%', height: 36, border: '1px solid #e2e8f0', borderRadius: 6, padding: '0 12px', fontSize: 13, color: '#334155', background: '#fff', outline: 'none', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: label ? '#94a3b8' : '#334155' }}>{label || value}</span>
      <span style={{ color: '#94a3b8', transition: 'transform .2s', transform: o ? 'rotate(180deg)' : '', display: 'flex', flexShrink: 0 }}><Ic name="ChevronDown" size={15} /></span>
    </button>
    {o && <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 6, boxShadow: '0 8px 20px rgba(15,23,32,.12)', zIndex: 20, overflow: 'hidden' }}>
      {options.map(opt => <div key={opt} onClick={() => { onChange(opt); setO(false); }} style={{ padding: '9px 12px', fontSize: 13, color: value === opt ? '#0f1f75' : '#334155', fontWeight: value === opt ? 600 : 400, cursor: 'pointer', background: value === opt ? '#f4f6fb' : '#fff' }} onMouseEnter={e => { if (value !== opt) e.currentTarget.style.background = '#f8faff'; }} onMouseLeave={e => { if (value !== opt) e.currentTarget.style.background = '#fff'; }}>{opt}</div>)}
    </div>}
  </div>;
}
void PreviewDropdown;

// ── Marketing modal shared style tokens (matches Contact Form) ──
const MK_HC = '#94a3b8';
const MK_CARD: CSSProperties = { background: '#fff', borderRadius: 10, border: '1px solid #d5d9e2', overflow: 'hidden', boxShadow: '0 1px 3px rgba(0,0,0,.04)', marginBottom: 18 };
const MK_CARD_OPEN: CSSProperties = { background: '#fff', borderRadius: 10, border: '1px solid #d5d9e2', boxShadow: '0 1px 3px rgba(0,0,0,.04)', marginBottom: 18 };
const MK_HDR: CSSProperties = { display: 'flex', alignItems: 'center', padding: '0 16px', background: '#eef1f6', height: 42, boxSizing: 'border-box', borderBottom: '1px solid #d5d9e2', gap: 8 };
const MK_HDR_LBL: CSSProperties = { fontSize: 12, fontWeight: 700, color: MK_HC, textTransform: 'uppercase', letterSpacing: '.3px' };
const MK_INPUT_ROW: CSSProperties = { display: 'flex', alignItems: 'center', gap: 8, minHeight: 42, padding: '0 16px', borderBottom: '1px solid #e5e7eb', background: '#fff' };
const MK_LISTING_ROW = (alt: number | boolean): CSSProperties => ({ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderBottom: '1px solid #e5e7eb', background: alt ? '#f9fafb' : '#fff' });
const MK_REMOVE_BTN: CSSProperties = { width: 24, height: 24, border: '1px solid #d5d9e2', borderRadius: 6, background: '#fff', color: '#94a3b8', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, transition: 'all .15s' };
const mkRemoveBtnHover = (e: React.MouseEvent<HTMLElement>) => { e.currentTarget.style.borderColor = 'var(--primary)'; e.currentTarget.style.color = 'var(--primary)'; e.currentTarget.style.background = '#f5f3ff'; };
const mkRemoveBtnLeave = (e: React.MouseEvent<HTMLElement>) => { e.currentTarget.style.borderColor = '#d5d9e2'; e.currentTarget.style.color = '#94a3b8'; e.currentTarget.style.background = '#fff'; };
const MK_SEND_BTN: CSSProperties = { height: 32, padding: '0 14px', fontSize: 11, fontWeight: 600, letterSpacing: '.04em', border: '1px solid #b0b8c4', borderRadius: 5, background: '#f8f9fb', color: '#a0a8b8', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, transition: 'all .15s', textTransform: 'uppercase' };
const mkSendBtnHover = (e: React.MouseEvent<HTMLElement>) => { e.currentTarget.style.background = 'var(--primary)'; e.currentTarget.style.color = '#fff'; e.currentTarget.style.borderColor = 'var(--primary)'; const svg = e.currentTarget.querySelector('svg') as SVGElement | null; if (svg) svg.style.color = '#fff'; };
const mkSendBtnLeave = (e: React.MouseEvent<HTMLElement>) => { e.currentTarget.style.background = '#f8f9fb'; e.currentTarget.style.color = '#a0a8b8'; e.currentTarget.style.borderColor = '#b0b8c4'; const svg = e.currentTarget.querySelector('svg') as SVGElement | null; if (svg) svg.style.color = '#a0a8b8'; };

function MkHeader({ icon, title, onClose }: { icon: string; title: string; onClose: () => void }) {
  return <div style={{ background: 'var(--primary)', padding: '16px 18px', display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, WebkitFontSmoothing: 'antialiased' }}>
    <span style={{ color: '#fff', display: 'flex' }}><Ic name={icon} size={15} style={{ color: '#fff' }} /></span>
    <span style={{ fontSize: 12, fontWeight: 700, color: '#fff', letterSpacing: '.3px', textTransform: 'uppercase', flex: 1 }}>{title}</span>
    <div style={{ cursor: 'pointer', color: 'rgba(255,255,255,.85)', display: 'flex', borderRadius: 4, padding: 2, transition: 'all .15s' }} onMouseEnter={e => { e.currentTarget.style.color = '#fff'; e.currentTarget.style.background = 'rgba(255,255,255,.15)'; }} onMouseLeave={e => { e.currentTarget.style.color = 'rgba(255,255,255,.85)'; e.currentTarget.style.background = 'transparent'; }} onClick={onClose}><Ic name="X" size={15} /></div>
  </div>;
}

// Drag-to-reorder hook shared by the three marketing panes (Suggest, Email,
// Print). The parent owns selection via a Set (unordered); this hook keeps
// a local ordering on top, reconciling as listings are added/removed.
function useListingOrder(selectedListings: Listing[]) {
  const [orderIds, setOrderIds] = useState<string[]>(() => selectedListings.map(l => l.id));
  useEffect(() => {
    setOrderIds(prev => {
      const incoming = selectedListings.map(l => l.id);
      const incomingSet = new Set(incoming);
      const kept = prev.filter(id => incomingSet.has(id));
      const keptSet = new Set(kept);
      const appended = incoming.filter(id => !keptSet.has(id));
      return [...kept, ...appended];
    });
  }, [selectedListings]);
  const orderedListings = useMemo(() => {
    const byId = new Map(selectedListings.map(l => [l.id, l]));
    return orderIds.map(id => byId.get(id)).filter(Boolean) as Listing[];
  }, [orderIds, selectedListings]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const rowProps = (id: string) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => { setDragId(id); try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', id); } catch (_) { /* noop */ } },
    onDragOver: (e: React.DragEvent) => { e.preventDefault(); if (dragOverId !== id) setDragOverId(id); try { e.dataTransfer.dropEffect = 'move'; } catch (_) { /* noop */ } },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault(); const from = dragId; setDragId(null); setDragOverId(null);
      if (!from || from === id) return;
      setOrderIds(prev => { const next = prev.filter(x => x !== from); const idx = next.indexOf(id); if (idx < 0) return prev; next.splice(idx, 0, from); return next; });
    },
    onDragLeave: () => { if (dragOverId === id) setDragOverId(null); },
    onDragEnd: () => { setDragId(null); setDragOverId(null); },
  });
  const classFor = (id: string) => 'pm-list-row' + (dragId === id ? ' pm-dragging' : '') + (dragOverId === id && dragId && dragId !== id ? ' pm-drag-over' : '');
  return { orderedListings, rowProps, classFor };
}
const LISTING_DRAG_STYLE = <style>{`
  .pm-list-row{position:relative;transition:opacity .15s,box-shadow .15s}
  .pm-list-row .pm-grip{opacity:0;transition:opacity .15s;cursor:grab;display:inline-flex;align-items:center;color:#94a3b8;position:absolute;left:-2px;top:50%;transform:translateY(-50%);pointer-events:none}
  .pm-list-row:hover .pm-grip{opacity:1;pointer-events:auto}
  .pm-list-row.pm-dragging{opacity:.4}
  .pm-list-row.pm-drag-over{box-shadow:inset 0 2px 0 var(--primary)}
  .pm-list-row .pm-grip:active{cursor:grabbing}
`}</style>;

export function SuggestListingsPane({ contact, selectedListings, onRemove, onAdd, onClose }: MarketingPaneProps) {
  const [q, setQ] = useState('');
  const [messageMode, setMessageMode] = useState('Professional');
  const [colorMode, setColorMode] = useState('Navy');
  const [messageOpen, setMessageOpen] = useState(false);
  const [customMessage, setCustomMessage] = useState('');
  const lastAutoMsgRef = useRef('');
  const [colorOpen, setColorOpen] = useState(false);
  const [accentColor, setAccentColor] = useState('#0d2845');
  const colorBtnRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!colorOpen) return; const h = (e: MouseEvent) => { if (colorBtnRef.current && !colorBtnRef.current.contains(e.target as Node)) setColorOpen(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, [colorOpen]);
  const [viewportW, setViewportW] = useState(typeof window !== 'undefined' ? window.innerWidth : 1440);
  useEffect(() => {
    const onResize = () => setViewportW(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const filteredSuggestions = useMemo(() => {
    const nq = q.trim().toLowerCase();
    if (!nq) return [];
    return LISTING_DATA.filter(l => !selectedListings.some(sel => sel.id === l.id) && (`${l.addr} ${l.city}`).toLowerCase().includes(nq)).slice(0, 6);
  }, [q, selectedListings]);
  const { orderedListings, rowProps: dragRowProps, classFor: dragClassFor } = useListingOrder(selectedListings);
  const stacked = viewportW < 1280;
  const narrow = viewportW < 768;
  const theme = SUGGEST_EMAIL_THEMES[colorMode] || SUGGEST_EMAIL_THEMES.Navy;
  void theme; void messageMode; void setMessageMode;
  const firstName = (((contact.name as string) || 'Client').trim().split(/\s+/)[0]) || 'Client';
  void firstName;
  const listingCount = orderedListings.length;
  const listingLabel = listingCount === 1 ? 'listing' : 'listings';
  void listingLabel;
  const locationLabel = orderedListings[0]?.city || (contact.city as string) || 'your preferred area';
  const copy = SUGGEST_EMAIL_COPY[messageMode] || SUGGEST_EMAIL_COPY.Professional;
  const autoIntro = copy.intro.replace('{location}', locationLabel);
  useEffect(() => { if (customMessage === '' || customMessage === lastAutoMsgRef.current) { setCustomMessage(autoIntro); lastAutoMsgRef.current = autoIntro; } }, [autoIntro]);
  const introText = (customMessage.trim() || autoIntro);
  const previewListings = orderedListings.slice(0, 3);
  const moreCount = Math.max(0, listingCount - previewListings.length);
  void previewListings; void moreCount;
  const getListingImg = (l: Listing) => {
    const idx = Math.max(0, LISTING_DATA.findIndex(x => x.id === l.id));
    return LISTING_IMGS[idx % LISTING_IMGS.length];
  };
  const paneRowStyle: CSSProperties = { display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderTop: '1px solid #eceff5', background: '#fff' };
  void paneRowStyle;
  return <div style={{ position: 'fixed', left: 0, right: 0, top: 0, bottom: 74, zIndex: 2000, display: 'flex', alignItems: 'stretch', justifyContent: 'flex-start', pointerEvents: 'none' }}>
    <div style={{ width: stacked ? '100%' : 'min(1120px,100vw)', height: '100%', background: '#f4f6fb', boxShadow: '18px 0 48px rgba(15,23,32,.2)', display: 'flex', flexDirection: stacked ? 'column' : 'row', pointerEvents: 'auto', overflow: stacked ? 'auto' : 'hidden' }}>
      <div style={{ width: stacked ? '100%' : 440, maxWidth: stacked ? 'none' : 500, minWidth: stacked ? 0 : 380, display: 'flex', flexDirection: 'column', borderRight: stacked ? 'none' : '1px solid #d5d9e2', background: '#fff' }}>
        <MkHeader icon="ThumbsUp" title="Suggest Listings" onClose={onClose} />
        <div style={{ padding: '20px 24px 24px', overflow: stacked ? 'visible' : 'auto', flex: stacked ? '0 0 auto' : 1, background: '#fff' }}>
          <div style={MK_CARD}>
            <div style={MK_HDR}><Ic name="TabUser" size={14} style={{ color: MK_HC }} /><span style={MK_HDR_LBL}>Buyer</span></div>
            <div style={{ ...MK_INPUT_ROW, borderBottom: 'none', fontSize: 12, color: '#64748b' }}>{contact.name}</div>
          </div>
          <div style={MK_CARD_OPEN}>
            <div style={{ ...MK_HDR, borderRadius: '10px 10px 0 0' }}><Ic name="TabHome" size={14} style={{ color: MK_HC }} /><span style={MK_HDR_LBL}>Listings</span></div>
            <div style={{ position: 'relative' }}>
              <div style={{ ...MK_INPUT_ROW, background: '#f9fafb' }}>
                <Ic name="Search" size={14} style={{ color: MK_HC, flexShrink: 0 }} />
                <input value={q} onChange={e => setQ(e.target.value)} placeholder="Add Listing By Address" style={{ border: 'none', outline: 'none', background: 'transparent', flex: 1, fontSize: 12, color: '#64748b', fontFamily: "'Open Sans',sans-serif" }} />
              </div>
              {!!filteredSuggestions.length && <div style={{ position: 'absolute', left: 0, right: 0, top: 42, background: '#fff', border: '1px solid #d5d9e2', borderRadius: 8, boxShadow: '0 12px 28px rgba(15,23,32,.12)', zIndex: 2, overflow: 'hidden' }}>
                {filteredSuggestions.map((l, idx) => <div key={l.id} onClick={() => { onAdd(l.id); setQ(''); }} style={{ padding: '10px 14px', fontSize: 12, color: '#475569', cursor: 'pointer', borderTop: idx ? '1px solid #eef2f7' : 'none' }} onMouseEnter={e => e.currentTarget.style.background = '#f5f3ff'} onMouseLeave={e => e.currentTarget.style.background = '#fff'}>
                  <div style={{ fontWeight: 600, color: '#334155' }}>{l.addr}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>{l.city}</div>
                </div>)}
              </div>}
            </div>
            <div>
              {LISTING_DRAG_STYLE}
              {orderedListings.map((l, i) => { const isLast = i === orderedListings.length - 1; return <div key={l.id} className={dragClassFor(l.id)} {...dragRowProps(l.id)} style={{ ...MK_LISTING_ROW(i % 2), ...(isLast ? { borderBottom: 'none', borderRadius: '0 0 10px 10px' } : {}) }}>
                <span className="pm-grip" title="Drag to reorder" aria-label="Drag to reorder"><Ic name="MoreVertical" size={14} /></span>
                <div style={{ width: 64, height: 46, borderRadius: 4, overflow: 'hidden', background: '#e2e8f0', flexShrink: 0 }}><img src={getListingImg(l)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, color: '#334155', fontWeight: 600, lineHeight: 1.3 }}>{l.addr}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8', lineHeight: 1.3 }}>{l.city}</div>
                </div>
                <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600, whiteSpace: 'nowrap' }}>{'$' + l.price.toLocaleString()}</div>
                <button type="button" onClick={() => onRemove(l.id)} style={MK_REMOVE_BTN} onMouseEnter={mkRemoveBtnHover} onMouseLeave={mkRemoveBtnLeave}><Ic name="X" size={11} /></button>
              </div>; })}
              {!orderedListings.length && <div style={{ padding: '18px 16px', fontSize: 12, color: '#94a3b8', textAlign: 'center', borderRadius: '0 0 10px 10px' }}>Select listings to suggest.</div>}
            </div>
          </div>
        </div>
      </div>
      <div style={{ flex: 1, minWidth: stacked ? 0 : 520, display: 'flex', flexDirection: 'column', background: '#f7f8fb' }}>
        <div style={{ height: 51, background: '#eef1f6', display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', borderBottom: '1px solid #d5d9e2', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
            <Ic name="Mail" size={14} style={{ color: MK_HC }} />
            <span style={MK_HDR_LBL}>Preview</span>
          </div>
          <button type="button" onClick={() => setMessageOpen(o => !o)} style={{ height: 36, border: '1px solid ' + (messageOpen ? 'var(--primary)' : '#e2e8f0'), borderRadius: 6, padding: '0 12px', fontSize: 13, color: '#94a3b8', background: '#fff', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 120, justifyContent: 'space-between' }}>
            <span>Message</span>
            <span style={{ color: '#94a3b8', transform: messageOpen ? 'rotate(180deg)' : '', display: 'flex', transition: 'transform .2s' }}><Ic name="ChevronDown" size={15} /></span>
          </button>
          <div ref={colorBtnRef} style={{ position: 'relative' }}>
            <button type="button" onClick={() => setColorOpen(o => !o)} style={{ height: 36, border: '1px solid ' + (colorOpen ? 'var(--primary)' : '#e2e8f0'), borderRadius: 6, padding: '0 12px', fontSize: 13, color: '#94a3b8', background: '#fff', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 120, justifyContent: 'space-between' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 16, height: 16, borderRadius: 3, background: accentColor, border: '1px solid #d5d9e2', flexShrink: 0 }} />
                <span>Color</span>
              </span>
              <span style={{ color: '#94a3b8', transform: colorOpen ? 'rotate(180deg)' : '', display: 'flex', transition: 'transform .2s' }}><Ic name="ChevronDown" size={15} /></span>
            </button>
            {colorOpen && <div style={{ position: 'absolute', top: 'calc(100% + 4px)', right: 0, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, boxShadow: '0 8px 20px rgba(15,23,32,.12)', zIndex: 30, padding: 12, width: 220 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 6, marginBottom: 10 }}>
                {['#0d2845', '#1e3a5f', 'var(--primary)', '#0f766e', '#b45309', '#9f1239', '#1f2937', '#7c3aed', '#0369a1', '#15803d', '#c2410c', '#be123c'].map(c => <button type="button" key={c} onClick={() => setAccentColor(c)} style={{ width: 24, height: 24, borderRadius: 4, background: c, border: accentColor === c ? '2px solid var(--primary)' : '1px solid #d5d9e2', cursor: 'pointer', padding: 0 }} />)}
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#475569' }}>
                <span>Custom</span>
                <input type="color" value={accentColor} onChange={e => setAccentColor(e.target.value)} style={{ width: 36, height: 28, border: '1px solid #d5d9e2', borderRadius: 4, padding: 0, background: '#fff', cursor: 'pointer' }} />
                <input type="text" value={accentColor} onChange={e => setAccentColor(e.target.value)} style={{ flex: 1, minWidth: 0, height: 28, border: '1px solid #d5d9e2', borderRadius: 4, padding: '0 8px', fontSize: 12, fontFamily: "'Open Sans',sans-serif", color: '#334155', outline: 'none' }} />
              </label>
            </div>}
          </div>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" style={MK_SEND_BTN} onMouseEnter={mkSendBtnHover} onMouseLeave={mkSendBtnLeave}>
              <span>Send</span>
              <Ic name="Mail" size={13} style={{ color: '#a0a8b8', transition: 'color .15s' }} />
            </button>
          </div>
        </div>
        <div style={{ flex: stacked ? '0 0 auto' : 1, overflow: stacked ? 'visible' : 'auto', padding: 0, background: '#fff', position: 'relative' }}>
          {messageOpen && <div style={{ padding: '14px 16px', background: '#eef1f6', borderBottom: '1px solid #d5d9e2', position: 'relative' }}>
            <textarea value={customMessage} onChange={e => setCustomMessage(e.target.value)} placeholder="Enter Message" style={{ width: '100%', minHeight: 120, padding: '12px 36px 12px 14px', border: '1px solid #d5d9e2', borderRadius: 6, background: '#fff', fontFamily: "'Open Sans',sans-serif", fontSize: 13, color: '#334155', resize: 'vertical', outline: 'none', boxSizing: 'border-box' }} />
            <button type="button" onClick={() => setMessageOpen(false)} aria-label="Close" style={{ position: 'absolute', top: 18, right: 24, width: 24, height: 24, border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>
              <Ic name="X" size={16} />
            </button>
          </div>}
          <div style={{ width: 680, maxWidth: '100%', margin: 0, border: 'none', background: '#fff', boxShadow: 'none' }}>
            {/* Agent header */}
            <div style={{ display: 'flex', alignItems: 'stretch', borderBottom: '1px solid #e5e7eb', flexWrap: narrow ? 'wrap' : 'nowrap', background: '#fff' }}>
              <div style={{ display: 'flex', alignItems: 'stretch', flexShrink: 0 }}>
                <div style={{ width: narrow ? 96 : 100, height: narrow ? 120 : 125, overflow: 'hidden', background: '#e2e8f0', flexShrink: 0 }}><img src="https://images.pexels.com/photos/3760263/pexels-photo-3760263.jpeg?auto=compress&cs=tinysrgb&w=240&h=300&fit=crop" alt="Mary Anderson" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></div>
              </div>
              <div style={{ flex: 1, minWidth: 0, padding: narrow ? '14px 14px' : '18px 22px 18px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: narrow ? 10 : 18, flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: narrow ? 17 : 20, fontWeight: 700, color: '#1f2937', lineHeight: 1.15, marginBottom: 3 }}>Mary Anderson</div>
                  <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 8 }}>Goldcoast Sotheby's International Realty</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#475569', marginBottom: 3 }}><Ic name="Phone" size={11} style={{ color: '#6b7280' }} /><span>917-957-7554</span></div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#475569' }}><Ic name="Mobile" size={11} style={{ color: '#6b7280' }} /><span>917-957-7556</span></div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                  <div style={{ fontSize: 26, fontWeight: 400, color: '#1f3a5f', letterSpacing: '.01em', fontFamily: "'Times New Roman',serif", fontStyle: 'italic', lineHeight: 1 }}>Sotheby's</div>
                  <div style={{ fontSize: 9, fontWeight: 700, color: '#1f3a5f', letterSpacing: '.24em', marginTop: 4 }}>INTERNATIONAL REALTY</div>
                </div>
              </div>
            </div>
            {/* Navy banner */}
            <div style={{ background: accentColor, color: '#fff', padding: narrow ? '22px 16px' : '30px 24px', textAlign: 'center', fontSize: narrow ? 22 : 28, fontWeight: 700, letterSpacing: '.12em' }}>SUGGESTED LISTINGS</div>
            {/* Intro */}
            <div style={{ background: '#eff1f4', padding: narrow ? '22px 22px' : '28px 56px' }}>
              <div style={{ fontSize: 13, color: '#374151', lineHeight: 1.6, maxWidth: 560, margin: '0 auto' }}>{introText}</div>
            </div>
            {/* CTA */}
            <div style={{ padding: narrow ? '30px 22px 18px' : '40px 56px 22px', textAlign: 'center', background: '#fff' }}>
              <div style={{ fontSize: 13, color: '#374151', marginBottom: 18 }}>Click the following button to view Suggested Listings</div>
              <button type="button" style={{ height: 48, padding: '0 26px', border: 'none', borderRadius: 4, background: accentColor, color: '#fff', display: 'inline-flex', alignItems: 'center', gap: 14, fontSize: 13, fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', cursor: 'pointer' }}>
                <Ic name="Search" size={14} style={{ color: '#fff' }} />
                <span>View {listingCount || 0} Suggested Listings</span>
              </button>
            </div>
            {/* Status instructions */}
            <div style={{ padding: narrow ? '22px 22px 8px' : '26px 56px 10px', textAlign: 'center', fontSize: 13, color: '#374151', lineHeight: 1.55, maxWidth: 600, margin: '0 auto' }}>Let me know your interest by changing the status of these listings from Suggested to: Interested, Go Tour, or Uninterested</div>
            {/* Status legend (vertical) */}
            <div style={{ padding: narrow ? '16px 22px 6px' : '20px 56px 10px', display: 'flex', justifyContent: 'center' }}>
              <div style={{ width: 240, maxWidth: '100%', display: 'flex', flexDirection: 'column' }}>
                {([['Suggested', '#f97316', false], ['Interested', 'var(--warning)', true], ['Go Tour', 'var(--success)', false], ['Uninterested', 'var(--danger)', false]] as Array<[string, string, boolean]>).map(([label, color, active], si) => <div key={label} style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', border: active ? '1px solid #93b6da' : '1px solid #e5e7eb', background: active ? '#eaf2fb' : '#fff', marginTop: si ? -1 : 0, zIndex: active ? 1 : 0 }}>
                  <span style={{ width: 12, height: 12, borderRadius: 3, background: color, flexShrink: 0 }} />
                  <span style={{ fontSize: 12, color: '#374151' }}>{label}</span>
                  {active && <svg width="14" height="18" viewBox="0 0 14 18" style={{ position: 'absolute', right: -6, bottom: -2, fill: '#374151' }} xmlns="http://www.w3.org/2000/svg"><path d="M2 0v14l3.5-3.5L8 16l2-1-2.5-5.5H12L2 0z" /></svg>}
                </div>)}
              </div>
            </div>
            {/* Info rows */}
            <div style={{ padding: narrow ? '24px 22px 30px' : '28px 56px 40px', display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, fontSize: 13, color: '#374151' }}><Ic name="MessageCircle" size={15} style={{ color: '#6b7280', flexShrink: 0, marginTop: 1 }} /><span>Click the Chat to ask questions or add comments on listings.</span></div>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, fontSize: 13, color: '#374151' }}><Ic name="Heart" size={15} style={{ color: '#6b7280', flexShrink: 0, marginTop: 1 }} /><span>When searching other listings click the Heart to save and inform me of interested properties.</span></div>
            </div>
            {/* Footer */}
            <div style={{ background: accentColor, color: '#fff', padding: narrow ? '14px 18px' : '16px 24px', display: 'grid', gridTemplateColumns: narrow ? '1fr' : '1fr 1.4fr 1fr', alignItems: 'center', gap: 12, fontSize: 11, lineHeight: 1.5 }}>
              <span style={{ opacity: .85 }}>Sent By GabrielsTechnology.com</span>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontWeight: 700, marginBottom: 2 }}>Golden Gate Sotheby's International Realty</div>
                <div style={{ opacity: .85 }}>405 Pacific Heights Drive</div>
                <div style={{ opacity: .85 }}>San Francisco, CA 94120</div>
              </div>
              <span style={{ opacity: .85, textAlign: narrow ? 'left' : 'right' }}>Click Here to Unsubscribe</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>;
}

const EMAIL_TEMPLATES = [
  { key: 'detail', label: 'Property Detail', desc: 'One Column Detail & Description' },
  { key: 'single', label: 'Property Gallery', desc: 'Large Photo with Description' },
  { key: 'showcase', label: 'Listing Cards', desc: 'Detailed Double Column' },
  { key: 'gallery', label: 'Gallery Showcase', desc: 'Photo Centric Double Column' },
];
const EMAIL_TITLE_OPTIONS = ['Property Showcase', 'New Listings', 'Featured Properties', 'Exclusive Listings', 'Market Update'];
const EMAIL_MSG_OPTIONS = ['Professional', 'Warm', 'Concise'];
const EMAIL_COLOR_THEMES: Record<string, { shell: string; accent: string; banner: string; footer: string }> = {
  Navy: { shell: '#1e3a5f', accent: '#0d315d', banner: '#1a2e4a', footer: '#05080f' },
  Slate: { shell: '#32415e', accent: '#3d4f6e', banner: '#2e3b52', footer: '#111827' },
  Emerald: { shell: '#114b43', accent: '#0f766e', banner: '#0e3f39', footer: '#0b1210' },
};
const EMAIL_DESCRIPTIONS = [
  "Your home in the sky. Construction is well underway. Aston Martin's first exclusively branded residential high rise with an estimated delivery in 2023. In this first exclusive development partnership with Aston Martin, the interiors are inspired by the brand's 105 year history, the interiors are inspired by the brand's 105 year history. DNA and esthetic through subtle details and craftsmanshi",
];
void EMAIL_TITLE_OPTIONS; void EMAIL_MSG_OPTIONS;

export function EmailMarketingPane({ contact, selectedListings, onRemove, onAdd, onClose }: MarketingPaneProps) {
  const [q, setQ] = useState('');
  const [template, setTemplate] = useState('showcase');
  const [titleMode, setTitleMode] = useState('Property Showcase');
  const [titleOpen, setTitleOpen] = useState(false);
  const [messageMode, setMessageMode] = useState('Professional');
  const [messageOpen, setMessageOpen] = useState(false);
  const [customMessage, setCustomMessage] = useState('');
  const emLastAutoMsgRef = useRef('');
  const [colorMode, setColorMode] = useState('Navy');
  const [colorOpen, setColorOpen] = useState(false);
  const [accentColor, setAccentColor] = useState('#0d315d');
  const colorBtnRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!colorOpen) return; const h = (e: MouseEvent) => { if (colorBtnRef.current && !colorBtnRef.current.contains(e.target as Node)) setColorOpen(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, [colorOpen]);
  const [viewportW, setViewportW] = useState(typeof window !== 'undefined' ? window.innerWidth : 1440);
  useEffect(() => {
    const onResize = () => setViewportW(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const filteredSuggestions = useMemo(() => {
    const nq = q.trim().toLowerCase();
    if (!nq) return [];
    return LISTING_DATA.filter(l => !selectedListings.some(sel => sel.id === l.id) && (`${l.addr} ${l.city}`).toLowerCase().includes(nq)).slice(0, 6);
  }, [q, selectedListings]);
  const { orderedListings, rowProps: dragRowProps, classFor: dragClassFor } = useListingOrder(selectedListings);
  const stacked = viewportW < 1280;
  const narrow = viewportW < 768;
  const theme = EMAIL_COLOR_THEMES[colorMode] || EMAIL_COLOR_THEMES.Navy;
  void messageMode; void setMessageMode;
  const emLocationLabel = orderedListings[0]?.city || (contact.city as string) || 'your preferred area';
  const emAutoIntro = "I'd like to share these properties in " + emLocationLabel + ' — selected based on your preferences and ready for you to review.';
  useEffect(() => { if (customMessage === '' || customMessage === emLastAutoMsgRef.current) { setCustomMessage(emAutoIntro); emLastAutoMsgRef.current = emAutoIntro; } }, [emAutoIntro]);
  const emIntroText = (customMessage.trim() || emAutoIntro);
  const getListingImg = (l: Listing) => {
    const idx = Math.max(0, LISTING_DATA.findIndex(x => x.id === l.id));
    return LISTING_IMGS[idx % LISTING_IMGS.length];
  };
  const getListingImgLg = (l: Listing) => {
    const idx = Math.max(0, LISTING_DATA.findIndex(x => x.id === l.id));
    return LISTING_IMGS_LG[idx % LISTING_IMGS_LG.length];
  };
  const paneRowStyle: CSSProperties = { display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderTop: '1px solid #eceff5', background: '#fff' };
  void paneRowStyle;
  const descText = EMAIL_DESCRIPTIONS[0];
  const EMAIL_BADGES = ['', '', 'REDUCED', '', 'OPEN HOUSE', '', '', 'NEW LISTING', '', '', '', '', ''];
  const getEmailBadge = (l: Listing) => { const idx = Math.max(0, LISTING_DATA.findIndex(x => x.id === l.id)); return EMAIL_BADGES[idx % EMAIL_BADGES.length]; };
  const psf = (l: Listing) => '$' + Math.round(l.price / Math.max(1, l.sqft)).toLocaleString();
  const neighborhoodOf = (l: Listing) => (l.city || '').split(',')[0].trim().toUpperCase();
  const renderListingCard = (l: Listing, i: number) => {
    void i;
    const badge = getEmailBadge(l);
    // SHOWCASE — Property Showcase (image 1): 2-col, image top, white card body
    if (template === 'showcase') return <div key={l.id} style={{ background: '#fff', overflow: 'hidden', breakInside: 'avoid', marginBottom: 15, boxShadow: '0 1px 0 rgba(0,0,0,.04)' }}>
      <div style={{ height: 240, background: '#dbe3f2', position: 'relative' }}>
        <img src={getListingImgLg(l)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        {badge && <div style={{ position: 'absolute', bottom: 0, left: 0, background: badge === 'REDUCED' ? '#c0392b' : '#1e3a5f', color: '#fff', fontSize: 10, fontWeight: 700, letterSpacing: '.08em', padding: '7px 14px' }}>{badge}</div>}
      </div>
      <div style={{ border: '1px solid #ccc', borderTop: 'none', overflow: 'hidden' }}>
        <div style={{ background: '#fff', padding: '14px 18px' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#9aa6c0', letterSpacing: '.12em', marginBottom: 8 }}>{neighborhoodOf(l)}</div>
          <div style={{ fontSize: 16, fontWeight: 600, color: '#1f2937', marginBottom: 1, letterSpacing: '.005em', lineHeight: 1.25, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.addr}</div>
          <div style={{ fontSize: 12, color: '#4b5563', lineHeight: 1.25 }}>{l.city} 10021</div>
        </div>
        <div style={{ background: '#f0f2f5', padding: '12px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 14 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11, color: '#4b5563', marginBottom: 4 }}>{l.beds} BD | {l.baths} BA | {l.sqft.toLocaleString()} SF</div>
            <div style={{ fontSize: 16, fontWeight: 600, color: '#0d2b5c' }}>{'$' + l.price.toLocaleString()}</div>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div style={{ fontSize: 11, color: '#4b5563', marginBottom: 4 }}>{l.type}</div>
            <div style={{ fontSize: 16, fontWeight: 600, color: '#1f2937' }}>{psf(l)}<span style={{ fontSize: 11, fontWeight: 400, color: '#6b7280' }}>/SF</span></div>
          </div>
        </div>
      </div>
    </div>;
    // DETAIL — Listing Cards single column (image 2): horizontal, image left, content right
    if (template === 'detail') return <div key={l.id} style={{ display: narrow ? 'block' : 'flex', background: '#fff', marginBottom: 0, borderBottom: '1px solid #eef1f6' }}>
      <div style={{ width: narrow ? '100%' : '34%', height: narrow ? 180 : undefined, minHeight: narrow ? undefined : 180, background: '#dbe3f2', flexShrink: 0 }}>
        <img src={getListingImgLg(l)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      </div>
      <div style={{ flex: 1, padding: '16px 22px', minWidth: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10, gap: 14 }}>
          <div style={{ minWidth: 0 }}><div style={{ fontSize: 14, fontWeight: 700, color: '#334155', lineHeight: 1.3 }}>{l.addr}</div><div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>{l.city}</div></div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}><div style={{ fontSize: 15, fontWeight: 800, color: accentColor }}>{'$' + l.price.toLocaleString()}</div><div style={{ fontSize: 11, color: '#6b7280', marginTop: 2 }}>{l.type}</div></div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
          {[l.beds + ' Bedrooms', l.baths + ' Full Baths', '2 Partial Baths', l.sqft.toLocaleString() + ' SF'].map((pill, pi) => <div key={pi} style={{ padding: '5px 12px', border: '1px solid #d1d5db', fontSize: 11, color: '#475569', whiteSpace: 'nowrap' }}>{pill}</div>)}
        </div>
        <div style={{ fontSize: 11.5, color: '#6b7280', lineHeight: 1.55, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical' }}>{descText}<span style={{ color: accentColor, fontWeight: 600, cursor: 'pointer' }}> More...</span></div>
      </div>
    </div>;
    // GALLERY — Photo Centric Double Column (image 3): photo fills card, top + bottom overlay strips
    if (template === 'gallery') return <div key={l.id} style={{ position: 'relative', height: 230, background: '#222', overflow: 'hidden', breakInside: 'avoid', marginBottom: 15, borderRadius: 8 }}>
      <img src={getListingImgLg(l)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      {badge && <div style={{ position: 'absolute', bottom: 55, left: 0, background: badge === 'REDUCED' ? '#c0392b' : '#1e3a5f', color: '#fff', fontSize: 10, fontWeight: 700, letterSpacing: '.08em', padding: '6px 14px' }}>{badge}</div>}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, background: 'rgba(20,28,40,.55)', color: '#fff', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 14px', fontSize: 11, fontWeight: 600 }}>
        <span>{l.beds}BD/{l.baths}BR</span>
        <span style={{ opacity: .92 }}>{l.sqft.toLocaleString()} SF</span>
        <span style={{ fontWeight: 700 }}>{'$' + l.price.toLocaleString()}</span>
      </div>
      <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, background: 'rgba(20,28,40,.55)', color: '#fff', padding: '10px 14px', textAlign: 'center' }}>
        <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: '.01em' }}>{l.addr}</div>
        <div style={{ fontSize: 11, color: '#dbe3f2', marginTop: 1 }}>{l.city}</div>
      </div>
    </div>;
    // SINGLE — Property Gallery (image 4): full hero with bottom info band + description below
    return <div key={l.id} style={{ background: '#fff', marginBottom: 18 }}>
      <div style={{ position: 'relative', height: 425, background: '#222', overflow: 'hidden' }}>
        <img src={getListingImgLg(l)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        {badge && <div style={{ position: 'absolute', bottom: 96, left: 0, background: badge === 'REDUCED' ? '#c0392b' : '#1e3a5f', color: '#fff', fontSize: 12, fontWeight: 700, letterSpacing: '.12em', padding: '9px 18px' }}>{badge}</div>}
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,.55)', padding: '18px 24px', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 18, flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 26, fontWeight: 600, letterSpacing: '.005em', lineHeight: 1.1 }}>{l.addr}</div>
            <div style={{ fontSize: 13, color: '#dbe3f2', marginTop: 6 }}>{l.city}</div>
          </div>
          <div style={{ textAlign: 'right', flexShrink: 0 }}>
            <div style={{ fontSize: 26, fontWeight: 600 }}>{'$' + l.price.toLocaleString()}</div>
            <div style={{ display: 'flex', gap: 18, fontSize: 14, color: '#fff', marginTop: 6, justifyContent: 'flex-end', alignItems: 'center' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 4v16" /><path d="M2 8h18a2 2 0 0 1 2 2v10" /><path d="M2 17h20" /><path d="M6 8v9" /></svg>
                <span style={{ fontWeight: 600 }}>{l.beds} BD</span>
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6 6.5 3.5a1.5 1.5 0 0 0-1-.5C4.683 3 4 3.683 4 4.5V17a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5" /><path d="M2 12h20" /><path d="m4 21 1-1.5" /><path d="m20 21-1-1.5" /></svg>
                <span style={{ fontWeight: 600 }}>{l.baths} BA</span>
              </span>
            </div>
          </div>
        </div>
      </div>
      <div style={{ padding: '18px 22px', background: '#f8f8f8', border: '1px solid #ccc' }}>
        <div style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.6, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 4, WebkitBoxOrient: 'vertical' }}>{descText}<span style={{ color: '#64748b', cursor: 'pointer' }}> ... <span style={{ color: '#64748b', textDecoration: 'underline' }}>Read more</span></span></div>
      </div>
    </div>;
  };
  const isDouble = template === 'showcase' || template === 'gallery';
  const isSingle = template === 'single';
  const visibleListings = isSingle ? orderedListings.slice(0, 1) : orderedListings;
  return <div style={{ position: 'fixed', left: 0, right: 0, top: 0, bottom: 74, zIndex: 2000, display: 'flex', alignItems: 'stretch', justifyContent: 'flex-start', pointerEvents: 'none' }}>
    <div style={{ width: stacked ? '100%' : 'min(1120px,100vw)', height: '100%', background: '#f4f6fb', boxShadow: '18px 0 48px rgba(15,23,32,.2)', display: 'flex', flexDirection: stacked ? 'column' : 'row', pointerEvents: 'auto', overflow: stacked ? 'auto' : 'hidden' }}>
      <div style={{ width: stacked ? '100%' : 440, maxWidth: stacked ? 'none' : 500, minWidth: stacked ? 0 : 380, display: 'flex', flexDirection: 'column', borderRight: stacked ? 'none' : '1px solid #d5d9e2', background: '#fff' }}>
        <MkHeader icon="Mail" title="Email Marketing" onClose={onClose} />
        <div style={{ padding: '20px 24px 24px', overflow: stacked ? 'visible' : 'auto', flex: stacked ? '0 0 auto' : 1, background: '#fff' }}>
          <div style={MK_CARD}>
            <div style={MK_HDR}><Ic name="TabUser" size={14} style={{ color: MK_HC }} /><span style={MK_HDR_LBL}>Buyer</span></div>
            <div style={{ ...MK_INPUT_ROW, borderBottom: 'none', fontSize: 12, color: '#64748b' }}>{contact.name}</div>
          </div>
          <div style={MK_CARD}>
            <div style={MK_HDR}><Ic name="Copy" size={14} style={{ color: MK_HC }} /><span style={MK_HDR_LBL}>Template</span></div>
            <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', background: '#f9fafb' }}>
              {EMAIL_TEMPLATES.map((t, ti) => { const sel = template === t.key; const isFirst = ti === 0; const isLast = ti === EMAIL_TEMPLATES.length - 1; const br = isFirst && isLast ? 6 : isFirst ? '6px 6px 0 0' : isLast ? '0 0 6px 6px' : 0; return <div key={t.key} onClick={() => setTemplate(t.key)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', cursor: 'pointer', border: sel ? '1px solid var(--primary)' : '1px solid #e5e7eb', borderRadius: br, background: sel ? '#f5f3ff' : '#fff', transition: 'all .12s', boxShadow: sel ? '0 0 0 1px var(--primary)' : 'none', position: 'relative', marginTop: ti ? -1 : 0, zIndex: sel ? 1 : 0 }} onMouseEnter={e => { if (!sel) { e.currentTarget.style.borderColor = '#c7c2f5'; e.currentTarget.style.background = '#fafaff'; e.currentTarget.style.zIndex = '1'; } }} onMouseLeave={e => { if (!sel) { e.currentTarget.style.borderColor = '#e5e7eb'; e.currentTarget.style.background = '#fff'; e.currentTarget.style.zIndex = '0'; } }}>
                <div style={{ width: 16, height: 16, borderRadius: '50%', border: sel ? '2px solid var(--primary)' : '2px solid #d1d5db', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, background: '#fff' }}>
                  {sel && <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--primary)' }} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#334155' }}>{t.label}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 1 }}>{t.desc}</div>
                </div>
              </div>; })}
            </div>
          </div>
          <div style={MK_CARD_OPEN}>
            <div style={{ ...MK_HDR, borderRadius: '10px 10px 0 0' }}><Ic name="TabHome" size={14} style={{ color: MK_HC }} /><span style={MK_HDR_LBL}>Listings</span></div>
            <div style={{ position: 'relative' }}>
              <div style={{ ...MK_INPUT_ROW, background: '#f9fafb' }}>
                <Ic name="Search" size={14} style={{ color: MK_HC, flexShrink: 0 }} />
                <input value={q} onChange={e => setQ(e.target.value)} placeholder="Add Listing By Address" style={{ border: 'none', outline: 'none', background: 'transparent', flex: 1, fontSize: 12, color: '#64748b', fontFamily: "'Open Sans',sans-serif" }} />
              </div>
              {!!filteredSuggestions.length && <div style={{ position: 'absolute', left: 0, right: 0, top: 42, background: '#fff', border: '1px solid #d5d9e2', borderRadius: 8, boxShadow: '0 12px 28px rgba(15,23,32,.12)', zIndex: 2, overflow: 'hidden' }}>
                {filteredSuggestions.map((l, idx) => <div key={l.id} onClick={() => { onAdd(l.id); setQ(''); }} style={{ padding: '10px 14px', fontSize: 12, color: '#475569', cursor: 'pointer', borderTop: idx ? '1px solid #eef2f7' : 'none' }} onMouseEnter={e => e.currentTarget.style.background = '#f5f3ff'} onMouseLeave={e => e.currentTarget.style.background = '#fff'}>
                  <div style={{ fontWeight: 600, color: '#334155' }}>{l.addr}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>{l.city}</div>
                </div>)}
              </div>}
            </div>
            <div>
              {LISTING_DRAG_STYLE}
              {orderedListings.map((l, i) => { const isLast = i === orderedListings.length - 1; return <div key={l.id} className={dragClassFor(l.id)} {...dragRowProps(l.id)} style={{ ...MK_LISTING_ROW(i % 2), ...(isLast ? { borderBottom: 'none', borderRadius: '0 0 10px 10px' } : {}) }}>
                <span className="pm-grip" title="Drag to reorder" aria-label="Drag to reorder"><Ic name="MoreVertical" size={14} /></span>
                <div style={{ width: 64, height: 46, borderRadius: 4, overflow: 'hidden', background: '#e2e8f0', flexShrink: 0 }}><img src={getListingImg(l)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, color: '#334155', fontWeight: 600, lineHeight: 1.3 }}>{l.addr}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8', lineHeight: 1.3 }}>{l.city}</div>
                </div>
                <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600, whiteSpace: 'nowrap' }}>{'$' + l.price.toLocaleString()}</div>
                <button type="button" onClick={() => onRemove(l.id)} style={MK_REMOVE_BTN} onMouseEnter={mkRemoveBtnHover} onMouseLeave={mkRemoveBtnLeave}><Ic name="X" size={11} /></button>
              </div>; })}
              {!orderedListings.length && <div style={{ padding: '18px 16px', fontSize: 12, color: '#94a3b8', textAlign: 'center' }}>Select listings to include in the email.</div>}
            </div>
          </div>
        </div>
      </div>
      <div style={{ flex: 1, minWidth: stacked ? 0 : 520, display: 'flex', flexDirection: 'column', background: '#f7f8fb' }}>
        <div style={{ height: 51, background: '#eef1f6', display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', borderBottom: '1px solid #d5d9e2', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
            <Ic name="Mail" size={14} style={{ color: MK_HC }} />
            <span style={MK_HDR_LBL}>Preview</span>
          </div>
          <button type="button" onClick={() => { setTitleOpen(o => !o); setMessageOpen(false); setColorOpen(false); }} style={{ height: 36, border: '1px solid ' + (titleOpen ? 'var(--primary)' : '#e2e8f0'), borderRadius: 6, padding: '0 12px', fontSize: 13, color: '#94a3b8', background: '#fff', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 120, justifyContent: 'space-between' }}>
            <span>Title</span>
            <span style={{ color: '#94a3b8', transform: titleOpen ? 'rotate(180deg)' : '', display: 'flex', transition: 'transform .2s' }}><Ic name="ChevronDown" size={15} /></span>
          </button>
          <button type="button" onClick={() => { setMessageOpen(o => !o); setTitleOpen(false); setColorOpen(false); }} style={{ height: 36, border: '1px solid ' + (messageOpen ? 'var(--primary)' : '#e2e8f0'), borderRadius: 6, padding: '0 12px', fontSize: 13, color: '#94a3b8', background: '#fff', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 120, justifyContent: 'space-between' }}>
            <span>Message</span>
            <span style={{ color: '#94a3b8', transform: messageOpen ? 'rotate(180deg)' : '', display: 'flex', transition: 'transform .2s' }}><Ic name="ChevronDown" size={15} /></span>
          </button>
          <div ref={colorBtnRef} style={{ position: 'relative' }}>
            <button type="button" onClick={() => { setColorOpen(o => !o); setTitleOpen(false); setMessageOpen(false); }} style={{ height: 36, border: '1px solid ' + (colorOpen ? 'var(--primary)' : '#e2e8f0'), borderRadius: 6, padding: '0 12px', fontSize: 13, color: '#94a3b8', background: '#fff', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 120, justifyContent: 'space-between' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 16, height: 16, borderRadius: 3, background: accentColor, border: '1px solid #d5d9e2', flexShrink: 0 }} />
                <span>Color</span>
              </span>
              <span style={{ color: '#94a3b8', transform: colorOpen ? 'rotate(180deg)' : '', display: 'flex', transition: 'transform .2s' }}><Ic name="ChevronDown" size={15} /></span>
            </button>
            {colorOpen && <div style={{ position: 'absolute', top: 'calc(100% + 4px)', right: 0, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, boxShadow: '0 8px 20px rgba(15,23,32,.12)', zIndex: 30, padding: 12, width: 220 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 6, marginBottom: 10 }}>
                {['#0d2845', '#1e3a5f', 'var(--primary)', '#0f766e', '#b45309', '#9f1239', '#1f2937', '#7c3aed', '#0369a1', '#15803d', '#c2410c', '#be123c'].map(c => <button type="button" key={c} onClick={() => setAccentColor(c)} style={{ width: 24, height: 24, borderRadius: 4, background: c, border: accentColor === c ? '2px solid var(--primary)' : '1px solid #d5d9e2', cursor: 'pointer', padding: 0 }} />)}
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#475569' }}>
                <span>Custom</span>
                <input type="color" value={accentColor} onChange={e => setAccentColor(e.target.value)} style={{ width: 36, height: 28, border: '1px solid #d5d9e2', borderRadius: 4, padding: 0, background: '#fff', cursor: 'pointer' }} />
                <input type="text" value={accentColor} onChange={e => setAccentColor(e.target.value)} style={{ flex: 1, minWidth: 0, height: 28, border: '1px solid #d5d9e2', borderRadius: 4, padding: '0 8px', fontSize: 12, fontFamily: "'Open Sans',sans-serif", color: '#334155', outline: 'none' }} />
              </label>
            </div>}
          </div>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'flex-end' }}>
            <button type="button" style={MK_SEND_BTN} onMouseEnter={mkSendBtnHover} onMouseLeave={mkSendBtnLeave}>
              <span>Send</span>
              <Ic name="Mail" size={13} style={{ color: '#a0a8b8', transition: 'color .15s' }} />
            </button>
          </div>
        </div>
        <div style={{ flex: stacked ? '0 0 auto' : 1, overflow: stacked ? 'visible' : 'auto', padding: 0, background: '#fff', position: 'relative' }}>
          {titleOpen && <div style={{ padding: '14px 16px', background: '#eef1f6', borderBottom: '1px solid #d5d9e2', position: 'relative' }}>
            <input value={titleMode} onChange={e => setTitleMode(e.target.value)} placeholder="Email Title" style={{ width: '100%', padding: '12px 36px 12px 14px', border: '1px solid #d4d4e8', borderRadius: 6, background: '#fff', fontSize: 13, fontFamily: "'Open Sans',sans-serif", color: '#334155', outline: 'none', boxSizing: 'border-box' }} />
            <button type="button" onClick={() => setTitleOpen(false)} aria-label="Close" style={{ position: 'absolute', top: 22, right: 24, width: 24, height: 24, border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
              <Ic name="X" size={16} />
            </button>
          </div>}
          {messageOpen && <div style={{ padding: '14px 16px', background: '#eef1f6', borderBottom: '1px solid #d5d9e2', position: 'relative' }}>
            <textarea value={customMessage} onChange={e => setCustomMessage(e.target.value)} placeholder="Enter Message" style={{ width: '100%', minHeight: 120, padding: '12px 36px 12px 14px', border: '1px solid #d4d4e8', borderRadius: 6, background: '#fff', fontSize: 13, fontFamily: "'Open Sans',sans-serif", color: '#334155', outline: 'none', resize: 'vertical', boxSizing: 'border-box' }} />
            <button type="button" onClick={() => setMessageOpen(false)} aria-label="Close" style={{ position: 'absolute', top: 18, right: 24, width: 24, height: 24, border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8' }}>
              <Ic name="X" size={16} />
            </button>
          </div>}
          <div style={{ width: 680, maxWidth: '100%', margin: 0, border: 'none', background: '#fff', boxShadow: 'none' }}>
            <div style={{ display: 'flex', alignItems: 'stretch', borderBottom: '1px solid #e5e7eb', flexWrap: narrow ? 'wrap' : 'nowrap', background: '#fff' }}>
              <div style={{ display: 'flex', alignItems: 'stretch', flexShrink: 0 }}>
                <div style={{ width: narrow ? 96 : 100, height: narrow ? 120 : 125, overflow: 'hidden', background: '#e2e8f0', flexShrink: 0 }}><img src="https://images.pexels.com/photos/3760263/pexels-photo-3760263.jpeg?auto=compress&cs=tinysrgb&w=240&h=300&fit=crop" alt="Mary Anderson" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></div>
              </div>
              <div style={{ flex: 1, minWidth: 0, padding: narrow ? '14px 14px' : '18px 22px 18px 28px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: narrow ? 10 : 18, flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: narrow ? 17 : 20, fontWeight: 700, color: '#1f2937', lineHeight: 1.15, marginBottom: 3 }}>Mary Anderson</div>
                  <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 8 }}>Goldcoast Sotheby's International Realty</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#475569', marginBottom: 3 }}><Ic name="Phone" size={11} style={{ color: '#6b7280' }} /><span>917-957-7554</span></div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#475569' }}><Ic name="Mobile" size={11} style={{ color: '#6b7280' }} /><span>917-957-7556</span></div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                  <div style={{ fontSize: 26, fontWeight: 400, color: '#1f3a5f', letterSpacing: '.01em', fontFamily: "'Times New Roman',serif", fontStyle: 'italic', lineHeight: 1 }}>Sotheby's</div>
                  <div style={{ fontSize: 9, fontWeight: 700, color: '#1f3a5f', letterSpacing: '.24em', marginTop: 4 }}>INTERNATIONAL REALTY</div>
                </div>
              </div>
            </div>
            <div style={{ background: accentColor, color: '#fff', padding: narrow ? '18px 16px' : '26px 24px', textAlign: 'center', fontSize: narrow ? 18 : 24, fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase' }}>{(titleMode || 'Property Showcase').toUpperCase()}</div>
            <div style={{ background: '#eff1f4', padding: narrow ? '22px 22px' : '28px 56px' }}>
              <div style={{ fontSize: 13, color: '#374151', lineHeight: 1.6, maxWidth: 560, margin: '0 auto' }}>{emIntroText}</div>
            </div>
            {visibleListings.length ? <div style={isDouble ? { padding: 15, columnCount: narrow ? 1 : 2, columnGap: 15 } : { padding: 15, display: 'flex', flexDirection: 'column', gap: 15 }}>
              {visibleListings.map((l, i) => renderListingCard(l, i))}
            </div> : <div style={{ padding: '48px 24px', textAlign: 'center', fontSize: 13, color: '#94a3b8' }}>Add listings on the left to populate the email preview.</div>}
            <div style={{ background: theme.footer, color: '#fff', padding: '16px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', fontSize: 11 }}>
              <span style={{ opacity: .8 }}>Sent from Real Estate CRM</span>
              <span style={{ opacity: .92 }}>Goldcoast Sotheby's International Realty · New York, NY</span>
              <span style={{ opacity: .8 }}>Unsubscribe</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>;
}

const PRINT_TEMPLATES = [
  { key: 'detail', label: 'Property Detail', desc: 'One Column Detail & Description' },
  { key: 'cards', label: 'Listing Cards', desc: 'Detailed Double Column' },
  { key: 'showcase', label: 'Gallery Showcase', desc: 'Photo Centric Double Column' },
  { key: 'complete', label: 'Complete Listing', desc: 'Single Listing All Details' },
];
// PDF export caps. "complete" emits one multi-page PDF per listing (3 letter
// pages each) so we hold the hard ceiling low; the other templates batch
// multiple listings per PDF page, so 20 listings is at most ~7 PDF pages —
// comfortably within reliable html2canvas+jsPDF memory headroom.
const PDF_MAX_COMPLETE = 10;
const PDF_MAX_OTHER = 30;
const pdfSlug = (s: string) => String(s || 'listing').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'listing';
const pdfDateStamp = () => { const d = new Date(); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`; };
const pdfRenderPagesToDoc = async (pages: Element[]) => {
  const doc = new jsPDF({ unit: 'pt', format: 'letter', orientation: 'portrait' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  for (let i = 0; i < pages.length; i++) {
    const canvas = await html2canvas(pages[i] as HTMLElement, { scale: 2, useCORS: true, backgroundColor: '#ffffff', logging: false });
    const img = canvas.toDataURL('image/jpeg', 0.92);
    if (i > 0) doc.addPage();
    doc.addImage(img, 'JPEG', 0, 0, W, H, undefined, 'FAST');
  }
  return doc;
};
const PRINT_BADGES = ['', '', 'REDUCED', '', 'OPEN HOUSE', 'PRICE DROP', '', 'NEW LISTING', '', 'JUST SOLD', '', 'COMING SOON', '', 'PENDING', '', ''];

export function PrintMarketingPane({ contact, selectedListings, onRemove, onAdd, onClose }: MarketingPaneProps) {
  const [q, setQ] = useState('');
  const [template, setTemplate] = useState('detail');
  const [titleMode, setTitleMode] = useState('Property Showcase');
  const [titleOpen, setTitleOpen] = useState(false);
  const [messageMode, setMessageMode] = useState('Professional');
  const [messageOpen, setMessageOpen] = useState(false);
  const [customMessage, setCustomMessage] = useState('');
  const prLastAutoMsgRef = useRef('');
  const [colorMode, setColorMode] = useState('Navy');
  const [colorOpen, setColorOpen] = useState(false);
  const [accentColor, setAccentColor] = useState('#0d2845');
  const colorBtnRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!colorOpen) return; const h = (e: MouseEvent) => { if (colorBtnRef.current && !colorBtnRef.current.contains(e.target as Node)) setColorOpen(false); }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h); }, [colorOpen]);
  const [viewportW, setViewportW] = useState(typeof window !== 'undefined' ? window.innerWidth : 1440);
  useEffect(() => {
    const onResize = () => setViewportW(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const filteredSuggestions = useMemo(() => {
    const nq = q.trim().toLowerCase();
    if (!nq) return [];
    return LISTING_DATA.filter(l => !selectedListings.some(sel => sel.id === l.id) && (`${l.addr} ${l.city}`).toLowerCase().includes(nq)).slice(0, 6);
  }, [q, selectedListings]);
  const { orderedListings, rowProps: dragRowProps, classFor: dragClassFor } = useListingOrder(selectedListings);
  const stacked = viewportW < 1280;
  const narrow = viewportW < 768;
  const theme = EMAIL_COLOR_THEMES[colorMode] || EMAIL_COLOR_THEMES.Navy;
  void theme; void messageMode; void setMessageMode; void titleMode; void setTitleMode; void titleOpen; void setTitleOpen; void setMessageOpen;
  const [pdfBusy, setPdfBusy] = useState(false);
  const printAreaRef = useRef<HTMLDivElement>(null);
  const handleDownloadPdf = async () => {
    if (pdfBusy) return;
    const n = selectedListings.length;
    if (!n) { window.alert('Select at least one listing before downloading.'); return; }
    const cap = template === 'complete' ? PDF_MAX_COMPLETE : PDF_MAX_OTHER;
    if (n > cap) { window.alert(`This template allows up to ${cap} listings per export.`); return; }
    setPdfBusy(true);
    try {
      const root = printAreaRef.current || document.querySelector('.pm-print-area');
      if (!root) throw new Error('Preview area not ready');
      if (template === 'complete') {
        const wrappers = Array.from(root.querySelectorAll('.pm-listing-pages[data-listing-id]'));
        for (let i = 0; i < wrappers.length; i++) {
          const w = wrappers[i];
          const id = w.getAttribute('data-listing-id');
          const listing = selectedListings.find(l => String(l.id) === String(id)) || { addr: 'listing-' + (i + 1) };
          const pages = Array.from(w.querySelectorAll('.pm-print-page'));
          if (!pages.length) continue;
          const doc = await pdfRenderPagesToDoc(pages);
          doc.save(`${pdfSlug(listing.addr)}-complete.pdf`);
          if (i < wrappers.length - 1) await new Promise(r => setTimeout(r, 250));
        }
      } else {
        const pages = Array.from(root.querySelectorAll('.pm-print-page'));
        if (!pages.length) throw new Error('Nothing to export');
        const doc = await pdfRenderPagesToDoc(pages);
        doc.save(`listings-${template}-${pdfDateStamp()}.pdf`);
      }
    } catch (e: any) {
      console.error('[pdf] export failed:', e);
      window.alert('PDF export failed: ' + (e && e.message ? e.message : e));
    } finally {
      setPdfBusy(false);
    }
  };
  const pdfCap = template === 'complete' ? PDF_MAX_COMPLETE : PDF_MAX_OTHER;
  const pdfOverCap = selectedListings.length > pdfCap;
  const pdfDisabled = pdfBusy || !selectedListings.length || pdfOverCap;
  const pdfTitle = pdfBusy ? 'Generating PDF…' : !selectedListings.length ? 'Select at least one listing' : pdfOverCap ? `Max ${pdfCap} listings for ${template === 'complete' ? 'Complete Listing' : 'this template'}` : 'Download PDF';
  const prLocationLabel = selectedListings[0]?.city || (contact.city as string) || 'your preferred area';
  const prAutoIntro = 'Take a look at these properties in ' + prLocationLabel + ' — curated for your review.';
  useEffect(() => { if (customMessage === '' || customMessage === prLastAutoMsgRef.current) { setCustomMessage(prAutoIntro); prLastAutoMsgRef.current = prAutoIntro; } }, [prAutoIntro]);
  const prIntroText = (customMessage.trim() || prAutoIntro);
  void prIntroText;
  const getListingImg = (l: Listing) => {
    const idx = Math.max(0, LISTING_DATA.findIndex(x => x.id === l.id));
    return LISTING_IMGS[idx % LISTING_IMGS.length];
  };
  const getListingImgLg = (l: Listing) => {
    const idx = Math.max(0, LISTING_DATA.findIndex(x => x.id === l.id));
    return LISTING_IMGS_LG[idx % LISTING_IMGS_LG.length];
  };
  const getBadge = (l: Listing) => {
    const idx = Math.max(0, LISTING_DATA.findIndex(x => x.id === l.id));
    return PRINT_BADGES[idx % PRINT_BADGES.length];
  };
  const paneRowStyle: CSSProperties = { display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', borderTop: '1px solid #eceff5', background: '#fff' };
  void paneRowStyle;
  const descText = EMAIL_DESCRIPTIONS[0];
  const agentFooter = () => <div style={{ height: 80, background: accentColor, display: 'flex', alignItems: 'center', paddingRight: 16, color: '#fff', position: 'relative' }}>
    <img crossOrigin="anonymous" src="https://images.pexels.com/photos/3760263/pexels-photo-3760263.jpeg?auto=compress&cs=tinysrgb&w=200&h=240&fit=crop" alt="" style={{ width: 65, height: 80, objectFit: 'cover', flexShrink: 0, background: '#2b3f6a', display: 'block' }} />
    <div style={{ padding: '14px 0 14px 14px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 6, flex: 1 }}>
      <div style={{ fontFamily: "'Open Sans',sans-serif", fontWeight: 700, fontSize: 13, color: '#fff', lineHeight: 1.1 }}>Stephan Huggins</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: '#fff', fontWeight: 400 }}><Ic name="Phone" size={11} style={{ color: '#fff' }} /><span>917-957-7554</span></div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: '#fff', fontWeight: 400 }}><Ic name="Mobile" size={11} style={{ color: '#fff' }} /><span>917-957-7556</span></div>
    </div>
    <div style={{ position: 'absolute', right: 16, top: '50%', transform: 'translateY(-50%)', textAlign: 'right', color: '#fff', lineHeight: 1.05 }}>
      <div style={{ fontFamily: "'Times New Roman',serif", fontStyle: 'italic', fontSize: 18, fontWeight: 700, letterSpacing: '.02em' }}>Sotheby's</div>
      <div style={{ fontSize: 8, fontWeight: 700, letterSpacing: '.32em', marginTop: 3, textTransform: 'uppercase' }}>International Realty</div>
    </div>
  </div>;
  const sectionHdr = (label: string) => <div style={{ height: 28, background: '#f0f0f4', borderBottom: '1px solid #e0e0e8', display: 'flex', alignItems: 'center', padding: '0 12px', fontSize: 9, fontWeight: 600, color: '#666', letterSpacing: '.08em', textTransform: 'uppercase', fontFamily: "'Open Sans',sans-serif" }}>{label}</div>;
  const darkPageHeader = () => <div style={{ height: 81, background: accentColor, display: 'flex', alignItems: 'center', paddingRight: 16, color: '#fff', position: 'relative', flexShrink: 0 }}>
    <img crossOrigin="anonymous" src="https://images.pexels.com/photos/3760263/pexels-photo-3760263.jpeg?auto=compress&cs=tinysrgb&w=200&h=240&fit=crop" alt="" style={{ width: 65, height: 81, objectFit: 'cover', flexShrink: 0, background: '#2b3f6a', display: 'block' }} />
    <div style={{ padding: '14px 0 14px 14px', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 6, flex: 1 }}>
      <div style={{ fontFamily: "'Open Sans',sans-serif", fontWeight: 700, fontSize: 13, color: '#fff', lineHeight: 1.1 }}>Stephan Huggins</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: '#fff', fontWeight: 400 }}><Ic name="Phone" size={11} style={{ color: '#fff' }} /><span>917-957-7554</span></div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: '#fff', fontWeight: 400 }}><Ic name="Mobile" size={11} style={{ color: '#fff' }} /><span>917-957-7556</span></div>
    </div>
    <div style={{ position: 'absolute', right: 16, top: '50%', transform: 'translateY(-50%)', textAlign: 'right', color: '#fff', lineHeight: 1.05 }}>
      <div style={{ fontFamily: "'Times New Roman',serif", fontStyle: 'italic', fontSize: 18, fontWeight: 700, letterSpacing: '.02em' }}>Sotheby's</div>
      <div style={{ fontSize: 8, fontWeight: 700, letterSpacing: '.32em', marginTop: 3, textTransform: 'uppercase' }}>International Realty</div>
    </div>
  </div>;
  const chunkArr = <T,>(arr: T[], size: number) => { const out: T[][] = []; for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size)); return out; };
  const CARDS_PER_PAGE: Record<string, number> = { detail: 3, cards: 4, showcase: 6 };
  const thumbRow = (l: Listing) => {
    const idx = Math.max(0, LISTING_DATA.findIndex(x => x.id === l.id));
    return <div style={{ display: 'flex', gap: 4, marginTop: 8 }}>
      {[0, 1, 2, 3, 4].map(n => <div key={n} style={{ width: 0, flex: 1, height: 48, background: '#dbe3f2', overflow: 'hidden' }}><img src={LISTING_IMGS_LG[(idx + n) % LISTING_IMGS_LG.length]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></div>)}
    </div>;
  };
  void thumbRow;
  const pillRow1 = (l: Listing) => <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
    {[l.beds + ' Bedrooms', l.baths + ' Full Baths', (l.baths > 1 ? '2 Partial Baths' : ''), l.sqft.toLocaleString() + ' SF'].filter(Boolean).map((p, i) => <div key={i} style={{ padding: '6px 14px', border: '1px solid #d1d5db', fontSize: 11, color: '#475569', whiteSpace: 'nowrap' }}>{p}</div>)}
  </div>;
  void pillRow1;
  const pillRow2 = (l: Listing) => { void l; return <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
    {['$2,500/SF', '$10,000 Fees', '$30,000 Taxes', '5 Acres'].map((p, i) => <div key={i} style={{ padding: '6px 14px', border: '1px solid #d1d5db', fontSize: 11, color: '#475569', whiteSpace: 'nowrap' }}>{p}</div>)}
  </div>; };
  void pillRow2;
  const renderPrintCard = (l: Listing, i: number) => {
    void i;
    const badge = getBadge(l);
    // PROPERTY DETAIL — print_listing.html layout: 216×150 hero left, 4×2 detail tiles + 4 thumbs right, desc strip below
    if (template === 'detail') {
      const idx = Math.max(0, LISTING_DATA.findIndex(x => x.id === l.id));
      let bannerKind: string | null = null;
      if (badge === 'REDUCED' || badge === 'PRICE DROP') bannerKind = 'reduced';
      else if (badge === 'OPEN HOUSE' || badge === 'COMING SOON') bannerKind = 'openhouse';
      else if (badge) bannerKind = 'plain';
      const stripeBg = bannerKind === 'reduced' ? '#b14232' : bannerKind === 'openhouse' ? '#002349' : 'transparent';
      const labelBg = bannerKind === 'openhouse' ? 'rgba(0,0,0,0.5)' : 'rgba(0,0,0,0.6)';
      const labelFont = bannerKind === 'openhouse' ? "'Montserrat',sans-serif" : "'Open Sans',sans-serif";
      const labelSize = bannerKind === 'openhouse' ? 10 : 9;
      const labelTransform: CSSProperties['textTransform'] = bannerKind === 'openhouse' ? 'none' : 'uppercase';
      const labelLetter = bannerKind === 'openhouse' ? '0' : '.04em';
      const ppsf = Math.round(l.price / Math.max(1, l.sqft));
      const tiles = [l.beds + ' Bedrooms', l.baths + ' Full Baths', '2 Partial Baths', l.sqft.toLocaleString() + ' SF', '$' + ppsf.toLocaleString() + '/SF', '$10,000 Fees', '$30,000 Taxes', '5 Acres'];
      const heroW = narrow ? 160 : 216;
      return <div key={l.id} style={{ position: 'relative', width: narrow ? '100%' : 582, background: '#fff', display: 'flex', flexDirection: 'column', breakInside: 'avoid' }}>
        <div style={{ display: 'grid', gridTemplateColumns: heroW + 'px 1fr', gap: 0, height: 150, position: 'relative' }}>
          <div style={{ width: heroW, height: 150, background: '#cccccc', overflow: 'hidden', position: 'relative' }}>
            <img src={getListingImgLg(l)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            {bannerKind && <div style={{ position: 'absolute', bottom: 0, left: 0, height: 21, display: 'flex', zIndex: 2, color: '#fff' }}>
              {bannerKind !== 'plain' && <div style={{ width: 16, height: 21, background: stripeBg }} />}
              <div style={{ padding: '0 8px', display: 'flex', alignItems: 'center', background: labelBg, fontFamily: labelFont, fontSize: labelSize, fontWeight: 700, textTransform: labelTransform, letterSpacing: labelLetter }}>{badge}</div>
            </div>}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', paddingLeft: 8, height: 150, justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                <div style={{ fontFamily: "'Open Sans',sans-serif", fontWeight: 600, fontSize: 12, color: '#58585a', lineHeight: 1.2 }}>{l.addr}</div>
                <div style={{ fontFamily: "'Open Sans',sans-serif", fontWeight: 400, fontSize: 10, color: '#666', lineHeight: 1.3 }}>{l.city}</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, textAlign: 'right', flexShrink: 0 }}>
                <div style={{ fontFamily: "'Open Sans',sans-serif", fontWeight: 600, fontSize: 12, color: '#000c5b', lineHeight: 1.2 }}>{'$' + l.price.toLocaleString()}</div>
                <div style={{ fontFamily: "'Open Sans',sans-serif", fontWeight: 400, fontSize: 10, color: '#666', lineHeight: 1.3 }}>{l.type || 'Condominium'}</div>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gridTemplateRows: 'repeat(2,18px)', gap: 1, marginTop: 6 }}>
              {tiles.map((t, ti) => <div key={ti} style={{ background: '#eef2f8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Open Sans',sans-serif", fontWeight: 400, fontSize: 9, color: '#666', textAlign: 'center' }}>{t}</div>)}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 1, marginTop: 6, height: 57 }}>
              {[1, 2, 3, 4].map(n => <div key={n} style={{ overflow: 'hidden', background: '#bbb' }}><img src={LISTING_IMGS_LG[(idx + n) % LISTING_IMGS_LG.length]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></div>)}
            </div>
          </div>
        </div>
        <div style={{ height: 58, background: '#f7f7f7', padding: '6px 9px', fontFamily: "'Open Sans',sans-serif", fontWeight: 400, fontSize: 8, lineHeight: '11px', color: '#666', textAlign: 'justify', overflow: 'hidden', marginTop: 8 }}>
          {descText} <span style={{ color: '#000c5b', fontWeight: 400, cursor: 'pointer' }}>More…</span>
        </div>
      </div>;
    }
    // LISTING CARDS — affinity_listings.html card design: photo with status pill + date overlay, eyebrow/addr/city, meta split, broker line
    if (template === 'cards') {
      const idx = Math.max(0, LISTING_DATA.findIndex(x => x.id === l.id));
      const cityShort = ((l.city || '').split(',')[0] || '').toUpperCase();
      const pflio = l.pflio || 'Interested';
      const pflioColor = (typeof PFLIO_CFG !== 'undefined' && PFLIO_CFG[pflio]) ? PFLIO_CFG[pflio].c : '#f6c765';
      void pflioColor;
      const seed = (String(l.id).charCodeAt(0) || 80) + idx;
      const m = (seed % 12) + 1, dd = (seed * 3 % 28) + 1, yy = 23 + (seed % 3);
      const dateLbl = m + '-' + dd + '-' + yy;
      void dateLbl;
      const showNew = badge === 'NEW LISTING' || idx % 3 === 1;
      const newDays = (idx * 2 + 3) % 9 + 2;
      return <div key={l.id} style={{ background: '#fff', border: '1px solid #e8e8e8', overflow: 'hidden', breakInside: 'avoid', marginBottom: 15, display: 'inline-block', width: '100%', fontFamily: "'Montserrat',sans-serif", color: '#58585a' }}>
        <div style={{ position: 'relative', aspectRatio: '340/220', background: '#0d1628', overflow: 'hidden' }}>
          <img src={getListingImgLg(l)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          {showNew && <div style={{ position: 'absolute', left: 0, bottom: 0, display: 'flex', height: 24, zIndex: 2, color: '#fff', fontSize: 9, fontWeight: 600, letterSpacing: '.06em', textTransform: 'uppercase' }}>
            <span style={{ background: '#7ab560', width: 24, height: '100%' }} />
            <span style={{ background: 'rgba(0,0,0,.7)', padding: '0 10px', display: 'flex', alignItems: 'center', height: '100%' }}>{badge === 'NEW LISTING' ? 'NEW LISTING ' + newDays + ' DAYS AGO' : badge || 'NEW LISTING ' + newDays + ' DAYS AGO'}</span>
          </div>}
        </div>
        <div style={{ padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 6, position: 'relative', background: '#fff' }}>
          <div style={{ fontSize: 11, fontWeight: 600, color: '#8080a5', textTransform: 'uppercase', letterSpacing: '.02em', lineHeight: 1.2 }}>{cityShort}</div>
          <div style={{ fontSize: 13, fontWeight: 600, color: '#54565a', lineHeight: 1.3 }}>{l.addr}</div>
          <div style={{ fontSize: 11, color: '#666', fontWeight: 400, lineHeight: 1.3 }}>{l.city}</div>
        </div>
        <div style={{ background: '#f8f8f8', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '12px 16px', gap: 10 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span style={{ fontSize: 11, color: '#666', fontWeight: 400, lineHeight: 1 }}>{l.beds} BD | {l.baths} BA</span>
            <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3, color: '#00004b' }}>{'$' + l.price.toLocaleString()}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end', textAlign: 'right' }}>
            <span style={{ fontSize: 11, color: '#666', fontWeight: 400, lineHeight: 1 }}>{l.type || ''}</span>
            <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.3, color: '#58585a' }}>{l.sqft.toLocaleString()} SF</span>
          </div>
        </div>
      </div>;
    }
    // GALLERY SHOWCASE — Figma design: full image card with translucent top stat bar (BD/BR · SF · Price) and bottom address/city overlay
    if (template === 'showcase') return <div key={l.id} style={{ position: 'relative', borderRadius: 6, overflow: 'hidden', breakInside: 'avoid', aspectRatio: '233/173', background: '#0d1628' }}>
      <img src={getListingImgLg(l)} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 27, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 9.5px', fontFamily: "'Montserrat',sans-serif", fontWeight: 700, fontSize: 10, color: '#fff', letterSpacing: '.01em' }}>
        <span>{l.beds}BD/{l.baths}BR</span>
        <span style={{ textAlign: 'center' }}>{l.sqft.toLocaleString()} SF</span>
        <span style={{ textAlign: 'right' }}>{'$' + l.price.toLocaleString()}</span>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 39, background: 'rgba(0,0,0,0.5)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '6px 8px', color: '#fff', textAlign: 'center' }}>
        <div style={{ fontFamily: "'Montserrat',sans-serif", fontWeight: 700, fontSize: 10, lineHeight: 1.2 }}>{l.addr}</div>
        <div style={{ fontFamily: "'Open Sans',sans-serif", fontWeight: 400, fontSize: 10, lineHeight: 1.2, marginTop: 2 }}>{l.city}</div>
      </div>
    </div>;
    /* complete — 3-page PDF design */
    {
      const idx = Math.max(0, LISTING_DATA.findIndex(x => x.id === l.id));
      const n = LISTING_IMGS_LG.length;
      const ppsf = Math.round(l.price / Math.max(1, l.sqft));
      const cityShort = (l.city || '').split(',')[0] || '';
      void cityShort;
      const stateZip = ((l.city || '').split(',').slice(1).join(',').trim() || 'NY') + ' 10022';
      const listingId = 'AHC' + String(l.id || '').replace(/[^A-Z0-9]/gi, '').slice(0, 5).toUpperCase().padEnd(5, 'X');
      const amenities = ['Doorman', 'Tennis Court', 'Fireplace', 'Central A/C', 'Elevator', 'Gated Entry', 'Tennis Court', 'Ocean View', 'Terrace', 'Garage'];
      const sizeRows: Array<[string, string | number]> = [['Bedrooms', l.beds], ['Full Baths', l.baths], ['Partial Baths', 2], ['Square Feet', l.sqft.toLocaleString()], ['Acres', 3]];
      const finRows: Array<[string, string | number]> = [['Price', '$' + l.price.toLocaleString()], ['Price / Sq Ft', '$' + ppsf.toLocaleString()], ['Monthly Fees', '$3,500'], ['Monthly Taxes', '$2,250'], ['Annual Taxes', '$22,500']];
      const detRows: Array<[string, string | number]> = [['Type', l.type || 'Single Family'], ['Schools', 'School District 5'], ['Year Built', 2018], ['Listing ID', listingId], ['Days Posted', 67]];
      const openHouse: Array<[string, string]> = [['8-10-22', '1:30PM-3:00PM'], ['8-11-22', '1:30PM-3:00PM'], ['8-12-22', '1:30PM-3:00PM']];
      const renderTable = (rows: Array<[string, string | number]>) => <div>{rows.map(([k, v], ri) => <div key={ri} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 12px', fontSize: 9, color: '#58585a', background: ri % 2 === 0 ? '#fff' : '#f5f5fa', fontFamily: "'Open Sans',sans-serif" }}><span>{k}</span><span style={{ fontWeight: 400 }}>{v}</span></div>)}</div>;
      const pageStyle: CSSProperties = { width: narrow ? '100%' : 612, height: narrow ? 'auto' : 792, maxWidth: '100%', background: '#fff', breakInside: 'avoid', pageBreakAfter: 'always', display: 'flex', flexDirection: 'column', overflow: 'hidden', border: '1px solid #c8c8c8', boxShadow: '0 1px 3px rgba(0,0,0,.08)' };
      const pageClass = 'pm-print-page';
      const lastPageStyle: CSSProperties = { ...pageStyle, pageBreakAfter: 'auto', marginBottom: 0 };
      return <div key={l.id} className="pm-listing-pages" data-listing-id={l.id} style={{ display: 'flex', flexDirection: 'column', gap: 24, width: '100%', alignItems: 'center' }}>
        {/* PAGE 1 — HERO */}
        <div className={pageClass} style={pageStyle}>
          <div style={{ height: 80, background: accentColor, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 20px', color: '#fff' }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontFamily: "'Open Sans',sans-serif", fontWeight: 700, fontSize: 16, letterSpacing: '.04em', textTransform: 'uppercase', lineHeight: 1.2 }}>{l.addr}</div>
              <div style={{ fontFamily: "'Open Sans',sans-serif", fontWeight: 400, fontSize: 12, color: 'rgba(255,255,255,.85)', marginTop: 6, display: 'flex', alignItems: 'center', gap: 6 }}><Ic name="Compass" size={11} style={{ color: '#fff' }} />{l.city} {stateZip.replace(/^.*,\s*/, '')}</div>
            </div>
            <div style={{ textAlign: 'right', flexShrink: 0 }}>
              <div style={{ fontFamily: "'Open Sans',sans-serif", fontWeight: 700, fontSize: 16, lineHeight: 1.2 }}>{'$' + l.price.toLocaleString()}</div>
              <div style={{ display: 'flex', gap: 14, marginTop: 6, justifyContent: 'flex-end', fontSize: 12, color: 'rgba(255,255,255,.9)' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Ic name="Home" size={12} style={{ color: '#fff' }} />{l.beds} BD</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><Ic name="Home" size={12} style={{ color: '#fff' }} />{l.baths} BA</span>
              </div>
            </div>
          </div>
          <div style={{ flex: '1 1 0', background: '#cccccc', overflow: 'hidden', minHeight: 0, borderBottom: '1px solid #fff' }}>
            <img src={getListingImgLg(l)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1, height: 240, flexShrink: 0, background: '#fff' }}>
            <div style={{ background: '#cccccc', overflow: 'hidden' }}><img src={LISTING_IMGS_LG[(idx + 1) % n]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></div>
            <div style={{ background: '#cccccc', overflow: 'hidden' }}><img src={LISTING_IMGS_LG[(idx + 2) % n]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></div>
          </div>
          {agentFooter()}
        </div>
        {/* PAGE 2 — DETAILS */}
        <div className={pageClass} style={pageStyle}>
          <div style={{ padding: '10px 12px 0' }}>
            <div style={{ border: '1px solid #e8e8ec' }}>
              {sectionHdr('Open House')}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', padding: '8px 12px', fontSize: 9, color: '#58585a', fontFamily: "'Open Sans',sans-serif", columnGap: 8 }}>
                {openHouse.map(([d, t], oi) => <div key={oi} style={{ display: 'flex', justifyContent: 'space-between', padding: '0 6px' }}><span>{d}</span><span>{t}</span></div>)}
              </div>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', columnGap: 10, padding: '10px 12px' }}>
            <div style={{ border: '1px solid #e8e8ec' }}>{sectionHdr('Size')}{renderTable(sizeRows)}</div>
            <div style={{ border: '1px solid #e8e8ec' }}>{sectionHdr('Financial')}{renderTable(finRows)}</div>
            <div style={{ border: '1px solid #e8e8ec' }}>{sectionHdr('Details')}{renderTable(detRows)}</div>
          </div>
          <div style={{ padding: '0 12px 10px' }}>
            <div style={{ border: '1px solid #e8e8ec' }}>
              {sectionHdr('Description')}
              <div style={{ padding: '8px 12px', fontSize: 9, color: '#58585a', fontFamily: "'Open Sans',sans-serif", lineHeight: 1.5, textAlign: 'justify' }}>
                <div style={{ marginBottom: 6, fontWeight: 600 }}>{l.addr}, {l.city}</div>
                <div>{descText}</div>
              </div>
            </div>
          </div>
          <div style={{ padding: '0 12px 10px' }}>
            <div style={{ border: '1px solid #e8e8ec' }}>
              {sectionHdr('Amenities')}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', rowGap: 6, columnGap: 8, padding: '8px 12px', fontSize: 9, color: '#58585a', fontFamily: "'Open Sans',sans-serif" }}>
                {amenities.map((a, ai) => <div key={ai} style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 4, height: 4, borderRadius: '50%', background: '#8ca3c7', flexShrink: 0 }} /><span>{a}</span></div>)}
              </div>
            </div>
          </div>
          <div style={{ padding: '0 12px 10px', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <div style={{ border: '1px solid #e8e8ec', flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              {sectionHdr('Location')}
              <div style={{ flex: 1, minHeight: 0, background: '#e8eced', position: 'relative', backgroundImage: 'linear-gradient(45deg,#dde6e8 25%,transparent 25%),linear-gradient(-45deg,#dde6e8 25%,transparent 25%)', backgroundSize: '40px 40px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 8, color: '#666' }}>
                <Ic name="Compass" size={36} style={{ color: '#b04444' }} />
                <div style={{ fontSize: 11, fontFamily: "'Open Sans',sans-serif" }}>{l.addr}, {l.city}</div>
              </div>
            </div>
          </div>
          {agentFooter()}
        </div>
        {/* PAGE 3 — PHOTO GALLERY */}
        <div className={pageClass} style={lastPageStyle}>
          <div style={{ padding: '10px 12px', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <div style={{ border: '1px solid #e8e8ec', flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
              {sectionHdr('Photo Gallery')}
              <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gridAutoRows: '1fr', gap: 6, padding: 8 }}>
                {Array.from({ length: 15 }).map((_, gi) => <div key={gi} style={{ overflow: 'hidden', background: '#cccccc', minHeight: 0 }}><img src={LISTING_IMGS_LG[(idx + gi) % n]} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></div>)}
              </div>
            </div>
          </div>
          {agentFooter()}
        </div>
      </div>;
    }
  };
  const isDouble = template === 'cards' || template === 'showcase';
  return <div style={{ position: 'fixed', left: 0, right: 0, top: 0, bottom: 74, zIndex: 2000, display: 'flex', alignItems: 'stretch', justifyContent: 'flex-start', pointerEvents: 'none' }}>
    <div style={{ width: stacked ? '100%' : 'min(1120px,100vw)', height: '100%', background: '#f4f6fb', boxShadow: '18px 0 48px rgba(15,23,32,.2)', display: 'flex', flexDirection: stacked ? 'column' : 'row', pointerEvents: 'auto', overflow: stacked ? 'auto' : 'hidden' }}>
      <div style={{ width: stacked ? '100%' : 440, maxWidth: stacked ? 'none' : 500, minWidth: stacked ? 0 : 380, display: 'flex', flexDirection: 'column', borderRight: stacked ? 'none' : '1px solid #d5d9e2', background: '#fff' }}>
        <MkHeader icon="Print" title="Print Marketing" onClose={onClose} />
        <div style={{ padding: '20px 24px 24px', overflow: stacked ? 'visible' : 'auto', flex: stacked ? '0 0 auto' : 1, background: '#fff' }}>
          <div style={MK_CARD}>
            <div style={MK_HDR}><Ic name="TabUser" size={14} style={{ color: MK_HC }} /><span style={MK_HDR_LBL}>Buyer</span></div>
            <div style={{ ...MK_INPUT_ROW, borderBottom: 'none', fontSize: 12, color: '#64748b' }}>{contact.name}</div>
          </div>
          <div style={MK_CARD}>
            <div style={MK_HDR}><Ic name="Copy" size={14} style={{ color: MK_HC }} /><span style={MK_HDR_LBL}>Template</span></div>
            <div style={{ padding: '10px 12px', display: 'flex', flexDirection: 'column', background: '#f9fafb' }}>
              {PRINT_TEMPLATES.map((t, ti) => { const sel = template === t.key; const isFirst = ti === 0; const isLast = ti === PRINT_TEMPLATES.length - 1; const br = isFirst && isLast ? 6 : isFirst ? '6px 6px 0 0' : isLast ? '0 0 6px 6px' : 0; return <div key={t.key} onClick={() => setTemplate(t.key)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', cursor: 'pointer', border: sel ? '1px solid var(--primary)' : '1px solid #e5e7eb', borderRadius: br, background: sel ? '#f5f3ff' : '#fff', transition: 'all .12s', boxShadow: sel ? '0 0 0 1px var(--primary)' : 'none', position: 'relative', marginTop: ti ? -1 : 0, zIndex: sel ? 1 : 0 }} onMouseEnter={e => { if (!sel) { e.currentTarget.style.borderColor = '#c7c2f5'; e.currentTarget.style.background = '#fafaff'; e.currentTarget.style.zIndex = '1'; } }} onMouseLeave={e => { if (!sel) { e.currentTarget.style.borderColor = '#e5e7eb'; e.currentTarget.style.background = '#fff'; e.currentTarget.style.zIndex = '0'; } }}>
                <div style={{ width: 16, height: 16, borderRadius: '50%', border: sel ? '2px solid var(--primary)' : '2px solid #d1d5db', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, background: '#fff' }}>
                  {sel && <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--primary)' }} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#334155' }}>{t.label}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 1 }}>{t.desc}</div>
                </div>
              </div>; })}
            </div>
          </div>
          <div style={MK_CARD_OPEN}>
            <div style={{ ...MK_HDR, borderRadius: '10px 10px 0 0' }}><Ic name="TabHome" size={14} style={{ color: MK_HC }} /><span style={MK_HDR_LBL}>Listings</span></div>
            <div style={{ position: 'relative' }}>
              <div style={{ ...MK_INPUT_ROW, background: '#f9fafb' }}>
                <Ic name="Search" size={14} style={{ color: MK_HC, flexShrink: 0 }} />
                <input value={q} onChange={e => setQ(e.target.value)} placeholder="Add Listing By Address" style={{ border: 'none', outline: 'none', background: 'transparent', flex: 1, fontSize: 12, color: '#64748b', fontFamily: "'Open Sans',sans-serif" }} />
              </div>
              {!!filteredSuggestions.length && <div style={{ position: 'absolute', left: 0, right: 0, top: 42, background: '#fff', border: '1px solid #d5d9e2', borderRadius: 8, boxShadow: '0 12px 28px rgba(15,23,32,.12)', zIndex: 2, overflow: 'hidden' }}>
                {filteredSuggestions.map((l, idx) => <div key={l.id} onClick={() => { onAdd(l.id); setQ(''); }} style={{ padding: '10px 14px', fontSize: 12, color: '#475569', cursor: 'pointer', borderTop: idx ? '1px solid #eef2f7' : 'none' }} onMouseEnter={e => e.currentTarget.style.background = '#f5f3ff'} onMouseLeave={e => e.currentTarget.style.background = '#fff'}>
                  <div style={{ fontWeight: 600, color: '#334155' }}>{l.addr}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>{l.city}</div>
                </div>)}
              </div>}
            </div>
            <div>
              {LISTING_DRAG_STYLE}
              {orderedListings.map((l, i) => { const isLast = i === orderedListings.length - 1; return <div key={l.id} className={dragClassFor(l.id)} {...dragRowProps(l.id)} style={{ ...MK_LISTING_ROW(i % 2), ...(isLast ? { borderBottom: 'none', borderRadius: '0 0 10px 10px' } : {}) }}>
                <span className="pm-grip" title="Drag to reorder" aria-label="Drag to reorder"><Ic name="MoreVertical" size={14} /></span>
                <div style={{ width: 64, height: 46, borderRadius: 4, overflow: 'hidden', background: '#e2e8f0', flexShrink: 0 }}><img src={getListingImg(l)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 12, color: '#334155', fontWeight: 600, lineHeight: 1.3 }}>{l.addr}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8', lineHeight: 1.3 }}>{l.city}</div>
                </div>
                <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600, whiteSpace: 'nowrap' }}>{'$' + l.price.toLocaleString()}</div>
                <button type="button" onClick={() => onRemove(l.id)} style={MK_REMOVE_BTN} onMouseEnter={mkRemoveBtnHover} onMouseLeave={mkRemoveBtnLeave}><Ic name="X" size={11} /></button>
              </div>; })}
              {!orderedListings.length && <div style={{ padding: '18px 16px', fontSize: 12, color: '#94a3b8', textAlign: 'center' }}>Select listings to include in the print.</div>}
            </div>
          </div>
        </div>
      </div>
      <div style={{ flex: 1, minWidth: stacked ? 0 : 520, display: 'flex', flexDirection: 'column', background: '#f7f8fb' }}>
        <div style={{ height: 51, background: '#eef1f6', display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', borderBottom: '1px solid #d5d9e2', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
            <Ic name="Print" size={14} style={{ color: MK_HC }} />
            <span style={MK_HDR_LBL}>Preview</span>
          </div>
          <div ref={colorBtnRef} style={{ position: 'relative' }}>
            <button type="button" onClick={() => setColorOpen(o => !o)} style={{ height: 36, border: '1px solid ' + (colorOpen ? 'var(--primary)' : '#e2e8f0'), borderRadius: 6, padding: '0 12px', fontSize: 13, color: '#94a3b8', background: '#fff', cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 120, justifyContent: 'space-between' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 16, height: 16, borderRadius: 3, background: accentColor, border: '1px solid #d5d9e2', flexShrink: 0 }} />
                <span>Color</span>
              </span>
              <span style={{ color: '#94a3b8', transform: colorOpen ? 'rotate(180deg)' : '', display: 'flex', transition: 'transform .2s' }}><Ic name="ChevronDown" size={15} /></span>
            </button>
            {colorOpen && <div style={{ position: 'absolute', top: 'calc(100% + 4px)', right: 0, background: '#fff', border: '1px solid #e2e8f0', borderRadius: 8, boxShadow: '0 8px 20px rgba(15,23,32,.12)', zIndex: 30, padding: 12, width: 220 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6,1fr)', gap: 6, marginBottom: 10 }}>
                {['#0d2845', '#1e3a5f', 'var(--primary)', '#0f766e', '#b45309', '#9f1239', '#1f2937', '#7c3aed', '#0369a1', '#15803d', '#c2410c', '#be123c'].map(c => <button type="button" key={c} onClick={() => setAccentColor(c)} style={{ width: 24, height: 24, borderRadius: 4, background: c, border: accentColor === c ? '2px solid var(--primary)' : '1px solid #d5d9e2', cursor: 'pointer', padding: 0 }} />)}
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#475569' }}>
                <span>Custom</span>
                <input type="color" value={accentColor} onChange={e => setAccentColor(e.target.value)} style={{ width: 36, height: 28, border: '1px solid #d5d9e2', borderRadius: 4, padding: 0, background: '#fff', cursor: 'pointer' }} />
                <input type="text" value={accentColor} onChange={e => setAccentColor(e.target.value)} style={{ flex: 1, minWidth: 0, height: 28, border: '1px solid #d5d9e2', borderRadius: 4, padding: '0 8px', fontSize: 12, fontFamily: "'Open Sans',sans-serif", color: '#334155', outline: 'none' }} />
              </label>
            </div>}
          </div>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'flex-end', alignItems: 'center', position: 'relative' }}>
            {pdfOverCap && <div style={{ position: 'absolute', top: 'calc(100% + 8px)', right: 0, background: '#1f2937', color: '#fff', padding: '7px 10px', borderRadius: 6, fontSize: 12, fontWeight: 500, whiteSpace: 'nowrap', fontFamily: "'Open Sans',sans-serif", boxShadow: '0 6px 16px rgba(15,23,32,.25)', pointerEvents: 'none', zIndex: 5 }}>
              <span style={{ position: 'absolute', top: -4, right: 24, width: 8, height: 8, background: '#1f2937', transform: 'rotate(45deg)' }} />
              Remove {selectedListings.length - pdfCap} listing{selectedListings.length - pdfCap === 1 ? '' : 's'} to download (max {pdfCap})
            </div>}
            <button type="button" onClick={handleDownloadPdf} disabled={pdfDisabled} title={pdfOverCap ? '' : pdfTitle} style={{ ...MK_SEND_BTN, ...(pdfDisabled ? { opacity: .5, cursor: 'not-allowed' } : {}) }} onMouseEnter={e => { if (!pdfDisabled) mkSendBtnHover(e); }} onMouseLeave={e => { if (!pdfDisabled) mkSendBtnLeave(e); }}>
              <span>{pdfBusy ? 'Generating…' : 'Download PDF'}</span>
              <Ic name={pdfBusy ? 'Sync' : 'Import'} size={13} style={{ color: '#a0a8b8', transition: 'color .15s' }} />
            </button>
          </div>
        </div>
        <style>{`@media print{
          @page{size:letter;margin:0}
          html,body{margin:0!important;padding:0!important;background:#fff!important;height:auto!important;overflow:visible!important}
          *{-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;color-adjust:exact!important}
          body *:not(:has(.pm-print-area)):not(.pm-print-area):not(.pm-print-area *){display:none!important}
          body *:has(.pm-print-area){display:contents!important}
          .pm-print-area{display:block!important;position:static!important;overflow:visible!important;padding:0!important;background:#fff!important;width:auto!important;height:auto!important;margin:0!important}
          .pm-print-area>div{padding:0!important;gap:0!important;align-items:flex-start!important;margin:0!important;background:transparent!important}
          .pm-listing-pages{display:block!important;gap:0!important}
          .pm-print-page{transform:scale(1.33333)!important;transform-origin:top left!important;page-break-after:always;break-after:page;margin:0 0 264px 0!important;flex-shrink:0!important}
          .pm-print-page:last-child{page-break-after:auto;break-after:auto;margin-bottom:0!important}
        }`}</style>
        <div ref={printAreaRef} className="pm-print-area" style={{ flex: stacked ? '0 0 auto' : 1, overflow: stacked ? 'visible' : 'auto', padding: 0, background: '#ededed', position: 'relative' }}>
          <div style={{ padding: '24px 0', display: 'flex', flexDirection: 'column', gap: 24, alignItems: 'center', fontFamily: "'Open Sans',sans-serif", color: '#58585a', fontSize: 12, lineHeight: 1.4 }}>
            {orderedListings.length ? (template === 'complete'
              ? orderedListings.map((l, i) => renderPrintCard(l, i))
              : chunkArr(orderedListings, CARDS_PER_PAGE[template] || 2).map((pg, pi) => {
                const cardsStyle: CSSProperties = template === 'detail' ? { padding: 15, display: 'flex', flexDirection: 'column', gap: 18, flex: 1, overflow: 'hidden' } : isDouble ? { padding: 15, display: 'grid', gridTemplateColumns: narrow ? '1fr' : '1fr 1fr', gap: 15, flex: 1, overflow: 'hidden', alignContent: 'start' } : { padding: 15, display: 'flex', flexDirection: 'column', gap: 15, flex: 1, overflow: 'hidden' };
                return <div key={pi} className="pm-print-page" style={{ width: narrow ? '100%' : 612, height: narrow ? 'auto' : 792, maxWidth: '100%', background: '#fff', border: '1px solid #c8c8c8', boxShadow: '0 1px 3px rgba(0,0,0,.08)', overflow: 'hidden', display: 'flex', flexDirection: 'column', breakInside: 'avoid', pageBreakAfter: 'always' }}>
                  {darkPageHeader()}
                  <div style={cardsStyle}>{pg.map((l, li) => renderPrintCard(l, pi * (CARDS_PER_PAGE[template] || 2) + li))}</div>
                </div>;
              })
            ) : <div style={{ padding: '48px 24px', textAlign: 'center', fontSize: 13, color: '#94a3b8' }}>Add listings on the left to populate the print preview.</div>}
          </div>
        </div>
      </div>
    </div>
  </div>;
}

// ── TourPane ───────────────────────────────────────────────────────────────
// VERBATIM TypeScript port of crm/js/listings.jsx:2386 TourPane. Markup and
// logic are copied byte-for-byte; the only adaptations are JS→TS conversion,
// Google Maps → Leaflet for the route map, and persistPflioChange passed in
// via props (instead of the legacy global) to avoid a circular import.
interface TourPaneProps {
  contact: ContactRow;
  selectedListings: Listing[];
  onRemove: (id: string) => void;
  onAdd: (id: string) => void;
  onClose: () => void;
  onLogActivity?: (rec: ActivityRow & { cid: string }) => void;
  apiByListingId: Record<string, SavedEntry>;
  portfolioAccount: PortfolioUser | null;
  setPflioMap: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  reloadListings: () => void;
  where?: string;
  onSaved?: (info?: { count: number; date: string }) => void;
  persistPflioChange: (args: { listing: Listing; uiStatus: string; apiByListingId: Record<string, SavedEntry>; portfolioAccount: PortfolioUser | null; setPflioMap: React.Dispatch<React.SetStateAction<Record<string, string>>>; reloadListings: () => void; where: string }) => Promise<void> | void;
}

export function TourPane(props: TourPaneProps): React.JSX.Element {
  const { contact, selectedListings, onRemove, onAdd, onClose, onLogActivity, apiByListingId, portfolioAccount, setPflioMap, reloadListings, where, onSaved, persistPflioChange } = props;
  const LETTERS_TP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const todayStr = (() => { const d = new Date(); const p = (n: number) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); })();
  const [tourDate, setTourDate] = useState(todayStr);
  const [tourTime, setTourTime] = useState('10:00');
  const [notes, setNotes] = useState('');
  const [stopNotes, setStopNotes] = useState<Record<string, string>>({});
  const [expandedStopId, setExpandedStopId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [saving, setSaving] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [viewportW, setViewportW] = useState(typeof window !== 'undefined' ? window.innerWidth : 1440);
  useEffect(() => { const r = () => setViewportW(window.innerWidth); window.addEventListener('resize', r); return () => window.removeEventListener('resize', r); }, []);
  const stacked = viewportW < 1280;
  const { orderedListings, rowProps: dragRowProps, classFor: dragClassFor } = useListingOrder(selectedListings);
  const filteredSuggestions = useMemo(() => {
    const nq = q.trim().toLowerCase(); if (!nq) return [];
    return LISTING_DATA.filter(l => !selectedListings.some(sel => sel.id === l.id) && (`${l.addr} ${l.city}`).toLowerCase().includes(nq)).slice(0, 6);
  }, [q, selectedListings]);
  const getListingImg = (l: Listing) => { const idx = Math.max(0, LISTING_DATA.findIndex(x => x.id === l.id)); return LISTING_IMGS[idx % LISTING_IMGS.length]; };
  const getListingImgLg = (l: Listing) => { const idx = Math.max(0, LISTING_DATA.findIndex(x => x.id === l.id)); return LISTING_IMGS_LG[idx % LISTING_IMGS_LG.length]; };
  // Stable pseudo-coords for letter markers (mirrors the placement the
  // previous vm="tour" view used, so positions don't shuffle mid-flight).
  const coordFor = (l: Listing): [number, number] => { const idx = Math.max(0, LISTING_DATA.findIndex(x => x.id === l.id)); const lat = 40.7128 + Math.sin(idx * 2.37 + 0.5) * 0.11; const lng = -73.9352 + Math.cos(idx * 1.89 + 1.2) * 0.16; return [lat, lng]; };
  const mapDivRef = useRef<HTMLDivElement | null>(null); const mapRef = useRef<L.Map | null>(null); const markersRef = useRef<L.Marker[]>([]);
  const [mapReady, setMapReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      if (!mapDivRef.current) return;
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
      const map = L.map(mapDivRef.current, { zoomControl: false }).setView([40.7128, -73.9352], 11);
      L.control.zoom({ position: 'bottomleft' }).addTo(map);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© <a href="https://openstreetmap.org">OpenStreetMap</a>',
      }).addTo(map);
      mapRef.current = map;
      setMapReady(true);
    }, 80);
    return () => { clearTimeout(t); markersRef.current.forEach(m => m.remove()); markersRef.current = []; if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; } };
  }, []);
  // Re-paint letter markers whenever the itinerary order changes.
  useEffect(() => {
    if (!mapRef.current) return;
    markersRef.current.forEach(m => m.remove()); markersRef.current = [];
    const bounds = L.latLngBounds([]);
    orderedListings.forEach((l, i) => {
      const [lat, lng] = coordFor(l);
      const letter = i < 26 ? LETTERS_TP[i] : String(i + 1);
      const icon = L.divIcon({
        className: '',
        html: `<div style="background:var(--primary);color:#fff;border-radius:4px 4px 4px 0;width:30px;height:30px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;box-shadow:0 2px 8px rgba(0,0,0,.35)">${letter}</div>`,
        iconSize: [30, 30], iconAnchor: [15, 15],
      });
      const m = L.marker([lat, lng], { icon, title: letter + ' · ' + (l.addr || '') }).bindPopup(`<b>${l.addr}</b><br/>$${l.price.toLocaleString()}`).addTo(mapRef.current!);
      markersRef.current.push(m);
      bounds.extend([lat, lng]);
    });
    if (orderedListings.length >= 2) { mapRef.current.fitBounds(bounds, { padding: [48, 48] }); }
    else if (orderedListings.length === 1) { const [lat, lng] = coordFor(orderedListings[0]); mapRef.current.setView([lat, lng], 13); }
  }, [orderedListings, mapReady]);
  const fmtDateLong = (s: string) => { try { const [Y, M, D] = s.split('-'); const d = new Date(+Y, +M - 1, +D); return d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }); } catch (_) { return s; } };
  const fmtTime12 = (s: string) => { try { const [H, M] = s.split(':'); let h = +H; const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12; if (!h) h = 12; return h + ':' + M + ' ' + ap; } catch (_) { return s; } };
  const subjectLine = () => { const n = orderedListings.length; return 'Tour — ' + n + ' ' + (n === 1 ? 'property' : 'properties') + ' · ' + tourDate; };

  const handleSave = async () => {
    if (saving) return;
    if (!orderedListings.length) { window.alert('Add at least one listing to save the tour.'); return; }
    setSaving(true);
    try {
      // 1) Write a single Tour activity for the contact.
      const sec = String(new Date().getSeconds()).padStart(2, '0');
      const dt = tourDate + 'T' + tourTime + ':' + sec;
      const listingStr = orderedListings.map((l, i) => (i < 26 ? LETTERS_TP[i] : String(i + 1)) + '. ' + l.addr).join('; ');
      // Roll per-stop notes into the activity message so the Activity tab
      // preserves them: blank line between the general note and each stop's note.
      const perStopBlock = orderedListings.map((l, i) => { const txt = (stopNotes[l.id] || '').trim(); if (!txt) return null; const letter = i < 26 ? LETTERS_TP[i] : String(i + 1); return letter + '. ' + l.addr + ':\n' + txt; }).filter(Boolean).join('\n\n');
      const messageText = [notes.trim(), perStopBlock].filter(Boolean).join('\n\n');
      const rec: ActivityRow & { cid: string } = {
        id: String(Date.now()) + Math.random().toString(36).slice(2, 7),
        cid: contact.id, personId: null,
        n: '',
        d: tourDate, dt, t: 'Tour', sub: 'Scheduled',
        status: 'planned',
        l: listingStr, subject: subjectLine(), m: messageText,
      };
      if (typeof onLogActivity === 'function') onLogActivity(rec);
      // 2) Bump portfolio status to "Go Tour" for each stop (skip Toured /
      //    Contracted; persistPflioChange handles missing portfolio account).
      for (const l of orderedListings) {
        const apiRow = apiByListingId ? apiByListingId[l.id] : null;
        const cur = apiRow && apiRow.status ? String(apiRow.status) : '';
        if (/toured|contracted/i.test(cur)) continue;
        await persistPflioChange({ listing: l, uiStatus: 'Go Tour', apiByListingId: apiByListingId || {}, portfolioAccount, setPflioMap: setPflioMap || (() => {}), reloadListings: reloadListings || (() => {}), where: where || 'TourPane' });
      }
      if (typeof onSaved === 'function') onSaved({ count: orderedListings.length, date: tourDate });
      onClose();
    } catch (e) {
      console.warn('[TourPane] save failed:', (e as Error)?.message || e);
      window.alert("Couldn't save tour: " + ((e as Error)?.message || e));
    } finally {
      setSaving(false);
    }
  };

  const printAreaRef = useRef<HTMLDivElement | null>(null);
  const handleDownloadPdf = async () => {
    if (pdfBusy) return;
    if (!orderedListings.length) { window.alert('Add at least one listing before downloading.'); return; }
    setPdfBusy(true);
    try {
      const root = printAreaRef.current;
      if (!root) throw new Error('Preview area not ready');
      const pages = Array.from(root.querySelectorAll('.pm-print-page'));
      if (!pages.length) throw new Error('Nothing to export');
      const doc = await pdfRenderPagesToDoc(pages);
      doc.save('tour-itinerary-' + tourDate + '.pdf');
    } catch (e) {
      console.error('[TourPane] pdf failed:', e);
      window.alert('PDF export failed: ' + ((e as Error)?.message ? (e as Error).message : e));
    } finally {
      setPdfBusy(false);
    }
  };

  const FOOTER_H = 64;
  return <div style={{ position: 'fixed', left: 0, right: 0, top: 0, bottom: 74, zIndex: 2000, display: 'flex', pointerEvents: 'none' }}>
    <div style={{ width: stacked ? '100%' : 'min(1280px,100vw)', height: '100%', background: '#f4f6fb', boxShadow: '18px 0 48px rgba(15,23,32,.2)', display: 'flex', flexDirection: stacked ? 'column' : 'row', pointerEvents: 'auto', overflow: stacked ? 'auto' : 'hidden' }}>
      {/* ── Left rail ── */}
      <div style={{ width: stacked ? '100%' : 440, maxWidth: stacked ? 'none' : 500, minWidth: stacked ? 0 : 380, display: 'flex', flexDirection: 'column', borderRight: stacked ? 'none' : '1px solid #d5d9e2', background: '#fff' }}>
        <MkHeader icon="Compass" title="Plan Tour" onClose={onClose} />
        <div style={{ padding: '20px 24px', overflow: stacked ? 'visible' : 'auto', flex: stacked ? '0 0 auto' : 1, background: '#fff', paddingBottom: FOOTER_H + 24 }}>
          <div style={MK_CARD}>
            <div style={MK_HDR}><Ic name="TabUser" size={14} style={{ color: MK_HC }} /><span style={MK_HDR_LBL}>Buyer</span></div>
            <div style={{ ...MK_INPUT_ROW, borderBottom: 'none', fontSize: 12, color: '#64748b' }}>{contact.name}</div>
          </div>
          <div style={MK_CARD}>
            <div style={MK_HDR}><Ic name="Calendar" size={14} style={{ color: MK_HC }} /><span style={MK_HDR_LBL}>When</span></div>
            <div style={{ display: 'flex', gap: 8, padding: '12px 16px', alignItems: 'center' }}>
              <input type="date" value={tourDate} onChange={e => setTourDate(e.target.value)} style={{ flex: 1, height: 34, padding: '0 10px', border: '1px solid #d5d9e2', borderRadius: 6, fontSize: 13, color: '#334155', fontFamily: "'Open Sans',sans-serif", outline: 'none', background: '#fff' }} />
              <input type="time" value={tourTime} onChange={e => setTourTime(e.target.value)} style={{ width: 120, height: 34, padding: '0 10px', border: '1px solid #d5d9e2', borderRadius: 6, fontSize: 13, color: '#334155', fontFamily: "'Open Sans',sans-serif", outline: 'none', background: '#fff' }} />
            </div>
          </div>
          <div style={MK_CARD_OPEN}>
            <div style={{ ...MK_HDR, borderRadius: '10px 10px 0 0' }}><Ic name="TabHome" size={14} style={{ color: MK_HC }} /><span style={MK_HDR_LBL}>Stops ({orderedListings.length})</span></div>
            <div style={{ position: 'relative' }}>
              <div style={{ ...MK_INPUT_ROW, background: '#f9fafb' }}>
                <Ic name="Search" size={14} style={{ color: MK_HC, flexShrink: 0 }} />
                <input value={q} onChange={e => setQ(e.target.value)} placeholder="Add listing by address" style={{ border: 'none', outline: 'none', background: 'transparent', flex: 1, fontSize: 12, color: '#64748b', fontFamily: "'Open Sans',sans-serif" }} />
              </div>
              {!!filteredSuggestions.length && <div style={{ position: 'absolute', left: 0, right: 0, top: 42, background: '#fff', border: '1px solid #d5d9e2', borderRadius: 8, boxShadow: '0 12px 28px rgba(15,23,32,.12)', zIndex: 2, overflow: 'hidden' }}>
                {filteredSuggestions.map((l, idx) => <div key={l.id} onClick={() => { onAdd(l.id); setQ(''); }} style={{ padding: '10px 14px', fontSize: 12, color: '#475569', cursor: 'pointer', borderTop: idx ? '1px solid #eef2f7' : 'none' }} onMouseEnter={e => e.currentTarget.style.background = '#f5f3ff'} onMouseLeave={e => e.currentTarget.style.background = '#fff'}>
                  <div style={{ fontWeight: 600, color: '#334155' }}>{l.addr}</div>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>{l.city}</div>
                </div>)}
              </div>}
            </div>
            <div>
              {LISTING_DRAG_STYLE}
              {orderedListings.map((l, i) => { const isLast = i === orderedListings.length - 1; const letter = i < 26 ? LETTERS_TP[i] : String(i + 1); const expanded = expandedStopId === l.id; const hasNote = !!(stopNotes[l.id] && stopNotes[l.id].trim()); return <Fragment key={l.id}>
                <div className={dragClassFor(l.id)} {...dragRowProps(l.id)} style={{ ...MK_LISTING_ROW(i % 2), ...(isLast && !expanded ? { borderBottom: 'none', borderRadius: '0 0 10px 10px' } : {}) }}>
                  <span className="pm-grip" title="Drag to reorder" aria-label="Drag to reorder"><Ic name="MoreVertical" size={14} /></span>
                  <div style={{ width: 26, height: 26, borderRadius: '4px 4px 4px 0', background: 'var(--primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, flexShrink: 0 }}>{letter}</div>
                  <div style={{ width: 54, height: 42, borderRadius: 4, overflow: 'hidden', background: '#e2e8f0', flexShrink: 0 }}><img src={getListingImg(l)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, color: '#334155', fontWeight: 600, lineHeight: 1.3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.addr}</div>
                    <div style={{ fontSize: 11, color: '#94a3b8', lineHeight: 1.3 }}>{l.city}</div>
                  </div>
                  <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600, whiteSpace: 'nowrap' }}>{'$' + l.price.toLocaleString()}</div>
                  <button type="button" title={expanded ? 'Hide note' : (hasNote ? 'Edit note' : 'Add note')} onClick={() => setExpandedStopId(expanded ? null : l.id)} style={{ ...MK_REMOVE_BTN, ...(expanded || hasNote ? { borderColor: 'var(--primary)', color: 'var(--primary)', background: '#f5f3ff' } : {}) }} onMouseEnter={mkRemoveBtnHover} onMouseLeave={e => { if (expanded || hasNote) { e.currentTarget.style.borderColor = 'var(--primary)'; e.currentTarget.style.color = 'var(--primary)'; e.currentTarget.style.background = '#f5f3ff'; } else mkRemoveBtnLeave(e); }}><Ic name="Edit" size={11} /></button>
                  <button type="button" onClick={() => onRemove(l.id)} style={MK_REMOVE_BTN} onMouseEnter={mkRemoveBtnHover} onMouseLeave={mkRemoveBtnLeave}><Ic name="X" size={11} /></button>
                </div>
                {expanded && <div style={{ padding: '10px 14px 12px 56px', background: i % 2 ? '#f9fafb' : '#fff', borderBottom: isLast ? 'none' : '1px solid #e5e7eb', ...(isLast ? { borderRadius: '0 0 10px 10px' } : {}) }}>
                  <textarea value={stopNotes[l.id] || ''} onChange={e => setStopNotes(p => ({ ...p, [l.id]: e.target.value }))} placeholder={'Notes for ' + letter + ' · ' + l.addr} style={{ width: '100%', minHeight: 60, padding: '8px 10px', border: '1px solid #d5d9e2', borderRadius: 6, fontFamily: "'Open Sans',sans-serif", fontSize: 12, color: '#334155', resize: 'vertical', outline: 'none', boxSizing: 'border-box' }} />
                </div>}
              </Fragment>; })}
              {!orderedListings.length && <div style={{ padding: '18px 16px', fontSize: 12, color: '#94a3b8', textAlign: 'center', borderRadius: '0 0 10px 10px' }}>Select listings to add stops.</div>}
            </div>
          </div>
          <div style={MK_CARD}>
            <div style={MK_HDR}><Ic name="Edit" size={14} style={{ color: MK_HC }} /><span style={MK_HDR_LBL}>Notes</span></div>
            <div style={{ padding: '10px 14px' }}>
              <textarea value={notes} onChange={e => setNotes(e.target.value)} placeholder="Optional notes for this tour (parking, meeting point, etc.)" style={{ width: '100%', minHeight: 64, padding: '8px 10px', border: '1px solid #d5d9e2', borderRadius: 6, fontFamily: "'Open Sans',sans-serif", fontSize: 12, color: '#334155', resize: 'vertical', outline: 'none', boxSizing: 'border-box' }} />
            </div>
          </div>
        </div>
      </div>
      {/* ── Right pane ── */}
      <div style={{ flex: 1, minWidth: stacked ? 0 : 520, display: 'flex', flexDirection: 'column', background: '#f7f8fb' }}>
        <div style={{ height: 51, background: '#eef1f6', display: 'flex', alignItems: 'center', gap: 10, padding: '0 16px', borderBottom: '1px solid #d5d9e2', flexShrink: 0 }}>
          <Ic name="Compass" size={14} style={{ color: MK_HC }} />
          <span style={MK_HDR_LBL}>Route Preview</span>
          <span style={{ flex: 1 }} />
          <span style={{ fontSize: 11, color: '#94a3b8' }}>{orderedListings.length ? fmtDateLong(tourDate) + ' · ' + fmtTime12(tourTime) : 'No stops'}</span>
        </div>
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', paddingBottom: FOOTER_H }}>
          <div style={{ height: 280, position: 'relative', borderBottom: '1px solid #e5e7eb', background: '#e2e8f0', flexShrink: 0 }}>
            <div ref={mapDivRef} style={{ position: 'absolute', inset: 0 }} />
          </div>
          <div style={{ flex: 1, minHeight: 0, overflow: 'auto', background: '#f7f8fb', padding: '18px 18px 24px' }}>
            <div ref={printAreaRef} className="pm-print-area" style={{ display: 'flex', flexDirection: 'column', gap: 16, alignItems: 'center' }}>
              {/* Cover page */}
              <div className="pm-print-page" style={{ width: 612, minHeight: 792, background: '#fff', border: '1px solid #d5d9e2', boxShadow: '0 1px 3px rgba(15,23,32,.08)', padding: '42px 44px', boxSizing: 'border-box', fontFamily: "'Open Sans',sans-serif", display: 'flex', flexDirection: 'column' }}>
                <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.18em', color: 'var(--primary)', textTransform: 'uppercase', marginBottom: 8 }}>Property Tour</div>
                <div style={{ fontSize: 28, fontWeight: 700, color: '#1f2937', lineHeight: 1.2, marginBottom: 8 }}>{contact.name || 'Client'}</div>
                <div style={{ fontSize: 14, color: '#475569', marginBottom: 24 }}>{fmtDateLong(tourDate)} · {fmtTime12(tourTime)}</div>
                <div style={{ height: 1, background: '#e5e7eb', marginBottom: 18 }} />
                <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.12em', color: '#94a3b8', textTransform: 'uppercase', marginBottom: 10 }}>Itinerary · {orderedListings.length} {orderedListings.length === 1 ? 'stop' : 'stops'}</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {orderedListings.map((l, i) => { const letter = i < 26 ? LETTERS_TP[i] : String(i + 1); return <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '8px 0', borderBottom: i < orderedListings.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
                    <div style={{ width: 30, height: 30, borderRadius: '4px 4px 4px 0', background: 'var(--primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, flexShrink: 0 }}>{letter}</div>
                    <div style={{ width: 64, height: 48, borderRadius: 4, overflow: 'hidden', background: '#e2e8f0', flexShrink: 0 }}><img crossOrigin="anonymous" src={getListingImg(l)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: '#1f2937', lineHeight: 1.25 }}>{l.addr}</div>
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>{l.city}</div>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#0f1f75', whiteSpace: 'nowrap' }}>{'$' + l.price.toLocaleString()}</div>
                  </div>; })}
                  {!orderedListings.length && <div style={{ padding: '18px 0', fontSize: 12, color: '#94a3b8', textAlign: 'center' }}>No stops yet.</div>}
                </div>
                {notes.trim() && <>
                  <div style={{ height: 1, background: '#e5e7eb', margin: '22px 0 14px' }} />
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.12em', color: '#94a3b8', textTransform: 'uppercase', marginBottom: 8 }}>Notes</div>
                  <div style={{ fontSize: 12, color: '#475569', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{notes}</div>
                </>}
                <div style={{ flex: 1 }} />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10, color: '#94a3b8', marginTop: 24 }}>
                  <span>Velocity CRM · Tour Itinerary</span>
                  <span>Page 1</span>
                </div>
              </div>
              {/* Per-listing pages */}
              {orderedListings.map((l, i) => { const letter = i < 26 ? LETTERS_TP[i] : String(i + 1); const ppsf = Math.round(l.price / Math.max(1, l.sqft)); return <div key={l.id} className="pm-print-page" style={{ width: 612, minHeight: 792, background: '#fff', border: '1px solid #d5d9e2', boxShadow: '0 1px 3px rgba(15,23,32,.08)', padding: '38px 40px', boxSizing: 'border-box', fontFamily: "'Open Sans',sans-serif", display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
                  <div style={{ width: 34, height: 34, borderRadius: '4px 4px 4px 0', background: 'var(--primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700 }}>{letter}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 18, fontWeight: 700, color: '#1f2937', lineHeight: 1.15 }}>{l.addr}</div>
                    <div style={{ fontSize: 12, color: '#94a3b8' }}>{l.city}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 18, fontWeight: 700, color: '#0f1f75' }}>{'$' + l.price.toLocaleString()}</div>
                    <div style={{ fontSize: 11, color: '#94a3b8' }}>{l.type || '—'}</div>
                  </div>
                </div>
                <div style={{ width: '100%', height: 280, borderRadius: 4, overflow: 'hidden', background: '#cbd5e1', marginBottom: 18 }}>
                  <img crossOrigin="anonymous" src={getListingImgLg(l)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8, marginBottom: 18 }}>
                  {([[l.beds, 'Bedrooms'], [l.baths, 'Bathrooms'], [l.sqft.toLocaleString(), 'Sq Ft'], ['$' + ppsf.toLocaleString(), '$/Sq Ft']] as Array<[React.ReactNode, string]>).map(([v, lbl]) => <div key={lbl} style={{ padding: '10px 12px', background: '#f1f5f9', borderRadius: 4, textAlign: 'center' }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: '#1f2937' }}>{v}</div>
                    <div style={{ fontSize: 10, color: '#94a3b8', letterSpacing: '.06em', textTransform: 'uppercase', marginTop: 2 }}>{lbl}</div>
                  </div>)}
                </div>
                <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.12em', color: '#94a3b8', textTransform: 'uppercase', marginBottom: 8 }}>Notes for this stop</div>
                {stopNotes[l.id] && stopNotes[l.id].trim()
                  ? <div style={{ flex: 1, border: '1px solid #e5e7eb', borderRadius: 4, minHeight: 90, padding: '10px 12px', fontSize: 12, color: '#334155', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{stopNotes[l.id]}</div>
                  : <div style={{ flex: 1, border: '1px dashed #e5e7eb', borderRadius: 4, minHeight: 90 }} />}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10, color: '#94a3b8', marginTop: 18 }}>
                  <span>{contact.name || 'Client'} · {fmtDateLong(tourDate)}</span>
                  <span>Page {i + 2}</span>
                </div>
              </div>; })}
            </div>
          </div>
        </div>
      </div>
      {/* ── Footer ── */}
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: FOOTER_H, background: '#fff', borderTop: '1px solid #d5d9e2', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 10, padding: '0 22px', zIndex: 3 }}>
        <span style={{ flex: 1, fontSize: 11, color: '#94a3b8', fontFamily: "'Open Sans',sans-serif" }}>{orderedListings.length ? subjectLine() : 'Add at least one stop'}</span>
        <button type="button" onClick={onClose} style={{ height: 36, padding: '0 16px', border: '1px solid #d5d9e2', borderRadius: 6, background: '#fff', color: '#475569', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: "'Open Sans',sans-serif", textTransform: 'uppercase', letterSpacing: '.04em' }}>Cancel</button>
        <button type="button" onClick={handleDownloadPdf} disabled={pdfBusy || !orderedListings.length} title={pdfBusy ? 'Generating PDF…' : (!orderedListings.length ? 'Add at least one listing' : 'Download PDF')} style={{ height: 36, padding: '0 16px', border: '1px solid ' + (pdfBusy || !orderedListings.length ? '#e5e7eb' : 'var(--primary)'), borderRadius: 6, background: '#fff', color: pdfBusy || !orderedListings.length ? '#cbd5e1' : 'var(--primary)', fontSize: 12, fontWeight: 600, cursor: pdfBusy || !orderedListings.length ? 'not-allowed' : 'pointer', fontFamily: "'Open Sans',sans-serif", textTransform: 'uppercase', letterSpacing: '.04em', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Ic name="Print" size={13} />
          <span>{pdfBusy ? 'Generating…' : 'Download PDF'}</span>
        </button>
        <button type="button" onClick={handleSave} disabled={saving || !orderedListings.length} style={{ height: 36, padding: '0 18px', border: '1px solid ' + (saving || !orderedListings.length ? '#cbd5e1' : 'var(--primary)'), borderRadius: 6, background: saving || !orderedListings.length ? '#cbd5e1' : 'var(--primary)', color: '#fff', fontSize: 12, fontWeight: 700, cursor: saving || !orderedListings.length ? 'not-allowed' : 'pointer', fontFamily: "'Open Sans',sans-serif", textTransform: 'uppercase', letterSpacing: '.04em', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: '#fff' }}><polyline points="20 6 9 17 4 12" /></svg>
          <span>{saving ? 'Saving…' : 'Save Tour'}</span>
        </button>
      </div>
    </div>
  </div>;
}
