// GET /api/admin/settings — the single settings row.
//   A GET never writes: when no row exists yet it returns the default
//   object without inserting anything.
// PATCH /api/admin/settings — update site name / support email / flags /
// platform fee % / featured listing ids / maintenance banner text /
// Rentomojo affiliate template.
//   Admin header required. Absent fields are left alone; present-but-invalid
//   fields are 400s with a message (never a silent "nothing to update").
//   Featured listing ids must all exist in properties/products/stays.
import { getSql, isDbConfigured, logAudit, mapSettings } from '@/lib/db';
import { fail, firstError, ok, optBool, optInt, optStr, parseBody, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const DEFAULT_SETTINGS_ROW = {
  id: 'default',
  site_name: 'Brikflo',
  support_email: null,
  maintenance_mode: false,
  allow_new_listings: true,
  platform_fee_percent: 0,
  featured_listing_ids: [],
  featured_limit: 5,
  maintenance_banner: null,
  updated_at: new Date().toISOString(),
};

async function getOrCreate(sql: ReturnType<typeof getSql>) {
  const rows = await sql`SELECT * FROM settings WHERE id = 'default'`;
  if (rows.length > 0) return rows[0];
  const created = await sql`INSERT INTO settings (id, site_name, support_email, maintenance_mode, allow_new_listings)
    VALUES ('default', 'Brikflo', NULL, false, true) RETURNING *`;
  return created[0];
}

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const sql = getSql();
    const rows = await sql`SELECT * FROM settings WHERE id = 'default'`;
    // Read-only: no row yet means "defaults", not "create a row".
    const item = mapSettings(rows.length > 0 ? rows[0] : DEFAULT_SETTINGS_ROW);
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);

    // Absent vs invalid: a key that is present but wrong-typed, empty or
    // out of range is a 400 naming the field — it is never treated as
    // "not provided", and never collapses into "nothing to update".
    const siteName = optStr(body, 'siteName', 100);
    const supportEmail = optStr(body, 'supportEmail', 200);
    const maintenanceMode = optBool(body, 'maintenanceMode');
    const allowNewListings = optBool(body, 'allowNewListings');
    const platformFeePercent = optInt(body, 'platformFeePercent');
    const featuredLimit = optInt(body, 'featuredLimit');
    const featuredRaw = body.featuredListingIds;
    const featuredListingIds =
      featuredRaw === undefined ? undefined
      : Array.isArray(featuredRaw) ? featuredRaw.map(String).filter(Boolean).slice(0, 50) : null;
    const hasBanner = body.maintenanceBanner !== undefined && body.maintenanceBanner !== null;
    const maintenanceBanner = hasBanner
      ? (typeof body.maintenanceBanner === 'string' ? body.maintenanceBanner.trim() : null)
      : undefined;
    // Rentomojo affiliate template (Phase 1, 3 Dec 2026): a string of at
    // most 500 chars; an empty string clears it (stored as NULL). Absent
    // means "leave it alone" — never wiped by an unrelated PATCH.
    const hasTemplate = body.rentomojoAffiliateTemplate !== undefined && body.rentomojoAffiliateTemplate !== null;
    const template = hasTemplate
      ? (typeof body.rentomojoAffiliateTemplate === 'string' ? body.rentomojoAffiliateTemplate.trim() : null)
      : undefined;
    const err = firstError([
      body.siteName !== undefined && (typeof body.siteName !== 'string' || siteName === null)
        ? 'siteName must be a non-empty string of at most 100 characters' : null,
      body.supportEmail !== undefined && (typeof body.supportEmail !== 'string' || supportEmail === null)
        ? 'supportEmail must be a string' : null,
      supportEmail !== null && !/^\S+@\S+\.\S+$/.test(supportEmail)
        ? 'supportEmail must be a valid email address' : null,
      body.maintenanceMode !== undefined && typeof body.maintenanceMode !== 'boolean'
        ? 'maintenanceMode must be a boolean' : null,
      body.allowNewListings !== undefined && typeof body.allowNewListings !== 'boolean'
        ? 'allowNewListings must be a boolean' : null,
      platformFeePercent === null ? 'platformFeePercent must be an integer' : null,
      platformFeePercent !== undefined && platformFeePercent !== null
        && (platformFeePercent < 0 || platformFeePercent > 30)
        ? 'platformFeePercent must be an integer 0–30' : null,
      featuredListingIds === null ? 'featuredListingIds must be an array of listing ids' : null,
      // Featured cap: hard rule, 3–5 only. Out-of-range is a 400 —
      // never silently clamped (the read helper clamps defensively,
      // but a write that asked for 2 or 6 must fail loudly).
      featuredLimit === null ? 'featuredLimit must be an integer' : null,
      featuredLimit !== undefined && featuredLimit !== null
        && (featuredLimit < 3 || featuredLimit > 5)
        ? 'featuredLimit must be an integer 3–5' : null,
      hasBanner && maintenanceBanner === null ? 'maintenanceBanner must be a string' : null,
      hasBanner && maintenanceBanner !== null && maintenanceBanner !== undefined && maintenanceBanner.length > 500
        ? 'maintenanceBanner must be at most 500 characters' : null,
      hasTemplate && template === null ? 'rentomojoAffiliateTemplate must be a string' : null,
      hasTemplate && template !== null && template !== undefined && template.length > 500
        ? 'rentomojoAffiliateTemplate must be at most 500 characters' : null,
    ]);
    if (err) return fail(err, 400);
    if (siteName === null && supportEmail === null && maintenanceMode === undefined
      && allowNewListings === undefined && platformFeePercent === undefined
      && featuredListingIds === undefined && featuredLimit === undefined
      && maintenanceBanner === undefined && template === undefined) {
      return fail('nothing to update: provide siteName, supportEmail, maintenanceMode, allowNewListings, platformFeePercent, featuredListingIds, featuredLimit, maintenanceBanner or rentomojoAffiliateTemplate', 400);
    }
    const sql = getSql();
    // Featured ids must exist in one of the listing tables.
    if (featuredListingIds !== undefined && featuredListingIds.length > 0) {
      const found = await sql.query(
        `SELECT id FROM properties WHERE id = ANY($1::text[])
         UNION ALL SELECT id FROM products WHERE id = ANY($1::text[])
         UNION ALL SELECT id FROM stays WHERE id = ANY($1::text[])`,
        [featuredListingIds],
      );
      const known = new Set(found.map((r) => String(r.id)));
      const unknown = featuredListingIds.filter((id) => !known.has(id));
      if (unknown.length > 0) {
        return fail(`featuredListingIds contains unknown listing ids: ${unknown.slice(0, 5).join(', ')}`, 400);
      }
    }
    await getOrCreate(sql);
    await sql`UPDATE settings SET
        site_name = COALESCE(${siteName}, site_name),
        support_email = COALESCE(${supportEmail}, support_email),
        maintenance_mode = COALESCE(${maintenanceMode ?? null}, maintenance_mode),
        allow_new_listings = COALESCE(${allowNewListings ?? null}, allow_new_listings),
        platform_fee_percent = COALESCE(${platformFeePercent ?? null}, platform_fee_percent),
        featured_limit = COALESCE(${featuredLimit ?? null}, featured_limit),
        featured_listing_ids = COALESCE(${featuredListingIds ? JSON.stringify(featuredListingIds) : null}::jsonb, featured_listing_ids),
        updated_at = now()
      WHERE id = 'default'`;
    // Banner is set in its own statement so "not provided" never wipes it;
    // an empty string clears it.
    if (hasBanner) {
      await sql`UPDATE settings SET maintenance_banner = ${maintenanceBanner === '' ? null : maintenanceBanner}
        WHERE id = 'default'`;
    }
    // Same rule for the affiliate template: its own statement, empty clears.
    if (hasTemplate) {
      await sql`UPDATE settings SET rentomojo_affiliate_template = ${template === '' ? null : template}
        WHERE id = 'default'`;
    }
    const fresh = await sql`SELECT * FROM settings WHERE id = 'default'`;
    const item = mapSettings(fresh[0]);
    await logAudit('settings.updated', 'settings', 'default');
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}
