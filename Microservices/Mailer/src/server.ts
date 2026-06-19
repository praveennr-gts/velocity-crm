/**
 * Velocity Mailer — HTTP Server
 *
 * Exposes all webhook endpoints and manages the worker loops.
 * Run with:  node dist/server.js
 */
import 'dotenv/config';
import express from 'express';
import { config } from './config.js';
import { logger } from './logger.js';
import { pool } from './db.js';

import { smsRouter }          from './routes/sms.js';
import { trackingRouter }     from './routes/tracking.js';
import { unsubscribeRouter }  from './routes/unsubscribe.js';
import { leadRoutingRouter, staffRoutingRouter } from './routes/leadRouting.js';
import { taskReviewRouter }   from './routes/taskReview.js';
import { notificationsRouter } from './routes/notifications.js';
import { sendEmailRouter }    from './routes/sendEmail.js';

import { startMailQueueWorker }         from './queues/mailQueue.js';
import { startSmsQueueWorker }          from './queues/smsQueue.js';
import { startNotificationQueueWorker } from './queues/notificationQueue.js';
import { startDripEmailWorker }         from './queues/dripEmailQueue.js';
import { startEmailOutboxWorker }       from './queues/emailOutboxQueue.js';
import { startScheduledJobs }           from './scheduler.js';

const app = express();

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ── Health ──────────────────────────────────────────────────────────────────
app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', service: 'velocity-mailer', env: config.env });
  } catch {
    res.status(503).json({ status: 'db_error' });
  }
});

// ── Routes ──────────────────────────────────────────────────────────────────
app.use('/sms',                  smsRouter);
app.use('/track',                trackingRouter);
app.use('/unsubscribe',          unsubscribeRouter);
app.use('/lead-routing',         leadRoutingRouter);
app.use('/staff-routing',        staffRoutingRouter);
app.use('/task-review',          taskReviewRouter);
app.use('/',                     notificationsRouter);
app.use('/',                     sendEmailRouter);

// ── 404 ─────────────────────────────────────────────────────────────────────
app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

// ── Start ────────────────────────────────────────────────────────────────────
async function start(): Promise<void> {
  // Verify DB connectivity
  await pool.query('SELECT 1');
  logger.info('Database connected');

  app.listen(config.port, () => {
    logger.info({ port: config.port, env: config.env }, 'Velocity Mailer started');
  });

  // Start all queue workers in-process
  startMailQueueWorker();
  startSmsQueueWorker();
  startNotificationQueueWorker();
  startDripEmailWorker();
  startEmailOutboxWorker();
  startScheduledJobs();
}

start().catch((err) => {
  logger.error({ err }, 'Server startup failed');
  process.exit(1);
});
