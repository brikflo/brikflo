// Compare prices — one-off live migration (safe to re-run):
// creates stay_price_sources (partner prices per stay) from the CREATE
// TABLE IF NOT EXISTS statement in src/lib/schema.sql, then verifies the
// table exists on live Neon. No seed rows: partner prices are NEVER
// invented — a row exists only when a host/admin enters one.
// Run: `npx tsx scripts/compare-prices-migrate.ts`. Reads
// DATABASE_URL_UNPOOLED (preferred) or DATABASE_URL from .env.local /
// the environment. NEVER prints the connection string.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { neon } from '@neondatabase/serverless';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function loadEnvFile(file: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    out[m[1]] = v;
  }
  return out;
}

const env = { ...loadEnvFile(path.join(root, '.env.local')), ...process.env };
const url = env.DATABASE_URL_UNPOOLED || env.POSTGRES_URL_NON_POOLING || env.DATABASE_URL || env.POSTGRES_URL || '';
if (!url) {
  console.error('No database URL found in .env.local / environment.');
  process.exit(1);
}

async function main() {
  const sql = neon(url, { fetchOptions: { cache: 'no-store' } });

  await sql.query(
    `CREATE TABLE IF NOT EXISTS stay_price_sources (
       id TEXT PRIMARY KEY,
       stay_id TEXT NOT NULL REFERENCES stays (id) ON DELETE CASCADE,
       source TEXT NOT NULL CHECK (source IN ('Brikflo Direct', 'Booking.com', 'MakeMyTrip', 'OYO', 'Airbnb', 'Brevistay', 'Agoda', 'Goibibo', 'Cleartrip', 'Yatra', 'Expedia', 'Trivago', 'Host direct')),
       price BIGINT CHECK (price IS NULL OR price > 0),
       currency TEXT NOT NULL DEFAULT 'INR',
       booking_url TEXT,
       checked_at TIMESTAMPTZ,
       created_by TEXT,
       created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
       updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
       UNIQUE (stay_id, source)
     )`,
  );
  console.log('OK: CREATE TABLE IF NOT EXISTS stay_price_sources');
  await sql.query(
    'CREATE INDEX IF NOT EXISTS idx_stay_price_sources_stay_id ON stay_price_sources (stay_id)',
  );
  console.log('OK: idx_stay_price_sources_stay_id');

  // Verify the table + constraints exist on live Neon (no row contents).
  const cols = await sql.query(
    `SELECT column_name, data_type FROM information_schema.columns
     WHERE table_name = 'stay_price_sources' ORDER BY ordinal_position`,
  );
  console.log('columns:', JSON.stringify(cols));
  const counts = await sql.query(
    `SELECT (SELECT count(*)::int FROM stay_price_sources) AS price_sources,
            (SELECT count(*)::int FROM stays) AS stays`,
  );
  console.log('counts:', JSON.stringify(counts[0]));
  console.log('Migration done.');
}

main().catch((err) => {
  console.error('Migration failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
