// PATCH /api/offers/[id] — seller/buyer action:
//   { "status": "Accepted" } | { "status": "Declined" }
//   | { "status": "Countered", "counter": 12345 }
//   | { "status": "Accepted", "amount": 12345 }  (buyer accepts a counter)
//   State machine: Sent → Accepted|Declined|Countered;
//   Countered → Accepted|Declined; Accepted/Declined are terminal.
//   A counter_amount set on Countered is KEPT on later changes (never wiped).
// DELETE /api/offers/[id] — remove the offer. Admin only (Round 4: the
// open flow let any anonymous caller delete any offer). Buyers withdraw
// an offer via PATCH { status: 'Declined' } instead; the admin Offers &
// Enquiries tab sends the admin header.
import { getSql, isDbConfigured, logAudit, mapOffer } from '@/lib/db';
import { fail, firstError, methodNotAllowed, ok, optInt, parseBody, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const STATUSES = ['Sent', 'Accepted', 'Declined', 'Countered'] as const;

// Allowed next states per current state (terminal states have none).
const TRANSITIONS: Record<string, string[]> = {
  Sent: ['Accepted', 'Declined', 'Countered'],
  Countered: ['Accepted', 'Declined'],
  Accepted: [],
  Declined: [],
};

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const status = typeof body.status === 'string' ? body.status : null;
    const counter = optInt(body, 'counter');
    const amount = optInt(body, 'amount');
    const err = firstError([
      !status || !(STATUSES as readonly string[]).includes(status) ? 'status must be Sent, Accepted, Declined or Countered' : null,
      status === 'Countered' && (counter === undefined || counter === null || counter <= 0)
        ? 'a counter price above 0 is required' : null,
      counter === null ? 'counter must be an integer' : null,
      amount === null ? 'amount must be an integer' : null,
      amount !== undefined && amount !== null && amount <= 0 ? 'amount must be above 0' : null,
    ]);
    if (err) return fail(err, 400);
    const sql = getSql();
    const rows = await sql`SELECT * FROM offers WHERE id = ${params.id}`;
    if (rows.length === 0) return fail('Offer not found', 404);
    const current = String(rows[0].status);
    if (!TRANSITIONS[current]?.includes(status as string)) {
      return fail(`Cannot move an offer from ${current} to ${status}`, 400);
    }
    // counter_amount is only written on Countered; on any other transition
    // the stored counter is left untouched (never wiped).
    const updated = await sql`UPDATE offers SET
        status = ${status},
        counter_amount = CASE WHEN ${status === 'Countered'} THEN ${counter ?? null} ELSE counter_amount END,
        amount = COALESCE(${status === 'Accepted' && amount !== undefined ? amount : null}, amount),
        updated_at = now()
      WHERE id = ${params.id} RETURNING *`;
    const item = mapOffer(updated[0]);
    await logAudit(`offer.${(status as string).toLowerCase()}`, 'offer', params.id, `${item.title} · ${item.amount}`);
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
    const rows = await sql`DELETE FROM offers WHERE id = ${params.id} RETURNING id, title`;
    if (rows.length === 0) return fail('Offer not found', 404);
    await logAudit('offer.deleted', 'offer', params.id, String(rows[0].title ?? ''));
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return serverError(err);
  }
}

export async function GET() {
  return methodNotAllowed(['PATCH', 'DELETE']);
}

export async function POST() {
  return methodNotAllowed(['PATCH', 'DELETE']);
}

export async function PUT() {
  return methodNotAllowed(['PATCH', 'DELETE']);
}
