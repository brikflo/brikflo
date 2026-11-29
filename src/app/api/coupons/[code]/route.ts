// PATCH /api/coupons/[code] — enable / disable a coupon: { "active": false }.
import { getSql, isDbConfigured, logAudit, mapCoupon } from '@/lib/db';
import { fail, ok, optBool, parseBody, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request, { params }: { params: { code: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const active = optBool(body, 'active');
    if (active === undefined) return fail('active must be true or false', 400);
    const sql = getSql();
    const updated = await sql`UPDATE coupons SET active = ${active}
      WHERE code = ${params.code.toUpperCase()} RETURNING *`;
    if (updated.length === 0) return fail('Coupon not found', 404);
    const item = mapCoupon(updated[0]);
    await logAudit(active ? 'coupon.enabled' : 'coupon.disabled', 'coupon', item.code);
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}
