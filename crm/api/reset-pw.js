const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const pool = new Pool({ host: 'localhost', user: 'postgres', password: 'postgres', database: 'velocity' });

async function main() {
  const hash = await bcrypt.hash('Velocity@2026', 12);
  console.log('New hash:', hash);
  const ok = await bcrypt.compare('Velocity@2026', hash);
  console.log('Self-verify:', ok);
  await pool.query(
    "UPDATE auth.credentials SET password_hash=, updated_at=now() WHERE email='jeyamurugank@gabriels.net' RETURNING email",
    [hash]
  );
  console.log('Updated.');
  await pool.end();
}
main().catch(console.error);
