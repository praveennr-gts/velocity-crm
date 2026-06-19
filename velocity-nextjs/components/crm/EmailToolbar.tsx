"use client";
// Rich-text toolbar — execCommand-driven (deprecated but universally supported;
// matches the port-8000 composer). Shared by EmailComposer + SignatureEditor.
// Operates on whatever contentEditable `edRef` points at.
import type { ReactNode, RefObject } from 'react';

type EtItem = { cmd: string; t: string; icon: ReactNode } | { sep: true };
const ET: EtItem[] = [
  { cmd: 'bold', t: 'Bold', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M15.6 10.79c.97-.67 1.65-1.77 1.65-2.79 0-2.26-1.75-4-4-4H7v14h7.04c2.09 0 3.71-1.7 3.71-3.79 0-1.47-.84-2.71-2.15-3.42zM10 6.5h3c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5h-3v-3zm3.5 9H10v-3h3.5c.83 0 1.5.67 1.5 1.5s-.67 1.5-1.5 1.5z" /></svg> },
  { cmd: 'italic', t: 'Italic', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M10 4v3h2.21l-3.42 8H6v3h8v-3h-2.21l3.42-8H18V4z" /></svg> },
  { cmd: 'underline', t: 'Underline', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 17c3.31 0 6-2.69 6-6V3h-2.5v8c0 1.93-1.57 3.5-3.5 3.5S8.5 12.93 8.5 11V3H6v8c0 3.31 2.69 6 6 6zm-7 2v2h14v-2H5z" /></svg> },
  { sep: true },
  { cmd: 'justifyLeft', t: 'Left', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M15 15H3v2h12v-2zm0-8H3v2h12V7zM3 13h18v-2H3v2zm0 8h18v-2H3v2zM3 3v2h18V3H3z" /></svg> },
  { cmd: 'justifyCenter', t: 'Center', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7 15v2h10v-2H7zm-4 6h18v-2H3v2zm0-8h18v-2H3v2zm4-6v2h10V7H7zM3 3v2h18V3H3z" /></svg> },
  { sep: true },
  { cmd: 'insertUnorderedList', t: 'List', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M4 10.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm0-6c-.83 0-1.5.67-1.5 1.5S3.17 7.5 4 7.5 5.5 6.83 5.5 6 4.83 4.5 4 4.5zm0 12c-.83 0-1.5.68-1.5 1.5s.68 1.5 1.5 1.5 1.5-.68 1.5-1.5-.67-1.5-1.5-1.5zM7 19h14v-2H7v2zm0-6h14v-2H7v2zm0-8v2h14V5H7z" /></svg> },
  { sep: true },
  { cmd: 'undo', t: 'Undo', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12.5 8c-2.65 0-5.05 1-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z" /></svg> },
  { cmd: 'redo', t: 'Redo', icon: <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M18.4 10.6C16.55 9 14.15 8 11.5 8c-4.65 0-8.58 3.03-9.96 7.22L3.9 16c1.05-3.19 4.05-5.5 7.6-5.5 1.95 0 3.73.72 5.12 1.88L13 16h9V7l-3.6 3.6z" /></svg> },
];

export default function EmailToolbar({ edRef }: { edRef: RefObject<HTMLDivElement | null> }) {
  const exec = (cmd: string) => { document.execCommand(cmd, false); edRef.current?.focus(); };
  return (
    <div style={{ display: 'flex', alignItems: 'center', padding: '0 14px', minHeight: 44, borderBottom: '1px solid #e8eaef', background: '#f8f9fb', gap: 2, flexShrink: 0 }}>
      {ET.map((t, i) => 'sep' in t
        ? <div key={'s' + i} style={{ width: 1, height: 20, background: '#e2e8f0', margin: '0 4px', flexShrink: 0 }} />
        : (
          <button key={t.cmd} title={t.t} onMouseDown={(e) => e.preventDefault()} onClick={() => exec(t.cmd)}
            style={{ width: 30, height: 30, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', border: 'none', background: 'transparent', borderRadius: 4, cursor: 'pointer', color: '#64748b', flexShrink: 0 }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#eee8ff'; e.currentTarget.style.color = '#5a52e0'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#64748b'; }}>{t.icon}</button>
        ))}
    </div>
  );
}
