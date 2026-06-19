/**
 * Trash purge worker.
 *
 * Daily in-process job that hard-deletes contacts and individually-deleted
 * sub-people (people rows) whose deleted_at is older than TRASH_RETENTION_DAYS
 * (default 30). Mirrors the 30-day auto-purge guarantee shown in the Recycle
 * Bin's "Auto Delete" column. See docs/RECYCLE_BIN.md.
 *
 * Contact purge cascades to their people/notes/activities via the DB FK
 * definitions (onDelete: 'cascade'). Sub-people with a live parent contact
 * are purged independently.
 *
 * Override via env:
 *   TRASH_RETENTION_DAYS   integer (default 30)
 *   TRASH_PURGE_INTERVAL_MS milliseconds between runs (default 86400000 = 24h)
 */
import { and, isNotNull, lt } from 'drizzle-orm';
import { db, schema } from '../db/client.js';

interface MiniLogger {
  info:  (obj: object, msg?: string) => void;
  error: (obj: object, msg?: string) => void;
}

const RETENTION_DAYS    = Number(process.env.TRASH_RETENTION_DAYS)    || 30;
const PURGE_INTERVAL_MS = Number(process.env.TRASH_PURGE_INTERVAL_MS) || 24 * 60 * 60 * 1000;

let _timer: NodeJS.Timeout | null = null;
let _log: MiniLogger | null = null;

export async function runTrashPurge(log?: MiniLogger): Promise<void> {
  const logger = log ?? _log;
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000);

  try {
    // Purge contacts older than the retention window.
    // DB FK cascade (onDelete: 'cascade') handles their people/notes/activities.
    const purgedContacts = await db.delete(schema.contacts)
      .where(and(
        isNotNull(schema.contacts.deletedAt),
        lt(schema.contacts.deletedAt, cutoff),
      ))
      .returning({ id: schema.contacts.id });

    // Purge individually-soft-deleted sub-people (group members) with live parents.
    // Contacts that were purged above cascade-deleted their people already.
    const purgedPeople = await db.delete(schema.people)
      .where(and(
        isNotNull(schema.people.deletedAt),
        lt(schema.people.deletedAt, cutoff),
      ))
      .returning({ id: schema.people.id });

    logger?.info(
      { contacts: purgedContacts.length, people: purgedPeople.length, retentionDays: RETENTION_DAYS },
      '[trash-purge] purged expired trash',
    );
  } catch (err) {
    logger?.error({ err }, '[trash-purge] purge failed');
  }
}

export function startTrashPurge(log?: MiniLogger): void {
  if (_timer) return;
  _log = log ?? null;

  // Run once at startup so a freshly-restarted API clears any overdue rows.
  runTrashPurge(log).catch(err => log?.error({ err }, '[trash-purge] initial purge failed'));

  _timer = setInterval(() => {
    runTrashPurge(log).catch(err => log?.error({ err }, '[trash-purge] interval purge failed'));
  }, PURGE_INTERVAL_MS);
}

export function stopTrashPurge(): void {
  if (_timer) clearInterval(_timer);
  _timer = null;
  _log = null;
}
