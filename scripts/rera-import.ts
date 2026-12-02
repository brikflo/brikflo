// Imports free public RERA project lists into verified_projects.
// Run: `npx tsx scripts/rera-import.ts --file /tmp/rera-data/maharera-registered-projects.csv --state MH --source maharera --source-url https://askrera.com/data/maharera-registered-projects/ [--limit 300] [--dry-run]`
// Rows dedupe on (state, rera_id) via ON CONFLICT DO NOTHING.
// RERA records carry NO sale price and NO photo: this script never
// invents one. Rows dedupe on the id (='<STATE>-<rera_id>', the PK),
// which is exactly equivalent to (state, rera_id) since the id is
// derived deterministically from those two columns.
// NOTE (30 Nov 2026): the live verified_projects table was already
// created (shared Neon DB) with a slightly different shape than the
// schema.sql append — it has NOT NULL + '' defaults on district,
// taluka, locality, promoter_name, project_type, status, an extra
// created_at TIMESTAMPTZ DEFAULT now(), and NO UNIQUE(state, rera_id)
// (only the PK on id). The import therefore coalesces those text
// columns to '' instead of NULL and conflicts on (id). The schema.sql
// append in this branch documents the intended shape; do not "fix" the
// live table by dropping columns — reconcile with the table's owner.
// Metro districts are imported first so the UI worker can build against
// live metro rows even from a partial run.
// Uses DATABASE_URL_UNPOOLED (preferred) or DATABASE_URL from .env.local.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

// ------------------------------------------------------------------ config
// Metro districts first, in priority order, per state. Anything not listed
// still imports, after the metros.
const METRO_DISTRICTS: Record<string, string[]> = {
  MH: ['Mumbai Suburban', 'Mumbai City', 'Thane', 'Pune', 'Raigarh', 'Raigad', 'Nagpur', 'Nashik', 'Palghar'],
  TN: ['Chennai', 'Kancheepuram', 'Chengalpattu', 'Tiruvallur', 'Coimbatore'],
  UP: ['Gautam Buddha Nagar', 'Lucknow', 'Ghaziabad'],
  HR: ['Gurugram', 'Gurgaon', 'Faridabad'],
  GJ: ['Ahmedabad', 'Surat', 'Vadodara'],
  KA: ['Bengaluru Urban', 'Bangalore Urban', 'Bengaluru', 'Bangalore'],
  WB: ['Kolkata', 'North 24 Parganas', 'South 24 Parganas', 'Howrah'],
  DL: ['New Delhi', 'Delhi', 'South Delhi', 'South West Delhi'],
  TG: ['Hyderabad', 'Rangareddy', 'Medchal-Malkajgiri'],
  RJ: ['Jaipur', 'Jodhpur'],
  MP: ['Indore', 'Bhopal'],
  KL: ['Ernakulam', 'Thiruvananthapuram', 'Kochi'],
};

const BATCH = 250;

type SqlFn = NeonQueryFunction<false, false>;

interface Args {
  file: string;
  state: string;
  source: string;
  sourceUrl: string;
  limit: number;
  dryRun: boolean;
}

function parseArgs(): Args {
  const a = process.argv.slice(2);
  const get = (name: string): string | undefined => {
    const i = a.indexOf(name);
    return i >= 0 && i + 1 < a.length ? a[i + 1] : undefined;
  };
  const file = get('--file');
  const state = get('--state');
  const source = get('--source');
  if (!file || !state || !source) {
    console.error('usage: npx tsx scripts/rera-import.ts --file <csv> --state <MH|TN|...> --source <slug> [--source-url <url>] [--limit N] [--dry-run]');
    process.exit(1);
  }
  return {
    file,
    state: state.toUpperCase(),
    source,
    sourceUrl: get('--source-url') ?? '',
    limit: Number(get('--limit') ?? '0') || 0,
    dryRun: a.includes('--dry-run'),
  };
}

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

// ------------------------------------------------------------ CSV parsing
// Minimal RFC-4180 parser (quoted fields, embedded commas/newlines,
// doubled quotes). No dependency; handles the 7.5 MB MahaRERA file.
function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let cur: string[] = [];
  let field = '';
  let inQuotes = false;
  // Strip BOM.
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      cur.push(field); field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      cur.push(field); field = '';
      rows.push(cur); cur = [];
    } else field += c;
  }
  if (field !== '' || cur.length > 0) { cur.push(field); rows.push(cur); }
  const nonEmpty = rows.filter((r) => r.some((c) => c.trim() !== ''));
  if (nonEmpty.length === 0) return [];
  // Normalise headers: lowercase, underscores -> spaces, collapse spaces,
  // so 'rera_registration_number' and 'rera_id' both match the aliases.
  const header = nonEmpty[0].map((h) => h.trim().toLowerCase().replace(/[_]+/g, ' ').replace(/\s+/g, ' '));
  return nonEmpty.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    header.forEach((h, i) => { obj[h] = (r[i] ?? '').trim(); });
    return obj;
  });
}

// ------------------------------------------------------------- normalising
const norm = (v: string | undefined): string | null => {
  const s = (v ?? '').trim();
  return s === '' ? null : s;
};

function parseDate(v: string | undefined): string | null {
  const s = (v ?? '').trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}

function parseIntOrNull(v: string | undefined): number | null {
  const s = (v ?? '').replace(/[, ]/g, '').trim();
  if (!/^\d+$/.test(s)) return null;
  const n = parseInt(s, 10);
  return Number.isSafeInteger(n) ? n : null;
}

function parsePincode(v: string | undefined): string | null {
  const s = (v ?? '').trim();
  return /^\d{6}$/.test(s) ? s : null;
}

interface ProjectRow {
  id: string;
  state: string;
  district: string | null;
  taluka: string | null;
  locality: string | null;
  pincode: string | null;
  reraId: string;
  projectName: string;
  promoterName: string | null;
  projectType: string | null;
  status: string | null;
  registrationDate: string | null;
  proposedCompletion: string | null;
  totalUnits: number | null;
}

// Header-name matching, so other states' CSVs work without a new parser:
// pick the first header that matches any alias in each group. Headers are
// normalised in parseCsv (underscores -> spaces), so aliases are
// normalised the same way before comparing.
function pick(r: Record<string, string>, aliases: string[]): string | undefined {
  const normAlias = (s: string): string => s.toLowerCase().replace(/[_]+/g, ' ').replace(/\s+/g, ' ');
  for (const a of aliases) {
    const na = normAlias(a);
    if (r[na] !== undefined && r[na] !== '') return r[na];
    // Also try headers containing the alias (e.g. 'registration no.').
    const hit = Object.keys(r).find((k) => k.includes(na));
    if (hit && r[hit] !== '') return r[hit];
  }
  return undefined;
}

function toProjectRow(r: Record<string, string>, state: string): ProjectRow | null {
  const reraId = norm(pick(r, ['rera_id', 'registration no', 'reg no', 'rera no', 'registration number', 'project registration no']));
  const projectName = norm(pick(r, ['project_name', 'project name', 'name of project', 'project']));
  if (!reraId || !projectName) return null;
  const district = norm(pick(r, ['district']));
  const taluka = norm(pick(r, ['taluka', 'taluk', 'sub-district']));
  // Some mirrors write 'not captured' for a missing district — that is a
  // missing value, not a place.
  const cleanDistrict = district && district.toLowerCase() === 'not captured' ? null : district;
  return {
    id: `${state}-${reraId}`,
    state,
    district: cleanDistrict,
    taluka,
    // Locality: prefer an explicit locality/location column when the
    // source gives one (e.g. HRERA sector addresses); fall back to the
    // taluka, which is the finest geography most RERA lists give
    // (e.g. Kurla, Borivali in Mumbai) — so city search keeps working.
    locality: norm(pick(r, ['locality', 'location', 'area'])) ?? taluka,
    pincode: parsePincode(pick(r, ['pincode', 'pin code', 'pin'])),
    reraId,
    projectName,
    promoterName: norm(pick(r, ['promoter_name', 'promoter name', 'name of promoter', 'promoter', 'applicant'])),
    projectType: norm(pick(r, ['project_type', 'project type', 'type', 'category'])),
    status: norm(pick(r, ['status'])),
    registrationDate: parseDate(pick(r, ['registration_date', 'registration date', 'date of registration', 'registered on'])),
    proposedCompletion: parseDate(pick(r, ['proposed_completion', 'proposed completion', 'declared completion', 'completion date', 'project completion date', 'expected completion'])),
    totalUnits: parseIntOrNull(pick(r, ['total_units', 'total units', 'no of units', 'number of units', 'units'])),
  };
}

function metroRank(state: string, district: string | null): number {
  const list = METRO_DISTRICTS[state] ?? [];
  if (!district) return list.length + 1;
  const i = list.findIndex((d) => d.toLowerCase() === district.toLowerCase());
  return i >= 0 ? i : list.length + 1;
}

// ------------------------------------------------------- importable core
// The admin sync route (/api/admin/verified-projects/sync) imports these
// so the weekly cron + admin button can re-run the free CSV sync
// in-process. The CLI below is a thin wrapper over the same functions.

export interface CsvSyncResult {
  usable: number;
  skipped: number;
  alreadyPresent: number;
  inserted: number;
  remaining: number;
  totalForSource: number;
}

/** Parse + dedupe + metro-sort a RERA CSV into importable rows. */
export function parseReraCsv(csvText: string, state: string): { rows: ProjectRow[]; skipped: number } {
  const parsed = parseCsv(csvText);
  const seen = new Set<string>();
  const rows: ProjectRow[] = [];
  let skipped = 0;
  for (const r of parsed) {
    const row = toProjectRow(r, state);
    if (!row) { skipped++; continue; }
    if (seen.has(row.id)) { skipped++; continue; }
    seen.add(row.id);
    rows.push(row);
  }
  // Metro districts first, then the rest (stable within each group).
  rows.sort((a, b) => metroRank(state, a.district) - metroRank(state, b.district));
  return { rows, skipped };
}

const VP_COLS = ['id', 'state', 'district', 'taluka', 'locality', 'pincode', 'rera_id', 'project_name', 'promoter_name', 'project_type', 'status', 'registration_date', 'proposed_completion', 'total_units', 'source', 'source_url'];

/** Batch-insert rows (ON CONFLICT DO NOTHING). Returns sent/inserted/total. */
export async function insertProjectRows(
  sql: SqlFn,
  rows: ProjectRow[],
  source: string,
  sourceUrl: string | null,
): Promise<{ sent: number; inserted: number; totalForSource: number }> {
  const before = (await sql`SELECT count(*)::int AS n FROM verified_projects WHERE source = ${source}`) as { n: number }[];
  const beforeTotal = before[0]?.n ?? 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    const placeholders: string[] = [];
    const params: unknown[] = [];
    batch.forEach((r, bi) => {
      // Live table is NOT NULL on these text columns (default '') — never
      // send NULL for them; '' means "not stated by the source".
      const vals = [r.id, r.state, r.district ?? '', r.taluka ?? '', r.locality ?? '', r.pincode, r.reraId, r.projectName, r.promoterName ?? '', r.projectType ?? '', r.status ?? '', r.registrationDate, r.proposedCompletion, r.totalUnits, source, sourceUrl || null];
      const base = bi * vals.length;
      placeholders.push(`(${vals.map((_, vi) => `$${base + vi + 1}`).join(', ')})`);
      params.push(...vals);
    });
    const q = `INSERT INTO verified_projects (${VP_COLS.join(', ')}) VALUES ${placeholders.join(', ')} ON CONFLICT (id) DO NOTHING`;
    await sql.query(q, params);
    if ((i / BATCH + 1) % 10 === 0 || i + BATCH >= rows.length) {
      console.log(`  ... ${Math.min(i + BATCH, rows.length)}/${rows.length} rows sent`);
    }
  }
  const after = (await sql`SELECT count(*)::int AS n FROM verified_projects WHERE source = ${source}`) as { n: number }[];
  const afterTotal = after[0]?.n ?? 0;
  return { sent: rows.length, inserted: afterTotal - beforeTotal, totalForSource: afterTotal };
}

export async function updateSyncState(sql: SqlFn, source: string, total: number, note: string): Promise<void> {
  await sql`
    INSERT INTO rera_sync_state (source, last_sync_at, records_total, credit_used, credit_limit, notes)
    VALUES (${source}, now(), ${total}, 0, 0, ${note})
    ON CONFLICT (source) DO UPDATE SET last_sync_at = now(), records_total = EXCLUDED.records_total, notes = EXCLUDED.notes`;
}

/**
 * Missing-only snapshot sync for a route handler / cron: parse the CSV,
 * keep only ids not already stored for this source, insert at most
 * `maxNew` of them (default 5000 — keeps one serverless invocation short),
 * and report what is left for the next run. Robust to the source file
 * being regenerated or reordered between runs, because it keys on ids,
 * not on row positions.
 */
export async function syncCsvSnapshot(
  sql: SqlFn,
  opts: { csvText: string; state: string; source: string; sourceUrl: string; maxNew?: number },
): Promise<CsvSyncResult> {
  const maxNew = opts.maxNew ?? 5000;
  const { rows, skipped } = parseReraCsv(opts.csvText, opts.state);
  const existing = (await sql`SELECT id FROM verified_projects WHERE source = ${opts.source}`) as { id: string }[];
  const have = new Set(existing.map((r) => r.id));
  const missing = rows.filter((r) => !have.has(r.id));
  const work = missing.slice(0, maxNew);
  const res = await insertProjectRows(sql, work, opts.source, opts.sourceUrl || null);
  await updateSyncState(sql, opts.source, res.totalForSource,
    `state=${opts.state}; snapshot sync; usable=${rows.length}; inserted=${res.inserted}; remaining=${missing.length - work.length}`);
  return {
    usable: rows.length,
    skipped,
    alreadyPresent: rows.length - missing.length,
    inserted: res.inserted,
    remaining: missing.length - work.length,
    totalForSource: res.totalForSource,
  };
}

// -------------------------------------------------------------------- main
async function main() {
  const args = parseArgs();
  const t0 = Date.now();
  const raw = fs.readFileSync(args.file, 'utf8');
  const { rows, skipped } = parseReraCsv(raw, args.state);
  console.log(`file: ${args.file} — ${rows.length + skipped} data rows`);
  const metros = METRO_DISTRICTS[args.state] ?? [];
  const metroCount = rows.filter((r) => metroRank(args.state, r.district) < metros.length + 1).length;
  console.log(`parsed: ${rows.length} usable (${metroCount} metro-district), skipped: ${skipped} (missing id/name or duplicate)`);
  const work = args.limit > 0 ? rows.slice(0, args.limit) : rows;
  console.log(`importing: ${work.length}${args.limit > 0 ? ` (limit ${args.limit})` : ''}${args.dryRun ? ' — DRY RUN, no writes' : ''}`);
  if (args.dryRun) {
    console.log('sample:', JSON.stringify(work.slice(0, 2), null, 2));
    return;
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

  const res = await insertProjectRows(sql, work, args.source, args.sourceUrl || null);
  console.log(`source ${args.source}: ${res.totalForSource - res.inserted} -> ${res.totalForSource} rows (inserted this run: ${res.inserted}, sent: ${res.sent})`);
  await updateSyncState(sql, args.source, res.totalForSource,
    `state=${args.state}; file=${path.basename(args.file)}; sent=${res.sent}; inserted=${res.inserted}`);
  console.log(`rera_sync_state updated for ${args.source} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

// Only run the CLI when this file is executed directly — route handlers
// import the functions above and must not trigger an import on load.
if (process.argv[1]?.endsWith('rera-import.ts')) {
  main().catch((e) => {
    console.error('import failed:', e instanceof Error ? e.message : 'unknown error');
    process.exit(1);
  });
}
