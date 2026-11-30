// GET /api/rentomojo — public list of active Rentomojo rental listings.
//   ?category=furniture|appliances|packages, ?city=<verified city>.
//   Public reads see is_active=true only; ?status=all (or active/paused)
//   is admin-only (x-admin-passcode header). Paged (?limit=&offset=).
// POST /api/rentomojo — admin-only create (x-admin-passcode header).
//   All rents are INDICATIVE — never presented as live Rentomojo prices.
import { getSql, isDbConfigured, logAudit, newId } from '@/lib/db';
import { fail, firstError, ok, optBool, optInt, optStr, paged, parseBody, parsePage, reqInt, reqStr, requireAdmin, resolveStatusParam, serverError } from '@/lib/http';
import {
  RENTOMOJO_CATEGORIES,
  RENTOMOJO_CATEGORY_URLS,
  RENTOMOJO_CITIES,
  isRentomojoCategory,
  mapRentomojoListing,
  validateRentByTenure,
} from '@/lib/rentomojo';

export const dynamic = 'force-dynamic';

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Validate an optional `cities` body field: an array of verified city names. */
function parseCitiesField(body: Record<string, unknown>): { cities: string[] | null; error: string | null } {
  const raw = body.cities;
  if (raw === undefined || raw === null) return { cities: null, error: null };
  if (!Array.isArray(raw)) return { cities: null, error: 'cities must be an array of city names' };
  const cities = raw.map((c) => (typeof c === 'string' ? c.trim() : '')).filter(Boolean);
  if (cities.length === 0) return { cities: null, error: 'cities must not be empty when provided' };
  for (const c of cities) {
    if (!RENTOMOJO_CITIES.includes(c)) {
      return { cities: null, error: `unknown city "${c}" (served cities: ${RENTOMOJO_CITIES.join(', ')})` };
    }
  }
  return { cities, error: null };
}

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const category = sp.get('category') || null;
    const city = sp.get('city') || null;
    if (category && !isRentomojoCategory(category)) {
      return fail('Unknown category (furniture, appliances, packages)', 400);
    }
    const { limit, offset } = parsePage(sp);
    // Admin status gate (repo pattern): public reads see active rows only;
    // ?status=all / ?status=active / ?status=paused need the admin header.
    const gate = resolveStatusParam(req, ['active', 'paused']);
    if (gate.error) return gate.error;
    const activeWanted = gate.statusFilter === 'paused' ? false : true;
    const sql = getSql();
    const [totalRows] = await sql`
      SELECT count(*)::int AS total FROM rentomojo_listings
      WHERE (${gate.includeAll}::boolean OR is_active = ${activeWanted})
        AND (${category}::text IS NULL OR category = ${category})
        AND (${city}::text IS NULL OR ${city} = ANY(cities))`;
    const rows = await sql`
      SELECT * FROM rentomojo_listings
      WHERE (${gate.includeAll}::boolean OR is_active = ${activeWanted})
        AND (${category}::text IS NULL OR category = ${category})
        AND (${city}::text IS NULL OR ${city} = ANY(cities))
      ORDER BY sort_order ASC, created_at ASC
      LIMIT ${limit} OFFSET ${offset}`;
    return ok(paged(rows.map((r) => mapRentomojoListing(r as Record<string, unknown>)), Number(totalRows.total ?? 0), limit, offset));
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
    const title = reqStr(body, 'title', 200);
    const slug = reqStr(body, 'slug', 100);
    const category = reqStr(body, 'category', 100);
    const subcategory = optStr(body, 'subcategory', 100) ?? '';
    const description = optStr(body, 'description', 5000) ?? '';
    const monthlyRentFrom = reqInt(body, 'monthly_rent_from');
    const rentByTenureRaw = body.rent_by_tenure;
    const rentByTenure =
      rentByTenureRaw === undefined || rentByTenureRaw === null
        ? {}
        : (rentByTenureRaw as Record<string, number>);
    const tenureErr = validateRentByTenure(rentByTenureRaw === undefined ? null : rentByTenureRaw);
    const depositMonthsRaw = optInt(body, 'deposit_months');
    const depositMonths = depositMonthsRaw === undefined ? 1 : depositMonthsRaw;
    const sortOrderRaw = optInt(body, 'sort_order');
    const sortOrder = sortOrderRaw === undefined ? 0 : sortOrderRaw;
    const isActive = optBool(body, 'is_active') ?? true;
    const imageUrl = optStr(body, 'image_url', 2000);
    const rentomojoUrl = optStr(body, 'rentomojo_url', 2000);
    const { cities, error: citiesErr } = parseCitiesField(body);
    const err = firstError([
      !title ? 'title is required' : null,
      !slug ? 'slug is required' : null,
      slug !== null && !SLUG_RE.test(slug) ? 'slug must be lowercase letters, numbers and hyphens' : null,
      !category || !isRentomojoCategory(category)
        ? 'category must be one of: ' + RENTOMOJO_CATEGORIES.join(', ')
        : null,
      monthlyRentFrom === null || monthlyRentFrom <= 0
        ? 'monthly_rent_from must be an integer above 0 (indicative rent)'
        : null,
      tenureErr,
      depositMonths === null || depositMonths < 0 ? 'deposit_months must be an integer of 0 or more' : null,
      sortOrder === null ? 'sort_order must be an integer' : null,
      citiesErr,
    ]);
    if (err) return fail(err, 400);
    const sql = getSql();
    const existing = await sql`SELECT id FROM rentomojo_listings WHERE slug = ${slug}`;
    if (existing.length > 0) return fail('slug already exists', 409);
    const id = newId('rm');
    const finalCities = cities ?? [...RENTOMOJO_CITIES];
    const finalUrl = rentomojoUrl ?? RENTOMOJO_CATEGORY_URLS[category as keyof typeof RENTOMOJO_CATEGORY_URLS];
    const rows = await sql`INSERT INTO rentomojo_listings
      (id, slug, title, category, subcategory, description, monthly_rent_from, rent_by_tenure,
       deposit_months, cities, image_url, rentomojo_url, is_active, sort_order)
      VALUES (${id}, ${slug}, ${title}, ${category}, ${subcategory}, ${description}, ${monthlyRentFrom},
        ${JSON.stringify(rentByTenure)}::jsonb, ${depositMonths}, ${finalCities}, ${imageUrl},
        ${finalUrl}, ${isActive}, ${sortOrder})
      RETURNING *`;
    const item = mapRentomojoListing(rows[0] as Record<string, unknown>);
    await logAudit('rentomojo.created', 'rentomojo', id, item.title);
    return ok({ item }, 201);
  } catch (err) {
    return serverError(err);
  }
}
