// Round 4 wave 2 — locations backfill (30 Nov 2026).
// Applies the lat/lng + products.locality DDL and backfills REAL coordinates
// for the 36 seed properties + 16 seed stays, plus the locality/city
// corrections from .round4-findings/maps-localities.md.
// Coordinates: Nominatim forward-geocode "locality, city, India"
// (https://nominatim.openstreetmap.org/search, 30 Nov 2026, 1 req/sec).
// Fallbacks (Nominatim could not resolve the locality — city centre used,
// noted in the run report, never a guessed point):
//   p25 Sector 150, Noida -> Noida centre (28.5355, 77.391)
//   s6  Alappuzha         -> Alappuzha centre (9.4981, 76.3388; Nominatim's
//                            Alappuzha hit reverse-geocoded to rural Kuttanad)
//   s7  Sam Dunes         -> Jaisalmer centre (26.9157, 70.9083)
//   s8  Glenburn          -> Darjeeling centre (27.041, 88.2663)
// Run: `npx tsx scripts/round4-locations-backfill.ts`.
// Idempotent: only UPDATEs to existing seed rows + additive DDL. Never
// prints the connection string.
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
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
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
  envFile.DATABASE_URL;
if (!conn) {
  console.error('No database connection string found (DATABASE_URL_UNPOOLED / DATABASE_URL).');
  process.exit(1);
}
const sql = neon(conn);

// [id, lat, lng, city?, locality/area?]
const PROPS: [string, number, number, string | null, string | null][] = [
  ['p1', 19.1172495, 72.833968, null, null],
  ['p2', 12.9116225, 77.6388622, null, null],
  ['p3', 18.5589937, 73.7845232, null, null],
  ['p4', 19.1187195, 72.9073476, null, null],
  ['p5', 26.8593668, 75.8098088, null, null],
  ['p6', 17.4436222, 78.3519638, null, null],
  ['p7', 22.5882834, 88.4734476, null, null],
  ['p8', 13.00645, 80.2577791, null, null],
  ['p9', 13.2483502, 77.7134377, null, null],
  ['p10', 28.6529982, 77.1890227, null, null],
  ['p11', 18.5072618, 73.8056676, null, null],
  ['p12', 15.5201532, 73.7659422, 'North Goa', null],
  ['p13', 19.1172495, 72.833968, null, null],
  ['p14', 28.6529982, 77.1890227, null, null],
  ['p15', 12.9320495, 77.6842915, null, 'Bellandur'],
  ['p16', 28.4232478, 77.0804487, null, null],
  ['p17', 12.9957428, 77.7579489, null, null],
  ['p18', 12.9454955, 80.2574692, null, 'Neelankarai'],
  ['p19', 18.4894205, 73.821347, null, null],
  ['p20', 26.9128913, 75.8086258, null, null],
  ['p21', 17.4308362, 78.4102882, null, null],
  ['p22', 28.6158874, 77.0224342, null, null],
  ['p23', 22.590425, 88.41692, null, null],
  ['p24', 15.5981002, 73.7721529, 'North Goa', null],
  ['p25', 28.5355, 77.391, null, null], // city-centre fallback (see header)
  ['p26', 26.9096783, 75.7812494, null, null],
  ['p27', 17.4408924, 78.3916304, null, null],
  ['p28', 19.2298129, 72.8471376, null, null],
  ['p29', 12.9357366, 77.624081, null, null],
  ['p30', 28.7125567, 77.2144044, null, null],
  ['p31', 23.0856303, 72.592206, null, null],
  ['p32', 18.5703877, 73.9133336, null, null],
  ['p33', 10.0076837, 76.36403, null, null],
  ['p34', 18.9988405, 72.8170327, null, null],
  ['p35', 26.8611743, 81.0039196, null, null],
  ['p36', 12.9666144, 79.9458077, null, null],
];

const STAYS: [string, number, number, string | null, string | null][] = [
  ['s1', 15.5180748, 73.7629238, 'North Goa', null],
  ['s2', 32.2551582, 77.1765927, null, null],
  ['s3', 24.5696218, 73.6721833, null, null],
  ['s4', 12.42149, 75.7387543, 'Madikeri', null],
  ['s5', 19.0606629, 72.8546797, null, null],
  ['s6', 9.4981, 76.3388, 'Alappuzha', null], // city-centre fallback (see header)
  ['s7', 26.9157, 70.9083, null, null], // city-centre fallback (see header)
  ['s8', 27.041, 88.2663, null, null], // city-centre fallback (see header)
  ['s9', 30.1299222, 78.3193486, null, null],
  ['s10', 31.1047906, 77.1752833, null, null],
  ['s11', 10.027941, 77.0450706, null, null],
  ['s12', 11.4034171, 76.6916789, null, null],
  ['s13', 26.2780915, 73.0107775, null, 'Sardarpura'],
  ['s14', 25.2890417, 83.0069736, null, null],
  ['s15', 17.9640703, 73.662466, null, null],
  ['s16', 31.6312726, 74.8742534, null, 'Hall Bazaar'],
];

async function main() {
  await sql`ALTER TABLE properties ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION`;
  await sql`ALTER TABLE properties ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION`;
  await sql`ALTER TABLE stays ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION`;
  await sql`ALTER TABLE stays ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION`;
  await sql`ALTER TABLE products ADD COLUMN IF NOT EXISTS locality TEXT`;
  console.log('ddl: ok');

  for (const [id, lat, lng, city, locality] of PROPS) {
    await sql`UPDATE properties SET lat = ${lat}, lng = ${lng},
      city = COALESCE(${city}, city), locality = COALESCE(${locality}, locality)
      WHERE id = ${id}`;
  }
  for (const [id, lat, lng, city, area] of STAYS) {
    await sql`UPDATE stays SET lat = ${lat}, lng = ${lng},
      city = COALESCE(${city}, city), area = COALESCE(${area}, area)
      WHERE id = ${id}`;
  }
  // Seller renames (city-mismatched names only): m15 Delhi, m23 Jaipur.
  await sql`UPDATE products SET seller = 'TechHub' WHERE id IN ('m15', 'm23')`;
  console.log('backfill: ok');

  const checks = await sql`
    SELECT 'properties_with_coords' AS t, count(*)::int AS n FROM properties WHERE lat IS NOT NULL AND lng IS NOT NULL
    UNION ALL SELECT 'stays_with_coords', count(*)::int FROM stays WHERE lat IS NOT NULL AND lng IS NOT NULL
    UNION ALL SELECT 'properties', count(*)::int FROM properties
    UNION ALL SELECT 'products', count(*)::int FROM products
    UNION ALL SELECT 'stays', count(*)::int FROM stays
    UNION ALL SELECT 'blog_posts', count(*)::int FROM blog_posts`;
  for (const row of checks as { t: string; n: number }[]) console.log(`  ${row.t}: ${row.n}`);
  const got = (t: string) => (checks as { t: string; n: number }[]).find((r) => r.t === t)?.n;
  if (got('properties_with_coords') !== 36 || got('stays_with_coords') !== 16) {
    console.error('MISMATCH: not all rows have coordinates');
    process.exit(1);
  }
  if (got('properties') !== 36 || got('products') !== 30 || got('stays') !== 16 || got('blog_posts') !== 6) {
    console.error('MISMATCH: row counts changed — investigate before proceeding');
    process.exit(1);
  }
  console.log('locations backfill: ok — 36/36 properties, 16/16 stays with coords; counts unchanged');
}

main().catch((e) => {
  console.error('backfill failed:', e instanceof Error ? e.message : 'unknown error');
  process.exit(1);
});
