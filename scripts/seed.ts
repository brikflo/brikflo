// Seed script — creates the schema (idempotent) and seeds Neon Postgres
// from src/lib/data.ts. Run: `npm run seed` (tsx scripts/seed.ts).
// Reads DATABASE_URL_UNPOOLED (preferred — the pooled URL stalls from this
// sandbox) or DATABASE_URL from .env.local / the environment.
// NEVER prints the connection string. Safe to re-run: seed rows are
// inserted with ON CONFLICT DO NOTHING, so a second run changes nothing.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { neon } from '@neondatabase/serverless';
import {
  PROPERTIES, PRODUCTS, STAYS, BLOG_POSTS, NOTIFICATIONS, LEADS,
} from '../src/lib/data';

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

const envFile = loadEnvFile(path.join(root, '.env.local'));
const conn =
  process.env.DATABASE_URL_UNPOOLED ||
  envFile.DATABASE_URL_UNPOOLED ||
  process.env.POSTGRES_URL_NON_POOLING ||
  envFile.POSTGRES_URL_NON_POOLING ||
  process.env.DATABASE_URL ||
  envFile.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  envFile.POSTGRES_URL;
if (!conn) {
  console.error('No database connection string found (DATABASE_URL_UNPOOLED / DATABASE_URL).');
  process.exit(1);
}

const sql = neon(conn);
const seedBase = new Date('2026-11-01T00:00:00Z').getTime();

// Blog images live in the blog/home pages, not in data.ts — copied here so
// the DB rows carry the same images the pages already show.
const BLOG_IMG: Record<string, string> = {
  b1: 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?w=800&q=80',
  b2: 'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=800&q=80',
  b3: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=800&q=80',
  b4: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&q=80',
};

async function main() {
  // 1. Schema (idempotent DDL). The Neon HTTP driver takes one statement
  // per call, so split the file into individual statements.
  const schema = fs.readFileSync(path.join(root, 'src/lib/schema.sql'), 'utf8');
  const statements = schema.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean);
  for (const stmt of statements) {
    await sql.query(stmt, []);
  }
  console.log(`schema: ok (${statements.length} statements)`);

  // 2. Properties (36) — created_at staggered so ORDER BY created_at
  // preserves the seed order.
  for (let i = 0; i < PROPERTIES.length; i++) {
    const p = PROPERTIES[i];
    const created = new Date(seedBase + i * 1000).toISOString();
    await sql`INSERT INTO properties
      (id, title, city, locality, price, price_label, bhk, baths, area, type,
       furnishing, posted_by, rera, img, amenities, description, rating, views,
       listing_type, lat, lng, status, source, created_at, updated_at)
      VALUES (${p.id}, ${p.title}, ${p.city}, ${p.locality}, ${p.price}, ${p.priceLabel},
        ${p.bhk}, ${p.baths}, ${p.area}, ${p.type}, ${p.furnishing}, ${p.postedBy},
        ${p.rera}, ${p.img}, ${JSON.stringify(p.amenities)}, ${p.desc}, ${p.rating},
        ${p.views}, ${p.listingType}, ${p.lat ?? null}, ${p.lng ?? null}, 'approved', 'seed', ${created}, ${created})
      ON CONFLICT (id) DO NOTHING`;
  }

  // 3. Products (30).
  for (let i = 0; i < PRODUCTS.length; i++) {
    const m = PRODUCTS[i];
    const created = new Date(seedBase + i * 1000).toISOString();
    await sql`INSERT INTO products
      (id, title, category, price, mrp, condition, city, locality, seller, verified, img,
       description, rating, status, source, created_at, updated_at)
      VALUES (${m.id}, ${m.title}, ${m.category}, ${m.price}, ${m.mrp}, ${m.condition},
        ${m.city}, ${m.locality ?? null}, ${m.seller}, ${m.verified}, ${m.img}, ${m.desc}, ${m.rating},
        'approved', 'seed', ${created}, ${created})
      ON CONFLICT (id) DO NOTHING`;
  }

  // 4. Stays (16) + rooms.
  for (let i = 0; i < STAYS.length; i++) {
    const s = STAYS[i];
    const created = new Date(seedBase + i * 1000).toISOString();
    await sql`INSERT INTO stays
      (id, name, city, area, price, rating, reviews, type, img, description,
       amenities, lat, lng, available, status, source, created_at, updated_at)
      VALUES (${s.id}, ${s.name}, ${s.city}, ${s.area}, ${s.price}, ${s.rating},
        ${s.reviews}, ${s.type}, ${s.img}, ${s.desc}, ${JSON.stringify(s.amenities)},
        ${s.lat ?? null}, ${s.lng ?? null}, true, 'approved', 'seed', ${created}, ${created})
      ON CONFLICT (id) DO NOTHING`;
    for (let j = 0; j < s.rooms.length; j++) {
      const r = s.rooms[j];
      await sql`INSERT INTO rooms (id, stay_id, name, price, sleeps)
        VALUES (${`${s.id}-r${j}`}, ${s.id}, ${r.name}, ${r.price}, ${r.sleeps})
        ON CONFLICT (id) DO NOTHING`;
    }
  }

  // 5. Blog posts (6).
  for (let i = 0; i < BLOG_POSTS.length; i++) {
    const b = BLOG_POSTS[i];
    const created = new Date(seedBase + i * 1000).toISOString();
    await sql`INSERT INTO blog_posts
      (id, title, post_date, tag, excerpt, body, img, status, created_at)
      VALUES (${b.id}, ${b.title}, ${b.date}, ${b.tag}, ${b.excerpt},
        ${JSON.stringify(b.body)}, ${BLOG_IMG[b.id] ?? null}, 'approved', ${created})
      ON CONFLICT (id) DO NOTHING`;
  }

  // 6. Coupon — BRIK10, 10% off (from the seed blog copy + checkout).
  await sql`INSERT INTO coupons (code, percent_off, active, description)
    VALUES ('BRIK10', 10, true, '10% off your stay — works on every room')
    ON CONFLICT (code) DO NOTHING`;

  // 7. Default settings row.
  await sql`INSERT INTO settings (id, site_name, support_email, maintenance_mode, allow_new_listings)
    VALUES ('default', 'Brikflo', NULL, false, true)
    ON CONFLICT (id) DO NOTHING`;

  // 8. Notifications (4 seed items from data.ts).
  for (const n of NOTIFICATIONS) {
    await sql`INSERT INTO notifications (id, title, body, time_label, unread, user_id)
      VALUES (${n.id}, ${n.title}, ${n.body}, ${n.time}, ${n.unread}, NULL)
      ON CONFLICT (id) DO NOTHING`;
  }

  // 9. Users — the demo lead names from data.ts (LEADS). These are demo
  // names, not real accounts; they give the admin Users tab real rows.
  for (let i = 0; i < LEADS.length; i++) {
    const l = LEADS[i];
    await sql`INSERT INTO users (id, name, email, role, status)
      VALUES (${`u-lead-${i + 1}`}, ${l.name}, NULL, 'Buyer / Tenant', 'active')
      ON CONFLICT (id) DO NOTHING`;
  }

  // 10. Verify row counts.
  const counts = await sql`
    SELECT 'properties' AS t, count(*)::int AS n FROM properties
    UNION ALL SELECT 'products', count(*)::int FROM products
    UNION ALL SELECT 'stays', count(*)::int FROM stays
    UNION ALL SELECT 'rooms', count(*)::int FROM rooms
    UNION ALL SELECT 'blog_posts', count(*)::int FROM blog_posts
    UNION ALL SELECT 'coupons', count(*)::int FROM coupons
    UNION ALL SELECT 'settings', count(*)::int FROM settings
    UNION ALL SELECT 'notifications', count(*)::int FROM notifications
    UNION ALL SELECT 'users', count(*)::int FROM users
    UNION ALL SELECT 'bookings', count(*)::int FROM bookings
    UNION ALL SELECT 'offers', count(*)::int FROM offers
    UNION ALL SELECT 'enquiries', count(*)::int FROM enquiries
    UNION ALL SELECT 'reviews', count(*)::int FROM reviews
    UNION ALL SELECT 'reports', count(*)::int FROM reports
    UNION ALL SELECT 'audit_log', count(*)::int FROM audit_log
    ORDER BY 1`;
  for (const row of counts as { t: string; n: number }[]) {
    console.log(`  ${row.t}: ${row.n}`);
  }
  const expected: Record<string, number> = {
    properties: 36, products: 30, stays: 16, blog_posts: 6,
    coupons: 1, settings: 1, notifications: 4, users: 5,
  };
  let bad = false;
  for (const [t, n] of Object.entries(expected)) {
    const got = (counts as { t: string; n: number }[]).find((r) => r.t === t)?.n;
    if (got !== n) { console.error(`MISMATCH ${t}: expected ${n}, got ${got}`); bad = true; }
  }
  // Rooms: sum of rooms across stays.
  const roomTotal = STAYS.reduce((a, s) => a + s.rooms.length, 0);
  const roomsGot = (counts as { t: string; n: number }[]).find((r) => r.t === 'rooms')?.n;
  if (roomsGot !== roomTotal) { console.error(`MISMATCH rooms: expected ${roomTotal}, got ${roomsGot}`); bad = true; }
  if (bad) process.exit(1);
  console.log('seed: ok — all counts match');
}

main().catch((e) => {
  console.error('seed failed:', e instanceof Error ? e.message : 'unknown error');
  process.exit(1);
});
