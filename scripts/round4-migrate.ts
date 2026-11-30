// Round 4 wave 2 — one-off live migration (NOT committed, run once):
// additive columns on properties + staggered created_at backfill for the
// 36 seed rows only, so "newest" sort and posted-since work on the demo
// catalogue. These are SEED BACKFILL DATES, not real posting dates.
// Usage: npx tsx scripts/round4-migrate.ts  (reads .env.local, never prints the URL)
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';

const env = readFileSync('.env.local', 'utf8');
const url = env.split('\n').map((l) => l.trim()).find((l) => l.startsWith('DATABASE_URL_UNPOOLED='))?.slice('DATABASE_URL_UNPOOLED='.length).replace(/^["']|["']$/g, '');
if (!url) throw new Error('DATABASE_URL_UNPOOLED not found in .env.local');
const sql = neon(url, { fetchOptions: { cache: 'no-store' } });

async function main() {
const alters = [
  'deposit INTEGER', 'maintenance_monthly INTEGER', 'brokerage TEXT',
  'availability TEXT', 'possession_status TEXT', 'possession_date DATE',
  'floor_no INTEGER', 'facing TEXT', 'age_years INTEGER',
  'pg_occupancy TEXT', 'pg_food BOOLEAN', 'pg_gender TEXT',
  'commercial_seats INTEGER', 'commercial_preleased BOOLEAN',
  'commercial_parking TEXT', 'landmarks TEXT',
];
for (const col of alters) {
  await sql.query(`ALTER TABLE properties ADD COLUMN IF NOT EXISTS ${col}`);
}
await sql.query('CREATE INDEX IF NOT EXISTS idx_properties_created ON properties (created_at DESC)');
console.log('columns ok');

// Stagger seed created_at over the last ~60 days, oldest id first.
// Only rows with source='seed' and id like 'p%' (the 36 seed listings).
const rows = await sql.query(`SELECT id FROM properties WHERE source='seed' ORDER BY id`);
const ids = (rows as { id: string }[]).map((r) => r.id);
console.log('seed rows:', ids.length);
const now = Date.now();
for (let i = 0; i < ids.length; i++) {
  // Newest seed row ~1 day ago, oldest ~60 days ago.
  const daysAgo = 1 + Math.round((59 * i) / Math.max(1, ids.length - 1));
  const d = new Date(now - daysAgo * 24 * 60 * 60 * 1000).toISOString();
  await sql.query(`UPDATE properties SET created_at = $1 WHERE id = $2 AND source='seed'`, [d, ids[i]]);
}
const check = await sql.query(`SELECT count(*)::int AS n, min(created_at) AS oldest, max(created_at) AS newest, count(deposit) AS with_deposit FROM properties`);
console.log('after:', JSON.stringify(check[0]));
const counts = await sql.query(`SELECT (SELECT count(*)::int FROM properties) AS properties, (SELECT count(*)::int FROM products) AS products, (SELECT count(*)::int FROM stays) AS stays, (SELECT count(*)::int FROM blog_posts) AS blog, (SELECT count(*)::int FROM orders) AS orders, (SELECT count(*)::int FROM bookings) AS bookings, (SELECT count(*)::int FROM contact_messages) AS contact`);
console.log('counts:', JSON.stringify(counts[0]));
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
