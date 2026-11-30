// Advertisements — one-off live migration + house-ad seed (safe to re-run):
// creates advertisements + promotion_requests, adds settings.featured_limit,
// and inserts ONLY the 3 Brikflo house ads (Brikflo's own features —
// never fake third-party advertisers or brands). Idempotent: DDL uses
// IF NOT EXISTS / ADD COLUMN IF NOT EXISTS, seeds use ON CONFLICT DO NOTHING.
// Run: `npx tsx scripts/ads-migrate.ts`. Reads DATABASE_URL_UNPOOLED
// (preferred) or DATABASE_URL from .env.local / the environment.
// NEVER prints the connection string.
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

// Brikflo house ads only — Brikflo's own features, no third-party brands.
const HOUSE_ADS = [
  {
    id: 'ad-house-list',
    title: 'List your property on Brikflo',
    type: 'banner',
    target_type: 'none',
    target_id: null,
    image_url: 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?w=1200&q=80',
    link_url: '/properties',
    placement: 'homepage',
  },
  {
    id: 'ad-house-marketplace',
    title: 'Rent furniture & appliances on the Marketplace',
    type: 'product',
    target_type: 'none',
    target_id: null,
    image_url: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=1200&q=80',
    link_url: '/marketplace',
    placement: 'marketplace',
  },
  {
    id: 'ad-house-stays',
    title: 'Book verified stays',
    type: 'hotel',
    target_type: 'none',
    target_id: null,
    image_url: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=1200&q=80',
    link_url: '/stays',
    placement: 'stays',
  },
] as const;

async function main() {
  const sql = neon(url, { fetchOptions: { cache: 'no-store' } });

  await sql.query(
    `CREATE TABLE IF NOT EXISTS advertisements (
       id TEXT PRIMARY KEY,
       title TEXT NOT NULL,
       type TEXT NOT NULL CHECK (type IN ('hotel','product','banner')),
       target_type TEXT CHECK (target_type IS NULL OR target_type IN ('property','stay','product','none')),
       target_id TEXT,
       image_url TEXT,
       link_url TEXT,
       placement TEXT NOT NULL CHECK (placement IN ('homepage','marketplace','stays','properties')),
       start_at TIMESTAMPTZ,
       end_at TIMESTAMPTZ,
       status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','expired')),
       created_by TEXT,
       price NUMERIC NOT NULL DEFAULT 0 CHECK (price >= 0),
       created_at TIMESTAMPTZ NOT NULL DEFAULT now()
     )`,
  );
  console.log('OK: CREATE TABLE IF NOT EXISTS advertisements');
  await sql.query(
    'CREATE INDEX IF NOT EXISTS idx_advertisements_placement_live ON advertisements (placement, status, start_at, end_at)',
  );
  console.log('OK: idx_advertisements_placement_live');

  await sql.query(
    `CREATE TABLE IF NOT EXISTS promotion_requests (
       id TEXT PRIMARY KEY,
       listing_type TEXT NOT NULL CHECK (listing_type IN ('property','stay','product')),
       listing_id TEXT NOT NULL,
       owner_id TEXT,
       duration_days INTEGER NOT NULL CHECK (duration_days IN (7, 14, 30)),
       note TEXT,
       status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
       featured_until TIMESTAMPTZ,
       reviewed_by TEXT,
       created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
       updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
     )`,
  );
  console.log('OK: CREATE TABLE IF NOT EXISTS promotion_requests');
  await sql.query(
    'CREATE INDEX IF NOT EXISTS idx_promotion_requests_status_listing ON promotion_requests (status, listing_id)',
  );
  console.log('OK: idx_promotion_requests_status_listing');

  await sql.query(
    'ALTER TABLE settings ADD COLUMN IF NOT EXISTS featured_limit INTEGER NOT NULL DEFAULT 5 CHECK (featured_limit >= 3 AND featured_limit <= 5)',
  );
  console.log('OK: settings.featured_limit');

  // House ads: live from yesterday, 90 days out. Idempotent — re-runs skip.
  const startAt = new Date(Date.now() - 86400000).toISOString();
  const endAt = new Date(Date.now() + 90 * 86400000).toISOString();
  for (const ad of HOUSE_ADS) {
    await sql.query(
      `INSERT INTO advertisements
         (id, title, type, target_type, target_id, image_url, link_url, placement,
          start_at, end_at, status, created_by, price)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'active', 'brikflo', 0)
       ON CONFLICT (id) DO NOTHING`,
      [ad.id, ad.title, ad.type, ad.target_type, ad.target_id, ad.image_url, ad.link_url, ad.placement, startAt, endAt],
    );
    console.log(`OK: house ad ${ad.id} (inserted or already present)`);
  }

  const counts = await sql.query(
    `SELECT (SELECT count(*)::int FROM advertisements) AS advertisements,
            (SELECT count(*)::int FROM advertisements WHERE id LIKE 'ad-house-%') AS house_ads,
            (SELECT count(*)::int FROM promotion_requests) AS promotion_requests,
            (SELECT featured_limit FROM settings WHERE id = 'default') AS featured_limit`,
  );
  console.log('counts:', JSON.stringify(counts[0]));
  console.log('Migration done.');
}

main().catch((err) => {
  console.error('Migration failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
