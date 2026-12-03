// GET /api/marketplace — list with filters q / city / cat / max.
//   ?status=all (or a single status) is admin-only; unknown ?status= and
//   non-numeric ?max= are 400s. LIKE wildcards in q are escaped.
// POST /api/marketplace — create a user product (status 'pending', source 'user').
import { attachRealRatings, getSql, isDbConfigured, logAudit, mapProduct, newId } from '@/lib/db';
import { fail, firstError, likePattern, ok, optStr, paged, parseBody, parsePage, reqInt, reqStr, resolveStatusParam, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const CATEGORIES = ['Electronics', 'Furniture', 'Vehicles', 'Fashion', 'Sports', 'Appliances'];
const CONDITIONS = ['New', 'Used — Like New', 'Used — Good'];
const STATUSES = ['pending', 'approved', 'rejected', 'hidden'];

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const q = sp.get('q') || null;
    const city = sp.get('city') || null;
    const cat = sp.get('cat') || sp.get('category') || null;
    const maxRaw = sp.get('max');
    if (maxRaw !== null && !/^\d+$/.test(maxRaw)) return fail('max must be a number', 400);
    const max = maxRaw !== null ? Number(maxRaw) : null;
    const gate = resolveStatusParam(req, STATUSES);
    if (gate.error) return gate.error;
    const { limit, offset } = parsePage(sp);
    const like = q ? likePattern(q) : null;
    if (cat && !CATEGORIES.includes(cat)) return fail('Unknown category', 400);
    const sql = getSql();
    const [totalRows] = await sql`
      SELECT count(*)::int AS total FROM products
      WHERE (${like}::text IS NULL OR title ILIKE ${like} ESCAPE '\' OR category ILIKE ${like} ESCAPE '\' OR city ILIKE ${like} ESCAPE '\')
        AND (${city}::text IS NULL OR city = ${city})
        AND (${cat}::text IS NULL OR category = ${cat})
        AND (${max}::bigint IS NULL OR price <= ${max})
        AND (${gate.includeAll}::boolean OR status = ${gate.statusFilter ?? 'approved'})`;
    const rows = await sql`
      SELECT * FROM products
      WHERE (${like}::text IS NULL OR title ILIKE ${like} ESCAPE '\' OR category ILIKE ${like} ESCAPE '\' OR city ILIKE ${like} ESCAPE '\')
        AND (${city}::text IS NULL OR city = ${city})
        AND (${cat}::text IS NULL OR category = ${cat})
        AND (${max}::bigint IS NULL OR price <= ${max})
        AND (${gate.includeAll}::boolean OR status = ${gate.statusFilter ?? 'approved'})
      ORDER BY created_at ASC
      LIMIT ${limit} OFFSET ${offset}`;
    // Ratings come from real reviews only — never the stored seed totals.
    const items = await attachRealRatings(rows.map(mapProduct), 'product');
    return ok(paged(items, Number(totalRows.total ?? 0), limit, offset));
  } catch (err) {
    return serverError(err);
  }
}

const CATEGORY_IMG: Record<string, string> = {
  Electronics: 'https://images.unsplash.com/photo-1498049794561-7780e7231661?w=800&q=80',
  Furniture: 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=800&q=80',
  Vehicles: 'https://images.unsplash.com/photo-1502877338535-766e1452684a?w=800&q=80',
  Fashion: 'https://images.unsplash.com/photo-1445205170230-053b83016050?w=800&q=80',
  Sports: 'https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=800&q=80',
  Appliances: 'https://images.unsplash.com/photo-1556911220-bff31c812dba?w=800&q=80',
};

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const title = reqStr(body, 'title', 200);
    const category = reqStr(body, 'category', 100);
    const price = reqInt(body, 'price');
    const city = reqStr(body, 'city', 100);
    const locality = optStr(body, 'locality', 200);
    const state = optStr(body, 'state', 100);
    const pincodeRaw = optStr(body, 'pincode', 10);
    const pincode = pincodeRaw ? pincodeRaw.trim() : null;
    const mrpRaw = body.mrp === undefined ? undefined : reqInt(body, 'mrp');
    const err = firstError([
      !title ? 'title is required' : null,
      !category || !CATEGORIES.includes(category) ? 'category must be one of: ' + CATEGORIES.join(', ') : null,
      price === null || price <= 0 ? 'price must be an integer above 0' : null,
      !city ? 'city is required' : null,
      mrpRaw === null ? 'mrp must be an integer' : null,
      pincode !== null && !/^\d{6}$/.test(pincode) ? 'pincode must be 6 digits' : null,
    ]);
    if (err) return fail(err, 400);
    const condition = reqStr(body, 'condition', 50) || 'Used — Like New';
    if (!CONDITIONS.includes(condition)) return fail('condition is invalid', 400);
    // No MRP supplied means no MRP (mrp = price, so no savings line) —
    // never invent one from the price.
    const mrp = mrpRaw ?? (price as number);
    if (mrp < (price as number)) return fail('mrp must be at least the price', 400);
    const img = optStr(body, 'img', 2000) || CATEGORY_IMG[category as string];
    const desc = optStr(body, 'desc', 5000) || 'Posted on Brikflo.';
    const sql = getSql();
    const id = newId('u');
    const rows = await sql`INSERT INTO products
      (id, title, category, price, mrp, condition, city, locality, state, pincode, seller, verified, img,
       description, rating, status, source)
      VALUES (${id}, ${title}, ${category}, ${price}, ${mrp}, ${condition}, ${city}, ${locality}, ${state}, ${pincode},
        'You', false, ${img}, ${desc}, 0, 'pending', 'user')
      RETURNING *`;
    const item = mapProduct(rows[0]);
    await logAudit('product.created', 'product', id, item.title, 'public');
    return ok({ item }, 201);
  } catch (err) {
    return serverError(err);
  }
}
