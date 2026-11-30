// Round 4 wave 2 — ADDITIVE DDL only (no data changes, no test rows).
// Adds: properties.images (TEXT[]), properties.floor_plan, stays.images,
// reports.item_type, and widens the reviews item_type check to 'locality'.
// Run: `npx tsx scripts/round4-wave2-ddl.ts`. Reads DATABASE_URL_UNPOOLED
// (preferred) or DATABASE_URL from .env.local / the environment.
// NEVER prints the connection string. Safe to re-run.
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

const statements: string[] = [
  `ALTER TABLE properties ADD COLUMN IF NOT EXISTS images TEXT[] NOT NULL DEFAULT '{}'`,
  `ALTER TABLE properties ADD COLUMN IF NOT EXISTS floor_plan TEXT NOT NULL DEFAULT ''`,
  `ALTER TABLE stays ADD COLUMN IF NOT EXISTS images TEXT[] NOT NULL DEFAULT '{}'`,
  `ALTER TABLE reports ADD COLUMN IF NOT EXISTS item_type TEXT NOT NULL DEFAULT 'product'`,
  // Widen the reviews item_type check to include 'locality' (resident
  // reviews on locality pages reuse the reviews table — no new table).
  // The check constraint name is auto-generated, so drop whichever
  // constraint mentions item_type, then add the widened one.
  `DO $$ DECLARE c text; BEGIN
     SELECT conname INTO c FROM pg_constraint
     WHERE conrelid = 'reviews'::regclass AND contype = 'c'
       AND pg_get_constraintdef(oid) LIKE '%item_type%';
     IF c IS NOT NULL THEN
       EXECUTE 'ALTER TABLE reviews DROP CONSTRAINT ' || quote_ident(c);
     END IF;
   END $$`,
  `DO $$ BEGIN
     IF NOT EXISTS (
       SELECT 1 FROM pg_constraint
       WHERE conrelid = 'reviews'::regclass AND contype = 'c'
         AND pg_get_constraintdef(oid) LIKE '%locality%'
     ) THEN
       ALTER TABLE reviews ADD CONSTRAINT reviews_item_type_check
         CHECK (item_type IN ('stay','property','product','locality'));
     END IF;
   END $$`,
  `DO $$ BEGIN
     IF NOT EXISTS (
       SELECT 1 FROM pg_constraint
       WHERE conrelid = 'reports'::regclass AND contype = 'c'
         AND pg_get_constraintdef(oid) LIKE '%item_type%'
     ) THEN
       ALTER TABLE reports ADD CONSTRAINT reports_item_type_check
         CHECK (item_type IN ('product','property','stay'));
     END IF;
   END $$`,
];

for (const s of statements) {
  await sql.query(s);
  console.log('OK:', s.replace(/\s+/g, ' ').slice(0, 90));
}

// Verify the columns / counts (counts only — no row contents printed).
const cols = await sql.query(
  `SELECT table_name, column_name FROM information_schema.columns
   WHERE table_name IN ('properties','stays','reports','reviews')
     AND column_name IN ('images','floor_plan','item_type')
   ORDER BY table_name, column_name`,
);
console.log('columns:', JSON.stringify(cols));
const counts = await sql.query(
  `SELECT (SELECT count(*)::int FROM properties) AS properties,
          (SELECT count(*)::int FROM stays) AS stays,
          (SELECT count(*)::int FROM reports) AS reports,
          (SELECT count(*)::int FROM reviews) AS reviews`,
);
console.log('counts:', JSON.stringify(counts));
console.log('DDL done.');
}

main().catch((err) => {
  console.error('DDL failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
