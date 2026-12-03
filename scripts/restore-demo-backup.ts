// Restore the demo listings deleted on 30 Nov 2026 from the JSON backups.
// Run: `npx tsx scripts/restore-demo-backup.ts` (or `npm run restore-demo`).
// Reads DATABASE_URL_UNPOOLED (preferred) or DATABASE_URL from .env.local / env,
// exactly like scripts/seed.ts. NEVER prints the connection string.
// Idempotent: INSERT ... ON CONFLICT DO NOTHING, so a second run changes nothing.
// Does NOT touch verified_projects, rentomojo_listings, advertisements,
// india_localities, audit_log, reports, settings.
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

const sql = neon(conn);

const BACKUPS = [
  path.join(root, '..', 'goals', 'brikflo-super-app-build', 'hidden_files', 'seed-data-backup-2026-11-30.json'),
  path.join(root, '..', 'goals', 'brikflo-super-app-build', 'hidden_files', 'leftovers-backup-2026-11-30.json'),
];

// Parent tables before child tables (rooms/bookings reference stays; notifications reference users).
const TABLE_ORDER = [
  'properties', 'products', 'stays', 'rooms', 'blog_posts', 'coupons',
  'users', 'notifications', 'bookings', 'enquiries',
];
const CONFLICT_TARGET: Record<string, string> = {
  coupons: 'code',
};

type ColInfo = { column_name: string; data_type: string; udt_name: string };

async function realColumns(table: string): Promise<Map<string, ColInfo>> {
  const rows = (await sql.query(
    `SELECT column_name, data_type, udt_name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1`,
    [table],
  )) as ColInfo[];
  return new Map(rows.map((r) => [r.column_name, r]));
}

function encodeValue(col: ColInfo, value: unknown): unknown {
  if (value === null || value === undefined) return null;
  const isJson = col.data_type === 'json' || col.data_type === 'jsonb';
  if (isJson && (typeof value === 'object')) return JSON.stringify(value);
  return value;
}

async function main() {
  const failures: { table: string; id: string; error: string }[] = [];
  const summary: { table: string; inserted: number; skipped: number; total: number }[] = [];

  for (const backupPath of BACKUPS) {
    if (!fs.existsSync(backupPath)) {
      console.error(`Backup file missing: ${backupPath}`);
      process.exit(1);
    }
    const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8')) as {
      backed_up_at?: string;
      tables: Record<string, { count: number; rows: Record<string, unknown>[] }>;
    };
    console.log(`backup: ${path.basename(backupPath)} (backed up ${backup.backed_up_at ?? 'unknown'})`);

    const tables = Object.keys(backup.tables).sort(
      (a, b) => TABLE_ORDER.indexOf(a) - TABLE_ORDER.indexOf(b),
    );
    for (const table of tables) {
      const { rows } = backup.tables[table];
      if (rows.length === 0) {
        console.log(`  ${table}: 0 rows in backup, skipping`);
        summary.push({ table, inserted: 0, skipped: 0, total: 0 });
        continue;
      }
      const cols = await realColumns(table);
      if (cols.size === 0) {
        console.error(`  ${table}: table does not exist in DB — all ${rows.length} rows SKIPPED`);
        failures.push({ table, id: '*', error: 'table does not exist' });
        summary.push({ table, inserted: 0, skipped: rows.length, total: rows.length });
        continue;
      }
      const conflict = CONFLICT_TARGET[table] ?? 'id';
      if (!cols.has(conflict)) {
        console.error(`  ${table}: no conflict column "${conflict}" — all ${rows.length} rows SKIPPED`);
        failures.push({ table, id: '*', error: `no conflict column ${conflict}` });
        summary.push({ table, inserted: 0, skipped: rows.length, total: rows.length });
        continue;
      }
      let inserted = 0;
      let skipped = 0;
      for (const row of rows) {
        // Intersect row keys with real columns so schema drift cannot break the insert.
        const keys = Object.keys(row).filter((k) => cols.has(k));
        if (!keys.includes(conflict)) {
          console.error(`  ${table}: row missing conflict key "${conflict}" — skipped: ${JSON.stringify(row).slice(0, 120)}`);
          failures.push({ table, id: String(row.id ?? row.code ?? '?'), error: 'missing conflict key' });
          skipped++;
          continue;
        }
        const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
        const quoted = keys.map((k) => `"${k}"`).join(', ');
        const text = `INSERT INTO "${table}" (${quoted}) VALUES (${placeholders}) ON CONFLICT ("${conflict}") DO NOTHING RETURNING "${conflict}"`;
        const params = keys.map((k) => encodeValue(cols.get(k)!, row[k]));
        try {
          const res = (await sql.query(text, params)) as Record<string, unknown>[];
          if (res.length > 0) inserted++;
          else skipped++;
        } catch (e) {
          const msg = e instanceof Error ? e.message : 'unknown error';
          console.error(`  ${table}: FAILED row ${String(row[conflict])}: ${msg}`);
          failures.push({ table, id: String(row[conflict]), error: msg });
          skipped++;
        }
      }
      console.log(`  ${table}: inserted ${inserted}, skipped ${skipped} (of ${rows.length})`);
      summary.push({ table, inserted, skipped, total: rows.length });
    }
  }

  // Final count check.
  console.log('final counts:');
  const checkTables = [
    'properties', 'products', 'stays', 'rooms', 'blog_posts', 'coupons',
    'users', 'notifications', 'bookings', 'enquiries',
  ];
  const expected: Record<string, number> = {
    properties: 36, products: 30, stays: 16, rooms: 32, blog_posts: 6,
    coupons: 1, users: 5, notifications: 4, bookings: 1, enquiries: 1,
  };
  let bad = false;
  for (const t of checkTables) {
    const r = (await sql.query(`SELECT count(*)::int AS n FROM "${t}"`, [])) as { n: number }[];
    const n = r[0]?.n ?? -1;
    const mark = n === expected[t] ? 'ok' : 'MISMATCH';
    if (mark === 'MISMATCH') bad = true;
    console.log(`  ${t}: ${n} (expected ${expected[t]}) ${mark}`);
  }
  // Untouched tables must not have moved.
  const untouched = (await sql.query(
    `SELECT 'verified_projects' AS t, count(*)::int AS n FROM verified_projects
     UNION ALL SELECT 'rentomojo_listings', count(*)::int FROM rentomojo_listings
     UNION ALL SELECT 'advertisements', count(*)::int FROM advertisements
     UNION ALL SELECT 'india_localities', count(*)::int FROM india_localities`,
    [],
  )) as { t: string; n: number }[];
  for (const row of untouched) console.log(`  ${row.t} (untouched): ${row.n}`);

  if (failures.length > 0) {
    console.error(`restore finished WITH ${failures.length} failed/skipped rows:`);
    for (const f of failures) console.error(`  ${f.table} ${f.id}: ${f.error}`);
  }
  if (bad) {
    console.error('restore: count mismatch — see above');
    process.exit(1);
  }
  console.log('restore: ok — all counts match');
}

main().catch((e) => {
  console.error('restore failed:', e instanceof Error ? e.message : 'unknown error');
  process.exit(1);
});
