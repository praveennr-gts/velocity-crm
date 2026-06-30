"use client";
// helpers — shared rendering utilities ported verbatim from crm/js/data.js
// and crm/js/dashboard-page.jsx. These power the small visual primitives
// used across every page (status dots, avatars, date formats, day-since
// calculations). Logic byte-identical to the original; only TS types added.

import type { CSSProperties } from 'react';
import { TIERS } from './constants';

// ── Status color ───────────────────────────────────────────
// Returns the tier color for a status name, or the muted text color for
// unknown/blank (which is how "None" status renders — no dot).
export const sColor = (s?: string | null): string => TIERS[s || '']?.color || '#94a3b8';

// ── Date formatting ────────────────────────────────────────
// Original `fmtD` converts "YYYY-MM-DD" → "MM-DD-YY". Returns "—" for
// blank input. Used throughout list/grid views for compact dates.
export const fmtD = (d?: string | null): string => {
  if (!d) return '—';
  const p = d.split('-');
  if (p.length !== 3) return d;
  return p[1] + '-' + p[2] + '-' + p[0].slice(2);
};

// ── Phone formatting (display) ─────────────────────────────
// Presentation-only — formats a US 10-digit number as "(xxx) xxx-xxxx" and an
// 11-digit +1 number as "+1 (xxx) xxx-xxxx". Anything else (international, partial)
// is returned unchanged. NEVER mutates stored data; callers format at render so a
// number entered in any format (typed, Google-synced, imported) reads consistently.
// Mirrors the on-input formatter in ContactForm so entry and display agree.
export const fmtPhone = (v?: string | null): string => {
  if (!v) return '';
  const d = String(v).replace(/\D/g, '');
  if (d.length === 10) return '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6);
  // 11-digit US (leading country code 1) → normalize to the SAME domestic format as a 10-digit
  // number; dropping the +1 keeps every North American number reading consistently.
  if (d.length === 11 && d[0] === '1') return '(' + d.slice(1, 4) + ') ' + d.slice(4, 7) + '-' + d.slice(7);
  return String(v);
};

// ── Score snap ─────────────────────────────────────────────
// When a contact's status changes, snap the score back into the new
// tier's [min,max] range — using the tier's floor as the snap target.
// Closed has floor=null and Closed=100 special-cases (a closed deal
// is always 100% by definition).
export const snapScore = (newStatus: string, currentScore: number): number => {
  if (newStatus === 'Closed') return 100;
  const t = TIERS[newStatus];
  if (!t || t.floor === null) return currentScore;
  if (currentScore < t.min || currentScore > t.max) return t.floor;
  return currentScore;
};

// ── Days-since-last-action ─────────────────────────────────
// Parses "YYYY-MM-DD" component-wise so it stays in local timezone
// (new Date(str) treats it as UTC midnight, which off-by-ones in
// negative-offset zones). Returns null when no date is available.
export function daysSince(dateStr?: string | null): number | null {
  if (!dateStr) return null;
  const parts = dateStr.split('-');
  if (parts.length < 3) return null;
  const sd = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  if (isNaN(sd.getTime())) return null;
  const now = new Date();
  const sn = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.max(0, Math.round((sn.getTime() - sd.getTime()) / 86400000));
}

// ── Initials ───────────────────────────────────────────────
// First-letter-of-first-two-words. "Sarah Mitchell" → "SM". "Madonna" → "M".
// Falls back to "?" for empty / undefined.
export const getInitials = (name?: string | null): string => {
  if (!name) return '?';
  const parts = String(name).trim().split(/\s+/).slice(0, 2);
  return parts.map((w) => (w[0] || '').toUpperCase()).join('') || '?';
};

// ── Avatar color (deterministic from name) ─────────────────
// Spreads contacts across a stable palette by hashing the name. Same
// contact → same color across reloads / sessions. Light pastel tier
// (Tailwind ~200) paired with white initials (AV.tsx) for the soft look —
// deliberately lighter than the earlier saturated set, which read heavy.
const AV_COLORS = [
  '#c7d2fe', '#fdb5b5', '#fcde70', '#a8f3c2', '#8eeefa',
  '#ddd6fe', '#fbcfe8', '#fed7aa', '#d2f78d', '#7ff0da',
];
export const avatarColor = (name?: string | null): string => {
  const s = String(name || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return AV_COLORS[h % AV_COLORS.length];
};

// ── Group avatar colors (force-distinct within a group) ────
// Identity-hash avatar colors collide ~28% of the time for a 3-person
// group (10-color palette). When that happens inside ONE contact group
// (e.g. Aaron Bennett + Beth Bennett both hash to the same peach),
// they're hard to scan visually. This helper takes the people in a
// group, starts with each person's natural hash color, and resolves
// collisions by walking forward through the palette to the next
// unused color. Order matters — earlier people keep their hash color,
// later people may shift. Primary should be passed first so its
// color is the most "expected" one.
export function groupAvatarColors(names: (string | null | undefined)[]): string[] {
  const used = new Set<string>();
  const out: string[] = [];
  for (const n of names) {
    let c = avatarColor(n);
    if (used.has(c)) {
      // Walk forward in the palette until we find an unused color.
      // Falls back to the natural hash if all 10 are used (group of
      // 10+ people — unrealistic, but defensive).
      const startIdx = AV_COLORS.indexOf(c);
      for (let step = 1; step < AV_COLORS.length; step++) {
        const candidate = AV_COLORS[(startIdx + step) % AV_COLORS.length];
        if (!used.has(candidate)) { c = candidate; break; }
      }
    }
    used.add(c);
    out.push(c);
  }
  return out;
}

// ── Pluralize ──────────────────────────────────────────────
// Small convenience used by "3 days ago" / "1 day ago" stretches.
export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

// ── Schedule date / time formatters ────────────────────────
// fmtSchedDate: "Today" / "Tomorrow" / "Mon 5/13" — relative when within
// 1 day, weekday + M/D otherwise. fmtSchedTime: "10:30 AM" from an ISO
// timestamp's HH:MM. Both used by the Schedule section + Inbox preview.
export function fmtSchedDate(dStr?: string | null): string {
  if (!dStr) return '';
  const parts = dStr.split('-');
  if (parts.length < 3) return dStr;
  const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  const DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return DN[d.getDay()] + ' ' + (d.getMonth() + 1) + '/' + d.getDate();
}
export function fmtSchedTime(dt?: string | null): string {
  if (!dt || !dt.includes('T')) return '';
  const t = dt.split('T')[1]; if (!t) return '';
  const [h, m] = t.split(':');
  const hr = parseInt(h, 10);
  const ap = hr >= 12 ? 'PM' : 'AM';
  const h12 = hr === 0 ? 12 : hr > 12 ? hr - 12 : hr;
  return h12 + ':' + m + ' ' + ap;
}

// fmtInboxTime: "Today 10:30 AM" / "Yesterday 2:15 PM" / "Mon 5/13 9:00 AM".
// Used by InboxSection's date column — combines a relative-day label
// with 12-hour time. Returns "" for blank/malformed timestamps.
export function fmtInboxTime(dt?: string | null): string {
  if (!dt || !dt.includes('T')) return '';
  const [d, t] = dt.split('T');
  const parts = d.split('-');
  const dObj = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((today.getTime() - dObj.getTime()) / 86400000);
  const [h, m] = t.split(':');
  const hr = parseInt(h, 10);
  const ap = hr >= 12 ? 'PM' : 'AM';
  const h12 = hr === 0 ? 12 : hr > 12 ? hr - 12 : hr;
  const time = h12 + ':' + m + ' ' + ap;
  if (diff === 0) return 'Today ' + time;
  if (diff === 1) return 'Yesterday ' + time;
  const DN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return DN[dObj.getDay()] + ' ' + (dObj.getMonth() + 1) + '/' + dObj.getDate() + ' ' + time;
}

// Split a fmtInboxTime output into {date, time} so the time can render
// in a different color (TXTSUB) — matches how the activity tab styles
// its date column. Returns {date:"", time:""} for empty input.
export function splitInboxDateTime(dt?: string | null): { date: string; time: string } {
  const full = fmtInboxTime(dt); if (!full) return { date: '', time: '' };
  const m = full.match(/^(.+?)\s+(\d{1,2}:\d{2}\s*[AP]M)$/);
  return m ? { date: m[1], time: m[2] } : { date: full, time: '' };
}

// ── sortC — sort contacts by a key + direction ─────────────
// Ported from crm/js/data.js's sortC. Supports the sort keys exposed
// by the kanban + list views: name, status, type, source, group,
// newest, score, lastContact (default).
export function sortC<T extends Record<string, unknown>>(list: T[], key: string, dir: 'asc' | 'desc'): T[] {
  const s = [...list];
  const d = dir === 'asc' ? 1 : -1;
  const _s = (v: unknown): string => (v == null ? '' : String(v));
  switch (key) {
    case 'name':
      return s.sort((a, b) => d * _s(a.name).localeCompare(_s(b.name)));
    case 'status': {
      const o: Record<string, number> = { New: 0, Warm: 1, Hot: 2, Cold: 3, Closed: 4 };
      return s.sort((a, b) => d * ((o[_s(a.status)] ?? 99) - (o[_s(b.status)] ?? 99)));
    }
    case 'type':
      return s.sort((a, b) => d * _s((a.types as string[] | undefined)?.join(',')).localeCompare(_s((b.types as string[] | undefined)?.join(','))));
    case 'source':
      return s.sort((a, b) => d * _s(a.source).localeCompare(_s(b.source)));
    case 'group':
      return s.sort((a, b) => d * _s((a.groups as string[] | undefined)?.join(',')).localeCompare(_s((b.groups as string[] | undefined)?.join(','))));
    case 'newest':
      return s.sort((a, b) => d * _s(a.created).localeCompare(_s(b.created)));
    case 'score':
      return s.sort((a, b) => d * (((a.score as number) || 0) - ((b.score as number) || 0)));
    default:
      return s.sort((a, b) => d * _s(a.lastContact).localeCompare(_s(b.lastContact)));
  }
}

// ── Inline style helpers ───────────────────────────────────
// Reusable style fragment for the small colored status dot — used by
// the StatusCell, StatusPick (dashboard), and StatusFilter (list-view
// header). Keeping it here means a future tweak (e.g. inset shadow)
// only changes one place.
// Rounded SQUARE (3px) — deliberately not a circle. Now that avatars are
// colored circles, a colored circular status dot read as related to them;
// the rounded square (matching the old app's `.stdot`) keeps "status" a
// visually distinct token. See velocity_crm.html `.stdot{border-radius:3px}`.
export const sDotStyle = (status: string, size = 8): CSSProperties => ({
  width: size, height: size, borderRadius: 3,
  background: sColor(status), flexShrink: 0,
  boxShadow: '0 0 0 1px rgba(0,0,0,.04)',
});
