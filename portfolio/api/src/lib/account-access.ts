/**
 * Account access guard.
 *
 * The single most-used authorization check in this API: "is this actor allowed
 * to read/write data scoped to this account?" Used by every route that touches
 * saved_searches, saved_listings, listing_messages, and notifications.
 *
 *   • Agent: must own the account (account.agent_id === actor.agentId)
 *   • Visitor: must be an active member (portfolio_account_members row,
 *              not removed)
 */
import type { FastifyRequest } from 'fastify';
import { and, eq, isNull } from 'drizzle-orm';
import { db, schema } from '../db/client.js';

export async function canActorAccessAccount(req: FastifyRequest, accountId: string): Promise<boolean> {
  if (!req.actor) return false;
  if (req.actor.type === 'agent') {
    const rows = await db.select({ id: schema.portfolioAccounts.id })
      .from(schema.portfolioAccounts)
      .where(and(
        eq(schema.portfolioAccounts.id, accountId),
        eq(schema.portfolioAccounts.agentId, req.actor.agentId),
        isNull(schema.portfolioAccounts.deletedAt),
      ))
      .limit(1);
    return rows.length > 0;
  }
  // visitor — must be a non-removed member
  const rows = await db.select({ accountId: schema.portfolioAccountMembers.accountId })
    .from(schema.portfolioAccountMembers)
    .where(and(
      eq(schema.portfolioAccountMembers.accountId, accountId),
      eq(schema.portfolioAccountMembers.userId, req.actor.userId),
      isNull(schema.portfolioAccountMembers.removedAt),
    ))
    .limit(1);
  return rows.length > 0;
}
