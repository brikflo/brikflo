// GET /api/marketplace/[id] — one product.
// PATCH — admin: change status (pending/approved/rejected/hidden).
// DELETE — remove the product permanently.
import { getSql, isDbConfigured, logAudit, mapProduct } from '@/lib/db';
import { fail, ok, parseBody, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const STATUSES = ['pending', 'approved', 'rejected', 'hidden'];

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const includeAll = new URL(req.url).searchParams.get('status') === 'all';
    const sql = getSql();
    const rows = await sql`SELECT * FROM products WHERE id = ${params.id}`;
    if (rows.length === 0) return fail('Product not found', 404);
    const item = mapProduct(rows[0]);
    if (!includeAll && (item.status === 'hidden' || item.status === 'rejected')) {
      return fail('Product not found', 404);
    }
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const status = typeof body.status === 'string' ? body.status : null;
    if (!status || !STATUSES.includes(status)) {
      return fail('status must be pending, approved, rejected or hidden', 400);
    }
    const sql = getSql();
    const rows = await sql`SELECT * FROM products WHERE id = ${params.id}`;
    if (rows.length === 0) return fail('Product not found', 404);
    const updated = await sql`UPDATE products SET status = ${status}, updated_at = now()
      WHERE id = ${params.id} RETURNING *`;
    const item = mapProduct(updated[0]);
    await logAudit(`product.${status}`, 'product', params.id, item.title);
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sql = getSql();
    const rows = await sql`DELETE FROM products WHERE id = ${params.id} RETURNING id, title`;
    if (rows.length === 0) return fail('Product not found', 404);
    await logAudit('product.deleted', 'product', params.id, String(rows[0].title ?? ''));
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return serverError(err);
  }
}
