// Creates the india_localities table (pan-India localities + pincodes,
// feature/india-localities-pincodes). Run: `npx tsx scripts/india-localities-migrate.ts`
// Reads the DDL from src/lib/schema.sql (single source of truth) and runs
// only the statements that mention india_localities, so it is safe to
// re-run. Uses DATABASE_URL_UNPOOLED (preferred — the pooled URL stalls
// from this sandbox) or DATABASE_URL from .env.local / the environment.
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
  const schema = fs.readFileSync(path.join(root, 'src/lib/schema.sql'), 'utf8');
  const statements = schema
    .split(/;\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((s) => s.includes('india_localities'));
  if (statements.length === 0) {
    console.error('No india_localities statements found in schema.sql — is the append missing?');
    process.exit(1);
  }
  for (const stmt of statements) {
    await sql.query(stmt, []);
  }
  console.log(`migrate: ok (${statements.length} statements)`);
  const check = (await sql`SELECT count(*)::int AS n FROM india_localities`) as { n: number }[];
  console.log(`  india_localities: ${check[0]?.n ?? 0}`);
}

main().catch((e) => {
  console.error('migrate failed:', e instanceof Error ? e.message : 'unknown error');
  process.exit(1);
});
