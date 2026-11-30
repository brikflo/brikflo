// Square Yards migration — applies the DDL for the gated import pipeline
// (feature/squareyards-import). Run: `npx tsx scripts/squareyards-migrate.ts`
// Reads the DDL from src/lib/schema.sql (single source of truth) and runs
// only the statements that mention the new columns / Square Yards, so it is
// safe to re-run. Uses DATABASE_URL_UNPOOLED (preferred — the pooled URL
// stalls from this sandbox) or DATABASE_URL from .env.local / the
// environment. NEVER prints the connection string.
//
// DO NOT RUN against live Neon until the Square Yards licence proof is
// verified — see docs/SQUAREYARDS_IMPORT.md. This script imports NO data;
// it only adds columns, the dedupe index, and widens the `source` CHECK
// on `properties` from ('seed','user') to ('seed','user','squareyards').
//
// Idempotency: ADD COLUMN IF NOT EXISTS / CREATE UNIQUE INDEX IF NOT
// EXISTS are native no-ops on re-run. The CHECK widening is guarded in
// code: it drops + re-adds the constraint only when a `source` CHECK
// exists that does not yet mention 'squareyards'.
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

const NEW_SOURCE_CHECK = "CHECK (source IN ('seed','user','squareyards'))";

async function main() {
  const schema = fs.readFileSync(path.join(root, 'src/lib/schema.sql'), 'utf8');
  const statements = schema
    .split(/;\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    // NOTE: verified_projects has its own unrelated source_url column, so
    // the match must also mention the properties table.
    .filter((s) => s.includes('properties') &&
      (s.includes('source_url') || s.includes('source_listing_id') || s.includes('squareyards')));
  if (statements.length === 0) {
    console.error('No Square Yards statements found in schema.sql — is the append missing?');
    process.exit(1);
  }
  for (const stmt of statements) {
    await sql.query(stmt, []);
    console.log('ok:', stmt.split('\n')[0].slice(0, 100));
  }

  // Widen the `source` CHECK on existing databases (fresh databases get it
  // from the CREATE TABLE in schema.sql). The auto-generated name for the
  // inline CHECK is properties_source_check, but match by definition so a
  // renamed constraint is handled too.
  const existing = (await sql.query(
    `SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
     WHERE conrelid = 'properties'::regclass AND contype = 'c'
     AND pg_get_constraintdef(oid) LIKE '%source%'`,
    [],
  )) as { conname: string; def: string }[];
  const check = existing[0];
  if (check && check.def.includes('squareyards')) {
    console.log('ok: source CHECK already admits squareyards:', check.conname);
  } else {
    if (check) {
      await sql.query(`ALTER TABLE properties DROP CONSTRAINT ${check.conname}`, []);
      console.log('dropped outdated CHECK:', check.conname);
    }
    await sql.query(
      `ALTER TABLE properties ADD CONSTRAINT properties_source_check ${NEW_SOURCE_CHECK}`,
      [],
    );
    console.log('ok: source CHECK widened to', NEW_SOURCE_CHECK);
  }
  console.log('Square Yards migration complete. No data imported. The import endpoint stays');
  console.log('disabled until SQUAREYARDS_LICENSED=true (see docs/SQUAREYARDS_IMPORT.md).');
}

main().catch((err) => {
  console.error('Migration failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
