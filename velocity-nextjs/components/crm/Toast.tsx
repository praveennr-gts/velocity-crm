"use client";
// Toast — transient success notification. Ported verbatim from
// crm/js/ui.jsx. Auto-dismisses at 2.5s; uses the original `.toast` class
// from global.css for its slide-in animation + positioning.
import { useEffect } from 'react';
import { Ic } from './Ic';

export default function Toast({ msg, onDone }: { msg: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2500);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div className="toast">
      <Ic name="Check" size={16} strokeWidth={2.5} style={{ color: 'var(--success)' }} />
      {msg}
    </div>
  );
}
