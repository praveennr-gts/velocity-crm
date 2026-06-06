/**
 * Notifications — stubbed pending inbox design from Mike.
 *
 * The notifications table is not in the current affinity schema. It will be
 * added once the Velocity inbox + badge design is finalised (waiting for
 * Mike's chat/inbox design doc).
 *
 * All routes return 501 so the frontend knows to handle the absence gracefully
 * rather than receiving unexpected errors.
 */
import type { FastifyInstance } from 'fastify';

export async function notificationsRoutes(fastify: FastifyInstance): Promise<void> {
  const NOT_IMPL = {
    error: 'Not Implemented',
    message: 'Notifications are pending inbox design (Mike). Returning stub.',
  };

  fastify.get('/notifications',             async (_req, reply) => reply.code(501).send(NOT_IMPL));
  fastify.get('/notifications/unread-count', async (_req, reply) => reply.code(200).send({ count: 0 }));
  fastify.patch('/notifications/:id/read',   async (_req, reply) => reply.code(501).send(NOT_IMPL));
  fastify.post('/notifications/mark-all-read', async (_req, reply) => reply.code(200).send({ markedCount: 0 }));
}
