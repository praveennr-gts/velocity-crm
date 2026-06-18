/**
 * Velocity Mailer — Standalone Worker Process
 *
 * Alternative entry point for running queue workers separately from the
 * HTTP server. Useful when scaling horizontally — run multiple workers
 * alongside a single HTTP server instance.
 *
 * Run with:  node dist/worker.js
 *
 * Worker types (set via WORKER_TYPE env var):
 *   mail         — mail queue sender
 *   sms          — SMS queue sender
 *   notification — notification email builder → mail queue
 *   drip         — drip email campaign processor
 *   all (default)— all of the above
 */
import 'dotenv/config';
import { pool } from './db.js';
import { logger } from './logger.js';

import { startMailQueueWorker }         from './queues/mailQueue.js';
import { startSmsQueueWorker }          from './queues/smsQueue.js';
import { startNotificationQueueWorker } from './queues/notificationQueue.js';
import { startDripEmailWorker }         from './queues/dripEmailQueue.js';
import { startEmailOutboxWorker }       from './queues/emailOutboxQueue.js';
import { startScheduledJobs }           from './scheduler.js';

const workerType = (process.env['WORKER_TYPE'] ?? 'all').toLowerCase();

async function startWorker(): Promise<void> {
  await pool.query('SELECT 1');
  logger.info({ workerType }, 'Worker process starting');

  if (workerType === 'mail'   || workerType === 'all') startMailQueueWorker();
  if (workerType === 'sms'    || workerType === 'all') startSmsQueueWorker();
  if (workerType === 'notification' || workerType === 'all') startNotificationQueueWorker();
  if (workerType === 'drip'   || workerType === 'all') startDripEmailWorker();
  if (workerType === 'outbox' || workerType === 'all') startEmailOutboxWorker();
  if (workerType === 'all')                            startScheduledJobs();

  logger.info({ workerType }, 'Worker process running');
}

startWorker().catch((err) => {
  logger.error({ err }, 'Worker startup failed');
  process.exit(1);
});
