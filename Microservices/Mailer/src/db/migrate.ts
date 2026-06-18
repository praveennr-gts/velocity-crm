/**
 * DB Migration runner.
 * Applies all *.sql files in db/migrations/ in order.
 * Run with: node dist/db/migrate.js
 */
import 'dotenv/config';
import { Pool } from 'pg';
import * as fs from 'fs/promises';
import * as path from 'path';

const pool = new Pool({
  connectionString: process.env['DATABASE_URL'] ?? 'postgresql://postgres:postgres@localhost:5432/velocity',
});

async function run(): Promise<void> {
  const migrationsDir = path.join(__dirname, '../../db/migrations');
  const files = (await fs.readdir(migrationsDir))
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const sql = await fs.readFile(path.join(migrationsDir, file), 'utf-8');
    console.log(`Applying ${file} ...`);
    try {
      await pool.query(sql);
      console.log(`  ✓ ${file}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`  ✗ ${file}: ${msg}`);
      // Idempotent migrations should not stop on "already exists" errors
      if (!msg.includes('already exists')) throw err;
    }
  }

  console.log('Migrations complete.');
  await pool.end();
}

run().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
