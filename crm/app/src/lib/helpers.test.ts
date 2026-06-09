// Helper-function smoke tests. Pure functions, no React — fastest
// possible signal that the foundation is intact. CI runs these on
// every PR to catch regressions before they reach the UI tests.

import { describe, it, expect } from 'vitest';
import {
  sColor, fmtD, snapScore, daysSince, getInitials,
  fmtSchedDate, fmtSchedTime, splitInboxDateTime, sortC,
} from './helpers';

describe('sColor', () => {
  it('returns tier color for a known status', () => {
    expect(sColor('Hot')).toBe('var(--danger)');
    expect(sColor('Warm')).toBe('var(--warning)');
    expect(sColor('Cold')).toBe('#3b82f6');
    expect(sColor('New')).toBe('var(--success)');
    expect(sColor('Closed')).toBe('var(--violet)');
  });
  it('falls back to muted gray for unknown / empty', () => {
    expect(sColor('')).toBe('#94a3b8');
    expect(sColor(undefined)).toBe('#94a3b8');
    expect(sColor('Bogus')).toBe('#94a3b8');
  });
});

describe('fmtD', () => {
  it('converts YYYY-MM-DD to MM-DD-YY', () => {
    expect(fmtD('2026-05-28')).toBe('05-28-26');
    expect(fmtD('2024-01-02')).toBe('01-02-24');
  });
  it('returns em-dash for blank input', () => {
    expect(fmtD('')).toBe('—');
    expect(fmtD(undefined)).toBe('—');
    expect(fmtD(null)).toBe('—');
  });
  it('returns original string when input has fewer than 3 dash-separated parts', () => {
    // fmtD splits on '-'; with <3 parts it returns the input unchanged.
    expect(fmtD('foo')).toBe('foo');
    expect(fmtD('05/28/26')).toBe('05/28/26');  // slashes, not dashes
  });
});

describe('snapScore', () => {
  it('snaps Closed to 100', () => {
    expect(snapScore('Closed', 42)).toBe(100);
  });
  it('keeps score when inside the tier range', () => {
    // Hot range = 75-100, floor 80
    expect(snapScore('Hot', 90)).toBe(90);
    // Warm range = 26-74, floor 50
    expect(snapScore('Warm', 50)).toBe(50);
  });
  it('snaps to the floor when outside the tier range', () => {
    expect(snapScore('Hot', 10)).toBe(80);
    expect(snapScore('Cold', 99)).toBe(15);
  });
});

describe('daysSince', () => {
  it('returns null for missing input', () => {
    expect(daysSince(undefined)).toBeNull();
    expect(daysSince(null)).toBeNull();
    expect(daysSince('')).toBeNull();
    expect(daysSince('garbage')).toBeNull();
  });
  it('returns 0 for today', () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    expect(daysSince(`${yyyy}-${mm}-${dd}`)).toBe(0);
  });
});

describe('getInitials', () => {
  it('first letter of first two words', () => {
    expect(getInitials('Sarah Mitchell')).toBe('SM');
    expect(getInitials('James Rodriguez')).toBe('JR');
  });
  it('single name returns single letter', () => {
    expect(getInitials('Madonna')).toBe('M');
  });
  it('uppercase output', () => {
    expect(getInitials('john doe')).toBe('JD');
  });
  it('? for empty', () => {
    expect(getInitials('')).toBe('?');
    expect(getInitials(undefined)).toBe('?');
  });
});

describe('fmtSchedDate', () => {
  it('returns "Today" when date is today', () => {
    const today = new Date();
    const s = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
    expect(fmtSchedDate(s)).toBe('Today');
  });
  it('returns "Tomorrow" when date is one day ahead', () => {
    const d = new Date(); d.setDate(d.getDate() + 1);
    const s = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    expect(fmtSchedDate(s)).toBe('Tomorrow');
  });
  it('empty input → empty string', () => {
    expect(fmtSchedDate('')).toBe('');
    expect(fmtSchedDate(undefined)).toBe('');
  });
});

describe('fmtSchedTime', () => {
  it('12-hour time with AM/PM', () => {
    expect(fmtSchedTime('2026-05-28T09:30:00')).toBe('9:30 AM');
    expect(fmtSchedTime('2026-05-28T14:45:00')).toBe('2:45 PM');
    expect(fmtSchedTime('2026-05-28T00:00:00')).toBe('12:00 AM');
    expect(fmtSchedTime('2026-05-28T12:00:00')).toBe('12:00 PM');
  });
  it('blank for missing T separator', () => {
    expect(fmtSchedTime('2026-05-28')).toBe('');
    expect(fmtSchedTime(undefined)).toBe('');
  });
});

describe('splitInboxDateTime', () => {
  it('splits a fmtInboxTime output into date + time halves', () => {
    const today = new Date();
    const s = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0') + 'T10:15:00';
    const { date, time } = splitInboxDateTime(s);
    expect(date).toBe('Today');
    expect(time).toBe('10:15 AM');
  });
  it('empty input → empty halves', () => {
    expect(splitInboxDateTime('')).toEqual({ date: '', time: '' });
  });
});

describe('sortC', () => {
  const rows = [
    { name: 'Charlie', lastContact: '2026-05-01', score: 70, status: 'Warm' },
    { name: 'Alice',   lastContact: '2026-05-15', score: 90, status: 'Hot'  },
    { name: 'Bob',     lastContact: '2026-04-20', score: 50, status: 'New'  },
  ] as Array<Record<string, unknown>>;
  it('sorts by name asc', () => {
    expect(sortC(rows, 'name', 'asc').map((r) => r.name)).toEqual(['Alice', 'Bob', 'Charlie']);
  });
  it('sorts by name desc', () => {
    expect(sortC(rows, 'name', 'desc').map((r) => r.name)).toEqual(['Charlie', 'Bob', 'Alice']);
  });
  it('sorts by score', () => {
    expect(sortC(rows, 'score', 'desc').map((r) => r.score)).toEqual([90, 70, 50]);
  });
  it('sorts by status using the tier order', () => {
    expect(sortC(rows, 'status', 'asc').map((r) => r.status)).toEqual(['New', 'Warm', 'Hot']);
  });
});
