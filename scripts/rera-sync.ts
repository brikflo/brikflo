// RERA sync — IndiaPropertyRegister → verified_projects (Neon Postgres).
//
// FREE ONLY. ₹0.40 per successful (HTTP 200) call, ₹50 free credit = 125
// billable calls total, no card, no top-up. This script NEVER spends beyond
// that: a CreditBudget (see src/lib/reraApi.ts) is persisted in the
// rera_sync_state table after every billable call, and the run stops hard at
// 125 calls total. 404s and errors are free and are not counted.
//
// What it does:
//   --states "Goa,Assam" (names or LGD codes) — page each state's RERA
//     project list (50/page, newest first) and upsert into verified_projects,
//     deduped by (state_lgd, reg_no) with ON CONFLICT DO UPDATE.
//   --verify-reg P51700000002 --state 27 — verify ONE project by its RERA
//     number (1 call). The cheap way to cover big-state metros: verify the
//     numbers on listings instead of paging whole states.
//   --pincode 403001 --states Goa — scope a list to one pincode (1 call
//     per page of the newest 50 there).
//
// Usage:
//   npx tsx scripts/rera-sync.ts --dry-run --states "Goa,Meghalaya"
//   npx tsx scripts/rera-sync.ts --states "Goa"            (live, spends credit!)
//   npx tsx scripts/rera-sync.ts --verify-codes             (1 call, checks LGD table)
//   npx tsx scripts/rera-sync.ts --verify-reg P51700000002 --state Maharashtra
//
// Env: INDIA_PROPERTY_REGISTER_KEY (required for live runs; sign up free at
// https://indiapropertyregister.com/signup — no card), DATABASE_URL_UNPOOLED
// (preferred) or DATABASE_URL, from the environment or .env.local.
// The key is never printed. No credit is spent by --dry-run or --help.
// Resume: per-state progress (last page fetched) is stored in
// rera_sync_state, so re-running continues where the last run stopped.
//
// Budget math (provider counts, 30 Nov 2026): 125 calls x 50 projects =
// at most 6,250 projects — ~3.7% of the 1,69,202 covered. Full-state sync is
// only realistic for the smallest states: Goa 1 call, Meghalaya 1, J&K 1,
// Himachal Pradesh 6, Uttarakhand 14 (= 23 calls for 1,023 projects).
// Maharashtra alone would need 1,010 calls. Never page a big state whole.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getSql } from '../src/lib/db';
import {
  ReraApiClient,
  CreditBudget,
  COST_PER_CALL_INR,
  FREE_CREDIT_INR,
  MAX_FREE_CALLS,
  PAGE_SIZE,
  COVERED_STATES,
  pagesForState,
  resolveState,
  type CoveredState,
  type ReraProjectSummary,
} from '../src/lib/reraApi';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------
interface Args {
  states: string[];
  district?: number;
  pincode?: string;
  verifyReg?: string;
  verifyCodes: boolean;
  dryRun: boolean;
  maxCalls: number;
  maxPagesPerState: number;
  noResume: boolean;
  help: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    states: [],
    verifyCodes: false,
    dryRun: false,
    maxCalls: 25,
    maxPagesPerState: 10,
    noResume: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`Missing value for ${a}`);
      return v;
    };
    if (a === '--states') args.states = next().split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--state') args.states = [next()];
    else if (a === '--district') args.district = Number(next());
    else if (a === '--pincode') args.pincode = next();
    else if (a === '--verify-reg') args.verifyReg = next();
    else if (a === '--verify-codes') args.verifyCodes = true;
    else if (a === '--dry-run') args.dryRun = true;
    else if (a === '--max-calls') args.maxCalls = Number(next());
    else if (a === '--max-pages-per-state') args.maxPagesPerState = Number(next());
    else if (a === '--no-resume') args.noResume = true;
    else if (a === '--help' || a === '-h') args.help = true;
    else throw new Error(`Unknown argument: ${a}`);
  }
  return args;
}

const USAGE = `
RERA sync — IndiaPropertyRegister (free ₹50 credit only, hard stop ${MAX_FREE_CALLS} calls)

  npx tsx scripts/rera-sync.ts --dry-run --states "Goa,Meghalaya,Jammu & Kashmir"
  npx tsx scripts/rera-sync.ts --states "Goa"                       (LIVE — spends credit)
  npx tsx scripts/rera-sync.ts --verify-codes                      (LIVE — 1 call)
  npx tsx scripts/rera-sync.ts --verify-reg P51700000002 --state Maharashtra

Options:
  --states "A,B"           State names or LGD codes, comma-separated (required for paging)
  --state NAME             Shorthand for a single state (also used with --verify-reg)
  --district LGD           Scope the list to one district (LGD code)
  --pincode 403001         Scope the list to one 6-digit pincode (metro shortcut)
  --verify-reg REG_NO      Verify one project by RERA number (1 call, needs --state)
  --verify-codes           Check the built-in LGD table against GET /states (1 call)
  --max-calls N            Per-run cap on billable calls (default 25; hard stop ${MAX_FREE_CALLS} total)
  --max-pages-per-state N  Pages per state per run (default 10)
  --no-resume              Restart each state from page 1 (default resumes from last page)
  --dry-run                Print the plan and budget, spend nothing, touch no DB
  --help                   This help

Budget: ₹${FREE_CREDIT_INR} free credit / ₹${COST_PER_CALL_INR} per successful call.
Full-state cost in calls: ${COVERED_STATES.filter((s) => pagesForState(s) <= 45).map((s) => `${s.name} ${pagesForState(s)}`).join(', ')}.
Big states are NOT pageable on free credit (Maharashtra ${pagesForState(COVERED_STATES.find((s) => s.name === 'Maharashtra')!)} calls) — use --verify-reg / --pincode for those metros.
`;

// ---------------------------------------------------------------------------
// Env (.env.local, never overwriting real env; never print secrets)
// ---------------------------------------------------------------------------
function loadEnvFile(file: string): void {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

// ---------------------------------------------------------------------------
// Schema. Worker 1 owns rera_sync_state; if it already exists with a
// different shape, the ADD COLUMN guards below bring it to the shape this
// script needs instead of failing. verified_projects is owned by this script.
// ---------------------------------------------------------------------------
const VERIFIED_PROJECTS_DDL = `
CREATE TABLE IF NOT EXISTS verified_projects (
  state_lgd INTEGER NOT NULL,
  reg_no TEXT NOT NULL,
  state TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  promoter TEXT,
  status TEXT,
  registered_on DATE,
  completion_date DATE,
  locality TEXT,
  district TEXT,
  address TEXT,
  units INTEGER,
  unit_inventory JSONB NOT NULL DEFAULT '[]'::jsonb,
  survey_numbers TEXT,
  source_url TEXT,
  read_on TIMESTAMPTZ,
  raw JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (state_lgd, reg_no)
);
CREATE INDEX IF NOT EXISTS idx_verified_projects_state ON verified_projects (state_lgd);
CREATE INDEX IF NOT EXISTS idx_verified_projects_status ON verified_projects (status);
`;

const SYNC_STATE_DDL = `
CREATE TABLE IF NOT EXISTS rera_sync_state (
  id TEXT PRIMARY KEY,
  calls_used INTEGER NOT NULL DEFAULT 0,
  calls_limit INTEGER NOT NULL DEFAULT ${MAX_FREE_CALLS},
  last_page INTEGER NOT NULL DEFAULT 0,
  projects_synced INTEGER NOT NULL DEFAULT 0,
  done BOOLEAN NOT NULL DEFAULT FALSE,
  meta JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

const SYNC_STATE_COLUMNS: Array<[string, string]> = [
  ['calls_used', 'INTEGER NOT NULL DEFAULT 0'],
  ['calls_limit', `INTEGER NOT NULL DEFAULT ${MAX_FREE_CALLS}`],
  ['last_page', 'INTEGER NOT NULL DEFAULT 0'],
  ['projects_synced', 'INTEGER NOT NULL DEFAULT 0'],
  ['done', 'BOOLEAN NOT NULL DEFAULT FALSE'],
  ['meta', `JSONB NOT NULL DEFAULT '{}'::jsonb`],
];

type SqlFn = ReturnType<typeof getSql>;

async function ensureSchema(sql: SqlFn): Promise<void> {
  await sql.query(VERIFIED_PROJECTS_DDL);
  await sql.query(SYNC_STATE_DDL);
  for (const [col, type] of SYNC_STATE_COLUMNS) {
    await sql.query(`ALTER TABLE rera_sync_state ADD COLUMN IF NOT EXISTS ${col} ${type}`);
  }
  await sql.query(
    `INSERT INTO rera_sync_state (id, calls_used, calls_limit) VALUES ('credit', 0, $1)
     ON CONFLICT (id) DO NOTHING`,
    [MAX_FREE_CALLS],
  );
}

interface LedgerRow {
  calls_used: number;
  calls_limit: number;
  meta: Record<string, unknown>;
}

async function loadLedger(sql: SqlFn): Promise<LedgerRow> {
  const rows = (await sql.query(
    `SELECT calls_used, calls_limit, meta FROM rera_sync_state WHERE id = 'credit'`,
  )) as Array<{ calls_used: number; calls_limit: number; meta: Record<string, unknown> }>;
  if (!rows[0]) return { calls_used: 0, calls_limit: MAX_FREE_CALLS, meta: {} };
  return {
    calls_used: Number(rows[0].calls_used) || 0,
    calls_limit: Number(rows[0].calls_limit) || MAX_FREE_CALLS,
    meta: (rows[0].meta ?? {}) as Record<string, unknown>,
  };
}

async function saveLedger(sql: SqlFn, budget: CreditBudget, metaPatch: Record<string, unknown> = {}): Promise<void> {
  await sql.query(
    `INSERT INTO rera_sync_state (id, calls_used, calls_limit, meta, updated_at)
     VALUES ('credit', $1, $2, $3::jsonb, now())
     ON CONFLICT (id) DO UPDATE SET
       calls_used = EXCLUDED.calls_used,
       meta = rera_sync_state.meta || EXCLUDED.meta,
       updated_at = now()`,
    [budget.used, budget.limit, JSON.stringify(metaPatch)],
  );
}

interface StateProgress {
  last_page: number;
  projects_synced: number;
  done: boolean;
}

async function loadStateProgress(sql: SqlFn, lgd: number): Promise<StateProgress> {
  const rows = (await sql.query(
    `SELECT last_page, projects_synced, done FROM rera_sync_state WHERE id = $1`,
    [`state:${lgd}`],
  )) as Array<{ last_page: number; projects_synced: number; done: boolean }>;
  if (!rows[0]) return { last_page: 0, projects_synced: 0, done: false };
  return {
    last_page: Number(rows[0].last_page) || 0,
    projects_synced: Number(rows[0].projects_synced) || 0,
    done: Boolean(rows[0].done),
  };
}

async function saveStateProgress(
  sql: SqlFn,
  lgd: number,
  progress: StateProgress,
  budget: CreditBudget,
): Promise<void> {
  await sql.query(
    `INSERT INTO rera_sync_state (id, calls_used, last_page, projects_synced, done, updated_at)
     VALUES ($1, $2, $3, $4, $5, now())
     ON CONFLICT (id) DO UPDATE SET
       last_page = EXCLUDED.last_page,
       projects_synced = rera_sync_state.projects_synced + EXCLUDED.projects_synced,
       done = EXCLUDED.done,
       updated_at = now()`,
    [`state:${lgd}`, budget.used, progress.last_page, progress.projects_synced, progress.done],
  );
}

// ---------------------------------------------------------------------------
// Upsert. Dedupe key is (state_lgd, reg_no) — the RERA registration number
// within its state. Raw API row is kept in `raw` so a future field change
// does not lose data. Dates that do not parse become NULL, never a crash.
// ---------------------------------------------------------------------------
function toDate(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function toInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return Number(value.trim());
  return null;
}

async function upsertProjects(
  sql: SqlFn,
  state: CoveredState,
  projects: ReraProjectSummary[],
): Promise<number> {
  let upserted = 0;
  for (const p of projects) {
    if (!p.reg_no) continue;
    await sql.query(
      `INSERT INTO verified_projects
         (state_lgd, reg_no, state, name, promoter, status, registered_on,
          completion_date, locality, district, units, raw, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, now())
       ON CONFLICT (state_lgd, reg_no) DO UPDATE SET
         name = EXCLUDED.name,
         promoter = EXCLUDED.promoter,
         status = EXCLUDED.status,
         registered_on = EXCLUDED.registered_on,
         completion_date = EXCLUDED.completion_date,
         locality = EXCLUDED.locality,
         district = EXCLUDED.district,
         units = EXCLUDED.units,
         raw = EXCLUDED.raw,
         updated_at = now()`,
      [
        state.lgd,
        String(p.reg_no),
        state.name,
        String(p.name ?? ''),
        p.promoter != null ? String(p.promoter) : null,
        p.status != null ? String(p.status) : null,
        toDate(p.registered_on),
        toDate(p.completion_date),
        p.locality != null ? String(p.locality) : null,
        p.district != null ? String(p.district) : null,
        toInt(p.units),
        JSON.stringify(p),
      ],
    );
    upserted += 1;
  }
  return upserted;
}

// ---------------------------------------------------------------------------
// Dry run — plan only, no key, no DB, no credit.
// ---------------------------------------------------------------------------
function dryRun(states: CoveredState[], args: Args): void {
  console.log('DRY RUN — no API calls, no database writes.\n');
  let totalCalls = 0;
  for (const s of states) {
    const pages = pagesForState(s);
    const planned = Math.min(pages, args.maxPagesPerState);
    totalCalls += planned;
    console.log(
      `  ${s.name} (LGD ${s.lgd}): ${s.projects.toLocaleString('en-IN')} projects = ` +
        `${pages} page${pages === 1 ? '' : 's'} of ${PAGE_SIZE}; this run would fetch ${planned} page(s) ` +
        `(${planned} call${planned === 1 ? '' : 's'}, ~${planned * PAGE_SIZE} projects).`,
    );
  }
  if (args.verifyReg) {
    console.log(`  Single-project verification of ${args.verifyReg}: 1 call.`);
    totalCalls += 1;
  }
  console.log(
    `\nPlanned spend: ${totalCalls} call(s) = ₹${(totalCalls * COST_PER_CALL_INR).toFixed(2)} ` +
      `of the ₹${FREE_CREDIT_INR} free credit (${MAX_FREE_CALLS} calls total). ` +
      `Per-run cap: ${args.maxCalls} calls.`,
  );
  if (totalCalls > args.maxCalls) {
    console.log(
      `NOTE: plan exceeds the per-run cap — raise --max-calls or lower --max-pages-per-state.`,
    );
  }
  console.log(
    `\nSmallest-first order for the free credit: Goa (1), Meghalaya (1), ` +
      `Jammu & Kashmir (1), Himachal Pradesh (6), Uttarakhand (14) = 23 calls, 1,023 projects.`,
  );
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(USAGE);
    return 0;
  }
  loadEnvFile(path.join(root, '.env.local'));

  const states: CoveredState[] = args.states.map((s) => {
    const asNumber = /^\d+$/.test(s.trim()) ? Number(s.trim()) : s;
    return resolveState(asNumber);
  });

  if (args.dryRun) {
    if (args.verifyReg && states.length !== 1) {
      throw new Error('--verify-reg needs exactly one --state.');
    }
    if (!args.verifyReg && states.length === 0) {
      console.log(USAGE);
      return 0;
    }
    dryRun(states, args);
    return 0;
  }

  const apiKey = process.env.INDIA_PROPERTY_REGISTER_KEY;
  if (!apiKey) {
    throw new Error(
      'INDIA_PROPERTY_REGISTER_KEY is not set. Sign up free (no card) at ' +
        'https://indiapropertyregister.com/signup, copy the API key from the ' +
        'dashboard, and set it in .env.local. No credit has been spent.',
    );
  }
  if (args.verifyReg && states.length !== 1) {
    throw new Error('--verify-reg needs exactly one --state.');
  }
  if (!args.verifyReg && states.length === 0) {
    throw new Error('Nothing to do: pass --states "Goa,Assam" or --verify-reg REG_NO --state NAME.');
  }
  if (args.maxCalls > MAX_FREE_CALLS) {
    throw new Error(`--max-calls ${args.maxCalls} exceeds the free-credit hard stop of ${MAX_FREE_CALLS}.`);
  }

  const sql = getSql();
  await ensureSchema(sql);
  const ledger = await loadLedger(sql);
  const budget = new CreditBudget(ledger.calls_used, ledger.calls_limit);
  console.log(`Credit ledger: ${budget.used}/${budget.limit} calls used (₹${(budget.used * COST_PER_CALL_INR).toFixed(2)} of ₹${FREE_CREDIT_INR}).`);

  const client = new ReraApiClient(apiKey, budget);

  // Free account check first — reconcile the local counter with the
  // provider's own remaining-calls figure (safer direction only).
  try {
    const account = await client.getAccount();
    const before = budget.used;
    budget.reconcileWithAccount(account);
    console.log(
      `Provider account check (free): balance=${account.balance ?? account.wallet_balance ?? account.balance_inr ?? 'n/a'}, ` +
        `calls_remaining=${account.calls_remaining ?? account.remaining_calls ?? 'n/a'}. ` +
        `Local counter ${before} → ${budget.used} after reconcile.`,
    );
    await saveLedger(sql, budget, { last_account_check: new Date().toISOString() });
  } catch (err) {
    console.log(`Account check failed (${err instanceof Error ? err.message : err}) — continuing on the local ledger only.`);
  }
  if (budget.exhausted) {
    console.log('HARD STOP: free credit exhausted. No API calls will be made.');
    return 2;
  }

  // Verify the built-in LGD table once (1 billable call), then persist the
  // result so later runs skip it. Wrong codes would page the wrong state
  // and burn billed calls on empty/wrong 200s, so never skip this on a
  // first run for a state.
  const codesVerified = ledger.meta.verified_codes === true;
  if (args.verifyCodes || !codesVerified) {
    console.log('Verifying LGD codes against GET /states (1 billable call)…');
    const remote = await client.listStates();
    await saveLedger(sql, budget);
    const mismatches: string[] = [];
    for (const local of COVERED_STATES) {
      const hit = remote.find((r) => r.lgd === local.lgd);
      if (!hit) mismatches.push(`${local.name}: LGD ${local.lgd} not returned by /states`);
      else if (typeof hit.name === 'string' && hit.name.toLowerCase() !== local.name.toLowerCase()) {
        mismatches.push(`${local.name}: /states calls LGD ${local.lgd} "${hit.name}"`);
      }
    }
    if (mismatches.length > 0) {
      console.log('LGD MISMATCHES — aborting before paging:\n  ' + mismatches.join('\n  '));
      return 1;
    }
    await saveLedger(sql, budget, {
      verified_codes: true,
      verified_at: new Date().toISOString(),
    });
    console.log(`LGD codes verified against /states (${remote.length} states returned).`);
    if (args.verifyCodes && states.length === 0 && !args.verifyReg) return 0;
  }

  let runCalls = 0;
  const runBudget = () => Math.min(budget.remaining, args.maxCalls - runCalls);

  // Single-project verification (1 call).
  if (args.verifyReg) {
    const state = states[0];
    if (runBudget() < 1) {
      console.log('HARD STOP: per-run call cap reached before verification.');
      return 2;
    }
    const detail = await client.getProject(state.lgd, args.verifyReg);
    runCalls += 1;
    await saveLedger(sql, budget);
    if (!detail) {
      console.log(`NOT FOUND: ${args.verifyReg} is not registered in ${state.name} (404 — free, not billed).`);
      return 0;
    }
    await upsertProjects(sql, state, [detail]);
    console.log(
      `VERIFIED: ${detail.name ?? detail.reg_no} — promoter ${detail.promoter ?? 'n/a'}, ` +
        `status ${detail.status ?? 'n/a'}, registered ${detail.registered_on ?? 'n/a'}, ` +
        `completion ${detail.completion_date ?? 'n/a'}. Stored in verified_projects.`,
    );
    console.log(`Calls this run: ${runCalls}; total used: ${budget.used}/${budget.limit}.`);
    return 0;
  }

  // Whole-state paging with resume.
  let totalSynced = 0;
  for (const state of states) {
    if (runBudget() < 1) {
      console.log('HARD STOP: call budget for this run is spent — stopping before ' + state.name + '.');
      break;
    }
    const progress = args.noResume
      ? { last_page: 0, projects_synced: 0, done: false }
      : await loadStateProgress(sql, state.lgd);
    if (progress.done) {
      console.log(`${state.name}: already fully synced — skipping.`);
      continue;
    }
    let page = progress.last_page + 1;
    let pagesThisState = 0;
    let syncedThisState = 0;
    while (pagesThisState < args.maxPagesPerState && runBudget() >= 1) {
      const res = await client.listProjects({
        state: state.lgd,
        district: args.district,
        pincode: args.pincode,
        page,
      });
      runCalls += 1;
      pagesThisState += 1;
      const n = await upsertProjects(sql, state, res.projects);
      syncedThisState += n;
      totalSynced += n;
      const done = !res.has_more || res.projects.length === 0;
      await saveStateProgress(
        sql,
        state.lgd,
        { last_page: page, projects_synced: syncedThisState, done },
        budget,
      );
      await saveLedger(sql, budget);
      console.log(
        `  ${state.name} page ${page}: ${res.projects.length} projects, ${n} upserted ` +
          `(calls used ${budget.used}/${budget.limit}).`,
      );
      if (done) break;
      page += 1;
    }
    if (pagesThisState >= args.maxPagesPerState) {
      console.log(`  ${state.name}: per-run page cap (${args.maxPagesPerState}) reached — resume next run.`);
    }
    if (budget.exhausted) {
      console.log('HARD STOP: free credit exhausted mid-run. Progress is saved; re-running will resume.');
      return 2;
    }
  }

  console.log(
    `\nDone. Synced ${totalSynced} project rows this run. ` +
      `Calls this run: ${runCalls}; total used: ${budget.used}/${budget.limit} ` +
      `(₹${(budget.used * COST_PER_CALL_INR).toFixed(2)} of ₹${FREE_CREDIT_INR}).`,
  );
  return 0;
}

main()
  .then((code) => process.exit(code))
  .catch((err: unknown) => {
    console.error(`ERROR: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
