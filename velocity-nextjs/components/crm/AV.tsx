"use client";
// AV — avatar circle with initials. Ported verbatim from velocity_crm.html.
// Used in list/grid views, detail panel headers, and inbox sender rows.
// Deterministic color per name (so "Sarah Mitchell" always renders mauve,
// for example) — see avatarColor in lib/helpers.
import type { CSSProperties } from 'react';
import { getInitials, avatarColor } from '@/lib/crm/helpers';

export default function AV({
  name, size = 28, style, color, group,
}: {
  name?: string | null;
  size?: number;
  style?: CSSProperties;
  // Optional explicit color override. When supplied (e.g. by
  // groupAvatarColors() to force-distinct sub-people within a contact
  // group), it wins over the identity-hash color. Used in places where
  // we need to guarantee visually-distinct avatars even when two names
  // happen to hash to the same palette slot.
  color?: string;
  // Multi-person Contact Group → show a people glyph instead of initials
  // (the colored circle still carries the identity color). Opt-in per call
  // site; currently used only in the Duplicates view.
  group?: boolean;
}) {
  const initials = getInitials(name);
  const bg = color || avatarColor(name);
  const gs = Math.round(size * 0.6);
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%',
      background: bg, color: '#fff',
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      fontSize: Math.round(size * 0.4), fontWeight: 600,
      flexShrink: 0, userSelect: 'none',
      ...style,
    }}>
      {group ? (
        // The two-figure glyph sits ~0.5u left of its viewBox centre → nudge right to centre it.
        <svg width={gs} height={gs} viewBox="0 0 24 24" fill="#fff" aria-hidden style={{ transform: 'translateX(.5px)' }}>
          <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" />
        </svg>
      ) : initials}
    </div>
  );
}
