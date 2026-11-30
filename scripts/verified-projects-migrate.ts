// Creates the verified_projects + rera_sync_state tables (real property
// data, feature/real-property-data). Run: `npx tsx scripts/verified-projects-migrate.ts`
// Reads the DDL from src/lib/schema.sql (single source of truth) and runs
// only the statements that mention those two tables, so it is safe to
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
    .filter((s) => s.includes('verified_projects') || s.includes('rera_sync_state'));
  if (statements.length === 0) {
    console.error('No verified_projects / rera_sync_state statements found in schema.sql — is the append missing?');
    process.exit(1);
  }
  for (const stmt of statements) {
    await sql.query(stmt, []);
  }
  console.log(`migrate: ok (${statements.length} statements)`);
  const check = await sql`
    SELECT 'verified_projects' AS t, count(*)::int AS n FROM verified_projects
    UNION ALL SELECT 'rera_sync_state', count(*)::int FROM rera_sync_state
    ORDER BY 1`;
  for (const row of check as { t: string; n: number }[]) {
    console.log(`  ${row.t}: ${row.n}`);
  }
}

main().catch((e) => {
  console.error('migrate failed:', e instanceof Error ? e.message : 'unknown error');
  process.exit(1);
});
