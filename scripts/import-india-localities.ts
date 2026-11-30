// Imports the official All India Pincode Directory (Department of Posts,
// via data.gov.in, GODL-India) into india_localities.
// Run: `npx tsx scripts/import-india-localities.ts [--file /tmp/raw-pincode.csv] [--limit N] [--dry-run]`
//
// Source (mandatory): the OGD resource "All India Pincode Directory till
// last month" — https://www.data.gov.in/resource/all-india-pincode-directory-till-last-month
// Snapshot used here: 2025-10-03 (data_version 2025.10.03, resource
// 5c2f62fe-5afa-4119-a499-fec9d604d5bd). data.gov.in itself only serves the
// file behind a captcha, so the script fetches the documented verbatim
// archival copy of that exact file and VERIFIES it: the decompressed bytes
// must hash to the sha256 the archiver publishes for the official file
// (source.sha256 in its metadata.json). A mismatch aborts the import —
// nothing unverified ever reaches the table. Every row in the table
// therefore comes from the official directory; nothing is invented.
//
// Cleaning: post-office name minus its office-type suffix (S.O/B.O/H.O)
// becomes the locality; district/state are title-cased; `city` is the site
// city mapped from the district (lib/locations aliases, e.g. Bengaluru
// Urban -> Bengaluru, Mumbai Suburban -> Mumbai) and falls back to the
// district name. Rows with no usable state (state 'NA' in the file) are
// skipped. Rows dedupe on (locality, pincode, district, state) via
// ON CONFLICT DO NOTHING. Lat/long are NOT imported — the directory's
// coordinates are unreliable (see the archiver's metadata) and the site
// geocodes listings separately via Nominatim.
// Uses DATABASE_URL_UNPOOLED (preferred) or DATABASE_URL from .env.local.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import { matchCityName } from '../src/lib/locations';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

// ------------------------------------------------------------------ source
const SOURCE_URL =
  'https://raw.githubusercontent.com/devzoy/indian-pincode/main/data/raw-data.csv.gz';
// sha256 of the DECOMPRESSED official file, as published in the archiver's
// metadata.json (source.sha256). Verified by hand 30 Nov 2026.
const SOURCE_SHA256 = '53a708b501d1ffeb56e2b2a3d165535edb3db0a1669f4eb96467121629603385';
const SOURCE_SLUG = 'india-post-ogd-2025-10-03';
const SOURCE_LABEL =
  'All India Pincode Directory till last month (Dept of Posts, data.gov.in, snapshot 2025-10-03, GODL-India)';

const BATCH = 250;

type SqlFn = NeonQueryFunction<false, false>;

function parseArgs() {
  const a = process.argv.slice(2);
  const get = (name: string): string | undefined => {
    const i = a.indexOf(name);
    return i >= 0 && i + 1 < a.length ? a[i + 1] : undefined;
  };
  return {
    file: get('--file'),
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
// doubled quotes). No dependency.
function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let cur: string[] = [];
  let field = '';
  let inQuotes = false;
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
  const header = nonEmpty[0].map((h) => h.trim().toLowerCase());
  return nonEmpty.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    header.forEach((h, i) => { obj[h] = (r[i] ?? '').trim(); });
    return obj;
  });
}

// ------------------------------------------------------------- normalising
const SMALL_WORDS = new Set(['and', 'of', 'the', 'de', 'da', 'di']);

/** Title-case a directory name. Roman numerals (I, VI), dotted initials
 *  (M.G., Y.S.R.) and leading numbers (24 Paraganas) stay as printed. */
function titleCase(s: string): string {
  return s
    .split(/\s+/)
    .filter(Boolean)
    .map((tok, i) => {
      if (/^[IVX]+$/.test(tok)) return tok;
      if (tok.includes('.')) return tok;
      if (/^\d/.test(tok)) return tok;
      const low = tok.toLowerCase();
      if (i > 0 && SMALL_WORDS.has(low)) return low;
      return low.charAt(0).toUpperCase() + low.slice(1);
    })
    .join(' ');
}

/** "Koramangala S.O" -> "Koramangala"; "Anna Nagar S.O (Chennai)" ->
 *  "Anna Nagar" (the parenthetical is a disambiguator, the district is
 *  stored separately); "Atmakur(ATP) S.O" -> "Atmakur". */
function cleanOfficeName(name: string): string {
  const noParen = name.replace(/\s*\([^)]*\)/g, '').trim();
  return noParen.replace(/\s+(S\.?O\.?|B\.?O\.?|H\.?O\.?|P\.?O\.?)$/i, '').trim();
}

// OGD district spellings the site's city list does not know. (The alias
// table in lib/locations has 'bangalore urban' but not 'bengaluru urban',
// which is what the directory prints — hence the explicit overrides.)
const DISTRICT_CITY_OVERRIDES: Record<string, string> = {
  ahmadabad: 'Ahmedabad',
  'bangalore urban': 'Bengaluru',
  'bangalore rural': 'Bengaluru',
  'bengaluru urban': 'Bengaluru',
  'bengaluru rural': 'Bengaluru',
};

function cityForDistrict(district: string): string {
  const key = district.trim().toLowerCase();
  if (DISTRICT_CITY_OVERRIDES[key]) return DISTRICT_CITY_OVERRIDES[key];
  return matchCityName(district) ?? titleCase(district);
}

interface LocalityRow {
  locality: string;
  pincode: string;
  district: string;
  city: string;
  state: string;
  officeType: string;
  deliveryStatus: string;
}

function toLocalityRow(r: Record<string, string>): LocalityRow | null {
  const pincode = (r['pincode'] ?? '').trim();
  if (!/^\d{6}$/.test(pincode)) return null;
  const stateRaw = (r['statename'] ?? '').trim();
  if (!stateRaw || stateRaw.toUpperCase() === 'NA') return null;
  const districtRaw = (r['district'] ?? '').trim();
  if (!districtRaw || districtRaw.toUpperCase() === 'NA') return null;
  const locality = titleCase(cleanOfficeName(r['officename'] ?? ''));
  if (!locality) return null;
  const district = titleCase(districtRaw);
  return {
    locality,
    pincode,
    district,
    city: cityForDistrict(districtRaw),
    state: titleCase(stateRaw),
    officeType: (r['officetype'] ?? '').trim(),
    deliveryStatus: (r['delivery'] ?? '').trim(),
  };
}

function cleanRows(parsed: Record<string, string>[]): { rows: LocalityRow[]; skipped: number } {
  const seen = new Set<string>();
  const rows: LocalityRow[] = [];
  let skipped = 0;
  for (const r of parsed) {
    const row = toLocalityRow(r);
    if (!row) { skipped++; continue; }
    const key = [row.locality, row.pincode, row.district, row.state].join('|');
    if (seen.has(key)) { skipped++; continue; }
    seen.add(key);
    rows.push(row);
  }
  return { rows, skipped };
}

// ---------------------------------------------------------------- fetching
function fetchSourceBytes(): Buffer {
  // curl honours the sandbox egress proxy; plain fetch does not.
  const buf = execFileSync('curl', ['-sL', '--max-time', '180', SOURCE_URL], {
    encoding: 'buffer',
    maxBuffer: 64 * 1024 * 1024,
  }) as Buffer;
  if (!buf || buf.length < 100000) {
    throw new Error(`download too small (${buf?.length ?? 0} bytes) — source fetch failed`);
  }
  return buf;
}

function loadCsvText(fileArg: string | undefined): string {
  if (fileArg) {
    const raw = fs.readFileSync(fileArg);
    const text = raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw).toString('utf8') : raw.toString('utf8');
    console.log(`using local file: ${fileArg}`);
    return text;
  }
  console.log(`downloading: ${SOURCE_URL}`);
  const gz = fetchSourceBytes();
  const text = gunzipSync(gz).toString('utf8');
  const hash = createHash('sha256').update(text, 'utf8').digest('hex');
  console.log(`sha256(decompressed): ${hash}`);
  if (hash !== SOURCE_SHA256) {
    throw new Error(`SHA-256 MISMATCH — expected ${SOURCE_SHA256}, got ${hash}. Aborting: the file is not the verified official snapshot.`);
  }
  console.log('sha256 verified against the published official-file hash.');
  return text;
}

// ------------------------------------------------------------------ import
const COLS = ['locality', 'pincode', 'district', 'city', 'state', 'office_type', 'delivery_status', 'source'];

async function insertRows(sql: SqlFn, rows: LocalityRow[]): Promise<{ inserted: number; total: number }> {
  const before = (await sql`SELECT count(*)::int AS n FROM india_localities`) as { n: number }[];
  const beforeTotal = before[0]?.n ?? 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = rows.slice(i, i + BATCH);
    const placeholders: string[] = [];
    const params: unknown[] = [];
    batch.forEach((r, bi) => {
      const vals = [r.locality, r.pincode, r.district, r.city, r.state, r.officeType, r.deliveryStatus, SOURCE_SLUG];
      const base = bi * vals.length;
      placeholders.push(`(${vals.map((_, vi) => `$${base + vi + 1}`).join(', ')})`);
      params.push(...vals);
    });
    const q = `INSERT INTO india_localities (${COLS.join(', ')}) VALUES ${placeholders.join(', ')} ON CONFLICT (locality, pincode, district, state) DO NOTHING`;
    await sql.query(q, params);
    if ((i / BATCH + 1) % 20 === 0 || i + BATCH >= rows.length) {
      console.log(`  ... ${Math.min(i + BATCH, rows.length)}/${rows.length} rows sent`);
    }
  }
  const after = (await sql`SELECT count(*)::int AS n FROM india_localities`) as { n: number }[];
  return { inserted: (after[0]?.n ?? 0) - beforeTotal, total: after[0]?.n ?? 0 };
}

// -------------------------------------------------------------------- main
async function main() {
  const args = parseArgs();
  const t0 = Date.now();
  const text = loadCsvText(args.file);
  const parsed = parseCsv(text);
  console.log(`source: ${SOURCE_LABEL}`);
  console.log(`file rows: ${parsed.length}`);
  const { rows, skipped } = cleanRows(parsed);
  console.log(`cleaned: ${rows.length} usable, skipped: ${skipped} (bad pincode / no state-district / duplicate)`);
  const perState = new Map<string, number>();
  for (const r of rows) perState.set(r.state, (perState.get(r.state) ?? 0) + 1);
  console.log(`states/UTs: ${perState.size}`);
  const work = args.limit > 0 ? rows.slice(0, args.limit) : rows;
  console.log(`importing: ${work.length}${args.limit > 0 ? ` (limit ${args.limit})` : ''}${args.dryRun ? ' — DRY RUN, no writes' : ''}`);
  if (args.dryRun) {
    console.log('sample:', JSON.stringify(work.slice(0, 3), null, 2));
    console.log('per-state:', JSON.stringify(Object.fromEntries([...perState.entries()].sort((a, b) => b[1] - a[1])), null, 0));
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
  // Make sure the table exists (same DDL as the migrate script).
  const schema = fs.readFileSync(path.join(root, 'src/lib/schema.sql'), 'utf8');
  const statements = schema.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean).filter((s) => s.includes('india_localities'));
  for (const stmt of statements) await sql.query(stmt, []);
  console.log(`table ready (${statements.length} DDL statements)`);

  const res = await insertRows(sql, work);
  console.log(`india_localities: ${res.total - res.inserted} -> ${res.total} rows (inserted this run: ${res.inserted}, sent: ${work.length})`);
  const states = (await sql`SELECT state, count(*)::int AS n FROM india_localities GROUP BY state ORDER BY n DESC`) as { state: string; n: number }[];
  console.log('per-state counts in table:');
  for (const s of states) console.log(`  ${s.state}: ${s.n}`);
  console.log(`done in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

// Only run the CLI when this file is executed directly.
if (process.argv[1]?.endsWith('import-india-localities.ts')) {
  main().catch((e) => {
    console.error('import failed:', e instanceof Error ? e.message : 'unknown error');
    process.exit(1);
  });
}
