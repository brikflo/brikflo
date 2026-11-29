// GET /api/marketplace — list with filters q / city / cat / max.
// POST /api/marketplace — create a user product (status 'pending', source 'user').
import { getSql, isDbConfigured, mapProduct, newId } from '@/lib/db';
import { fail, firstError, ok, optStr, parseBody, parseLimit, reqNum, reqStr, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const CATEGORIES = ['Electronics', 'Furniture', 'Vehicles', 'Fashion', 'Sports', 'Appliances'];
const CONDITIONS = ['New', 'Used — Like New', 'Used — Good'];

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const q = sp.get('q') || null;
    const city = sp.get('city') || null;
    const cat = sp.get('cat') || sp.get('category') || null;
    const maxRaw = sp.get('max');
    const max = maxRaw !== null && /^\d+$/.test(maxRaw) ? Number(maxRaw) : null;
    const includeAll = sp.get('status') === 'all';
    const limit = parseLimit(sp);
    if (cat && !CATEGORIES.includes(cat)) return fail('Unknown category', 400);
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM products
      WHERE (${q}::text IS NULL OR title ILIKE '%' || ${q} || '%' OR category ILIKE '%' || ${q} || '%' OR city ILIKE '%' || ${q} || '%')
        AND (${city}::text IS NULL OR city = ${city})
        AND (${cat}::text IS NULL OR category = ${cat})
        AND (${max}::bigint IS NULL OR price <= ${max})
        AND (${includeAll}::boolean OR status NOT IN ('hidden', 'rejected'))
      ORDER BY created_at ASC
      LIMIT ${limit}`;
    return ok({ items: rows.map(mapProduct), count: rows.length });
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
    const price = reqNum(body, 'price');
    const city = reqStr(body, 'city', 100);
    const err = firstError([
      !title ? 'title is required' : null,
      !category || !CATEGORIES.includes(category) ? 'category must be one of: ' + CATEGORIES.join(', ') : null,
      price === null || price <= 0 ? 'price must be above 0' : null,
      !city ? 'city is required' : null,
    ]);
    if (err) return fail(err, 400);
    const condition = reqStr(body, 'condition', 50) || 'Used — Like New';
    if (!CONDITIONS.includes(condition)) return fail('condition is invalid', 400);
    const mrp = reqNum(body, 'mrp') ?? Math.round((price as number) * 1.15);
    if (mrp < (price as number)) return fail('mrp must be at least the price', 400);
    const img = optStr(body, 'img', 2000) || CATEGORY_IMG[category as string];
    const desc = optStr(body, 'desc', 5000) || 'Posted on Brikflo.';
    const sql = getSql();
    const id = newId('u');
    const rows = await sql`INSERT INTO products
      (id, title, category, price, mrp, condition, city, seller, verified, img,
       description, rating, status, source)
      VALUES (${id}, ${title}, ${category}, ${price}, ${mrp}, ${condition}, ${city},
        'You', false, ${img}, ${desc}, 5, 'pending', 'user')
      RETURNING *`;
    return ok({ item: mapProduct(rows[0]) }, 201);
  } catch (err) {
    return serverError(err);
  }
}
