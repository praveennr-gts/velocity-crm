/**
 * Velocity Portfolio API entry. Boots Fastify, wires plugins + routes,
 * listens. Mirrors crm/api/src/server.ts.
 */
import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import sensible from '@fastify/sensible';
import { serializerCompiler, validatorCompiler, ZodTypeProvider } from 'fastify-type-provider-zod';
import { env } from './lib/env.js';
import { registerAuth } from './lib/auth.js';
import { pool } from './db/client.js';
import { sitesRoutes } from './routes/sites.js';
import { usersRoutes } from './routes/users.js';
import { accountsRoutes } from './routes/accounts.js';
import { savedSearchesRoutes } from './routes/saved-searches.js';
import { savedListingsRoutes } from './routes/saved-listings.js';
import { listingMessagesRoutes } from './routes/listing-messages.js';
import { notificationsRoutes } from './routes/notifications.js';
import { eventsRoutes } from './routes/events.js';
import { chatLeadsRoutes } from './routes/chat-leads.js';
import { leadInquiryRoutes } from './routes/lead-inquiry.js';
import { marketingRoutes } from './routes/marketing.js';
import { agentsRoutes } from './routes/agents.js';
import { startEventsBus } from './lib/events-bus.js';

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

// Zod for query/body validation + response shaping.
app.setValidatorCompiler(validatorCompiler);
app.setSerializerCompiler(serializerCompiler);
app.withTypeProvider<ZodTypeProvider>();

await app.register(helmet);
await app.register(cors, {
  origin: env.CORS_ORIGINS === '*' ? true : env.CORS_ORIGINS.split(',').map(s => s.trim()),
  credentials: true,
});
await app.register(sensible);

// Health check + root identity (public, no auth).
app.get('/', async () => ({ name: 'velocity-portfolio-api', version: '0.1.0' }));
app.get('/health', async () => {
  const r = await pool.query('SELECT 1 AS ok');
  return { status: 'ok', db: r.rows[0]?.ok === 1 };
});

// Auth middleware MUST register before route plugins so they pick up the hook.
await registerAuth(app);

// Routes (phase 3b core slice — additional routes added in subsequent phases).
await app.register(sitesRoutes);
await app.register(usersRoutes);
await app.register(accountsRoutes);
await app.register(savedSearchesRoutes);
await app.register(savedListingsRoutes);
await app.register(listingMessagesRoutes);
await app.register(agentsRoutes);
await app.register(notificationsRoutes);
await app.register(eventsRoutes);
await app.register(chatLeadsRoutes);
await app.register(leadInquiryRoutes);
await app.register(marketingRoutes);

// Boot the LISTEN/NOTIFY bridge once routes are registered. This holds a
// dedicated Postgres connection and feeds in-process SSE subscribers
// whenever a NOTIFY arrives on portfolio_events.
await startEventsBus();

// Graceful shutdown.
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
