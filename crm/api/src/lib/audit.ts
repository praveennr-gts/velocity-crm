/**
 * Audit log helper. Every mutation handler calls this to record what changed,
 * who changed it, and the request context. Writes are append-only — the
 * `audit_events` table has a trigger that rejects UPDATE and DELETE.
 *
 * Designed to be lightweight: a single INSERT per mutation. Failures here
 * should never crash the user-facing request — we log and move on, since the
 * primary action already succeeded by the time we get here.
 */
import type { FastifyRequest } from 'fastify';
import { db, schema } from '../db/client.js';

export type AuditAction =
  | 'create' | 'update' | 'delete' | 'restore'
  | 'login' | 'sync' | 'other'
  // Social Marketing-specific actions (migration 0009).
  | 'connect' | 'reconnect' | 'disconnect'
  | 'publish_queued';
export type AuditEntityType =
  | 'contact' | 'activity' | 'lead' | 'attachment' | 'person' | 'sync' | 'session'
  | 'contact_note' | 'task' | 'deal'
  // Social Marketing entity types (migration 0009).
  | 'social_post' | 'social_account'
  // Server-side provider OAuth token store (migration 0019).
  | 'provider_oauth_token';

export interface AuditInput {
  request: FastifyRequest;
  action: AuditAction;
  entityType: AuditEntityType;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  /**
   * Optional caller-provided metadata to merge into the audit row's metadata
   * column. Useful for action-specific context that doesn't fit before/after
   * (e.g. sync events: { event: 'dismiss', provider, providerId }). Always
   * combined with the auto-collected request context.
   */
  metadata?: Record<string, unknown>;
  /**
   * Optional explicit identity, used when request.scope isn't available —
   * e.g., OAuth callback routes (auth middleware bypassed, identity comes
   * from the signed state token). Falls back to request.scope when omitted.
   */
  orgId?: string;
  agentId?: string;
}

export async function recordAudit(input: AuditInput): Promise<void> {
  const { request, action, entityType, entityId, before, after, metadata } = input;
  const orgId   = input.orgId   ?? request.scope?.orgId;
  const agentId = input.agentId ?? request.scope?.agentId;
  if (!orgId) {
    request.log.warn({ action, entityType, entityId }, 'audit skipped — no orgId in scope or input');
    return;
  }

  try {
    await db.insert(schema.auditEvents).values({
      orgId,
      actorAgentId: agentId,
      actorLabel: null,                      // populated later when we cache agent display info
      action,
      entityType,
      entityId: entityId ?? null,
      before: before === undefined ? null : (before as object),
      after:  after  === undefined ? null : (after  as object),
      metadata: {
        reqId: request.id,
        ip: request.ip,
        userAgent: request.headers['user-agent'] ?? null,
        method: request.method,
        url: request.url,
        ...(metadata || {}),
      },
    });
  } catch (err) {
    // Non-fatal. Log but don't propagate — the user-facing mutation already
    // succeeded; an audit-log write failure shouldn't roll that back.
    request.log.error({ err, action, entityType, entityId }, 'audit log write failed');
  }
}
