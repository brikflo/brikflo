// GET /api/reports — list (?status=open|dismissed|actioned).
// POST /api/reports — report a marketplace ad. The product must exist AND
// be approved — reports against hidden/rejected products are rejected
// (404 when missing, 400 when not approved).
import { getSql, isDbConfigured, logAudit, mapReport, newId, today } from '@/lib/db';
import { fail, firstError, ok, paged, parseBody, parsePage, rateLimit, reqStr, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const status = sp.get('status');
    if (status && !['open', 'dismissed', 'actioned'].includes(status)) {
      return fail('Unknown report status', 400);
    }
    const { limit, offset } = parsePage(sp);
    const sql = getSql();
    const [totalRows] = await sql`
      SELECT count(*)::int AS total FROM reports
      WHERE (${status}::text IS NULL OR status = ${status})`;
    const rows = await sql`
      SELECT * FROM reports
      WHERE (${status}::text IS NULL OR status = ${status})
      ORDER BY created_at DESC
      LIMIT ${limit} OFFSET ${offset}`;
    return ok(paged(rows.map(mapReport), Number(totalRows.total ?? 0), limit, offset));
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const limited = rateLimit(req);
    if (limited) return limited;
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const productId = reqStr(body, 'productId', 100);
    const title = reqStr(body, 'title', 200);
    const reason = reqStr(body, 'reason', 2000) || 'Reported by a visitor';
    const err = firstError([
      !productId ? 'productId is required' : null,
      !title ? 'title is required' : null,
    ]);
    if (err) return fail(err, 400);
    const sql = getSql();
    const exists = await sql`SELECT id, status FROM products WHERE id = ${productId}`;
    if (exists.length === 0) return fail('Product not found', 404);
    if (String(exists[0].status) !== 'approved') {
      return fail('Product is not available for reports', 400);
    }
    const id = newId('rp');
    const rows = await sql`INSERT INTO reports
      (id, product_id, title, reason, report_date, status)
      VALUES (${id}, ${productId}, ${title}, ${reason}, ${today()}, 'open')
      RETURNING *`;
    const item = mapReport(rows[0]);
    await logAudit('report.created', 'report', id, `${item.title} · ${item.reason}`, 'public');
    return ok({ item }, 201);
  } catch (err) {
    return serverError(err);
  }
}
