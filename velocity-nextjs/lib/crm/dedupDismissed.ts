"use client";
// "Not duplicates" persistence — remembers groups the agent marked as NOT
// duplicates so they don't resurface on every scan (best-in-class CRMs persist
// this decision). Keyed by the group's stable key (sorted member ids).
//
// localStorage for now; a server-side store (a dismissed-duplicate-pairs table)
// is the follow-up so the decision syncs across devices. Pruning isn't needed —
// a key only matches while those exact contacts still co-occur as a group.
const KEY = 'velocity:dedupDismissed';

export function getDedupDismissed(): Set<string> {
  if (typeof localStorage === 'undefined') return new Set();
  try { return new Set(JSON.parse(localStorage.getItem(KEY) || '[]') as string[]); } catch { return new Set(); }
}

export function addDedupDismissed(key: string): void {
  if (typeof localStorage === 'undefined') return;
  const s = getDedupDismissed();
  s.add(key);
  try { localStorage.setItem(KEY, JSON.stringify(Array.from(s))); } catch { /* ignore quota */ }
}

// Reverse a dismissal (powers the "Undo" toast on a per-record "not a duplicate").
export function removeDedupDismissed(key: string): void {
  if (typeof localStorage === 'undefined') return;
  const s = getDedupDismissed();
  s.delete(key);
  try { localStorage.setItem(KEY, JSON.stringify(Array.from(s))); } catch { /* ignore quota */ }
}
