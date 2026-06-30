"use client";
// Toast — transient success notification. Ported verbatim from
// crm/js/ui.jsx. Auto-dismisses at 2.5s; uses the original `.toast` class
// from global.css for its slide-in animation + positioning.
import { useEffect, useState } from 'react';
import { Ic } from './Ic';

// Minor words kept lowercase in Title Case (except as the first word).
const MINOR = new Set(['a', 'an', 'and', 'the', 'to', 'of', 'in', 'on', 'for', 'with', 'at', 'by', 'or', 'nor', 'but', 'vs', 'via', 'from', 'into', 'as', 'per']);

// Title-case every toast message in one place so they're all consistent
// (e.g. "Contact created" → "Contact Created"). Any technical detail after the
// first ": " (error messages like "Save failed: <reason>") is left untouched so
// raw error text isn't mangled.
export function toTitleCase(s: string): string {
  const ci = s.indexOf(': ');
  const head = ci >= 0 ? s.slice(0, ci) : s;
  const tail = ci >= 0 ? s.slice(ci) : '';
  const out = head.split(' ').map((w, i) => {
    if (!w) return w;
    if (i > 0 && MINOR.has(w.toLowerCase())) return w.toLowerCase();
    return w.charAt(0).toUpperCase() + w.slice(1);
  }).join(' ');
  return out + tail;
}

export default function Toast({ msg, onDone, action, duration = 2500 }: { msg: string; onDone: () => void; action?: { label: string; onClick: () => void }; duration?: number }) {
  const [hover, setHover] = useState(false);
  useEffect(() => {
    const t = setTimeout(onDone, duration);
    return () => clearTimeout(t);
  }, [onDone, duration]);
  // With an action (e.g. Undo), the WHOLE toast is the click target with a
  // rollover — bigger, more forgiving hit area than a tiny inline button.
  return (
    <div
      className="toast"
      onClick={action ? () => { action.onClick(); onDone(); } : undefined}
      onMouseEnter={action ? () => setHover(true) : undefined}
      onMouseLeave={action ? () => setHover(false) : undefined}
      style={action ? { cursor: 'pointer', transition: 'background .12s ease', ...(hover ? { background: '#2a3a52' } : {}) } : undefined}
    >
      <Ic name="Check" size={16} strokeWidth={2.5} style={{ color: 'var(--success)' }} />
      {toTitleCase(msg)}
      {action && (
        <span style={{ marginLeft: 6, paddingLeft: 12, borderLeft: '1px solid rgba(255,255,255,.22)', color: hover ? '#fff' : '#c7d2fe', fontSize: 12, fontWeight: 700, transition: 'color .12s ease' }}>
          {toTitleCase(action.label)}
        </span>
      )}
    </div>
  );
}
