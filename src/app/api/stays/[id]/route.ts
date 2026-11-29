// GET /api/stays/[id] — one stay with its rooms.
// PATCH — host/admin: change price, availability and/or status.
// DELETE — remove the stay (rooms cascade).
import { getSql, isDbConfigured, logAudit, mapRoom, mapStay } from '@/lib/db';
import { fail, firstError, ok, optBool, parseBody, reqNum, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const STATUSES = ['pending', 'approved', 'rejected', 'hidden'];

export async function GET(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const includeAll = new URL(req.url).searchParams.get('status') === 'all';
    const sql = getSql();
    const rows = await sql`SELECT * FROM stays WHERE id = ${params.id}`;
    if (rows.length === 0) return fail('Stay not found', 404);
    const item = mapStay(rows[0], []);
    if (!includeAll && (item.status === 'hidden' || item.status === 'rejected')) {
      return fail('Stay not found', 404);
    }
    const roomRows = await sql`SELECT * FROM rooms WHERE stay_id = ${params.id} ORDER BY id ASC`;
    return ok({ item: mapStay(rows[0], roomRows.map(mapRoom)) });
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
    const available = optBool(body, 'available');
    const err = firstError([
      status !== null && !STATUSES.includes(status) ? 'status must be pending, approved, rejected or hidden' : null,
      price !== null && price <= 0 ? 'price must be above 0' : null,
      status === null && price === null && available === undefined ? 'nothing to update' : null,
    ]);
    if (err) return fail(err, 400);
    const sql = getSql();
    const rows = await sql`SELECT * FROM stays WHERE id = ${params.id}`;
    if (rows.length === 0) return fail('Stay not found', 404);
    const updated = await sql`UPDATE stays SET
        status = COALESCE(${status}, status),
        price = COALESCE(${price}, price),
        available = COALESCE(${available ?? null}, available),
        updated_at = now()
      WHERE id = ${params.id} RETURNING *`;
    // Keep the first room's price in step with the stay price (host
    // dashboard behaviour: rooms follow the first room's price).
    if (price !== null) {
      await sql`UPDATE rooms SET price = ${price}
        WHERE stay_id = ${params.id}
          AND id = (SELECT id FROM rooms WHERE stay_id = ${params.id} ORDER BY id ASC LIMIT 1)`;
    }
    const roomRows = await sql`SELECT * FROM rooms WHERE stay_id = ${params.id} ORDER BY id ASC`;
    const item = mapStay(updated[0], roomRows.map(mapRoom));
    if (status) await logAudit(`stay.${status}`, 'stay', params.id, item.name);
    if (available !== undefined) await logAudit(available ? 'stay.resumed' : 'stay.paused', 'stay', params.id, item.name);
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sql = getSql();
    const rows = await sql`DELETE FROM stays WHERE id = ${params.id} RETURNING id, name`;
    if (rows.length === 0) return fail('Stay not found', 404);
    await logAudit('stay.deleted', 'stay', params.id, String(rows[0].name ?? ''));
    return ok({ ok: true, id: params.id });
  } catch (err) {
    return serverError(err);
  }
}
