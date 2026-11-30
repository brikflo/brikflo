// GET /api/bookings/[id] — one booking (id or booking code, e.g. BF-ST-XXXXXX).
//   Guest email/phone are stripped unless the admin header is present.
// PATCH — cancel: { "status": "cancelled" } or { "action": "cancel" }.
// DELETE — remove the booking record (admin header required).
import { getSql, isDbConfigured, logAudit, mapBooking, stripBookingPII } from '@/lib/db';
import { fail, isAdmin, ok, parseBody, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

async function findBooking(sql: ReturnType<typeof getSql>, id: string) {
  const rows = await sql`SELECT * FROM bookings WHERE id = ${id} OR code = ${id}`;
  return rows;
}

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const rows = await findBooking(getSql(), params.id);
    if (rows.length === 0) return fail('Booking not found', 404);
    const item = mapBooking(rows[0]);
    return ok({ item: isAdmin(req) ? item : stripBookingPII(item) });
  } catch (err) {
    return serverError(err);
  }
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const cancel = body.status === 'cancelled' || body.action === 'cancel';
    if (!cancel) return fail('Only cancellation is supported: { "status": "cancelled" }', 400);
    const sql = getSql();
    const rows = await findBooking(sql, params.id);
    if (rows.length === 0) return fail('Booking not found', 404);
    if (rows[0].status === 'cancelled') return ok({ item: mapBooking(rows[0]) });
    const updated = await sql`UPDATE bookings SET status = 'cancelled'
      WHERE id = ${String(rows[0].id)} RETURNING *`;
    const item = mapBooking(updated[0]);
    await logAudit('booking.cancelled', 'booking', item.id, `${item.stay} · ${item.code}`);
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
    const rows = await findBooking(sql, params.id);
    if (rows.length === 0) return fail('Booking not found', 404);
    await sql`DELETE FROM bookings WHERE id = ${String(rows[0].id)}`;
    await logAudit('booking.deleted', 'booking', String(rows[0].id), String(rows[0].code ?? ''));
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return serverError(err);
  }
}
