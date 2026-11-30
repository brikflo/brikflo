// Verified-projects sync trigger — admin button (POST) and weekly cron (GET).
//
// POST /api/admin/verified-projects/sync { source: 'csv' | 'ipr' | 'all' }
//   Admin header required. 'csv' (default) re-runs the free CSV re-import;
//   'ipr' runs the IndiaPropertyRegister sync; 'all' runs both.
// GET  /api/admin/verified-projects/sync?cron=1[&source=csv|ipr|all]
//   Weekly Vercel cron (see vercel.json). Accepts the admin header, or a
//   `Authorization: Bearer <CRON_SECRET>` header when CRON_SECRET is set
//   (Vercel sends it automatically). When CRON_SECRET is NOT set, a
//   ?cron=1 call is still accepted but restricted to the free CSV
//   re-import — it can never spend IndiaPropertyRegister credit.
//
// Credit guard (server-side, both methods): the IndiaPropertyRegister
// sync is refused with 409 — no API call made — once the free allowance
// (125 calls) is used up. The CSV re-import is free and is never blocked
// by the guard.
//
// NOTE: the sync runner is wired into `planSync` in ./shared.ts — the
// free CSV re-import runs live (missing-only, max 5000 new rows per
// invocation); the IndiaPropertyRegister sync is CLI-only for now
// (scripts/rera-sync.ts) and needs the free API key first.
import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'node:crypto';
import { getSql, isDbConfigured, logAudit } from '@/lib/db';
import { fail, requireAdmin, serverError } from '@/lib/http';
import { planSync, tablesReady, type SyncSource } from '../shared';

export const dynamic = 'force-dynamic';

const VALID_SOURCES: SyncSource[] = ['csv', 'ipr', 'all'];

function parseSource(raw: string | null, fallback: SyncSource): SyncSource | null {
  if (raw === null || raw === '') return fallback;
  return (VALID_SOURCES as string[]).includes(raw) ? (raw as SyncSource) : null;
}

function constantTimeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

/** True when the request carries a valid Vercel cron bearer token. */
function cronAuth(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = req.headers.get('authorization') ?? '';
  if (!header.startsWith('Bearer ')) return false;
  return constantTimeEqual(header.slice('Bearer '.length), secret);
}

function syncJson(plan: Awaited<ReturnType<typeof planSync>>) {
  return NextResponse.json(
    {
      ok: plan.ok,
      source: plan.source,
      runCsv: plan.runCsv,
      runIpr: plan.runIpr,
      iprSkippedReason: plan.iprSkippedReason,
      credit: plan.credit,
      runnerInstalled: plan.runnerInstalled,
      csvResult: plan.csvResult ?? null,
      message: plan.message,
    },
    { status: plan.status },
  );
}

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    let source: SyncSource = 'csv';
    try {
      const body = (await req.json().catch(() => null)) as { source?: unknown } | null;
      if (body && typeof body.source === 'string') {
        const parsed = parseSource(body.source, 'csv');
        if (!parsed) return fail("Unknown source. Use 'csv', 'ipr' or 'all'.", 400);
        source = parsed;
      }
    } catch {
      return fail('Invalid JSON body', 400);
    }
    const sql = getSql();
    if (!(await tablesReady(sql))) {
      return fail('verified_projects tables are not set up yet — run scripts/verified-projects-migrate.ts first.', 503);
    }
    const plan = await planSync(sql, { source, cron: false, cronAuthed: true });
    if (plan.status === 409) {
      await logAudit('verified_projects.sync_refused', 'verified_projects', source, plan.message, 'admin');
    } else {
      await logAudit('verified_projects.sync_requested', 'verified_projects', source, plan.message, 'admin');
    }
    return syncJson(plan);
  } catch (err) {
    return serverError(err);
  }
}

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const hasCronParam = sp.get('cron') === '1';
    const authedCron = cronAuth(req);
    const isCron = hasCronParam || authedCron;
    // Admin header also authorises a manual GET (lets an admin test the
    // cron path from the browser). Unauthenticated ?cron=1 is only
    // accepted when no CRON_SECRET is configured (CSV-only mode below).
    const adminGate = requireAdmin(req);
    const isAdmin = adminGate === null;
    if (!isAdmin && !authedCron && !(isCron && !process.env.CRON_SECRET)) {
      return fail('admin required', 401);
    }
    const source = parseSource(sp.get('source'), isCron ? 'all' : 'csv');
    if (!source) return fail("Unknown source. Use 'csv', 'ipr' or 'all'.", 400);
    const sql = getSql();
    if (!(await tablesReady(sql))) {
      return fail('verified_projects tables are not set up yet — run scripts/verified-projects-migrate.ts first.', 503);
    }
    const plan = await planSync(sql, { source, cron: isCron, cronAuthed: isAdmin || authedCron });
    if (plan.status === 409) {
      await logAudit('verified_projects.sync_refused', 'verified_projects', source, plan.message, isCron ? 'cron' : 'admin');
    }
    return syncJson(plan);
  } catch (err) {
    return serverError(err);
  }
}
