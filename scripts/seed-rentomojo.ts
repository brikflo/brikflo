// Seed script — creates the rentomojo_listings table (idempotent DDL) and
// seeds it from src/lib/rentomojo-schema.sql. Run:
//   npx tsx scripts/seed-rentomojo.ts
// Reads DATABASE_URL_UNPOOLED (preferred — the pooled URL stalls from this
// sandbox) or DATABASE_URL from .env.local / the environment.
// NEVER prints the connection string. Safe to re-run: seed rows are
// inserted with ON CONFLICT (slug) DO NOTHING, so a second run changes
// nothing. All seed rents are INDICATIVE and labelled as such in the UI.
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

const sql = neon(conn, { fetchOptions: { cache: 'no-store' } });

async function main() {
  // The Neon HTTP driver takes one statement per call, so split the file
  // into individual statements (the schema file keeps one statement per
  // `;` + newline, with no `;` inside comments or string literals).
  const schema = fs.readFileSync(path.join(root, 'src/lib/rentomojo-schema.sql'), 'utf8');
  const statements = schema.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean);
  for (const stmt of statements) {
    await sql.query(stmt, []);
  }
  console.log(`rentomojo schema: ok (${statements.length} statements)`);

  const [countRows] = await sql`SELECT count(*)::int AS total FROM rentomojo_listings`;
  const [activeRows] = await sql`SELECT count(*)::int AS total FROM rentomojo_listings WHERE is_active = true`;
  const catRows = await sql`
    SELECT category, count(*)::int AS total FROM rentomojo_listings
    GROUP BY category ORDER BY category`;
  console.log(`rentomojo_listings: ${Number(countRows.total ?? 0)} rows (${Number(activeRows.total ?? 0)} active)`);
  for (const r of catRows as { category: string; total: number }[]) {
    console.log(`  ${r.category}: ${r.total}`);
  }
}

main().catch((err: unknown) => {
  console.error('seed-rentomojo failed:', err instanceof Error ? err.message : 'unknown error');
  process.exit(1);
});
