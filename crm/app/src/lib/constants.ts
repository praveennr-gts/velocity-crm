// constants — ported verbatim from crm/js/data.js (the constant exports
// only — seed data stays in the api-client mock layer). Same VALUES as
// the original so design-time references (colors, statuses, tier ranges)
// match across the migrated app. Every page port reads from here.

// ── Color / Text tokens ────────────────────────────────────
export const TXT     = '#64748b';   // body text gray
export const TXTSUB  = '#94a3b8';   // muted/sub text
export const TXTNAME = '#334155';   // name/heading text
export const COL_PAD = 12;          // shared table cell horizontal padding

// ── Status tokens ──────────────────────────────────────────
// "None" is a UI sentinel at the end of the list — represents the empty
// status state in storage. ACTIVE_STATUSES = follow-up-relevant (excludes
// Closed / Inactive / None) — used by Dashboard Active Clients module.
export const STATUSES = ['New', 'Warm', 'Hot', 'Cold', 'Closed', 'Inactive', 'None'] as const;
export const ACTIVE_STATUSES = ['New', 'Warm', 'Hot', 'Cold'] as const;
export type StatusName = typeof STATUSES[number];

// Per-status urgency thresholds (days) — Active Clients flags a row red
// when daysSinceAction >= threshold for that status. Closed/Inactive
// aren't flagged. New flags after just 1 day (you should respond fast).
export const ACTIVE_THRESHOLDS: Record<string, number> = { New: 1, Hot: 7, Warm: 15, Cold: 30 };

// ── Contact types ──────────────────────────────────────────
export const TYPES = ['Buyer', 'Seller', 'Renter', 'Landlord'] as const;

// ── Tier definitions (score ranges + colors per status) ────
// floor: snap-back value when an existing contact's status changes and
// the previous score lies outside the new tier's [min,max] range. Closed
// has floor=null because Closed contacts retain their pre-close score.
export interface TierDef { min: number; max: number; floor: number | null; color: string; }
export const TIERS: Record<string, TierDef> = {
  Hot:    { min: 75, max: 100, floor: 80,   color: 'var(--danger)' },
  Warm:   { min: 26, max: 74,  floor: 50,   color: 'var(--warning)' },
  Cold:   { min: 0,  max: 25,  floor: 15,   color: '#3b82f6' },
  New:    { min: 40, max: 60,  floor: 50,   color: 'var(--success)' },
  Closed: { min: 0,  max: 100, floor: null, color: 'var(--violet)' },
};

// ── Activity types / icons ─────────────────────────────────
export const ACT_TYPE_SEED = ['Email', 'Call', 'Tour', 'Meeting', 'Text', 'Task'] as const;
export const ACT_ICON_MAP: Record<string, string> = {
  Email: 'Mail', Call: 'Mobile', Tour: 'Tour', Meeting: 'Meeting', Text: 'SMS', Task: 'CheckSquare',
};
export const ACT_TYPE_TO_KEY: Record<string, string> = {
  Email: 'email', Call: 'call', Tour: 'tour', Meeting: 'meeting', Text: 'sms', Task: 'task',
};

// ── Dropdown shared style constants ────────────────────────
// Used by every inline-cell dropdown across the app. Keep duplicated
// keys in sync with the originals (border color, z-index, etc.) — a
// stylistic refactor would require updating every consumer at once.
export const DD_STYLE: React.CSSProperties = {
  position: 'absolute', top: '100%', left: 0, right: 0,
  background: '#fff', border: '1px solid #d4d4e8', borderTop: 'none',
  borderRadius: '0 0 6px 6px', zIndex: 50,
};
export const DD_WRAP_OPEN: React.CSSProperties = {
  position: 'relative', zIndex: 50, filter: 'drop-shadow(0 6px 10px rgba(0,0,0,.18))',
};
export const TINT = '#f5f6ff';

// Per-column card cap before the "Show N more" footer appears, for the
// kanban STATUS columns in both ClientBoard (Active Clients) and SyncBoard.
// Single source of truth so both boards stay in sync. (8000 used 15.)
export const KANBAN_COLUMN_LIMIT = 10;

// Synced rail (the left "Synced" column of pulled provider contacts) initial
// display count + "Load More" chunk size — a CLIENT-SIDE cap, independent of
// the provider fetch batch (pageSize 100). Mirrors 8000's RECENT_PAGE_SIZE.
// 8000 used 50; set to 10 for footer testing.
export const SYNC_RAIL_PAGE_SIZE = 10;

// ── Sync board config ──────────────────────────────────────
export const KB_COLS = ['New', 'Warm', 'Hot', 'Cold', 'Closed'] as const;
export const KB_SORTS = [
  { key: 'name',        label: 'Name' },
  { key: 'lastContact', label: 'Last Contact' },
  { key: 'newest',      label: 'Newest' },
  { key: 'score',       label: 'Score' },
] as const;
// Per-column default sort — verbatim from crm/js/data.js's KB_DEF.
// New defaults to "newest desc" so the freshest leads land at top.
// Warm/Cold sort by lastContact asc (oldest first = needs attention).
// Hot sorts by name asc (stable, predictable triage order).
// Closed sorts by name asc (just browse alphabetically).
export const KB_DEF: Record<string, { key: string; dir: 'asc' | 'desc' }> = {
  New:    { key: 'newest',      dir: 'desc' },
  Warm:   { key: 'lastContact', dir: 'asc' },
  Hot:    { key: 'name',        dir: 'asc' },
  Cold:   { key: 'lastContact', dir: 'asc' },
  Closed: { key: 'name',        dir: 'asc' },
};
