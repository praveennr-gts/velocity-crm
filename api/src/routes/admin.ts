/**
 * Admin routes — beta-only operations.
 *
 *   POST /admin/reset-demo    Wipe the calling agent's contacts/activities/
 *                             leads and reclone them from the seed agent.
 *
 * Removed when the host platform's auth integrates.
 */
import type { FastifyInstance } from 'fastify';
import { db } from '../db/client.js';
import { recordAudit } from '../lib/audit.js';
import { cloneSeedDataToAgent, wipeAgentData, SEED_AGENT_ID } from '../lib/demo-clone.js';

export async function adminRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.post('/admin/reset-demo', async (req, reply) => {
    const { orgId, agentId } = req.scope;

    if (agentId === SEED_AGENT_ID) {
      return reply.conflict('Cannot reset demo data on the seed agent — that data is the source. Switch to a tester agent and reset there.');
    }

    const counts = await db.transaction(async (tx) => {
      await wipeAgentData(tx, orgId, agentId);
      return cloneSeedDataToAgent(tx, orgId, agentId);
    });

    await recordAudit({
      request: req,
      action: 'other',
      entityType: 'session',
      entityId: agentId,
      after: { reason: 'reset-demo', counts },
    });

    return counts;
  });
}
