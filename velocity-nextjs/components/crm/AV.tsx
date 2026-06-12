"use client";
// AV — avatar circle with initials. Ported verbatim from velocity_crm.html.
// Used in list/grid views, detail panel headers, and inbox sender rows.
// Deterministic color per name (so "Sarah Mitchell" always renders mauve,
// for example) — see avatarColor in lib/helpers.
import type { CSSProperties } from 'react';
import { getInitials, avatarColor } from '@/lib/crm/helpers';

export default function AV({
  name, size = 28, style, color,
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
}) {
  const initials = getInitials(name);
  const bg = color || avatarColor(name);
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%',
      background: bg, color: '#fff',
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      fontSize: Math.round(size * 0.4), fontWeight: 600,
      flexShrink: 0, userSelect: 'none',
      ...style,
    }}>
      {initials}
    </div>
  );
}
