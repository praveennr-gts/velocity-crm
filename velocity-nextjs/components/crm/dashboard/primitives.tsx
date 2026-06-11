"use client";
// dashboard primitives — shared building blocks ported verbatim from
// the top of crm/js/dashboard-page.jsx. Every Dashboard section (Active
// Clients, Inbox, Schedule, Website Leads) reuses these:
//
//  • DB_TH / DB_TD / DB_BC / DB_ROW_H — table-cell style tokens that
//    give the dashboard its denser-than-list-view rhythm. Same byte-
//    for-byte values as the original.
//  • ModuleCard — dark header bar + body container (the "tcard" frame
//    every section sits inside).
//  • OverflowCell — single-line ellipsis with tooltip-on-overflow.
//
// Tip portal + Ic icon are imported from existing components so the
// look is identical to the original.
import { useRef, useState, useLayoutEffect, type CSSProperties, type ReactNode } from 'react';
import { Ic, type IcName } from '../Ic';
import Tip from '../Tip';
import { TXT, TXTSUB, COL_PAD } from '@/lib/crm/constants';

// ── Table cell style tokens ────────────────────────────────
export const DB_BC = '#d5d9e2';
export const DB_TH: CSSProperties = {
  textAlign: 'left', padding: `10px ${COL_PAD}px`,
  fontSize: 11, fontWeight: 600, color: TXTSUB,
  textTransform: 'uppercase', letterSpacing: .5,
  background: '#eef1f6',
  position: 'sticky', top: 0, zIndex: 10,
  boxShadow: `inset 0 1px 0 ${DB_BC}, inset 0 -1px 0 ${DB_BC}`,
};
// Tighter than list view by design — dashboard density beats
// contact-detail emphasis. Padding deliberately tighter than DB_TH.
export const DB_TD: CSSProperties = {
  padding: `6px ${COL_PAD}px`,
  fontSize: 12, color: TXT,
  boxShadow: 'inset 0 -1px 0 #e5e7eb',
};
export const DB_ROW_H = 46;

// ── Shared message-tooltip style ───────────────────────────
// Wider than the default tip so messages wrap instead of running off
// the screen. Used by OverflowCell (subject / message columns).
export const MSG_TIP_STYLE: CSSProperties = {
  maxWidth: 480, whiteSpace: 'normal', lineHeight: 1.5,
  padding: '10px 14px', fontSize: 12,
};

// ── ModuleCard ─────────────────────────────────────────────
// Dark header bar (rounded top) + white body. Body has no top radius
// so the table's first th row visually butts against the header.
// No outer border — table cells paint side borders via inset shadow
// (matching list view); outer border would double-up visually.
export interface ModuleCardProps {
  title: string;
  icon?: IcName | string;
  headerRight?: ReactNode;
  children?: ReactNode;
  accent?: string;
  accentLabel?: string;
  titleColor?: string;
  titleTip?: string;
}
export function ModuleCard({
  title, icon, headerRight, children, accent, accentLabel, titleColor, titleTip,
}: ModuleCardProps) {
  const titleC = titleColor || 'rgba(255,255,255,.85)';
  const iconEl = icon && (
    <span style={{ display: 'inline-flex', alignItems: 'center', color: titleC, flexShrink: 0 }}>
      <Ic name={icon} size={17} />
    </span>
  );
  const titleEl = (
    <h2 style={{
      fontSize: 11.5, fontWeight: 600, color: titleC, letterSpacing: '.5px',
      textTransform: 'uppercase', margin: 0, flex: '0 0 auto', minWidth: 0,
    }}>{title}</h2>
  );
  return (
    <div style={{
      background: '#fff', borderRadius: 8,
      boxShadow: '0 1px 2px rgba(15,23,32,.04)',
      borderLeft: accent ? `3px solid ${accent}` : 'none',
    }}>
      <div style={{
        background: '#283345',
        borderRadius: accent ? '5px 8px 0 0' : '8px 8px 0 0',
        padding: '8px 14px',
        display: 'flex', alignItems: 'center', gap: 10,
        minHeight: 44, boxSizing: 'border-box',
      }}>
        {iconEl}{titleEl}
        {titleTip && (
          <Tip text={titleTip} pos="top" portal persistent>
            <span style={{
              display: 'inline-flex', alignItems: 'center',
              color: 'rgba(255,255,255,.55)', cursor: 'pointer', transition: 'color .15s',
            }}>
              <Ic name="Info" size={13} />
            </span>
          </Tip>
        )}
        {accent && accentLabel && (
          <span style={{
            fontSize: 10, fontWeight: 600, letterSpacing: '.5px', textTransform: 'uppercase',
            color: accent, background: `${accent}1f`, border: `1px solid ${accent}55`,
            borderRadius: 4, padding: '2px 7px', lineHeight: 1.2,
          }}>{accentLabel}</span>
        )}
        <div style={{ flex: 1 }} />
        {headerRight}
      </div>
      <div style={{ padding: 0, borderRadius: '0 0 8px 8px', overflow: 'visible' }}>{children}</div>
    </div>
  );
}

// ── ListingMessageCell ─────────────────────────────────────
// Variant of OverflowCell that prepends a clickable listing address
// before the message. Used by the leads section when a lead arrives
// from a listing-detail page on the public website — the listing
// comes in alongside the message, and the agent benefits from a
// one-click jump to that listing's page. Listing renders in the
// default text color and turns brand purple on hover (matching the
// activity-tab subject treatment).
export function ListingMessageCell({ listing, message, onClick }: {
  listing?: string | null;
  message?: string | null;
  onClick?: (listing: string) => void;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [over, setOver] = useState(false);
  const [hovListing, setHovListing] = useState(false);
  const measure = () => {
    const el = ref.current; if (!el) return;
    setOver(el.scrollWidth > el.clientWidth + 1);
  };
  useLayoutEffect(() => { measure(); }, [listing, message]);
  if (!listing && !message) return null;
  const messageSpan = message ? <span style={{ color: TXTSUB, cursor: 'pointer' }}>{message}</span> : null;
  return (
    <span ref={ref} onMouseEnter={measure} style={{
      display: 'block', overflow: 'hidden', textOverflow: 'ellipsis',
      whiteSpace: 'nowrap', color: TXTSUB,
    }}>
      {listing && (
        <span
          onClick={(e) => { e.stopPropagation(); onClick?.(listing); }}
          onMouseEnter={() => setHovListing(true)}
          onMouseLeave={() => setHovListing(false)}
          style={{ color: hovListing ? 'var(--primary)' : TXT, cursor: 'pointer', transition: 'color .15s' }}
        >{listing}</span>
      )}
      {listing && message && <span>{' - '}</span>}
      {message && (over
        ? <Tip text={message} pos="top" delay={500} portal persistent tipStyle={MSG_TIP_STYLE} wrapStyle={{ display: 'inline' }}>{messageSpan}</Tip>
        : messageSpan)}
    </span>
  );
}

// ── OverflowCell ───────────────────────────────────────────
// Renders text in a single-line ellipsis container. Mounts a Tip that
// only fires when the text actually overflows (measured against the
// element's scrollWidth). Mirrors SubjectCell from detail-page so the
// hover-to-read affordance is consistent across the app.
export function OverflowCell({ text, color }: { text?: string | null; color?: string }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [over, setOver] = useState(false);
  const measure = () => {
    const el = ref.current; if (!el) return;
    setOver(el.scrollWidth > el.clientWidth + 1);
  };
  useLayoutEffect(() => { measure(); }, [text]);
  if (!text) return null;
  return (
    <Tip
      text={text} pos="top" delay={500} portal persistent
      disabled={!over}
      wrapStyle={{ display: 'block', width: '100%', minWidth: 0, overflow: 'hidden' }}
      tipStyle={MSG_TIP_STYLE}
    >
      <span ref={ref} onMouseEnter={measure} style={{
        display: 'block', overflow: 'hidden', textOverflow: 'ellipsis',
        whiteSpace: 'nowrap', color: color || TXTSUB,
        cursor: over ? 'pointer' : 'default',
      }}>{text}</span>
    </Tip>
  );
}
