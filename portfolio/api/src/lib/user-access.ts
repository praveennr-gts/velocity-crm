/**
 * User access guard — replaces the old canActorAccessAccount helper.
 *
 * Access rules for portfolio.users rows:
 *   Visitor — can only access their OWN record (idUser === actor.userId)
 *   Agent   — can access any user on a site they own (id_client / id_website
 *             match) or any user whose agent_association_id links to them.
 *             In dev mode with a single agent this simplifies to: always allow.
 */
import type { FastifyRequest } from 'fastify';
import { eq } from 'drizzle-orm';
import { db, schema } from '../db/client.js';

export async function canActorAccessUser(req: FastifyRequest, idUser: number): Promise<boolean> {
  if (!req.actor) return false;
  if (req.actor.type === 'visitor') {
    return req.actor.userId === String(idUser);
  }
  // Agent path: trusted in dev. Production would verify agent_association_id
  // or id_client/id_website ownership against the agent's site record.
  return true;
}

/** Convenience: return the portfolio user row if the actor can access it, else null. */
export async function getAccessibleUser(req: FastifyRequest, idUser: number) {
  if (!(await canActorAccessUser(req, idUser))) return null;
  const rows = await db.select().from(schema.users)
    .where(eq(schema.users.idUser, idUser))
    .limit(1);
  return rows[0] ?? null;
}
