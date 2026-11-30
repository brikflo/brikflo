// Round 4 wave 2 — one-off live DDL (additive only, safe to re-run):
// notification_reads table + reviews.hidden column. No rows are created,
// updated or deleted. Usage: npx tsx scripts/round4-wave2-notif-reviews-ddl.ts
// (reads .env.local, never prints the URL).
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';

const env = readFileSync('.env.local', 'utf8');
const url = env.split('\n').map((l) => l.trim()).find((l) => l.startsWith('DATABASE_URL_UNPOOLED='))?.replace(/^DATABASE_URL_UNPOOLED=["']?/, '').replace(/["']$/, '');
if (!url) throw new Error('DATABASE_URL_UNPOOLED not found in .env.local');
const sql = neon(url, { fetchOptions: { cache: 'no-store' } });

async function main() {
  await sql.query(`CREATE TABLE IF NOT EXISTS notification_reads (
    device_id TEXT NOT NULL,
    notification_id TEXT NOT NULL,
    read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (device_id, notification_id)
  )`);
  await sql.query('CREATE INDEX IF NOT EXISTS idx_notification_reads_device ON notification_reads (device_id)');
  await sql.query('ALTER TABLE reviews ADD COLUMN IF NOT EXISTS hidden BOOLEAN NOT NULL DEFAULT false');
  const check = await sql.query(`SELECT
    (SELECT count(*)::int FROM notification_reads) AS reads,
    (SELECT count(*)::int FROM information_schema.columns WHERE table_name = 'reviews' AND column_name = 'hidden') AS reviews_hidden_col,
    (SELECT count(*)::int FROM reviews WHERE hidden = true) AS hidden_reviews`);
  console.log('ddl ok:', JSON.stringify(check[0]));
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
