// GET /api/properties — list with filters q / city / type / budget.
//   Public callers see approved listings only (pending/rejected/hidden are admin-only);
//   ?status=all (or a single status) returns other rows but requires the admin header.
//   Unknown ?budget= / ?status= values are 400s, not silent fallbacks.
// POST /api/properties — create a user listing (status 'pending', source 'user').
//   `type` is allow-listed; priceLabel is always computed server-side with the
//   shared rule (see computePriceLabel) — any client priceLabel is ignored.
import { getSql, isDbConfigured, logAudit, mapProperty, newId } from '@/lib/db';
import { computePriceLabel, fail, firstError, likePattern, ok, optBool, optStr, paged, parseBody, parsePage, reqInt, reqStr, resolveStatusParam, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const LISTING_TYPES = ['Buy', 'Rent', 'PG', 'Commercial', 'Plot'];
const FURNISHINGS = ['Furnished', 'Semi-Furnished', 'Unfurnished'];
// Property `type` allow-list: the audit list, plus 'Row House' — the post
// form and the seed data both use it (House/Commercial/Shop are accepted
// even though the form does not send them yet).
const PROPERTY_TYPES = ['Apartment', 'Villa', 'House', 'Row House', 'Plot', 'PG', 'Commercial', 'Shop', 'Office'];
const STATUSES = ['pending', 'approved', 'rejected', 'hidden'];

const BUDGETS: Record<string, [number | null, number | null]> = {
  'Under 50L': [null, 5000000],
  'Under 1 Cr': [null, 10000000],
  '1–2 Cr': [10000000, 20000000],
  'Above 2 Cr': [20000000, null],
};

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const q = sp.get('q') || null;
    const city = sp.get('city') || null;
    const type = sp.get('type') || sp.get('listingType') || null;
    const budgetRaw = sp.get('budget');
    if (budgetRaw !== null && !(budgetRaw in BUDGETS)) return fail('Unknown budget', 400);
    const [minPrice, maxPrice] = budgetRaw ? BUDGETS[budgetRaw] : [null, null];
    const gate = resolveStatusParam(req, STATUSES);
    if (gate.error) return gate.error;
    const { limit, offset } = parsePage(sp);
    const like = q ? likePattern(q) : null;
    if (type && !LISTING_TYPES.includes(type)) return fail('Unknown listing type', 400);
    const sql = getSql();
    const [totalRows] = await sql`
      SELECT count(*)::int AS total FROM properties
      WHERE (${like}::text IS NULL OR title ILIKE ${like} ESCAPE '\' OR locality ILIKE ${like} ESCAPE '\' OR city ILIKE ${like} ESCAPE '\')
        AND (${city}::text IS NULL OR city = ${city})
        AND (${type}::text IS NULL OR listing_type = ${type})
        AND (${minPrice}::bigint IS NULL OR price >= ${minPrice})
        AND (${maxPrice}::bigint IS NULL OR price < ${maxPrice})
        AND (${gate.includeAll}::boolean OR status = ${gate.statusFilter ?? 'approved'})`;
    const rows = await sql`
      SELECT * FROM properties
      WHERE (${like}::text IS NULL OR title ILIKE ${like} ESCAPE '\' OR locality ILIKE ${like} ESCAPE '\' OR city ILIKE ${like} ESCAPE '\')
        AND (${city}::text IS NULL OR city = ${city})
        AND (${type}::text IS NULL OR listing_type = ${type})
        AND (${minPrice}::bigint IS NULL OR price >= ${minPrice})
        AND (${maxPrice}::bigint IS NULL OR price < ${maxPrice})
        AND (${gate.includeAll}::boolean OR status = ${gate.statusFilter ?? 'approved'})
      ORDER BY created_at ASC
      LIMIT ${limit} OFFSET ${offset}`;
    return ok(paged(rows.map(mapProperty), Number(totalRows.total ?? 0), limit, offset));
  } catch (err) {
    return serverError(err);
  }
}

const TYPE_IMG: Record<string, string> = {
  Apartment: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=800&q=80',
  Villa: 'https://images.unsplash.com/photo-1613490493576-7fde63acd811?w=800&q=80',
  'Row House': 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=800&q=80',
  Plot: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&q=80',
  Office: 'https://images.unsplash.com/photo-1497366216548-37526070297c?w=800&q=80',
  PG: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?w=800&q=80',
};

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const title = reqStr(body, 'title', 200);
    const city = reqStr(body, 'city', 100);
    const locality = reqStr(body, 'locality', 200);
    const price = reqInt(body, 'price');
    const area = reqInt(body, 'area');
    const listingType = reqStr(body, 'listingType', 50);
    const bhk = body.bhk === undefined ? 0 : reqInt(body, 'bhk');
    const baths = body.baths === undefined ? 0 : reqInt(body, 'baths');
    const err = firstError([
      !title ? 'title is required' : null,
      !city ? 'city is required' : null,
      !locality ? 'locality is required' : null,
      price === null || price <= 0 ? 'price must be an integer above 0' : null,
      area === null || area <= 0 ? 'area must be an integer above 0' : null,
      !listingType || !LISTING_TYPES.includes(listingType) ? 'listingType must be Buy, Rent, PG, Commercial or Plot' : null,
      bhk === null ? 'bhk must be an integer' : null,
      baths === null ? 'baths must be an integer' : null,
      bhk !== null && (bhk < 0 || bhk > 20) ? 'bhk must be 0–20' : null,
      baths !== null && (baths < 0 || baths > 20) ? 'baths must be 0–20' : null,
    ]);
    if (err) return fail(err, 400);
    const type = reqStr(body, 'type', 100) || 'Apartment';
    if (!PROPERTY_TYPES.includes(type)) {
      return fail('type must be one of: ' + PROPERTY_TYPES.join(', '), 400);
    }
    const furnishing = reqStr(body, 'furnishing', 50) || 'Unfurnished';
    if (!FURNISHINGS.includes(furnishing)) return fail('furnishing must be Furnished, Semi-Furnished or Unfurnished', 400);
    const img = optStr(body, 'img', 2000) || TYPE_IMG[type] || TYPE_IMG.Apartment;
    const desc = optStr(body, 'desc', 5000) || 'Posted on Brikflo.';
    // RERA flag + poster role used to be hardcoded (false / 'Owner') and the
    // values the form sent were dropped, so a RERA-registered listing could
    // never show as RERA verified. Honour them; postedBy is allow-listed.
    const rera = optBool(body, 'rera') ?? false;
    const postedByRaw = optStr(body, 'postedBy', 50);
    const postedBy = ['Owner', 'Agent', 'Builder'].includes(postedByRaw ?? '') ? (postedByRaw as string) : 'Owner';
    const amenitiesRaw = body.amenities;
    const amenities = Array.isArray(amenitiesRaw) ? amenitiesRaw.map(String).slice(0, 20) : [];
    const sql = getSql();
    const id = newId('up');
    // priceLabel is ALWAYS computed server-side; a client-supplied label is ignored.
    const label = computePriceLabel(price as number, listingType);
    const rows = await sql`INSERT INTO properties
      (id, title, city, locality, price, price_label, bhk, baths, area, type,
       furnishing, posted_by, rera, img, amenities, description, rating, views,
       listing_type, status, source)
      VALUES (${id}, ${title}, ${city}, ${locality}, ${price}, ${label},
        ${bhk}, ${baths}, ${area}, ${type}, ${furnishing}, ${postedBy}, ${rera}, ${img},
        ${JSON.stringify(amenities)}, ${desc}, 0, 1, ${listingType}, 'pending', 'user')
      RETURNING *`;
    const item = mapProperty(rows[0]);
    await logAudit('property.created', 'property', id, item.title, 'public');
    return ok({ item }, 201);
  } catch (err) {
    return serverError(err);
  }
}
