// Round 4 coordinator fix — one-off live migration (run once):
// additive state/pincode columns on properties, stays, products, so the
// State → City → Locality pickers + PIN persist server-side (previously
// local-mirror only) and new posts can carry the device pin.
// Usage: npx tsx scripts/round4-coord-state-pincode.ts (reads .env.local, never prints the URL)
import { readFileSync } from 'node:fs';
import { neon } from '@neondatabase/serverless';

const env = readFileSync('.env.local', 'utf8');
const url = env.split('\n').map((l) => l.trim()).find((l) => l.startsWith('DATABASE_URL_UNPOOLED='))?.slice('DATABASE_URL_UNPOOLED='.length).replace(/^["']|["']$/g, '');
if (!url) throw new Error('DATABASE_URL_UNPOOLED not found in .env.local');
const sql = neon(url, { fetchOptions: { cache: 'no-store' } });

async function main() {
  const alters = [
    'ALTER TABLE properties ADD COLUMN IF NOT EXISTS state TEXT',
    'ALTER TABLE properties ADD COLUMN IF NOT EXISTS pincode TEXT',
    'ALTER TABLE stays ADD COLUMN IF NOT EXISTS state TEXT',
    'ALTER TABLE stays ADD COLUMN IF NOT EXISTS pincode TEXT',
    'ALTER TABLE products ADD COLUMN IF NOT EXISTS state TEXT',
    'ALTER TABLE products ADD COLUMN IF NOT EXISTS pincode TEXT',
  ];
  for (const q of alters) await sql.query(q);
  console.log('columns ok');
  const check = await sql.query(
    `SELECT table_name, column_name FROM information_schema.columns WHERE table_name IN ('properties','stays','products') AND column_name IN ('state','pincode') ORDER BY table_name, column_name`,
  );
  console.log('state/pincode columns present:', JSON.stringify(check));
  const counts = await sql.query(
    `SELECT (SELECT count(*)::int FROM properties) AS properties, (SELECT count(*)::int FROM products) AS products, (SELECT count(*)::int FROM stays) AS stays, (SELECT count(*)::int FROM blog_posts) AS blog, (SELECT count(*)::int FROM orders) AS orders, (SELECT count(*)::int FROM bookings) AS bookings, (SELECT count(*)::int FROM contact_messages) AS contact`,
  );
  console.log('counts:', JSON.stringify(counts[0]));
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
