// PATCH /api/offers/[id] — seller/buyer action:
//   { "status": "Accepted" } | { "status": "Declined" }
//   | { "status": "Countered", "counter": 12345 }
//   | { "status": "Accepted", "amount": 12345 }  (buyer accepts a counter)
// DELETE /api/offers/[id] — remove the offer (admin).
import { getSql, isDbConfigured, logAudit, mapOffer } from '@/lib/db';
import { fail, firstError, ok, parseBody, reqNum, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const STATUSES = ['Sent', 'Accepted', 'Declined', 'Countered'];

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const status = typeof body.status === 'string' ? body.status : null;
    const counter = reqNum(body, 'counter');
    const amount = reqNum(body, 'amount');
    const err = firstError([
      !status || !STATUSES.includes(status) ? 'status must be Sent, Accepted, Declined or Countered' : null,
      status === 'Countered' && (counter === null || counter <= 0) ? 'a counter price above 0 is required' : null,
      amount !== null && amount <= 0 ? 'amount must be above 0' : null,
    ]);
    if (err) return fail(err, 400);
    const sql = getSql();
    const rows = await sql`SELECT * FROM offers WHERE id = ${params.id}`;
    if (rows.length === 0) return fail('Offer not found', 404);
    const updated = await sql`UPDATE offers SET
        status = ${status},
        counter_amount = ${status === 'Countered' ? counter : null},
        amount = COALESCE(${status === 'Accepted' && amount !== null ? amount : null}, amount),
        updated_at = now()
      WHERE id = ${params.id} RETURNING *`;
    const item = mapOffer(updated[0]);
    await logAudit(`offer.${status.toLowerCase()}`, 'offer', params.id, `${item.title} · ${item.amount}`);
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sql = getSql();
    const rows = await sql`DELETE FROM offers WHERE id = ${params.id} RETURNING id, title`;
    if (rows.length === 0) return fail('Offer not found', 404);
    await logAudit('offer.deleted', 'offer', params.id, String(rows[0].title ?? ''));
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return serverError(err);
  }
}
