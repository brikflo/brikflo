// GET /api/properties/[id] — one property (404 when missing/hidden/rejected
// for public callers; ?status=all bypasses the visibility filter).
// PATCH — admin: change status (pending/approved/rejected/hidden) and/or price.
// DELETE — remove the listing permanently.
import { getSql, isDbConfigured, logAudit, mapProperty } from '@/lib/db';
import { fail, firstError, ok, parseBody, reqNum, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const STATUSES = ['pending', 'approved', 'rejected', 'hidden'];

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const includeAll = new URL(req.url).searchParams.get('status') === 'all';
    const sql = getSql();
    const rows = await sql`SELECT * FROM properties WHERE id = ${params.id}`;
    if (rows.length === 0) return fail('Property not found', 404);
    const item = mapProperty(rows[0]);
    if (!includeAll && (item.status === 'hidden' || item.status === 'rejected')) {
      return fail('Property not found', 404);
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
    const price = reqNum(body, 'price');
    const err = firstError([
      status !== null && !STATUSES.includes(status) ? 'status must be pending, approved, rejected or hidden' : null,
      price !== null && price <= 0 ? 'price must be above 0' : null,
      status === null && price === null ? 'nothing to update' : null,
    ]);
    if (err) return fail(err, 400);
    const sql = getSql();
    const rows = await sql`SELECT * FROM properties WHERE id = ${params.id}`;
    if (rows.length === 0) return fail('Property not found', 404);
    const updated = await sql`UPDATE properties SET
        status = COALESCE(${status}, status),
        price = COALESCE(${price}, price),
        updated_at = now()
      WHERE id = ${params.id} RETURNING *`;
    const item = mapProperty(updated[0]);
    if (status) await logAudit(`property.${status}`, 'property', params.id, item.title);
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sql = getSql();
    const rows = await sql`DELETE FROM properties WHERE id = ${params.id} RETURNING id, title`;
    if (rows.length === 0) return fail('Property not found', 404);
    await logAudit('property.deleted', 'property', params.id, String(rows[0].title ?? ''));
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return serverError(err);
  }
}
