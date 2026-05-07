/**
 * Postgres connection pool. Single shared instance per process. Connects to
 * RDS Proxy in production (which fans out to RDS); connects directly in dev.
 */
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { env } from '../lib/env.js';
import * as schema from './schema.js';

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: 20,                       // RDS Proxy fans out, but each container's pool stays modest
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on('error', (err) => {
  // Log but don't crash on idle-client errors; pg restarts the connection.
  console.error('[pg pool] idle client error:', err);
});

export const db = drizzle(pool, { schema, logger: env.LOG_LEVEL === 'debug' });

export { schema };
