// GET /api/offers — list (?productId=, ?status=).
// POST /api/offers — buyer makes an offer on a product.
import { getSql, isDbConfigured, mapOffer, newId, today } from '@/lib/db';
import { fail, firstError, ok, optStr, parseBody, parseLimit, reqNum, reqStr, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const productId = sp.get('productId') || null;
    const status = sp.get('status') || null;
    if (status && !['Sent', 'Accepted', 'Declined', 'Countered'].includes(status)) {
      return fail('Unknown offer status', 400);
    }
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM offers
      WHERE (${productId}::text IS NULL OR product_id = ${productId})
        AND (${status}::text IS NULL OR status = ${status})
      ORDER BY created_at DESC
      LIMIT ${parseLimit(sp)}`;
    return ok({ items: rows.map(mapOffer), count: rows.length });
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const productId = reqStr(body, 'productId', 100);
    const title = reqStr(body, 'title', 200);
    const amount = reqNum(body, 'amount');
    const seller = reqStr(body, 'seller', 200) || '';
    const err = firstError([
      !productId ? 'productId is required' : null,
      !title ? 'title is required' : null,
      amount === null || amount <= 0 ? 'amount must be above 0' : null,
    ]);
    if (err) return fail(err, 400);
    const sql = getSql();
    const exists = await sql`SELECT id FROM products WHERE id = ${productId}`;
    if (exists.length === 0) return fail('Product not found', 404);
    const buyerName = optStr(body, 'buyerName', 200);
    const rows = await sql`INSERT INTO offers
      (id, product_id, title, amount, seller, buyer_name, status, offer_date)
      VALUES (${newId('of')}, ${productId}, ${title}, ${amount}, ${seller},
        ${buyerName}, 'Sent', ${today()})
      RETURNING *`;
    return ok({ item: mapOffer(rows[0]) }, 201);
  } catch (err) {
    return serverError(err);
  }
}
