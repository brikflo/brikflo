// GET /api/admin/settings — the single settings row (created on demand).
// PATCH /api/admin/settings — update site name / support email / flags.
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
    if (supportEmail !== null && !/^\S+@\S+\.\S+$/.test(supportEmail)) {
      return fail('supportEmail must be a valid email address', 400);
    }
    if (siteName === null && supportEmail === null && maintenanceMode === undefined && allowNewListings === undefined) {
      return fail('nothing to update', 400);
    }
    const sql = getSql();
    await getOrCreate(sql);
    const updated = await sql`UPDATE settings SET
        site_name = COALESCE(${siteName}, site_name),
        support_email = COALESCE(${supportEmail}, support_email),
        maintenance_mode = COALESCE(${maintenanceMode ?? null}, maintenance_mode),
        allow_new_listings = COALESCE(${allowNewListings ?? null}, allow_new_listings),
        updated_at = now()
      WHERE id = 'default' RETURNING *`;
    const item = mapSettings(updated[0]);
    await logAudit('settings.updated', 'settings', 'default');
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}
