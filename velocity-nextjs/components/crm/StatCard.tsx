"use client";
import { useState, ReactNode } from 'react';

// StatCard — PORTED VERBATIM from crm/js/dashboard-page.jsx's StatCard.
// Inline styles copied byte-for-byte from the original. Only changes:
//  • TypeScript types on props
//  • `icon` is a React node (the original took a string name + lookup via <Ic/>)
// The visual is identical: 44px-tall white tile, 32px colored strip on the
// left, label + colored numeric value on the right, hover gradient + lift
// + shadow. Same `linear-gradient(90deg, ${color}28, ${color}0c, #fff)`.
export default function StatCard({
  icon, iconSize, color, value, label, onClick,
}: {
  icon: ReactNode;
  iconSize?: number;
  color: string;
  value: number | string;
  label: string;
  onClick?: () => void;
}) {
  const grad = `linear-gradient(90deg, ${color}28 0%, ${color}0c 45%, #fff 100%)`;
  const [hover, setHover] = useState(false);
  const clickable = !!onClick;
  const lift = clickable && hover;
  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        flex: 1, minWidth: 0,
        background: hover ? grad : '#fff',
        borderRadius: 7, overflow: 'hidden',
        display: 'flex', height: 44,
        cursor: clickable ? 'pointer' : 'default',
        transform: lift ? 'translateY(-2px)' : 'none',
        transition: 'transform .12s ease, box-shadow .12s ease, background .15s ease',
        boxShadow: lift
          ? '0 -1px 2px rgba(15,23,32,.06), 1px 4px 12px rgba(15,23,32,.18), 1px 2px 3px rgba(15,23,32,.10)'
          : 'inset 0 0 0 1px #cbd5e1',
      }}
    >
      <div style={{
        width: 32, background: color,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        flexShrink: 0, boxShadow: 'inset -1px 0 0 rgba(0,0,0,.06)',
      }}>
        <span style={{ color: '#fff', fontSize: iconSize || 14, lineHeight: 0 }}>{icon}</span>
      </div>
      <div style={{
        flex: 1, padding: '0 12px',
        display: 'flex', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        gap: 8, minWidth: 0,
      }}>
        <div style={{
          fontSize: 11, fontWeight: 500,
          color: hover ? color : '#94a3b8',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          minWidth: 0, transition: 'color .15s',
        }}>{label}</div>
        <div style={{
          fontSize: 16, fontWeight: 600, color,
          lineHeight: 1, fontVariantNumeric: 'tabular-nums', flexShrink: 0,
        }}>{value}</div>
      </div>
    </div>
  );
}
