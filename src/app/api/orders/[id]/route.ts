// PATCH /api/orders/[id] — cancel a marketplace order (admin header
// required). Body: { "status": "cancelled" }. Cancelling an already
// cancelled order is a no-op 200 (idempotent). No other status change
// exists — orders are 'placed' until cancelled.
import { getSql, isDbConfigured, logAudit, mapOrder } from '@/lib/db';
import { fail, methodNotAllowed, ok, parseBody, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const status = typeof body.status === 'string' ? body.status : null;
    if (status !== 'cancelled') return fail('status must be cancelled', 400);
    const sql = getSql();
    const rows = await sql`SELECT * FROM orders WHERE id = ${params.id} OR code = ${params.id}`;
    if (rows.length === 0) return fail('Order not found', 404);
    if (String(rows[0].status) === 'cancelled') return ok({ item: mapOrder(rows[0]) });
    const updated = await sql`UPDATE orders SET status = 'cancelled'
      WHERE id = ${params.id} OR code = ${params.id} RETURNING *`;
    const item = mapOrder(updated[0]);
    await logAudit('order.cancelled', 'order', item.id, `${item.code} · ${item.total}`);
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}

export async function GET() {
  return methodNotAllowed(['PATCH']);
}

export async function POST() {
  return methodNotAllowed(['PATCH']);
}

export async function DELETE() {
  return methodNotAllowed(['PATCH']);
}

export async function PUT() {
  return methodNotAllowed(['PATCH']);
}
