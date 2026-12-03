// GET /api/stays/[id] — one stay with its rooms.
// PATCH — host/admin: change price, availability and/or status.
//   A `status` in the body requires the admin header; price/available
//   stay open for the host flow. A price change updates ALL room prices
//   (not just the first room) and is audited.
// DELETE — remove the stay (rooms cascade via FK) plus dependent reviews
// and enquiries in the same handler. Admin only (Round 4: the open
// owner-remove flow let any anonymous caller delete any stay).
import { attachPriceSummary, attachRealRatings, getPartnerPriceSources, getSql, isDbConfigured, logAudit, mapRoom, mapStay } from '@/lib/db';
import { fail, firstError, ok, optBool, optInt, parseBody, requireAdmin, resolveDetailStatus, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const STATUSES = ['pending', 'approved', 'rejected', 'hidden'];

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const gate = resolveDetailStatus(req);
    if (gate.error) return gate.error;
    const sql = getSql();
    const rows = await sql`SELECT * FROM stays WHERE id = ${params.id}`;
    if (rows.length === 0) return fail('Stay not found', 404);
    const item = mapStay(rows[0], []);
    if (!gate.includeAll && item.status !== 'approved') {
      return fail('Stay not found', 404);
    }
    const roomRows = await sql`SELECT * FROM rooms WHERE stay_id = ${params.id} ORDER BY id ASC`;
    const partners = (await getPartnerPriceSources([params.id])).get(params.id) ?? [];
    const enriched = attachPriceSummary(mapStay(rows[0], roomRows.map(mapRoom)), partners, true);
    // Ratings come from real reviews only — never the stored seed totals.
    await attachRealRatings([enriched], 'stay');
    return ok({ item: enriched });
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
    // Any status change is an admin action.
    if (status !== null) {
      const auth = requireAdmin(req);
      if (auth) return auth;
    }
    const price = optInt(body, 'price');
    const available = optBool(body, 'available');
    const err = firstError([
      status !== null && !STATUSES.includes(status) ? 'status must be pending, approved, rejected or hidden' : null,
      price === null ? 'price must be an integer' : null,
      price !== undefined && price !== null && price <= 0 ? 'price must be above 0' : null,
      status === null && price === undefined && available === undefined ? 'nothing to update' : null,
    ]);
    if (err) return fail(err, 400);
    const sql = getSql();
    const rows = await sql`SELECT * FROM stays WHERE id = ${params.id}`;
    if (rows.length === 0) return fail('Stay not found', 404);
    const oldPrice = Number(rows[0].price);
    const updated = await sql`UPDATE stays SET
        status = COALESCE(${status}, status),
        price = COALESCE(${price ?? null}, price),
        available = COALESCE(${available ?? null}, available),
        updated_at = now()
      WHERE id = ${params.id} RETURNING *`;
    // Keep ALL room prices in step with the stay price.
    if (price !== undefined && price !== null) {
      await sql`UPDATE rooms SET price = ${price} WHERE stay_id = ${params.id}`;
    }
    const roomRows = await sql`SELECT * FROM rooms WHERE stay_id = ${params.id} ORDER BY id ASC`;
    const item = mapStay(updated[0], roomRows.map(mapRoom));
    if (status) await logAudit(`stay.${status}`, 'stay', params.id, item.name);
    if (price !== undefined && price !== null && price !== oldPrice) {
      await logAudit('stay.price_updated', 'stay', params.id, `${item.name} · ${oldPrice} → ${price}`);
    }
    if (available !== undefined) await logAudit(available ? 'stay.resumed' : 'stay.paused', 'stay', params.id, item.name);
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
    const rows = await sql`DELETE FROM stays WHERE id = ${params.id} RETURNING id, name`;
    if (rows.length === 0) return fail('Stay not found', 404);
    // Rooms cascade via FK (verified: rooms.stay_id REFERENCES stays ON
    // DELETE CASCADE). Reviews/enquiries have no FK, so delete them here.
    await sql`DELETE FROM reviews WHERE item_id = ${params.id} AND item_type = 'stay'`;
    await sql`DELETE FROM enquiries WHERE item_id = ${params.id}`;
    await logAudit('stay.deleted', 'stay', params.id, String(rows[0].name ?? ''));
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return serverError(err);
  }
}
