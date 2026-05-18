/**
 * Marketing routes — outbound email composed from the shared marketing UI.
 *
 *   POST /marketing/email
 *     body: { accountId, recipient, subject, html, listingIds?[], replyTo? }
 *     auth: any actor with access to accountId
 *     resp: { messageId, delivered }
 *
 * The client (CRM or affinity site) renders the email body in-browser using
 * portfolio/client/marketing/templates.js and POSTs the rendered HTML. The
 * server does NOT re-render — keeps the template logic in one place and
 * avoids cross-runtime drift.
 *
 * The actual SMTP/REST call lives in lib/mailer.ts. When SendGrid env vars
 * are missing the mailer logs and returns a synthetic id so dev work isn't
 * gated on credentials.
 */
import type { FastifyInstance } from 'fastify';
import { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { requireAnyAuth } from '../lib/auth.js';
import { canActorAccessAccount } from '../lib/account-access.js';
import { sendMail } from '../lib/mailer.js';

const EmailBody = z.object({
  accountId:  z.string().uuid(),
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
    const body = req.body;
    if (!(await canActorAccessAccount(req, body.accountId))) {
      return reply.notFound('Account not found');
    }

    try {
      const result = await sendMail({
        to:      body.recipient,
        subject: body.subject,
        html:    body.html,
        replyTo: body.replyTo,
      });
      req.log.info({
        accountId:  body.accountId,
        recipient:  body.recipient,
        subjectLen: body.subject.length,
        listingIds: body.listingIds ?? [],
        messageId:  result.messageId,
        delivered:  result.delivered,
      }, 'marketing email send');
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
