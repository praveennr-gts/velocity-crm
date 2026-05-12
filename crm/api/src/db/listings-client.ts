/**
 * Listings DB client.
 *
 * Read-only Postgres pool connected to the listings database. The connection
 * string is provided by LISTINGS_DATABASE_URL — the CRM API requires this
 * env var to be set (see crm/api/src/lib/env.ts).
 *
 * The connecting role (listings_reader, see migration 0003) only has SELECT
 * privileges, so even if a caller tries to write, the DB rejects it.
 *
 * Migration path for Jeya:
 *   - If the real listings DB has the same schema: change LISTINGS_DATABASE_URL
 *     to point at it. Nothing else moves.
 *   - If the real source is an HTTP service: replace the body of this file
 *     with a fetch-based implementation exposing the same `listingsDb`
 *     query interface (selectAll, selectById, etc.). The API routes don't
 *     need to know.
 */
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './listings-schema.js';

const LISTINGS_DATABASE_URL = process.env.LISTINGS_DATABASE_URL;
if (!LISTINGS_DATABASE_URL) {
  console.error(
    '[listings/db/client] LISTINGS_DATABASE_URL is not set. The CRM API ' +
    'requires this to connect to the temporary listings database. See ' +
    'listings/README.md for setup instructions.'
  );
  // Don't throw — let the surrounding service start up so health checks work,
  // but every read will fail loudly with a clear "DB not configured" error.
}

export const listingsPool = LISTINGS_DATABASE_URL
  ? new pg.Pool({
      connectionString: LISTINGS_DATABASE_URL,
      // Modest pool size — listings is read-heavy but low-volume from the
      // CRM's perspective. RDS Proxy will be in front in production.
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    })
  : null;

if (listingsPool) {
  listingsPool.on('error', (err) => {
    console.error('[listings pool] idle client error:', err);
  });
}

export const listingsDb = listingsPool
  ? drizzle(listingsPool, { schema })
  : null;

export { schema };
