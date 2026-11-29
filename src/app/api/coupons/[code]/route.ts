// PATCH /api/coupons/[code] — admin: enable/disable a coupon, or edit its
// percent off / description: { "active": false } | { "percentOff": 20 } |
// { "description": "..." }. Every change is written to the audit log.
import { getSql, isDbConfigured, logAudit, mapCoupon } from '@/lib/db';
import { fail, ok, optBool, optStr, parseBody, reqNum, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request, { params }: { params: { code: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const active = optBool(body, 'active');
    const percentOff = body.percentOff === undefined ? undefined : reqNum(body, 'percentOff');
    const description = body.description === undefined ? undefined : optStr(body, 'description', 500);
    if (active === undefined && percentOff === undefined && description === undefined) {
      return fail('nothing to update (active, percentOff or description)', 400);
    }
    if (percentOff !== undefined
      && (percentOff === null || !Number.isInteger(percentOff) || percentOff <= 0 || percentOff > 100)) {
      return fail('percentOff must be 1–100', 400);
    }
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
    await logAudit(`coupon.${changes.join(', ') || 'updated'}`, 'coupon', item.code);
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}
