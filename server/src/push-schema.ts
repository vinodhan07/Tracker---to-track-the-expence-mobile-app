import fs from 'node:fs';
import path from 'node:path';
import { pool } from './db.js';

async function pushSchema() {
  const schemaPath = path.resolve(process.cwd(), '..', 'db', 'schema.sql');
  const sqlText = fs.readFileSync(schemaPath, 'utf8');
  const client = await pool.connect();
  try {
    await client.query(sqlText);
    console.log('Successfully applied db/schema.sql to Neon PostgreSQL.');
  } finally {
    client.release();
    await pool.end();
  }
}

pushSchema().catch((err) => {
  console.error('Failed to push schema:', err);
  process.exit(1);
});
