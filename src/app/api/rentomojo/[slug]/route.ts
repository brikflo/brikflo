// GET /api/rentomojo/[slug] — one listing. Public reads see active
//   listings only (404 for missing/inactive); ?status=all is admin-only.
// PATCH — admin-only update of any listing field.
// DELETE — admin-only permanent removal.
// All rents are INDICATIVE — never presented as live Rentomojo prices.
import { getSql, isDbConfigured, logAudit } from '@/lib/db';
import { fail, firstError, ok, optBool, optInt, optStr, parseBody, reqInt, reqStr, requireAdmin, resolveDetailStatus, serverError } from '@/lib/http';
import {
  RENTOMOJO_CITIES,
  isRentomojoCategory,
  mapRentomojoListing,
  validateRentByTenure,
} from '@/lib/rentomojo';

export const dynamic = 'force-dynamic';

export async function GET(req: Request, { params }: { params: { slug: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const gate = resolveDetailStatus(req);
    if (gate.error) return gate.error;
    const sql = getSql();
    const rows = await sql`SELECT * FROM rentomojo_listings WHERE slug = ${params.slug}`;
    if (rows.length === 0) return fail('Rentomojo listing not found', 404);
    const item = mapRentomojoListing(rows[0] as Record<string, unknown>);
    if (!gate.includeAll && !item.is_active) {
      return fail('Rentomojo listing not found', 404);
    }
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}

export async function PATCH(req: Request, { params }: { params: { slug: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const sql = getSql();
    const rows = await sql`SELECT * FROM rentomojo_listings WHERE slug = ${params.slug}`;
    if (rows.length === 0) return fail('Rentomojo listing not found', 404);
    const current = mapRentomojoListing(rows[0] as Record<string, unknown>);

    // Absent vs invalid: a field present but wrong-typed/empty is a 400,
    // never silently ignored. image_url may be set to null to clear it.
    const has = (k: string) => body[k] !== undefined;
    const title = has('title') ? reqStr(body, 'title', 200) : undefined;
    const category = has('category') ? reqStr(body, 'category', 100) : undefined;
    const subcategory = has('subcategory') ? optStr(body, 'subcategory', 100) : undefined;
    const description = has('description') ? optStr(body, 'description', 5000) : undefined;
    const monthlyRentFrom = has('monthly_rent_from') ? reqInt(body, 'monthly_rent_from') : undefined;
    const rentByTenure = has('rent_by_tenure') ? body.rent_by_tenure : undefined;
    const depositMonths = has('deposit_months') ? optInt(body, 'deposit_months') : undefined;
    const sortOrder = has('sort_order') ? optInt(body, 'sort_order') : undefined;
    const isActive = has('is_active') ? optBool(body, 'is_active') : undefined;
    const rentomojoUrl = has('rentomojo_url') ? optStr(body, 'rentomojo_url', 2000) : undefined;
    const imageUrl =
      body.image_url === undefined ? undefined : body.image_url === null ? null : optStr(body, 'image_url', 2000);
    let cities: string[] | undefined;
    let citiesErr: string | null = null;
    if (has('cities')) {
      const raw = body.cities;
      if (!Array.isArray(raw)) {
        citiesErr = 'cities must be an array of city names';
      } else {
        cities = raw.map((c) => (typeof c === 'string' ? c.trim() : '')).filter(Boolean);
        if (cities.length === 0) citiesErr = 'cities must not be empty when provided';
        for (const c of cities) {
          if (!RENTOMOJO_CITIES.includes(c)) {
            citiesErr = `unknown city "${c}" (served cities: ${RENTOMOJO_CITIES.join(', ')})`;
            break;
          }
        }
      }
    }
    const tenureErr = rentByTenure === undefined ? null : validateRentByTenure(rentByTenure);
    const touched =
      title !== undefined || category !== undefined || subcategory !== undefined ||
      description !== undefined || monthlyRentFrom !== undefined || rentByTenure !== undefined ||
      depositMonths !== undefined || sortOrder !== undefined || isActive !== undefined ||
      rentomojoUrl !== undefined || imageUrl !== undefined || cities !== undefined;
    const err = firstError([
      !touched ? 'nothing to update — send a field to change' : null,
      title === null ? 'title must be a non-empty string of at most 200 characters' : null,
      category === null || (category !== undefined && !isRentomojoCategory(category))
        ? 'category must be one of: furniture, appliances, packages'
        : null,
      subcategory === null ? 'subcategory must be a string of at most 100 characters' : null,
      description === null ? 'description must be a string of at most 5000 characters' : null,
      monthlyRentFrom === null || (monthlyRentFrom !== undefined && monthlyRentFrom <= 0)
        ? 'monthly_rent_from must be an integer above 0 (indicative rent)'
        : null,
      tenureErr,
      depositMonths === null || (depositMonths !== undefined && depositMonths < 0)
        ? 'deposit_months must be an integer of 0 or more'
        : null,
      sortOrder === null ? 'sort_order must be an integer' : null,
      isActive === undefined && has('is_active') ? 'is_active must be a boolean' : null,
      rentomojoUrl === null ? 'rentomojo_url must be a string of at most 2000 characters' : null,
      imageUrl === null && body.image_url !== null ? 'image_url must be a string of at most 2000 characters or null to clear' : null,
      citiesErr,
    ]);
    if (err) return fail(err, 400);

    const updated = await sql`UPDATE rentomojo_listings SET
        title = ${title ?? current.title},
        category = ${category ?? current.category},
        subcategory = ${subcategory ?? current.subcategory},
        description = ${description ?? current.description},
        monthly_rent_from = ${monthlyRentFrom ?? current.monthly_rent_from},
        rent_by_tenure = ${rentByTenure === undefined ? JSON.stringify(current.rent_by_tenure) : JSON.stringify(rentByTenure)}::jsonb,
        deposit_months = ${depositMonths ?? current.deposit_months},
        cities = ${cities ?? current.cities},
        image_url = ${imageUrl === undefined ? current.image_url : imageUrl},
        rentomojo_url = ${rentomojoUrl ?? current.rentomojo_url},
        is_active = ${isActive ?? current.is_active},
        sort_order = ${sortOrder ?? current.sort_order ?? 0},
        updated_at = now()
      WHERE slug = ${params.slug} RETURNING *`;
    const item = mapRentomojoListing(updated[0] as Record<string, unknown>);
    await logAudit('rentomojo.updated', 'rentomojo', item.id, item.title);
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}

export async function DELETE(req: Request, { params }: { params: { slug: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const sql = getSql();
    const rows = await sql`DELETE FROM rentomojo_listings WHERE slug = ${params.slug} RETURNING id, title`;
    if (rows.length === 0) return fail('Rentomojo listing not found', 404);
    await logAudit('rentomojo.deleted', 'rentomojo', String(rows[0].id ?? ''), String(rows[0].title ?? ''));
    return ok({ ok: true, slug: params.slug });
  } catch (err) {
    return serverError(err);
  }
}
