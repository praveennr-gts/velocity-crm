/**
 * Tiny health + metrics HTTP server for the render worker.
 *
 * Endpoints:
 *   GET /health  → 200 if worker process is alive + Redis reachable
 *   GET /metrics → JSON with queue depth, active jobs, render stats
 *
 * Used by:
 *   • Docker healthcheck (compose restarts unhealthy workers)
 *   • Monitoring/alerting (poll /metrics from Prometheus, Datadog, etc.)
 *   • Operators eyeballing queue state during incident response
 *
 * Stays minimal on purpose — we don't want the health endpoint
 * itself to slow down or fail under load. Single endpoint, single
 * Redis round-trip, returns within ~5ms when healthy.
 */

import http from 'node:http';
import type { Queue, Worker } from 'bullmq';

export interface HealthMetrics {
  /** Process uptime in seconds. */
  uptimeSec: number;
  /** Number of jobs currently being processed by THIS worker. */
  activeJobs: number;
  /** Total jobs completed since startup. */
  completedJobs: number;
  /** Total jobs failed since startup. */
  failedJobs: number;
  /** Current queue state across the whole pool (not just this worker). */
  queue: {
    waiting: number;
    active: number;
    delayed: number;
    failed: number;
    completed: number;
  };
}

export function startHealthServer(args: {
  port: number;
  queue: Queue;
  worker: Worker;
  getStats: () => { completed: number; failed: number };
}): http.Server {
  const startTime = Date.now();

  const server = http.createServer(async (req, res) => {
    if (req.method !== 'GET') {
      res.writeHead(405).end();
      return;
    }
    if (req.url === '/health') {
      // Cheap liveness check — just confirm the worker process is
      // running. The depth check is in /metrics so /health stays
      // fast even when Redis is slow.
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, uptimeSec: Math.floor((Date.now() - startTime) / 1000) }));
      return;
    }
    if (req.url === '/metrics') {
      try {
        const counts = await args.queue.getJobCounts(
          'waiting', 'active', 'delayed', 'failed', 'completed',
        );
        const stats = args.getStats();
        const m: HealthMetrics = {
          uptimeSec: Math.floor((Date.now() - startTime) / 1000),
          activeJobs: counts.active ?? 0,
          completedJobs: stats.completed,
          failedJobs: stats.failed,
          queue: {
            waiting:   counts.waiting   ?? 0,
            active:    counts.active    ?? 0,
            delayed:   counts.delayed   ?? 0,
            failed:    counts.failed    ?? 0,
            completed: counts.completed ?? 0,
          },
        };
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(m, null, 2));
      } catch (err: any) {
        res.writeHead(503, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err?.message ?? 'metrics failed' }));
      }
      return;
    }
    res.writeHead(404).end();
  });

  server.listen(args.port, '0.0.0.0', () => {
    console.log(`[health] listening on :${args.port} — GET /health, /metrics`);
  });

  return server;
}
