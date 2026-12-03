// GET /api/properties — list with filters q / city / type / budget
//   (bucket) / minBudget / maxBudget / minArea / maxArea / minBaths /
//   amenities (comma-separated, match ANY) / possession / postedSince
//   (24h|7d|30d) / facing / floor / verifiedOnly (RERA) / sort
//   (newest|pricePerSqft|priceAsc|priceDesc|popular; default created_at ASC).
//   Public callers see approved listings only (pending/rejected/hidden are admin-only);
//   ?status=all (or a single status) returns other rows but requires the admin header.
//   Unknown ?budget= / ?status= / ?postedSince= / ?possession= / ?sort= values are 400s, not silent fallbacks.
// POST /api/properties — create a user listing (status 'pending', source 'user').
//   `type` is allow-listed; priceLabel is always computed server-side with the
//   shared rule (see computePriceLabel) — any client priceLabel is ignored.
import { attachRealRatings, getSql, isDbConfigured, logAudit, mapProperty, newId } from '@/lib/db';
import { computePriceLabel, fail, firstError, likePattern, ok, optBool, optInt, optStr, paged, parseBody, parsePage, reqInt, reqNum, reqStr, resolveStatusParam, serverError } from '@/lib/http';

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
  '50L–1 Cr': [5000000, 10000000],
  'Under 1 Cr': [null, 10000000],
  '1–2 Cr': [10000000, 20000000],
  'Above 2 Cr': [20000000, null],
};
const POSSESSIONS = ['Ready to move', 'Under construction'];
const FACINGS = ['East', 'West', 'North', 'South', 'North-East', 'North-West', 'South-East', 'South-West'];
const POSTED_SINCE_DAYS: Record<string, number> = { '24h': 1, '7d': 7, '30d': 30 };
const SORTS: Record<string, string> = {
  newest: 'created_at DESC',
  pricePerSqft: 'CASE WHEN area > 0 THEN price::float / area ELSE NULL END ASC NULLS LAST, price ASC',
  priceAsc: 'price ASC',
  priceDesc: 'price DESC',
  popular: 'views DESC',
};
const numParam = (sp: URLSearchParams, key: string): number | null => {
  const raw = sp.get(key);
  if (raw === null || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : NaN;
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
    const [bucketMin, bucketMax] = budgetRaw ? BUDGETS[budgetRaw] : [null, null];
    // Min–max budget range: intersects with the bucket preset when both are given.
    const minBudgetRaw = numParam(sp, 'minBudget');
    const maxBudgetRaw = numParam(sp, 'maxBudget');
    if (minBudgetRaw !== null && (Number.isNaN(minBudgetRaw) || minBudgetRaw < 0)) return fail('minBudget must be a number >= 0', 400);
    if (maxBudgetRaw !== null && (Number.isNaN(maxBudgetRaw) || maxBudgetRaw < 0)) return fail('maxBudget must be a number >= 0', 400);
    const minPrice = minBudgetRaw ?? bucketMin;
    const maxPrice = maxBudgetRaw ?? bucketMax;
    if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) return fail('minBudget must not exceed maxBudget', 400);
    const minAreaRaw = numParam(sp, 'minArea');
    const maxAreaRaw = numParam(sp, 'maxArea');
    if (minAreaRaw !== null && (Number.isNaN(minAreaRaw) || minAreaRaw < 0)) return fail('minArea must be a number >= 0', 400);
    if (maxAreaRaw !== null && (Number.isNaN(maxAreaRaw) || maxAreaRaw < 0)) return fail('maxArea must be a number >= 0', 400);
    const minArea = minAreaRaw === null || Number.isNaN(minAreaRaw) ? null : minAreaRaw;
    const maxArea = maxAreaRaw === null || Number.isNaN(maxAreaRaw) ? null : maxAreaRaw;
    const minBathsRaw = numParam(sp, 'minBaths');
    if (minBathsRaw !== null && (Number.isNaN(minBathsRaw) || minBathsRaw < 0)) return fail('minBaths must be a number >= 0', 400);
    const minBaths = minBathsRaw === null || Number.isNaN(minBathsRaw) ? null : Math.floor(minBathsRaw);
    const amenitiesRaw = sp.get('amenities');
    const amenList: string[] | null = amenitiesRaw ? amenitiesRaw.split(',').map((a) => a.trim()).filter(Boolean).slice(0, 20) : null;
    const possession = sp.get('possession');
    if (possession !== null && !POSSESSIONS.includes(possession)) return fail('Unknown possession', 400);
    const postedSinceRaw = sp.get('postedSince');
    if (postedSinceRaw !== null && !(postedSinceRaw in POSTED_SINCE_DAYS)) return fail('Unknown postedSince', 400);
    const postedSinceCutoff = postedSinceRaw
      ? new Date(Date.now() - POSTED_SINCE_DAYS[postedSinceRaw] * 24 * 60 * 60 * 1000).toISOString()
      : null;
    const facing = sp.get('facing');
    if (facing !== null && !FACINGS.includes(facing)) return fail('Unknown facing', 400);
    const floorRaw = numParam(sp, 'floor');
    if (floorRaw !== null && (Number.isNaN(floorRaw) || floorRaw < 0 || !Number.isInteger(floorRaw))) return fail('floor must be a non-negative integer', 400);
    const floor = floorRaw === null || Number.isNaN(floorRaw) ? null : floorRaw;
    const verifiedOnly = sp.get('verifiedOnly') === '1' || sp.get('verifiedOnly') === 'true';
    const sortRaw = sp.get('sort');
    if (sortRaw !== null && !(sortRaw in SORTS)) return fail('Unknown sort', 400);
    const orderBy = sortRaw ? SORTS[sortRaw] : 'created_at ASC';
    const gate = resolveStatusParam(req, STATUSES);
    if (gate.error) return gate.error;
    const { limit, offset } = parsePage(sp);
    const like = q ? likePattern(q) : null;
    if (type && !LISTING_TYPES.includes(type)) return fail('Unknown listing type', 400);
    const sql = getSql();
    const [totalRows] = await sql`
      SELECT count(*)::int AS total FROM properties
      WHERE (${like}::text IS NULL OR title ILIKE ${like} ESCAPE '\' OR locality ILIKE ${like} ESCAPE '\' OR city ILIKE ${like} ESCAPE '\' OR landmarks ILIKE ${like} ESCAPE '\')
        AND (${city}::text IS NULL OR city = ${city})
        AND (${type}::text IS NULL OR listing_type = ${type})
        AND (${minPrice}::bigint IS NULL OR price >= ${minPrice})
        AND (${maxPrice}::bigint IS NULL OR price < ${maxPrice})
        AND (${minArea}::int IS NULL OR area >= ${minArea})
        AND (${maxArea}::int IS NULL OR area <= ${maxArea})
        AND (${minBaths}::int IS NULL OR baths >= ${minBaths})
        AND (${amenList}::text[] IS NULL OR amenities ?| ${amenList})
        AND (${possession}::text IS NULL OR possession_status = ${possession})
        AND (${postedSinceCutoff}::timestamptz IS NULL OR created_at >= ${postedSinceCutoff}::timestamptz)
        AND (${facing}::text IS NULL OR facing = ${facing})
        AND (${floor}::int IS NULL OR floor_no = ${floor})
        AND (${verifiedOnly}::boolean IS FALSE OR rera = TRUE)
        AND (${gate.includeAll}::boolean OR status = ${gate.statusFilter ?? 'approved'})`;
    // ORDER BY cannot be a bound parameter, so it comes from the allow-listed SORTS map only.
    const rows = await sql.query(
      `SELECT * FROM properties
      WHERE ($1::text IS NULL OR title ILIKE $1 ESCAPE '\\' OR locality ILIKE $1 ESCAPE '\\' OR city ILIKE $1 ESCAPE '\\' OR landmarks ILIKE $1 ESCAPE '\\')
        AND ($2::text IS NULL OR city = $2)
        AND ($3::text IS NULL OR listing_type = $3)
        AND ($4::bigint IS NULL OR price >= $4)
        AND ($5::bigint IS NULL OR price < $5)
        AND ($6::int IS NULL OR area >= $6)
        AND ($7::int IS NULL OR area <= $7)
        AND ($8::int IS NULL OR baths >= $8)
        AND ($9::text[] IS NULL OR amenities ?| $9)
        AND ($10::text IS NULL OR possession_status = $10)
        AND ($11::timestamptz IS NULL OR created_at >= $11::timestamptz)
        AND ($12::text IS NULL OR facing = $12)
        AND ($13::int IS NULL OR floor_no = $13)
        AND ($14::boolean IS FALSE OR rera = TRUE)
        AND ($15::boolean OR status = $16)
      ORDER BY ${orderBy}
      LIMIT $17 OFFSET $18`,
      [like, city, type, minPrice, maxPrice, minArea, maxArea, minBaths, amenList, possession, postedSinceCutoff, facing, floor, verifiedOnly, gate.includeAll, gate.statusFilter ?? 'approved', limit, offset],
    );
    // Ratings come from real reviews only — never the stored seed totals.
    const items = await attachRealRatings((rows as Record<string, unknown>[]).map(mapProperty), 'property');
    return ok(paged(items, Number((totalRows as { total?: number }).total ?? 0), limit, offset));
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
    // Inapplicable fields are nulled server-side too (F-N): a stale or
    // third-party client must not store a BHK/baths default for a PG,
    // Plot or Commercial row. The columns are NOT NULL, so 0 is the
    // stored null-equivalent (rendered as absent everywhere).
    const bhkStored = listingType === 'Plot' || listingType === 'Commercial' || listingType === 'PG' || type === 'Plot' ? 0 : (bhk as number);
    const bathsStored = listingType === 'Plot' || listingType === 'PG' || type === 'Plot' ? 0 : (baths as number);
    const furnishing = reqStr(body, 'furnishing', 50) || 'Unfurnished';
    if (!FURNISHINGS.includes(furnishing)) return fail('furnishing must be Furnished, Semi-Furnished or Unfurnished', 400);
    // A user-uploaded cover photo is a data-URL (~1.4MB base64), far over
    // optStr's 2000-char cap — read it raw so it actually persists instead
    // of silently falling back to a stock photo.
    const rawImg = typeof body.img === 'string' ? body.img : '';
    const img = rawImg.startsWith('data:image/') ? rawImg : (optStr(body, 'img', 2000) || TYPE_IMG[type] || TYPE_IMG.Apartment);
    const desc = optStr(body, 'desc', 5000) || 'Posted on Brikflo.';
    // RERA flag + poster role used to be hardcoded (false / 'Owner') and the
    // values the form sent were dropped, so a RERA-registered listing could
    // never show as RERA verified. Honour them; postedBy is allow-listed.
    const rera = optBool(body, 'rera') ?? false;
    const postedByRaw = optStr(body, 'postedBy', 50);
    const postedBy = ['Owner', 'Agent', 'Builder'].includes(postedByRaw ?? '') ? (postedByRaw as string) : 'Owner';
    const amenitiesRaw = body.amenities;
    const amenities = Array.isArray(amenitiesRaw) ? amenitiesRaw.map(String).slice(0, 20) : [];
    // Round 4 wave 2 — all optional; absent/invalid values stay NULL, never invented.
    const deposit = optInt(body, 'deposit');
    const maintenanceMonthly = optInt(body, 'maintenanceMonthly');
    const brokerage = optStr(body, 'brokerage', 200);
    const availability = optStr(body, 'availability', 200);
    const possessionStatusRaw = optStr(body, 'possessionStatus', 50);
    const possessionStatus = possessionStatusRaw === null ? null : possessionStatusRaw;
    const possessionDateRaw = optStr(body, 'possessionDate', 10);
    const possessionDate = possessionDateRaw && /^\d{4}-\d{2}-\d{2}$/.test(possessionDateRaw) && !Number.isNaN(Date.parse(possessionDateRaw)) ? possessionDateRaw : null;
    const floorNo = optInt(body, 'floorNo');
    const facingRaw = optStr(body, 'facing', 50);
    const facing = facingRaw === null ? null : facingRaw;
    const ageYears = optInt(body, 'ageYears');
    const pgOccupancy = optStr(body, 'pgOccupancy', 100);
    const pgFood = optBool(body, 'pgFood');
    const pgGenderRaw = optStr(body, 'pgGender', 50);
    const pgGender = pgGenderRaw === null ? null : pgGenderRaw;
    const commercialSeats = optInt(body, 'commercialSeats');
    const commercialPreleased = optBool(body, 'commercialPreleased');
    const commercialParking = optStr(body, 'commercialParking', 200);
    const landmarks = optStr(body, 'landmarks', 1000);
    // Gallery: up to 6 poster-uploaded photo data-URLs (each ≤1MB file, so
    // ~1.4MB base64); floor plan: the poster's own plan image only.
    const imagesRaw = body.images;
    const images = Array.isArray(imagesRaw)
      ? imagesRaw.map(String).filter((s) => s.startsWith('data:image/') || s.startsWith('http')).slice(0, 6)
      : [];
    const floorPlan = optStr(body, 'floorPlan', 2000000);
    // Genuine photos are mandatory on new listings: 2–3 user photos in
    // total across the cover `img` and the gallery `images`
    // (de-duplicated — the form sends the cover in both). A stock
    // TYPE_IMG fallback URL never counts.
    const userPhotos = new Set<string>(images);
    if (rawImg.startsWith('data:image/')) userPhotos.add(rawImg);
    if (userPhotos.size < 2 || userPhotos.size > 3) {
      return fail('Please upload 2–3 photos of the property (mandatory).', 400);
    }
    // Round 4: optional coordinates (poster-supplied pin; never invented).
    // Absent stays NULL; present-but-invalid or out of range is a 400.
    const lat = body.lat === undefined || body.lat === null ? null : reqNum(body, 'lat');
    const lng = body.lng === undefined || body.lng === null ? null : reqNum(body, 'lng');
    const state = optStr(body, 'state', 100);
    const pincodeRaw = optStr(body, 'pincode', 10);
    const pincode = pincodeRaw ? pincodeRaw.trim() : null;
    const optErr = firstError([
      (body.lat !== undefined && body.lat !== null && lat === null) ? 'lat must be a number' : null,
      (body.lng !== undefined && body.lng !== null && lng === null) ? 'lng must be a number' : null,
      lat !== null && (lat < -90 || lat > 90) ? 'lat must be between -90 and 90' : null,
      lng !== null && (lng < -180 || lng > 180) ? 'lng must be between -180 and 180' : null,
      pincode !== null && !/^\d{6}$/.test(pincode) ? 'pincode must be 6 digits' : null,
      deposit === null ? 'deposit must be an integer' : null,
      deposit !== undefined && deposit !== null && deposit < 0 ? 'deposit must be >= 0' : null,
      maintenanceMonthly === null ? 'maintenanceMonthly must be an integer' : null,
      maintenanceMonthly !== undefined && maintenanceMonthly !== null && maintenanceMonthly < 0 ? 'maintenanceMonthly must be >= 0' : null,
      possessionStatus !== null && !POSSESSIONS.includes(possessionStatus) ? 'possessionStatus must be Ready to move or Under construction' : null,
      possessionDateRaw !== null && possessionDate === null ? 'possessionDate must be YYYY-MM-DD' : null,
      floorNo === null ? 'floorNo must be an integer' : null,
      floorNo !== undefined && floorNo !== null && (floorNo < 0 || floorNo > 200) ? 'floorNo must be 0–200' : null,
      facing !== null && !FACINGS.includes(facing) ? 'facing must be East, West, North, South, North-East, North-West, South-East or South-West' : null,
      ageYears === null ? 'ageYears must be an integer' : null,
      ageYears !== undefined && ageYears !== null && (ageYears < 0 || ageYears > 200) ? 'ageYears must be 0–200' : null,
      pgGender !== null && !['Boys', 'Girls', 'Co-ed'].includes(pgGender) ? 'pgGender must be Boys, Girls or Co-ed' : null,
      commercialSeats === null ? 'commercialSeats must be an integer' : null,
      commercialSeats !== undefined && commercialSeats !== null && commercialSeats < 0 ? 'commercialSeats must be >= 0' : null,
    ]);
    if (optErr) return fail(optErr, 400);
    const sql = getSql();
    const id = newId('up');
    // priceLabel is ALWAYS computed server-side; a client-supplied label is ignored.
    const label = computePriceLabel(price as number, listingType);
    const rows = await sql`INSERT INTO properties
      (id, title, city, locality, price, price_label, bhk, baths, area, type,
       furnishing, posted_by, rera, img, amenities, description, rating, views,
       listing_type, status, source,
       deposit, maintenance_monthly, brokerage, availability, possession_status,
       possession_date, floor_no, facing, age_years, pg_occupancy, pg_food,
       pg_gender, commercial_seats, commercial_preleased, commercial_parking, landmarks,
       images, floor_plan, lat, lng, state, pincode)
      VALUES (${id}, ${title}, ${city}, ${locality}, ${price}, ${label},
        ${bhkStored}, ${bathsStored}, ${area}, ${type}, ${furnishing}, ${postedBy}, ${rera}, ${img},
        ${JSON.stringify(amenities)}, ${desc}, 0, 1, ${listingType}, 'pending', 'user',
        ${deposit ?? null}, ${maintenanceMonthly ?? null}, ${brokerage}, ${availability},
        ${possessionStatus}, ${possessionDate}, ${floorNo ?? null}, ${facing},
        ${ageYears ?? null}, ${pgOccupancy}, ${pgFood ?? null}, ${pgGender},
        ${commercialSeats ?? null}, ${commercialPreleased ?? null}, ${commercialParking}, ${landmarks},
        ${images}, ${floorPlan ?? ''}, ${lat}, ${lng}, ${state}, ${pincode})
      RETURNING *`;
    const item = mapProperty(rows[0]);
    await logAudit('property.created', 'property', id, item.title, 'public');
    return ok({ item }, 201);
  } catch (err) {
    return serverError(err);
  }
}
