// GET /api/properties/[id] — one property (404 when missing or not approved
// for public callers; ?status=all bypasses the visibility filter, admin only).
// PATCH — change status (admin header required when `status` is in the body)
// and/or price (price change recomputes priceLabel server-side and is audited).
// DELETE — remove the listing permanently, plus its dependent reviews and
// enquiries. Admin only (Round 4: the open owner-remove flow let any
// anonymous caller delete any listing). Owners ask an admin to remove a
// listing; the dashboard no longer shows a remove button to non-admins.
import { attachRealRatings, getSql, isDbConfigured, logAudit, mapProperty } from '@/lib/db';
import { computePriceLabel, fail, firstError, ok, optInt, parseBody, requireAdmin, resolveDetailStatus, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const STATUSES = ['pending', 'approved', 'rejected', 'hidden'];

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const gate = resolveDetailStatus(req);
    if (gate.error) return gate.error;
    const sql = getSql();
    const rows = await sql`SELECT * FROM properties WHERE id = ${params.id}`;
    if (rows.length === 0) return fail('Property not found', 404);
    const item = mapProperty(rows[0]);
    if (!gate.includeAll && item.status !== 'approved') {
      return fail('Property not found', 404);
    }
    // Ratings come from real reviews only — never the stored seed totals.
    await attachRealRatings([item], 'property');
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
    // Approving/rejecting is an admin action. Pausing (hidden) and
    // resuming for re-review (pending) are owner actions — reversible,
    // non-destructive, and the same open-owner-edit trust model as the
    // price edit below and the stays `available` toggle.
    if (status !== null && status !== 'hidden' && status !== 'pending') {
      const auth = requireAdmin(req);
      if (auth) return auth;
    }
    const price = optInt(body, 'price');
    const err = firstError([
      status !== null && !STATUSES.includes(status) ? 'status must be pending, approved, rejected or hidden' : null,
      price === null ? 'price must be an integer' : null,
      price !== undefined && price !== null && price <= 0 ? 'price must be above 0' : null,
      status === null && price === undefined ? 'nothing to update' : null,
    ]);
    if (err) return fail(err, 400);
    const sql = getSql();
    const rows = await sql`SELECT * FROM properties WHERE id = ${params.id}`;
    if (rows.length === 0) return fail('Property not found', 404);
    const oldPrice = Number(rows[0].price);
    // Price label must use the row's own listing type: a Rent/PG price
    // recomputed without it becomes "₹0 L" instead of "₹25,000/mo".
    const newLabel = price !== undefined && price !== null ? computePriceLabel(price, String(rows[0].listing_type ?? '')) : null;
    const updated = await sql`UPDATE properties SET
        status = COALESCE(${status}, status),
        price = COALESCE(${price ?? null}, price),
        price_label = COALESCE(${newLabel}, price_label),
        updated_at = now()
      WHERE id = ${params.id} RETURNING *`;
    const item = mapProperty(updated[0]);
    if (status) await logAudit(`property.${status}`, 'property', params.id, item.title);
    if (price !== undefined && price !== null && price !== oldPrice) {
      await logAudit('property.price_updated', 'property', params.id, `${item.title} · ${oldPrice} → ${price}`);
    }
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
    const rows = await sql`DELETE FROM properties WHERE id = ${params.id} RETURNING id, title`;
    if (rows.length === 0) return fail('Property not found', 404);
    // No orphans: drop dependent reviews and enquiries in the same handler.
    await sql`DELETE FROM reviews WHERE item_id = ${params.id} AND item_type = 'property'`;
    await sql`DELETE FROM enquiries WHERE item_id = ${params.id}`;
    await logAudit('property.deleted', 'property', params.id, String(rows[0].title ?? ''));
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return serverError(err);
  }
}
