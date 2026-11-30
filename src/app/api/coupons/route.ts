// GET /api/coupons — validate a code (?code=BRIK10) or list all coupons.
//   Validation answer is always 200: { valid, code, percentOff, description }.
// POST /api/coupons — create a coupon (admin header required). Creation is
// audited. A duplicate code is a 409, including a race on the unique index.
import { getSql, isDbConfigured, logAudit, mapCoupon } from '@/lib/db';
import { fail, firstError, ok, optStr, paged, parseBody, parsePage, reqInt, reqStr, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const code = sp.get('code');
    const sql = getSql();
    if (code) {
      const rows = await sql`SELECT * FROM coupons WHERE code = ${code.trim().toUpperCase()}`;
      if (rows.length === 0 || !rows[0].active) {
        return ok({ valid: false, code: code.trim().toUpperCase(), percentOff: 0, description: null });
      }
      const c = mapCoupon(rows[0]);
      return ok({ valid: true, code: c.code, percentOff: c.percentOff, description: c.description });
    }
    const { limit, offset } = parsePage(sp);
    const [totalRows] = await sql`SELECT count(*)::int AS total FROM coupons`;
    const rows = await sql`SELECT c.*,
        (SELECT count(*)::int FROM bookings b WHERE b.coupon_code = c.code) AS usage_count
      FROM coupons c ORDER BY c.code ASC LIMIT ${limit} OFFSET ${offset}`;
    return ok(paged(rows.map(mapCoupon), Number(totalRows.total ?? 0), limit, offset));
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const code = reqStr(body, 'code', 50)?.toUpperCase();
    const percentOff = reqInt(body, 'percentOff');
    const err = firstError([
      !code || !/^[A-Z0-9]{3,20}$/.test(code) ? 'code must be 3–20 letters/digits' : null,
      percentOff === null || percentOff <= 0 || percentOff > 100
        ? 'percentOff must be an integer 1–100' : null,
    ]);
    if (err) return fail(err, 400);
    const description = optStr(body, 'description', 500);
    const sql = getSql();
    const existing = await sql`SELECT code FROM coupons WHERE code = ${code}`;
    if (existing.length > 0) return fail('Coupon code already exists', 409);
    try {
      const rows = await sql`INSERT INTO coupons (code, percent_off, active, description)
        VALUES (${code}, ${percentOff}, true, ${description}) RETURNING *`;
      await logAudit('coupon.created', 'coupon', code as string, `${percentOff}% off`);
      return ok({ item: mapCoupon(rows[0]) }, 201);
    } catch (e) {
      // Race with a concurrent create: unique violation -> 409, not 500.
      if (e instanceof Error && 'code' in e && (e as { code?: string }).code === '23505') {
        return fail('Coupon code already exists', 409);
      }
      throw e;
    }
  } catch (err) {
    return serverError(err);
  }
}
