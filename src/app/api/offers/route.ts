// GET /api/offers — list (?productId=, ?status=, ?limit=&offset=).
// POST /api/offers — buyer makes an offer on a product. The product must
// exist AND be approved — offers against pending/hidden/rejected products
// are rejected (404 when missing, 400 when not approved).
import { getSql, isDbConfigured, logAudit, mapOffer, newId, today } from '@/lib/db';
import { fail, firstError, ok, optStr, paged, parseBody, parsePage, rateLimit, reqInt, reqStr, serverError } from '@/lib/http';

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
    const { limit, offset } = parsePage(sp);
    const sql = getSql();
    const [totalRows] = await sql`
      SELECT count(*)::int AS total FROM offers
      WHERE (${productId}::text IS NULL OR product_id = ${productId})
        AND (${status}::text IS NULL OR status = ${status})`;
    const rows = await sql`
      SELECT * FROM offers
      WHERE (${productId}::text IS NULL OR product_id = ${productId})
        AND (${status}::text IS NULL OR status = ${status})
      ORDER BY created_at DESC
      LIMIT ${limit} OFFSET ${offset}`;
    return ok(paged(rows.map(mapOffer), Number(totalRows.total ?? 0), limit, offset));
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
    const productId = reqStr(body, 'productId', 100);
    const title = reqStr(body, 'title', 200);
    const amount = reqInt(body, 'amount');
    const seller = reqStr(body, 'seller', 200) || '';
    const err = firstError([
      !productId ? 'productId is required' : null,
      !title ? 'title is required' : null,
      amount === null || amount <= 0 ? 'amount must be an integer above 0' : null,
    ]);
    if (err) return fail(err, 400);
    const sql = getSql();
    const exists = await sql`SELECT id, status FROM products WHERE id = ${productId}`;
    if (exists.length === 0) return fail('Product not found', 404);
    if (String(exists[0].status) !== 'approved') {
      return fail('Product is not available for offers', 400);
    }
    const buyerName = optStr(body, 'buyerName', 200);
    const id = newId('of');
    const rows = await sql`INSERT INTO offers
      (id, product_id, title, amount, seller, buyer_name, status, offer_date)
      VALUES (${id}, ${productId}, ${title}, ${amount}, ${seller},
        ${buyerName}, 'Sent', ${today()})
      RETURNING *`;
    const item = mapOffer(rows[0]);
    await logAudit('offer.created', 'offer', id, `${item.title} · ${item.amount}`, 'public');
    return ok({ item }, 201);
  } catch (err) {
    return serverError(err);
  }
}
