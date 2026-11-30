// GET /api/admin/audit — latest audit-log entries (?limit=, default 100).
// Admin header required.
import { getSql, isDbConfigured, mapAudit } from '@/lib/db';
import { fail, ok, paged, parsePage, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const sp = new URL(req.url).searchParams;
    const { limit, offset } = sp.has('limit') || sp.has('offset')
      ? parsePage(sp)
      : { limit: 100, offset: 0 };
    const sql = getSql();
    const [totalRows] = await sql`SELECT count(*)::int AS total FROM audit_log`;
    const rows = await sql`SELECT * FROM audit_log
      ORDER BY created_at DESC LIMIT ${limit} OFFSET ${offset}`;
    return ok(paged(rows.map(mapAudit), Number(totalRows.total ?? 0), limit, offset));
  } catch (err) {
    return serverError(err);
  }
}
