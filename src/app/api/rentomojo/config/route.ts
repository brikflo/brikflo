// GET /api/rentomojo/config — public read of the saved affiliate link
// template (settings.rentomojo_affiliate_template). Public because the
// template ends up in outbound hrefs anyway — it is not a secret. The
// public Rentomojo detail page reads it so a template saved in the admin
// actually takes effect (after the RENTOMOJO_AFFILIATE_URL_TEMPLATE env
// var — see getRentomojoUrl). Never 500s: any DB problem returns null.
import { getSql, isDbConfigured } from '@/lib/db';
import { ok } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    if (!isDbConfigured()) return ok({ template: null });
    const sql = getSql();
    const rows = await sql`SELECT rentomojo_affiliate_template FROM settings WHERE id = 'default'`;
    const template = rows.length > 0 ? (rows[0].rentomojo_affiliate_template as string | null) ?? null : null;
    return ok({ template });
  } catch {
    return ok({ template: null });
  }
}
