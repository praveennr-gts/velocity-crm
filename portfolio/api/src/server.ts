/**
 * Velocity Portfolio API entry point.
 * Boots Fastify, wires plugins + routes, starts LISTEN/NOTIFY bus, listens.
 */
import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import sensible from '@fastify/sensible';
import { serializerCompiler, validatorCompiler, ZodTypeProvider } from 'fastify-type-provider-zod';
import { env } from './lib/env.js';
import { registerAuth } from './lib/auth.js';
import { pool } from './db/client.js';
import { sitesRoutes }          from './routes/sites.js';
import { usersRoutes }          from './routes/users.js';
import { portfolioUsersRoutes } from './routes/portfolio-users.js';
import { savedEntriesRoutes }   from './routes/saved-entries.js';
import { messagesRoutes }       from './routes/messages.js';
import { agentsRoutes }         from './routes/agents.js';
import { notificationsRoutes }  from './routes/notifications.js';
import { eventsRoutes }         from './routes/events.js';
import { chatLeadsRoutes }      from './routes/chat-leads.js';
import { leadInquiryRoutes }    from './routes/lead-inquiry.js';
import { marketingRoutes }      from './routes/marketing.js';
import { startEventsBus }       from './lib/events-bus.js';

const app = Fastify({
  logger: {
    level: env.LOG_LEVEL,
    transport: env.NODE_ENV === 'production' ? undefined : {
      target: 'pino-pretty',
      options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
    },
  },
  trustProxy: true,
});

app.setValidatorCompiler(validatorCompiler);
app.setSerializerCompiler(serializerCompiler);
app.withTypeProvider<ZodTypeProvider>();

await app.register(helmet);
await app.register(cors, {
  origin: env.CORS_ORIGINS === '*' ? true : env.CORS_ORIGINS.split(',').map(s => s.trim()),
  credentials: true,
});
await app.register(sensible);

app.get('/',       async () => ({ name: 'velocity-portfolio-api', version: '0.2.0' }));
app.get('/health', async () => {
  const r = await pool.query('SELECT 1 AS ok');
  return { status: 'ok', db: r.rows[0]?.ok === 1 };
});

await registerAuth(app);

await app.register(sitesRoutes);
await app.register(usersRoutes);
await app.register(portfolioUsersRoutes);
await app.register(savedEntriesRoutes);
await app.register(messagesRoutes);
await app.register(agentsRoutes);
await app.register(notificationsRoutes);
await app.register(eventsRoutes);
await app.register(chatLeadsRoutes);
await app.register(leadInquiryRoutes);
await app.register(marketingRoutes);

// Dedicated Postgres LISTEN/NOTIFY connection feeds in-process SSE subscribers.
await startEventsBus();

const shutdown = async (signal: string) => {
  app.log.info({ signal }, 'shutting down');
  try {
    await app.close();
    await pool.end();
    process.exit(0);
  } catch (err) {
    app.log.error(err, 'error during shutdown');
    process.exit(1);
  }
};
process.on('SIGINT',  () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

try {
  await app.listen({ host: '0.0.0.0', port: env.PORT });
} catch (err) {
  app.log.error(err, 'failed to start');
  process.exit(1);
}
