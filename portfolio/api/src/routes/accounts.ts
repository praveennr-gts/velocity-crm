/**
 * portfolio_accounts routes.
 *
 *   GET    /accounts/mine               Visitor: list accounts I belong to
 *   GET    /accounts/:id                Single account (visitor must be a member,
 *                                       OR agent must be the agent_id on the account)
 *   GET    /accounts/by-agent           Agent: list accounts I own
 *   GET    /accounts/:id/members        List members of an account
 *   POST   /accounts/:id/members        Add a member (Phase 2 multi-member;
 *                                       returns 501 for now)
 *   DELETE /accounts/:id/members/:uid   Remove a member (Phase 2)
 *
 * Account creation is implicit at user registration (see users.ts). No
 * explicit POST /accounts in v1.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { and, eq, isNull } from 'drizzle-orm';
import { db, schema } from '../db/client.js';
import { requireAgent, requireAnyAuth, requireVisitor } from '../lib/auth.js';
import { canActorAccessAccount } from '../lib/account-access.js';

const IdParams = z.object({ id: z.string().uuid() });

export async function accountsRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  // ─── GET /accounts/mine — visitor's accounts ────────────────────────
  f.get('/accounts/mine', async (req, reply) => {
    requireVisitor(req, reply);
    const rows = await db
      .select({
        account: schema.portfolioAccounts,
        memberRole: schema.portfolioAccountMembers.role,
      })
      .from(schema.portfolioAccountMembers)
      .innerJoin(schema.portfolioAccounts, eq(schema.portfolioAccountMembers.accountId, schema.portfolioAccounts.id))
      .where(and(
        eq(schema.portfolioAccountMembers.userId, req.actor.userId),
        isNull(schema.portfolioAccountMembers.removedAt),
        isNull(schema.portfolioAccounts.deletedAt),
      ));
    return { data: rows };
  });

  // ─── GET /accounts/by-agent — agent's accounts ─────────────────────
  // Includes the primary user's email + name so the CRM Inbox can map a
  // CRM contact (keyed by email) → portfolio accountId without an
  // additional round trip per row.
  f.get('/accounts/by-agent', async (req, reply) => {
    requireAgent(req, reply);
    const rows = await db.select({
      id:               schema.portfolioAccounts.id,
      sourceSiteId:     schema.portfolioAccounts.sourceSiteId,
      agentId:          schema.portfolioAccounts.agentId,
      primaryUserId:    schema.portfolioAccounts.primaryUserId,
      name:             schema.portfolioAccounts.name,
      createdAt:        schema.portfolioAccounts.createdAt,
      updatedAt:        schema.portfolioAccounts.updatedAt,
      deletedAt:        schema.portfolioAccounts.deletedAt,
      primaryUserEmail: schema.portfolioUsers.email,
      primaryUserName:  schema.portfolioUsers.name,
    })
      .from(schema.portfolioAccounts)
      .leftJoin(schema.portfolioUsers, eq(schema.portfolioUsers.id, schema.portfolioAccounts.primaryUserId))
      .where(and(
        eq(schema.portfolioAccounts.agentId, req.actor.agentId),
        isNull(schema.portfolioAccounts.deletedAt),
      ))
      .orderBy(schema.portfolioAccounts.createdAt);
    return { data: rows };
  });

  // ─── GET /accounts/:id — single ─────────────────────────────────────
  f.get('/accounts/:id', { schema: { params: IdParams } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    if (!(await canActorAccessAccount(req, req.params.id))) {
      return reply.notFound('Account not found');
    }
    const rows = await db.select().from(schema.portfolioAccounts).where(and(
      eq(schema.portfolioAccounts.id, req.params.id),
      isNull(schema.portfolioAccounts.deletedAt),
    )).limit(1);
    if (rows.length === 0) return reply.notFound('Account not found');
    return rows[0];
  });

  // ─── GET /accounts/:id/members — list members ──────────────────────
  f.get('/accounts/:id/members', { schema: { params: IdParams } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    if (!(await canActorAccessAccount(req, req.params.id))) {
      return reply.notFound('Account not found');
    }
    const rows = await db
      .select({
        userId:   schema.portfolioAccountMembers.userId,
        role:     schema.portfolioAccountMembers.role,
        addedAt:  schema.portfolioAccountMembers.addedAt,
        removedAt: schema.portfolioAccountMembers.removedAt,
        email:    schema.portfolioUsers.email,
        name:     schema.portfolioUsers.name,
      })
      .from(schema.portfolioAccountMembers)
      .innerJoin(schema.portfolioUsers, eq(schema.portfolioAccountMembers.userId, schema.portfolioUsers.id))
      .where(eq(schema.portfolioAccountMembers.accountId, req.params.id));
    return { data: rows };
  });

  // ─── POST /accounts/:id/members — add member (Phase 2 stub) ─────────
  f.post('/accounts/:id/members', { schema: { params: IdParams } }, async (_req, reply) => {
    return reply.code(501).send({
      error: 'Not Implemented',
      message: 'Multi-member invitations are Phase 2 (post-CRM-launch). v1 is 1 user = 1 account.',
    });
  });

  // ─── DELETE /accounts/:id/members/:uid — remove member (Phase 2 stub)
  f.delete('/accounts/:id/members/:uid', { schema: {
    params: z.object({ id: z.string().uuid(), uid: z.string().uuid() }),
  } }, async (_req, reply) => {
    return reply.code(501).send({
      error: 'Not Implemented',
      message: 'Member removal is Phase 2.',
    });
  });
}
