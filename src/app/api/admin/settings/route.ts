// GET /api/admin/settings — the single settings row (created on demand).
// PATCH /api/admin/settings — update site name / support email / flags /
// platform fee % / featured listing ids / maintenance banner text.
import { getSql, isDbConfigured, logAudit, mapSettings } from '@/lib/db';
import { fail, ok, optBool, optStr, parseBody, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

async function getOrCreate(sql: ReturnType<typeof getSql>) {
  const rows = await sql`SELECT * FROM settings WHERE id = 'default'`;
  if (rows.length > 0) return rows[0];
  const created = await sql`INSERT INTO settings (id, site_name, support_email, maintenance_mode, allow_new_listings)
    VALUES ('default', 'Brikflo', NULL, false, true) RETURNING *`;
  return created[0];
}

export async function GET() {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const item = mapSettings(await getOrCreate(getSql()));
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const siteName = optStr(body, 'siteName', 100);
    const supportEmail = optStr(body, 'supportEmail', 200);
    const maintenanceMode = optBool(body, 'maintenanceMode');
    const allowNewListings = optBool(body, 'allowNewListings');
    // Platform fee: integer percent 0–30. Empty string clears the banner.
    const feeRaw = body.platformFeePercent;
    const platformFeePercent =
      feeRaw === undefined || feeRaw === null ? undefined
      : typeof feeRaw === 'number' && Number.isInteger(feeRaw) ? feeRaw : null;
    const featuredRaw = body.featuredListingIds;
    const featuredListingIds =
      featuredRaw === undefined ? undefined
      : Array.isArray(featuredRaw) ? featuredRaw.map(String).filter(Boolean).slice(0, 50) : null;
    const hasBanner = body.maintenanceBanner !== undefined && body.maintenanceBanner !== null;
    const maintenanceBanner = hasBanner ? String(body.maintenanceBanner).trim().slice(0, 500) : undefined;
    if (supportEmail !== null && !/^\S+@\S+\.\S+$/.test(supportEmail)) {
      return fail('supportEmail must be a valid email address', 400);
    }
    if (platformFeePercent === null) return fail('platformFeePercent must be an integer 0–30', 400);
    if (platformFeePercent !== undefined && (platformFeePercent < 0 || platformFeePercent > 30)) {
      return fail('platformFeePercent must be an integer 0–30', 400);
    }
    if (featuredListingIds === null) return fail('featuredListingIds must be an array of listing ids', 400);
    if (siteName === null && supportEmail === null && maintenanceMode === undefined
      && allowNewListings === undefined && platformFeePercent === undefined
      && featuredListingIds === undefined && maintenanceBanner === undefined) {
      return fail('nothing to update', 400);
    }
    const sql = getSql();
    await getOrCreate(sql);
    await sql`UPDATE settings SET
        site_name = COALESCE(${siteName}, site_name),
        support_email = COALESCE(${supportEmail}, support_email),
        maintenance_mode = COALESCE(${maintenanceMode ?? null}, maintenance_mode),
        allow_new_listings = COALESCE(${allowNewListings ?? null}, allow_new_listings),
        platform_fee_percent = COALESCE(${platformFeePercent ?? null}, platform_fee_percent),
        featured_listing_ids = COALESCE(${featuredListingIds ? JSON.stringify(featuredListingIds) : null}::jsonb, featured_listing_ids),
        updated_at = now()
      WHERE id = 'default'`;
    // Banner is set in its own statement so "not provided" never wipes it;
    // an empty string clears it.
    if (hasBanner) {
      await sql`UPDATE settings SET maintenance_banner = ${maintenanceBanner === '' ? null : maintenanceBanner}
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
