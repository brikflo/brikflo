// GET /api/admin/audit — latest audit-log entries (?limit=, default 100).
import { getSql, isDbConfigured, mapAudit } from '@/lib/db';
import { fail, ok, parseLimit, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const limit = parseLimit(new URL(req.url).searchParams, 100);
    const sql = getSql();
    const rows = await sql`SELECT * FROM audit_log
      ORDER BY created_at DESC LIMIT ${limit}`;
    return ok({ items: rows.map(mapAudit), count: rows.length });
  } catch (err) {
    return serverError(err);
  }
}
