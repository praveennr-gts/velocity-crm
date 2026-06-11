"use client";
// Toast — transient success notification. Ported verbatim from
// crm/js/ui.jsx. Auto-dismisses at 2.5s; uses the original `.toast` class
// from global.css for its slide-in animation + positioning.
import { useEffect } from 'react';

export default function Toast({ msg, onDone }: { msg: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2500);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div className="toast">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" strokeWidth="2.5" strokeLinecap="round" style={{ stroke: 'var(--success)' }}>
        <polyline points="20 6 9 17 4 12" />
      </svg>
      {msg}
    </div>
  );
}
