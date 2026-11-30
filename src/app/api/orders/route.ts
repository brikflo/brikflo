// GET /api/orders — list orders, newest first (admin header required).
// POST /api/orders — place a marketplace order (demo: no payment processed).
//   Body: { items: [{ productId, qty }], couponCode?, buyerName, buyerEmail,
//   buyerPhone, address, paymentMethod? }. Products must exist AND be
//   approved. Totals are computed SERVER-SIDE from DB prices: subtotal -
//   validated coupon % + 12% tax + platform fee % (settings). Client totals
//   are not accepted. Returns { order, code }; code is `BF-OR-` + 6 random
//   alphanumerics.
import { getSql, isDbConfigured, logAudit, mapOrder, newId } from '@/lib/db';
import { fail, firstError, ok, optStr, paged, parseBody, parsePage, rateLimit, randomCode, reqInt, reqStr, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const { limit, offset } = parsePage(new URL(req.url).searchParams);
    const sql = getSql();
    const [totalRows] = await sql`SELECT count(*)::int AS total FROM orders`;
    const rows = await sql`
      SELECT * FROM orders
      ORDER BY created_at DESC
      LIMIT ${limit} OFFSET ${offset}`;
    return ok(paged(rows.map(mapOrder), Number(totalRows.total ?? 0), limit, offset));
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const limited = rateLimit(req);
    if (limited) return limited;
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const buyerName = reqStr(body, 'buyerName', 200);
    const buyerEmail = reqStr(body, 'buyerEmail', 200);
    const buyerPhone = reqStr(body, 'buyerPhone', 50);
    const address = reqStr(body, 'address', 1000);
    const err = firstError([
      !buyerName ? 'buyerName is required' : null,
      !buyerEmail || !/^\S+@\S+\.\S+$/.test(buyerEmail) ? 'a valid buyerEmail is required' : null,
      !buyerPhone ? 'buyerPhone is required' : null,
      !address ? 'address is required' : null,
      !Array.isArray(body.items) || body.items.length === 0 ? 'items must be a non-empty array' : null,
      Array.isArray(body.items) && body.items.length > 50 ? 'at most 50 items per order' : null,
    ]);
    if (err) return fail(err, 400);
    // Validate every line: object, known product id, integer qty 1–99.
    type Line = { productId: string; qty: number };
    const lines: Line[] = [];
    for (const raw of body.items as unknown[]) {
      if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
        return fail('each item must be an object with productId and qty', 400);
      }
      const rec = raw as Record<string, unknown>;
      const productId = typeof rec.productId === 'string' ? rec.productId.trim() : '';
      const qty = rec.qty === undefined ? null : reqInt(rec as Record<string, unknown>, 'qty');
      if (!productId) return fail('each item needs a productId', 400);
      if (qty === null || qty < 1 || qty > 99) return fail('each item qty must be an integer 1–99', 400);
      lines.push({ productId, qty });
    }
    const sql = getSql();
    // Load all products in one query; every line must resolve to an
    // approved product, otherwise the order is rejected outright.
    const ids = [...new Set(lines.map((l) => l.productId))];
    const prodRows = await sql.query(
      'SELECT id, title, price, status FROM products WHERE id = ANY($1::text[])',
      [ids],
    );
    const byId = new Map<string, Record<string, unknown>>();
    for (const r of prodRows) byId.set(String(r.id), r as Record<string, unknown>);
    for (const l of lines) {
      const p = byId.get(l.productId);
      if (!p) return fail(`Product not found: ${l.productId}`, 404);
      if (String(p.status) !== 'approved') {
        return fail(`Product is not available: ${l.productId}`, 400);
      }
    }
    // Coupon: only an existing, active code discounts the order.
    const couponRaw = typeof body.couponCode === 'string' ? body.couponCode.trim().toUpperCase() : '';
    let couponCode: string | null = null;
    let couponPct = 0;
    if (couponRaw) {
      const couponRows = await sql`SELECT code, percent_off FROM coupons
        WHERE code = ${couponRaw} AND active = true`;
      if (couponRows.length > 0) {
        couponCode = String(couponRows[0].code);
        couponPct = Number(couponRows[0].percent_off ?? 0);
      }
    }
    const feeRows = await sql`SELECT platform_fee_percent FROM settings WHERE id = 'default'`;
    const feePct = feeRows.length > 0 ? Number(feeRows[0].platform_fee_percent ?? 0) : 0;
    // Demo payment choice, recorded on the order — no money moves.
    const paymentMethod = optStr(body, 'paymentMethod', 50);
    const items = lines.map((l) => {
      const p = byId.get(l.productId) as Record<string, unknown>;
      return {
        productId: l.productId,
        title: String(p.title ?? ''),
        qty: l.qty,
        price: Number(p.price ?? 0),
      };
    });
    const subtotal = items.reduce((s, it) => s + it.price * it.qty, 0);
    const discount = Math.round((subtotal * couponPct) / 100);
    const tax = Math.round(((subtotal - discount) * 12) / 100);
    const platformFee = feePct > 0 ? Math.round(((subtotal - discount) * feePct) / 100) : 0;
    const total = subtotal - discount + tax + platformFee;
    const id = newId('or');
    const code = randomCode('BF-OR-');
    const rows = await sql`INSERT INTO orders
      (id, code, buyer_name, buyer_email, buyer_phone, address, items,
       subtotal, discount, tax, platform_fee, total, coupon_code, status, payment_method)
      VALUES (${id}, ${code}, ${buyerName}, ${buyerEmail}, ${buyerPhone}, ${address},
        ${JSON.stringify(items)}, ${subtotal}, ${discount}, ${tax}, ${platformFee},
        ${total}, ${couponCode}, 'placed', ${paymentMethod})
      RETURNING *`;
    const order = mapOrder(rows[0]);
    await logAudit('order.created', 'order', id, `${code} · ${total}`, 'public');
    return ok({ order, code }, 201);
  } catch (err) {
    return serverError(err);
  }
}
