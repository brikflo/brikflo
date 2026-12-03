// GET /api/marketplace/[id] — one product.
// PATCH — { status } is an admin action (pending/approved/rejected/hidden);
// { price, mrp } is a seller owner-edit (no admin header).
// DELETE — remove the product permanently, plus dependent offers, reports,
// reviews and enquiries in the same handler. Admin only (Round 4: the open
// owner-remove flow let any anonymous caller delete any product). Owners
// ask an admin to remove a listing; the dashboard shows no remove button.
import { attachRealRatings, getSql, isDbConfigured, logAudit, mapProduct } from '@/lib/db';
import { fail, ok, parseBody, reqInt, requireAdmin, resolveDetailStatus, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const STATUSES = ['pending', 'approved', 'rejected', 'hidden'];

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const gate = resolveDetailStatus(req);
    if (gate.error) return gate.error;
    const sql = getSql();
    const rows = await sql`SELECT * FROM products WHERE id = ${params.id}`;
    if (rows.length === 0) return fail('Product not found', 404);
    const item = mapProduct(rows[0]);
    if (!gate.includeAll && item.status !== 'approved') {
      return fail('Product not found', 404);
    }
    // Ratings come from real reviews only — never the stored seed totals.
    await attachRealRatings([item], 'product');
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
    const sql = getSql();
    const rows = await sql`SELECT * FROM products WHERE id = ${params.id}`;
    if (rows.length === 0) return fail('Product not found', 404);
    const status = typeof body.status === 'string' ? body.status : null;
    if (status !== null) {
      // Approving/rejecting is an admin action. Pausing (hidden) and
      // resuming for re-review (pending) are owner actions — reversible,
      // non-destructive, same open-owner-edit trust model as the price
      // edit below and the stays `available` toggle.
      if (status !== 'hidden' && status !== 'pending') {
        const auth = requireAdmin(req);
        if (auth) return auth;
      }
      if (!STATUSES.includes(status)) {
        return fail('status must be pending, approved, rejected or hidden', 400);
      }
      const updated = await sql`UPDATE products SET status = ${status}, updated_at = now()
        WHERE id = ${params.id} RETURNING *`;
      const item = mapProduct(updated[0]);
      await logAudit(`product.${status}`, 'product', params.id, item.title);
      return ok({ item });
    }
    // Seller owner-edit: price and/or mrp. No admin header needed.
    const priceRaw = body.price === undefined ? undefined : reqInt(body, 'price');
    const mrpRaw = body.mrp === undefined ? undefined : reqInt(body, 'mrp');
    if (priceRaw === undefined && mrpRaw === undefined) {
      return fail('nothing to update — send status, price or mrp', 400);
    }
    if (priceRaw === null || mrpRaw === null) return fail('price and mrp must be integers', 400);
    if (priceRaw !== undefined && priceRaw <= 0) return fail('price must be an integer above 0', 400);
    if (mrpRaw !== undefined && mrpRaw <= 0) return fail('mrp must be an integer above 0', 400);
    const current = rows[0] as Record<string, unknown>;
    const newPrice = priceRaw ?? Number(current.price);
    const newMrp = mrpRaw ?? Number(current.mrp);
    if (newMrp < newPrice) return fail('mrp must be at least the price', 400);
    const updated = await sql`UPDATE products SET price = ${newPrice}, mrp = ${newMrp}, updated_at = now()
      WHERE id = ${params.id} RETURNING *`;
    const item = mapProduct(updated[0]);
    await logAudit('product.price_updated', 'product', params.id, item.title);
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const sql = getSql();
    const rows = await sql`DELETE FROM products WHERE id = ${params.id} RETURNING id, title`;
    if (rows.length === 0) return fail('Product not found', 404);
    // No orphans: dependent offers, reports, reviews and enquiries go too.
    await sql`DELETE FROM offers WHERE product_id = ${params.id}`;
    await sql`DELETE FROM reports WHERE product_id = ${params.id}`;
    await sql`DELETE FROM reviews WHERE item_id = ${params.id} AND item_type = 'product'`;
    await sql`DELETE FROM enquiries WHERE item_id = ${params.id}`;
    await logAudit('product.deleted', 'product', params.id, String(rows[0].title ?? ''));
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return serverError(err);
  }
}
