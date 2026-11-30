// GET /api/admin/verified-projects — sync-status dashboard for the admin
// "Verified Projects" tab: total records, records per state, records per
// metro city, last sync per source, and the IndiaPropertyRegister free-
// credit balance (from rera_sync_state). Admin header required.
// RERA records carry NO prices — this response contains no price field.
// When Worker 1's tables are not set up yet it answers 200 with
// tablesReady: false and zeroed aggregates (never a 500).
import { getSql, isDbConfigured } from '@/lib/db';
import { fail, ok, requireAdmin, serverError } from '@/lib/http';
import { getVerifiedProjectsStatus } from './shared';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const sql = getSql();
    const status = await getVerifiedProjectsStatus(sql);
    return ok(status);
  } catch (err) {
    return serverError(err);
  }
}
