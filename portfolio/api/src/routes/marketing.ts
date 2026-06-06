/**
 * Marketing routes — outbound email from the shared marketing UI.
 *
 *   POST /marketing/email
 *     body: { idUser, recipient, subject, html, listingIds?[], replyTo? }
 *     auth: any actor with access to the user
 *     resp: { messageId, delivered }
 *
 * The client renders the email body in-browser using
 * portfolio/client/marketing/templates.js and POSTs the rendered HTML.
 * The server does NOT re-render — keeps template logic in one place.
 *
 * Actual SMTP/REST call lives in lib/mailer.ts. When SendGrid env vars are
 * missing, the mailer logs and returns a synthetic id so dev isn't gated
 * on credentials.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { requireAnyAuth } from '../lib/auth.js';
import { canActorAccessUser } from '../lib/user-access.js';
import { sendMail } from '../lib/mailer.js';

const EmailBody = z.object({
  idUser:     z.number().int().positive(),
  recipient:  z.string().email().max(320),
  subject:    z.string().min(1).max(300),
  html:       z.string().min(1).max(500_000),
  listingIds: z.array(z.string().min(1).max(255)).max(50).optional(),
  replyTo:    z.string().email().max(320).optional(),
});

export async function marketingRoutes(fastify: FastifyInstance): Promise<void> {
  const f = fastify.withTypeProvider<ZodTypeProvider>();

  f.post('/marketing/email', { schema: { body: EmailBody } }, async (req, reply) => {
    requireAnyAuth(req, reply);
    if (!(await canActorAccessUser(req, req.body.idUser))) {
      return reply.notFound('User not found');
    }
    try {
      const result = await sendMail({
        to:      req.body.recipient,
        subject: req.body.subject,
        html:    req.body.html,
        replyTo: req.body.replyTo,
      });
      req.log.info({
        idUser:     req.body.idUser,
        recipient:  req.body.recipient,
        subjectLen: req.body.subject.length,
        listingIds: req.body.listingIds ?? [],
        messageId:  result.messageId,
        delivered:  result.delivered,
      }, 'marketing email sent');
      return reply.code(200).send(result);
    } catch (err) {
      req.log.error({ err }, 'marketing email send failed');
      return reply.code(502).send({
        error: 'BadGateway',
        message: err instanceof Error ? err.message : 'Email send failed',
      });
    }
  });
}
