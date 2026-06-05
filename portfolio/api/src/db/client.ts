/**
 * Portfolio service Postgres connection. Single shared pool per process.
 * Mirrors the crm/api/src/db/client.ts pattern.
 *
 * The Portfolio DB connection is INDEPENDENT from the CRM connection.
 * They may live on the same Postgres instance during development (different
 * database name on the same server), but in production the Portfolio DB may
 * deploy to its own server. The split is environment-driven via
 * PORTFOLIO_DATABASE_URL — code never assumes same-server.
 *
 * Imports:
 *   import { db, schema } from './client.js';
 *   const users = await db.select().from(schema.portfolioUsers);
 */
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema.js';

const PORTFOLIO_DATABASE_URL = process.env.AFFINITY_DATABASE_URL;
if (!PORTFOLIO_DATABASE_URL) {
  throw new Error(
    '[portfolio/db/client] AFFINITY_DATABASE_URL is not set. ' +
    'Expected something like: postgres://postgres:password@localhost:5432/affinity'
  );
}

export const pool = new pg.Pool({
  connectionString: PORTFOLIO_DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

// Set search_path so bare table names resolve to the portfolio schema.
pool.on('connect', (client) => {
  client.query("SET search_path = portfolio, public").catch(() => {});
});

pool.on('error', (err) => {
  // Log but don't crash on idle-client errors; pg restarts the connection.
  console.error('[portfolio pg pool] idle client error:', err);
});

export const db = drizzle(pool, {
  schema,
  logger: process.env.LOG_LEVEL === 'debug',
});

export { schema };
