"use client";
// PhI — phone-type icon. Ported verbatim from crm/js/ui.jsx.
// Returns a stylized cellphone icon for type="mobile" or a tilted desk
// phone for any other type (default "office"). Both 13×13, both stroke
// the same muted gray (#b0b8c4) used elsewhere for utility icons.
export default function PhI({ type }: { type?: string }) {
  if (type === 'mobile') {
    return (
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#b0b8c4" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
        <rect x="6" y="2" width="12" height="20" rx="2" />
        <line x1="10" y1="18" x2="14" y2="18" />
      </svg>
    );
  }
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="#b0b8c4" stroke="none" style={{ flexShrink: 0, transform: 'rotate(15deg)' }}>
      <path d="M6.62 10.79c1.44 2.83 3.76 5.15 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z" />
    </svg>
  );
}
