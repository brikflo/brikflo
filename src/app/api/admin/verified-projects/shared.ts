// Shared helpers for the admin Verified Projects endpoints
// (GET /api/admin/verified-projects and /api/admin/verified-projects/sync).
// Reads the genuine RERA records Worker 1 stores in `verified_projects`
// and the per-source bookkeeping in `rera_sync_state` (see
// src/lib/schema.sql). RERA records carry NO sale prices — nothing in
// this module ever reads, computes or returns a price.
//
// Graceful degradation: until Worker 1's migration has run, both tables
// may be absent. `tablesReady` is false then and the status endpoint
// answers 200 with zeroed aggregates instead of a 500, so the admin UI
// can render a "not set up yet" state.
//
// Credit guard (FREE ONLY, hard stop): IndiaPropertyRegister runs on a
// free allowance of 125 calls. `readIprCredit` is the single source of
// truth for that guard — the sync endpoint refuses the API sync (409,
// no call made) once `remaining` hits 0. A missing sync row means the
// allowance is untouched (125 remaining); a row with credit_limit <= 0
// is treated as "limit not configured yet" and falls back to the 125
// hard cap rather than blocking everything.
import type { NeonQueryFunction } from '@neondatabase/serverless';
import { syncCsvSnapshot, type CsvSyncResult } from '../../../../../scripts/rera-import';

export const IPR_SOURCE_KEY = 'india_property_register';
export const IPR_FREE_CREDIT_LIMIT = 125;
export const MAHARERA_SOURCE_KEY = 'maharera_csv';

// Free MahaRERA CSV (askrera.com, CC BY 4.0) — re-fetched on every sync
// run so the weekly cron picks up newly registered projects. At most
// 5000 new rows are inserted per invocation so one serverless call stays
// short; the next run picks up the rest.
export const MAHARERA_CSV_URL = 'https://askrera.com/data/maharera-registered-projects.csv';
export const MAHARERA_SOURCE_URL = 'https://askrera.com/data/maharera-registered-projects/';
const CSV_MAX_NEW_PER_RUN = 5000;

export type VpSourceKind = 'csv' | 'api';

export interface VpSourceStatus {
  key: string;
  label: string;
  kind: VpSourceKind;
  free: boolean;
  lastSyncAt: string | null;
  recordsTotal: number;
  creditUsed: number | null;
  creditLimit: number | null;
  creditRemaining: number | null;
  notes: string | null;
}

export interface IprCredit {
  used: number;
  limit: number;
  remaining: number;
  exhausted: boolean;
}

export interface VerifiedProjectsStatus {
  tablesReady: boolean;
  totalRecords: number;
  states: { state: string; count: number }[];
  metros: { metro: string; count: number }[];
  sources: VpSourceStatus[];
  credit: IprCredit;
  lastSyncAt: string | null;
}

export type SyncSource = 'csv' | 'ipr' | 'all';

// ---------------------------------------------------------------- sources
// The sync sources the admin dashboard lists. MahaRERA CSV and
// IndiaPropertyRegister are always shown (even before their first sync);
// any further row Worker 1/3 writes to `rera_sync_state` (e.g. one per
// state RERA list) is merged in automatically, so new state lists appear
// here the moment they are first synced — nothing is hardcoded per state.
const VP_SOURCE_CATALOGUE: { key: string; label: string; kind: VpSourceKind; creditLimit: number | null }[] = [
  { key: MAHARERA_SOURCE_KEY, label: 'MahaRERA CSV', kind: 'csv', creditLimit: null },
  { key: IPR_SOURCE_KEY, label: 'IndiaPropertyRegister', kind: 'api', creditLimit: IPR_FREE_CREDIT_LIMIT },
];

const prettifyKey = (key: string) =>
  key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

// Worker 1's importer records its MahaRERA CSV sync under the key
// 'maharera'; the dashboard catalogue calls the same source
// 'maharera_csv'. Alias the two so the source list shows one MahaRERA
// CSV entry (with the real last-sync / records from the import) instead
// of a confusing duplicate.
const SOURCE_ALIASES: Record<string, string> = {
  maharera: MAHARERA_SOURCE_KEY,
};
// Metro-first rollup: RERA districts as stored in verified_projects.
// A district not listed here still counts per-state; it simply is not
// part of any metro rollup (no guessing which metro it belongs to).
export const METRO_DISTRICTS: Record<string, string[]> = {
  Mumbai: ['Mumbai', 'Mumbai City', 'Mumbai Suburban'],
  Delhi: [
    'Delhi', 'New Delhi', 'Central Delhi', 'North Delhi', 'South Delhi',
    'East Delhi', 'West Delhi', 'North West Delhi', 'South West Delhi',
    'South East Delhi', 'North East Delhi', 'Shahdara',
  ],
  Bengaluru: ['Bengaluru', 'Bengaluru Urban', 'Bangalore', 'Bangalore Urban'],
  Chennai: ['Chennai', 'Chengalpattu', 'Kanchipuram', 'Tiruvallur'],
  Hyderabad: ['Hyderabad', 'Rangareddy', 'Medchal-Malkajgiri', 'Medchal'],
  Pune: ['Pune'],
  Kolkata: ['Kolkata', 'North 24 Parganas', 'South 24 Parganas', 'Howrah', 'Hooghly'],
  Ahmedabad: ['Ahmedabad', 'Gandhinagar'],
};

const DISTRICT_TO_METRO = new Map<string, string>();
for (const [metro, districts] of Object.entries(METRO_DISTRICTS)) {
  for (const d of districts) DISTRICT_TO_METRO.set(d, metro);
}

// ---------------------------------------------------------------- queries

type Sql = NeonQueryFunction<false, false>;

const isoOrNull = (v: unknown): string | null => {
  if (v == null) return null;
  if (v instanceof Date) return v.toISOString();
  const s = String(v);
  return s === '' ? null : s;
};

/** True only when BOTH tables exist. Never throws on a missing table. */
export async function tablesReady(sql: Sql): Promise<boolean> {
  const rows = await sql`SELECT to_regclass('public.verified_projects') AS vp, to_regclass('public.rera_sync_state') AS rss`;
  const r = rows[0] as { vp?: unknown; rss?: unknown } | undefined;
  return Boolean(r?.vp && r?.rss);
}

/** IndiaPropertyRegister free-credit state. Missing row = untouched allowance. */
export async function readIprCredit(sql: Sql): Promise<IprCredit> {
  const rows = await sql`SELECT credit_used, credit_limit FROM rera_sync_state WHERE source = ${IPR_SOURCE_KEY}`;
  const row = rows[0] as { credit_used?: unknown; credit_limit?: unknown } | undefined;
  const used = Math.max(0, Number(row?.credit_used ?? 0) || 0);
  const rawLimit = Number(row?.credit_limit ?? 0) || 0;
  const limit = rawLimit > 0 ? rawLimit : IPR_FREE_CREDIT_LIMIT;
  const remaining = Math.max(0, limit - used);
  return { used, limit, remaining, exhausted: remaining <= 0 };
}

type SyncRow = {
  source: string; last_sync_at: unknown; records_total: unknown;
  credit_used: unknown; credit_limit: unknown; notes: string | null;
};

/** Full sync-status dashboard payload. Zeroed (never a 500) when the
 *  tables are not set up yet. */
export async function getVerifiedProjectsStatus(sql: Sql): Promise<VerifiedProjectsStatus> {
  const ready = await tablesReady(sql);
  const credit = ready
    ? await readIprCredit(sql)
    : { used: 0, limit: IPR_FREE_CREDIT_LIMIT, remaining: IPR_FREE_CREDIT_LIMIT, exhausted: false };
  if (!ready) {
    return {
      tablesReady: false, totalRecords: 0, states: [], metros: [],
      sources: VP_SOURCE_CATALOGUE.map((c) => ({
        key: c.key, label: c.label, kind: c.kind, free: true,
        lastSyncAt: null, recordsTotal: 0,
        creditUsed: c.key === IPR_SOURCE_KEY ? 0 : null,
        creditLimit: c.creditLimit, creditRemaining: c.creditLimit,
        notes: null,
      })),
      credit, lastSyncAt: null,
    };
  }

  const [totalRows, stateRows, districtRows, syncRows, lastRows] = await Promise.all([
    sql`SELECT count(*)::int AS n FROM verified_projects`,
    sql`SELECT state, count(*)::int AS count FROM verified_projects GROUP BY state ORDER BY count DESC, state ASC`,
    sql`SELECT district, count(*)::int AS count FROM verified_projects WHERE district IS NOT NULL AND district <> '' GROUP BY district ORDER BY count DESC LIMIT 200`,
    sql`SELECT source, last_sync_at, records_total, credit_used, credit_limit, notes FROM rera_sync_state ORDER BY source ASC`,
    sql`SELECT max(last_sync_at) AS m FROM rera_sync_state`,
  ]);

  const totalRecords = Number((totalRows[0] as { n?: unknown } | undefined)?.n ?? 0) || 0;
  const states = (stateRows as { state: unknown; count: unknown }[]).map((r) => ({
    state: String(r.state ?? ''), count: Number(r.count ?? 0) || 0,
  }));
  // Metro rollup: sum the per-district counts into their metro.
  const metroCounts = new Map<string, number>();
  for (const r of districtRows as { district: unknown; count: unknown }[]) {
    const metro = DISTRICT_TO_METRO.get(String(r.district ?? ''));
    if (!metro) continue;
    metroCounts.set(metro, (metroCounts.get(metro) ?? 0) + (Number(r.count ?? 0) || 0));
  }
  const metros = [...metroCounts.entries()]
    .map(([metro, count]) => ({ metro, count }))
    .sort((a, b) => b.count - a.count || a.metro.localeCompare(b.metro));

  const syncByKey = new Map<string, SyncRow>();
  for (const r of syncRows as SyncRow[]) {
    // Normalise source keys (e.g. Worker 1's 'maharera' -> 'maharera_csv').
    // If two rows alias to one key, keep the most recently synced.
    const key = SOURCE_ALIASES[String(r.source)] ?? String(r.source);
    const prev = syncByKey.get(key);
    if (!prev || String(r.last_sync_at ?? '') > String(prev.last_sync_at ?? '')) {
      syncByKey.set(key, r);
    }
  }
  const seen = new Set<string>();
  const sources: VpSourceStatus[] = [];
  for (const c of VP_SOURCE_CATALOGUE) {
    seen.add(c.key);
    const row = syncByKey.get(c.key);
    const isIpr = c.key === IPR_SOURCE_KEY;
    sources.push({
      key: c.key, label: c.label, kind: c.kind, free: true,
      lastSyncAt: row ? isoOrNull(row.last_sync_at) : null,
      recordsTotal: row ? Number(row.records_total ?? 0) || 0 : 0,
      creditUsed: isIpr ? credit.used : row ? Number(row.credit_used ?? 0) || 0 : null,
      creditLimit: isIpr ? credit.limit : c.creditLimit,
      creditRemaining: isIpr ? credit.remaining : null,
      notes: row?.notes ?? null,
    });
  }
  // Any further source Worker 1/3 has recorded (e.g. a state RERA list).
  for (const [key, row] of [...syncByKey.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (seen.has(key)) continue;
    const kind: VpSourceKind = /register|api/i.test(key) ? 'api' : 'csv';
    sources.push({
      key, label: prettifyKey(key), kind, free: true,
      lastSyncAt: isoOrNull(row.last_sync_at),
      recordsTotal: Number(row.records_total ?? 0) || 0,
      creditUsed: Number(row.credit_used ?? 0) || 0,
      creditLimit: Number(row.credit_limit ?? 0) || null,
      creditRemaining: null,
      notes: row.notes ?? null,
    });
  }

  const lastSyncAt = isoOrNull((lastRows[0] as { m?: unknown } | undefined)?.m);
  return { tablesReady: true, totalRecords, states, metros, sources, credit, lastSyncAt };
}

// ---------------------------------------------------------------- sync plan
// The credit guard + dispatch decision for a sync run, then the run
// itself. The free CSV re-import is live: the MahaRERA snapshot is
// re-fetched and only rows not already stored are inserted (at most
// 5000 new rows per invocation, so one serverless call stays short).
// The IndiaPropertyRegister runner is CLI-only for now
// (scripts/rera-sync.ts) and needs the free API key first — it is
// reported as skipped, never as a failure of the CSV run. The credit
// guard above stays live: a credit-exhausted API sync is refused with
// 409 before any runner is touched.

export interface SyncPlan {
  ok: boolean;
  status: number;
  source: SyncSource;
  runCsv: boolean;
  runIpr: boolean;
  iprSkippedReason: string | null;
  credit: IprCredit;
  runnerInstalled: boolean;
  message: string;
  csvResult?: CsvSyncResult | null;
}

export async function planSync(
  sql: Sql,
  opts: { source: SyncSource; cron: boolean; cronAuthed: boolean },
): Promise<SyncPlan> {
  const credit = await readIprCredit(sql);
  const wantsIpr = opts.source === 'ipr' || opts.source === 'all';
  const runCsv = opts.source === 'csv' || opts.source === 'all';
  let runIpr = wantsIpr;
  let iprSkippedReason: string | null = null;

  if (wantsIpr && credit.exhausted) {
    // Hard stop: refuse the whole run (admin can still re-run the free
    // CSV import on its own). No API call is made.
    return {
      ok: false, status: 409, source: opts.source, runCsv: false, runIpr: false,
      iprSkippedReason: null, credit, runnerInstalled: false,
      message: `IndiaPropertyRegister free credit exhausted (${credit.used}/${credit.limit} calls used). API sync refused — no call was made.`,
    };
  }
  if (wantsIpr && opts.cron && !opts.cronAuthed) {
    // Unauthenticated weekly cron (no CRON_SECRET set) may only run the
    // free CSV re-import — it must never be able to spend API credit.
    runIpr = false;
    iprSkippedReason = 'Weekly cron without a CRON_SECRET runs the free CSV re-import only. The IndiaPropertyRegister sync needs an authenticated run — set CRON_SECRET in Vercel, or re-run it from the admin portal.';
  }

  // CSV runner (free, live): re-fetch the MahaRERA snapshot and insert
  // only rows not already stored. At most CSV_MAX_NEW_PER_RUN new rows
  // per invocation so a serverless call stays short; the next run picks
  // up the rest.
  let csvResult: CsvSyncResult | null = null;
  if (runCsv) {
    try {
      const res = await fetch(MAHARERA_CSV_URL, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) {
        return {
          ok: false, status: 502, source: opts.source, runCsv, runIpr,
          iprSkippedReason, credit, runnerInstalled: true, csvResult: null,
          message: `MahaRERA CSV fetch failed (HTTP ${res.status}) — nothing was run.`,
        };
      }
      const csvText = await res.text();
      csvResult = await syncCsvSnapshot(sql, {
        csvText, state: 'MH', source: 'maharera', sourceUrl: MAHARERA_SOURCE_URL, maxNew: CSV_MAX_NEW_PER_RUN,
      });
    } catch (err) {
      return {
        ok: false, status: 502, source: opts.source, runCsv, runIpr,
        iprSkippedReason, credit, runnerInstalled: true, csvResult: null,
        message: `MahaRERA CSV fetch failed (${err instanceof Error ? err.message : 'unknown error'}) — nothing was run.`,
      };
    }
  }

  // IndiaPropertyRegister runner: CLI-only for now (scripts/rera-sync.ts).
  // It also cannot run until the free API key exists (no account yet) —
  // see docs/real-data-sources.md. Reported as skipped, never as a
  // failure of the CSV run.
  if (runIpr) {
    runIpr = false;
    iprSkippedReason = process.env.INDIA_PROPERTY_REGISTER_KEY
      ? 'IndiaPropertyRegister sync is CLI-only for now — run `npx tsx scripts/rera-sync.ts --states "<state>"` from the repo (free credit guard applies).'
      : 'IndiaPropertyRegister API key is not configured — sign up free (no card) at indiapropertyregister.com/signup and set INDIA_PROPERTY_REGISTER_KEY.';
  }

  const parts: string[] = [];
  if (csvResult) {
    parts.push(`MahaRERA CSV: ${csvResult.usable.toLocaleString()} projects in the snapshot, ${csvResult.alreadyPresent.toLocaleString()} already stored, ${csvResult.inserted.toLocaleString()} new inserted, ${csvResult.remaining.toLocaleString()} remaining for the next run (total ${csvResult.totalForSource.toLocaleString()}).`);
  }
  if (iprSkippedReason) parts.push(`IndiaPropertyRegister skipped: ${iprSkippedReason}`);
  else if (credit.exhausted) parts.push('IndiaPropertyRegister free credit exhausted.');
  else parts.push(`IndiaPropertyRegister free credit: ${credit.remaining} of ${credit.limit} calls remain.`);
  return {
    ok: true, status: 200, source: opts.source, runCsv, runIpr,
    iprSkippedReason, credit, runnerInstalled: true,
    message: parts.join(' '),
    csvResult,
  };
}
