"use client";
// useDrop — click-outside hook. Ported verbatim from crm/js/ui.jsx.
// Returns [open, setOpen]; closes automatically when the user mousedowns
// outside the ref's element. Used by every dropdown in the app.
import { useEffect, useState } from 'react';
import type { RefObject } from 'react';

export function useDrop(r: RefObject<HTMLElement | null>): [boolean, (v: boolean) => void] {
  const [o, setO] = useState(false);
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (r.current && !r.current.contains(e.target as Node)) setO(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return [o, setO];
}
