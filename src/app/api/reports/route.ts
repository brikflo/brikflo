// GET /api/reports — list (?status=open|dismissed|actioned).
// POST /api/reports — report a marketplace ad.
import { getSql, isDbConfigured, mapReport, newId, today } from '@/lib/db';
import { fail, firstError, ok, parseBody, parseLimit, reqStr, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const status = sp.get('status');
    if (status && !['open', 'dismissed', 'actioned'].includes(status)) {
      return fail('Unknown report status', 400);
    }
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM reports
      WHERE (${status}::text IS NULL OR status = ${status})
      ORDER BY created_at DESC
      LIMIT ${parseLimit(sp)}`;
    return ok({ items: rows.map(mapReport), count: rows.length });
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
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
    const exists = await sql`SELECT id FROM products WHERE id = ${productId}`;
    if (exists.length === 0) return fail('Product not found', 404);
    const rows = await sql`INSERT INTO reports
      (id, product_id, title, reason, report_date, status)
      VALUES (${newId('rp')}, ${productId}, ${title}, ${reason}, ${today()}, 'open')
      RETURNING *`;
    return ok({ item: mapReport(rows[0]) }, 201);
  } catch (err) {
    return serverError(err);
  }
}
