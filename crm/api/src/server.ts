/**
 * Velocity CRM API entry. Boots Fastify, wires plugins + routes, listens.
 */
import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import sensible from '@fastify/sensible';
import { serializerCompiler, validatorCompiler, ZodTypeProvider } from 'fastify-type-provider-zod';
import { env } from './lib/env.js';
import { registerAuth } from './middleware/auth.js';
import { contactsRoutes } from './routes/contacts.js';
import { activitiesRoutes } from './routes/activities.js';
import { leadsRoutes } from './routes/leads.js';
import { agentsRoutes } from './routes/agents.js';
import { adminRoutes } from './routes/admin.js';
import { peopleRoutes } from './routes/people.js';
import { dismissedRoutes } from './routes/dismissed.js';
import { syncTokenRoutes } from './routes/sync-tokens.js';
import { syncPrefsRoutes } from './routes/sync-prefs.js';
import { eventsRoutes } from './routes/events.js';
import { listingsRoutes } from './routes/listings.js';
import { socialPostsRoutes } from './routes/social-posts.js';
import { socialAccountsRoutes } from './routes/social-accounts.js';
import { oauthRoutes } from './routes/oauth.js';
import { authRoutes } from './routes/auth.js';
import { notesRoutes } from './routes/notes.js';
import { tasksRoutes } from './routes/tasks.js';
import { dealsRoutes } from './routes/deals.js';
import { calendarRoutes } from './routes/calendar.js';
import { trashRoutes } from './routes/trash.js';
import { startEventsBus } from './lib/events-bus.js';
import { startSocialPublishWorker, stopSocialPublishWorker } from './workers/social-publish-worker.js';
import { startScheduledPublishSweeper, stopScheduledPublishSweeper } from './workers/scheduled-publish-sweeper.js';
import { startInsightsPoller, stopInsightsPoller } from './workers/insights-poller.js';
import { startTrashPurge, stopTrashPurge } from './workers/trash-purge.js';
import { closePublishQueue } from './lib/social-publish-queue.js';
import { closeRedisClient } from './lib/redis-client.js';
import { pool } from './db/client.js';
import { listingsPool } from './db/listings-client.js';

const app = Fastify({
  logger: {
    level: env.LOG_LEVEL,
    transport: process.env.NODE_ENV === 'production' ? undefined : {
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

// Health check (public, no auth).
app.get('/', async () => ({ name: 'velocity-crm-api', version: '0.1.0' }));
app.get('/health', async () => {
  // Cheap probe — just confirms the pool is reachable.
  const r = await pool.query('SELECT 1 AS ok');
  return { status: 'ok', db: r.rows[0]?.ok === 1 };
});

// Auth middleware MUST register before route plugins so they pick up the hook.
await registerAuth(app);

// Routes.
await app.register(contactsRoutes);
await app.register(activitiesRoutes);
await app.register(leadsRoutes);
await app.register(agentsRoutes);
await app.register(adminRoutes);
await app.register(peopleRoutes);
await app.register(dismissedRoutes);
await app.register(syncTokenRoutes);
await app.register(syncPrefsRoutes);
await app.register(eventsRoutes);
await app.register(listingsRoutes);
await app.register(socialPostsRoutes);
await app.register(socialAccountsRoutes);
await app.register(oauthRoutes);
await app.register(authRoutes);
await app.register(notesRoutes);
await app.register(tasksRoutes);
await app.register(dealsRoutes);
await app.register(calendarRoutes);
await app.register(trashRoutes);

// Boot the LISTEN/NOTIFY bridge for real-time agent events. Connects to
// the Portfolio DB on a dedicated client and feeds in-process SSE
// subscribers. No-ops gracefully if PORTFOLIO_DATABASE_URL isn't set.
await startEventsBus();

// Boot the social-publish BullMQ worker in-process. Network-bound work,
// runs alongside Fastify without competing for resources. Lift to a
// dedicated process later if publish volume grows.
startSocialPublishWorker();

// Periodic sweeper that fires scheduled posts whose time has come. Runs
// in-process; logs (and never crashes the server) on per-post errors.
// Override interval via SCHEDULED_PUBLISH_SWEEP_MS (default 30s).
startScheduledPublishSweeper(app.log);

// Periodic insights poller — pulls engagement metrics (views, likes,
// reach, etc.) from Meta + TikTok APIs every hour and writes them to
// social_post_insights. Drives the Analytics view's KPI strip,
// time-series chart, and per-platform breakdown. Posts < 24h old get
// hourly polls; posts 24h–30d get 6-hour polls; >30d stops polling.
startInsightsPoller(app.log);

// Daily job that hard-deletes contacts/people with deleted_at older than 30 days.
// Runs once at startup then every 24h. Override via TRASH_PURGE_INTERVAL_MS.
startTrashPurge(app.log);

// Graceful shutdown.
const shutdown = async (signal: string) => {
  app.log.info({ signal }, 'shutting down');
  try {
    // Order matters: stop accepting new work first (HTTP + queue
    // consumer), then drain Redis + DB connections last so any
    // in-flight queries / publishes can finish cleanly.
    await app.close();
    stopScheduledPublishSweeper();
    stopInsightsPoller();
    stopTrashPurge();
    await stopSocialPublishWorker();
    await closePublishQueue();
    await closeRedisClient();
    await pool.end();
    if (listingsPool) await listingsPool.end();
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
  app.log.error(err);
  process.exit(1);
}
