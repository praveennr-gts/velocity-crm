"use client";
// Toast — transient success notification. Ported verbatim from
// crm/js/ui.jsx. Auto-dismisses at 2.5s; uses the original `.toast` class
// from global.css for its slide-in animation + positioning.
import { useEffect } from 'react';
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

export default function Toast({ msg, onDone }: { msg: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2500);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div className="toast">
      <Ic name="Check" size={16} strokeWidth={2.5} style={{ color: 'var(--success)' }} />
      {toTitleCase(msg)}
    </div>
  );
}
