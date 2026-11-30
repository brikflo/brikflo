// PATCH /api/coupons/[code] — admin: enable/disable a coupon, or edit its
// percent off / description: { "active": false } | { "percentOff": 20 } |
// { "description": "..." }. Every change is written to the audit log under
// the stable action `coupon.updated`, with the percent in the detail.
import { getSql, isDbConfigured, logAudit, mapCoupon } from '@/lib/db';
import { fail, methodNotAllowed, ok, optBool, optInt, optStr, parseBody, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request, { params }: { params: { code: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const active = optBool(body, 'active');
    const percentOff = optInt(body, 'percentOff');
    const description = body.description === undefined ? undefined : optStr(body, 'description', 500);
    if (active === undefined && percentOff === undefined && description === undefined) {
      return fail('nothing to update (active, percentOff or description)', 400);
    }
    if (percentOff === null) return fail('percentOff must be an integer', 400);
    if (percentOff !== undefined && (percentOff <= 0 || percentOff > 100)) {
      return fail('percentOff must be 1–100', 400);
    }
    if (description === null) return fail('description must be a string', 400);
    const sql = getSql();
    const existing = await sql`SELECT * FROM coupons WHERE code = ${params.code.toUpperCase()}`;
    if (existing.length === 0) return fail('Coupon not found', 404);
    const updated = await sql`UPDATE coupons SET
        active = COALESCE(${active ?? null}, active),
        percent_off = COALESCE(${percentOff ?? null}, percent_off),
        description = COALESCE(${description ?? null}, description)
      WHERE code = ${params.code.toUpperCase()} RETURNING *`;
    const item = mapCoupon(updated[0]);
    const changes: string[] = [];
    if (active !== undefined) changes.push(active ? 'enabled' : 'disabled');
    if (percentOff !== undefined) changes.push(`${percentOff}% off`);
    if (description !== undefined) changes.push('description edited');
    await logAudit('coupon.updated', 'coupon', item.code, changes.join(', ') || 'updated');
    return ok({ item });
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

export async function DELETE(req: Request, { params }: { params: { code: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const sql = getSql();
    const rows = await sql`DELETE FROM coupons WHERE code = ${params.code.toUpperCase()} RETURNING code`;
    if (rows.length === 0) return fail('Coupon not found', 404);
    await logAudit('coupon.deleted', 'coupon', String(rows[0].code), 'deleted');
    return ok({ ok: true, code: String(rows[0].code) });
  } catch (err) {
    return serverError(err);
  }
}

export async function PUT() {
  return methodNotAllowed(['PATCH', 'DELETE']);
}
