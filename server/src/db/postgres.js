import pg from 'pg';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import config from '../config.js';

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('[postgres] Unexpected error on idle client:', err.message);
});

/**
 * Run the schema SQL to initialise tables if they don't already exist.
 * Safe to call on every startup (all statements use IF NOT EXISTS).
 */
export async function initDb() {
  const schemaPath = join(__dirname, 'schema.sql');
  const schemaSql = readFileSync(schemaPath, 'utf8');

  let client;
  try {
    client = await pool.connect();
    await client.query(schemaSql);
    console.log('[postgres] Schema initialised successfully.');
  } catch (err) {
    console.error('[postgres] Failed to initialise schema:', err.message);
    throw err;
  } finally {
    if (client) client.release();
  }
}

/**
 * Convenience query helper — avoids manual connect/release for simple queries.
 */
export async function query(text, params) {
  const start = Date.now();
  try {
    const result = await pool.query(text, params);
    const duration = Date.now() - start;
    if (duration > 1000) {
      console.warn(`[postgres] Slow query (${duration}ms):`, text.slice(0, 120));
    }
    return result;
  } catch (err) {
    console.error('[postgres] Query error:', err.message, '\nQuery:', text.slice(0, 120));
    throw err;
  }
}
