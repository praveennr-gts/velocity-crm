/**
 * Scheduled Jobs
 *
 * Replaces jobScheduler.js + processDripEmailManager.js scheduled loops.
 * Runs everything in-process on the main server using setInterval.
 *
 * For production scaling, split worker.ts into a separate process.
 */
import { processSmsNotificationQueue } from './queues/smsQueue.js';
import { processMessageQueue } from './queues/messageQueue.js';
import { processLeadRouting, processAEProjectRouting, processLeadCompliance } from './routes/leadRouting.js';
import { processTestimonials } from './jobs/testimonials.js';
import { processFollowUpNotifications } from './jobs/followUp.js';
import { drainEmailOutboxQueue } from './queues/emailOutboxQueue.js';
import { config } from './config.js';
import { childLogger } from './logger.js';

const log = childLogger('scheduler');

interface JobDef {
  name: string;
  fn: () => Promise<void>;
  intervalMs: number;
  staggerMs?: number;
}

function startJob(job: JobDef): void {
  const stagger = job.staggerMs ?? Math.floor(Math.random() * 5000);

  setTimeout(() => {
    const run = async () => {
      try {
        await job.fn();
      } catch (err) {
        log.error({ err, job: job.name }, 'Scheduled job error');
      }
      setTimeout(run, job.intervalMs);
    };

    log.info({ job: job.name, intervalMs: job.intervalMs }, 'Scheduled job started');
    run();
  }, stagger);
}

export function startScheduledJobs(): void {
  const jobs: JobDef[] = [
    {
      name: 'ProcessSMSNotificationQueue',
      fn: processSmsNotificationQueue,
      intervalMs: 15_000,
    },
    {
      name: 'ProcessMessageQueue',
      fn: processMessageQueue,
      intervalMs: 15_000,
    },
    {
      name: 'ProcessLeadRouting',
      fn: processLeadRouting,
      intervalMs: 30_000,
    },
    {
      name: 'ProcessAEProjectRouting',
      fn: processAEProjectRouting,
      intervalMs: 60_000,
    },
    {
      name: 'ProcessLeadCompliance',
      fn: processLeadCompliance,
      intervalMs: 5 * 60_000,
    },
    {
      name: 'ProcessTestimonials',
      fn: processTestimonials,
      intervalMs: 60_000,
    },
    {
      name: 'ProcessFollowUpNotifications',
      fn: processFollowUpNotifications,
      intervalMs: 30 * 60_000,
    },
    {
      name: 'ProcessEmailOutbox',
      fn: drainEmailOutboxQueue,
      intervalMs: config.emailOutbox.pollMs,
    },
  ];

  for (const job of jobs) {
    startJob(job);
  }
}
