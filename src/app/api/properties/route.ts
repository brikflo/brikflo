// GET /api/properties — list with filters q / city / type / budget.
//   Public callers see approved listings only (pending/rejected/hidden are admin-only);
//   ?status=all returns every row (admin use).
// POST /api/properties — create a user listing (status 'pending', source 'user').
import { getSql, isDbConfigured, mapProperty, newId } from '@/lib/db';
import { fail, firstError, ok, optBool, optStr, parseBody, parseLimit, reqNum, reqStr, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const LISTING_TYPES = ['Buy', 'Rent', 'PG', 'Commercial', 'Plot'];
const FURNISHINGS = ['Furnished', 'Semi-Furnished', 'Unfurnished'];

function budgetRange(budget: string | null): [number | null, number | null] {
  switch (budget) {
    case 'Under 50L': return [null, 5000000];
    case 'Under 1 Cr': return [null, 10000000];
    case '1–2 Cr': return [10000000, 20000000];
    case 'Above 2 Cr': return [20000000, null];
    default: return [null, null];
  }
}

function priceLabel(price: number, listingType: string): string {
  if (listingType === 'Rent' || listingType === 'PG') return `₹${price.toLocaleString('en-IN')}/mo`;
  if (price >= 10000000) return `₹${(price / 10000000).toFixed(2).replace(/\.00$/, '')} Cr`;
  if (price >= 100000) return `₹${Math.round(price / 100000)} L`;
  return `₹${price.toLocaleString('en-IN')}`;
}

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const q = sp.get('q') || null;
    const city = sp.get('city') || null;
    const type = sp.get('type') || sp.get('listingType') || null;
    const [minPrice, maxPrice] = budgetRange(sp.get('budget'));
    const includeAll = sp.get('status') === 'all';
    const limit = parseLimit(sp);
    if (type && !LISTING_TYPES.includes(type)) return fail('Unknown listing type', 400);
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM properties
      WHERE (${q}::text IS NULL OR title ILIKE '%' || ${q} || '%' OR locality ILIKE '%' || ${q} || '%' OR city ILIKE '%' || ${q} || '%')
        AND (${city}::text IS NULL OR city = ${city})
        AND (${type}::text IS NULL OR listing_type = ${type})
        AND (${minPrice}::bigint IS NULL OR price >= ${minPrice})
        AND (${maxPrice}::bigint IS NULL OR price < ${maxPrice})
        AND (${includeAll}::boolean OR status = 'approved')
      ORDER BY created_at ASC
      LIMIT ${limit}`;
    return ok({ items: rows.map(mapProperty), count: rows.length });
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
  PG: 'https://images.unsplash.com/photo-1555854871-9e6a3e91d9b0?w=800&q=80',
};

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const title = reqStr(body, 'title', 200);
    const city = reqStr(body, 'city', 100);
    const locality = reqStr(body, 'locality', 200);
    const price = reqNum(body, 'price');
    const area = reqNum(body, 'area');
    const listingType = reqStr(body, 'listingType', 50);
    const err = firstError([
      !title ? 'title is required' : null,
      !city ? 'city is required' : null,
      !locality ? 'locality is required' : null,
      price === null || price <= 0 ? 'price must be above 0' : null,
      area === null || area <= 0 ? 'area must be above 0' : null,
      !listingType || !LISTING_TYPES.includes(listingType) ? 'listingType must be Buy, Rent, PG, Commercial or Plot' : null,
    ]);
    if (err) return fail(err, 400);
    const bhk = reqNum(body, 'bhk') ?? 0;
    const baths = reqNum(body, 'baths') ?? 0;
    const type = reqStr(body, 'type', 100) || 'Apartment';
    const furnishing = reqStr(body, 'furnishing', 50) || 'Unfurnished';
    if (!FURNISHINGS.includes(furnishing)) return fail('furnishing must be Furnished, Semi-Furnished or Unfurnished', 400);
    if (bhk < 0 || baths < 0 || bhk > 20 || baths > 20) return fail('bhk/baths out of range', 400);
    const img = optStr(body, 'img', 2000) || TYPE_IMG[type] || TYPE_IMG.Apartment;
    const desc = optStr(body, 'desc', 5000) || 'Posted on Brikflo.';
    // RERA flag + poster role used to be hardcoded (false / 'Owner') and the
    // values the form sent were dropped, so a RERA-registered listing could
    // never show as RERA verified. Honour them; postedBy is allow-listed.
    const rera = optBool(body, 'rera') ?? false;
    const postedByRaw = optStr(body, 'postedBy', 50);
    const postedBy = ['Owner', 'Agent', 'Builder'].includes(postedByRaw ?? '') ? (postedByRaw as string) : 'Owner';
    const amenitiesRaw = body.amenities;
    const amenities = Array.isArray(amenitiesRaw) ? amenitiesRaw.map(String).slice(0, 20) : ['Power Backup', 'Parking'];
    const sql = getSql();
    const id = newId('up');
    const label = optStr(body, 'priceLabel', 100) || priceLabel(price as number, listingType as string);
    const rows = await sql`INSERT INTO properties
      (id, title, city, locality, price, price_label, bhk, baths, area, type,
       furnishing, posted_by, rera, img, amenities, description, rating, views,
       listing_type, status, source)
      VALUES (${id}, ${title}, ${city}, ${locality}, ${price}, ${label},
        ${bhk}, ${baths}, ${area}, ${type}, ${furnishing}, ${postedBy}, ${rera}, ${img},
        ${JSON.stringify(amenities)}, ${desc}, 5, 1, ${listingType}, 'pending', 'user')
      RETURNING *`;
    return ok({ item: mapProperty(rows[0]) }, 201);
  } catch (err) {
    return serverError(err);
  }
}
