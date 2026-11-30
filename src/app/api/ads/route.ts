// GET /api/ads — public. Without an admin header it returns ONLY ads
//   that are live right now: status='active' AND start_at <= now() AND
//   (end_at IS NULL OR end_at >= now()). The stored status alone is never
//   trusted — each row also carries a server-side computed `isLive`.
//   With a valid admin header (x-admin-passcode, the call the admin
//   Ads tab makes via getAds in src/lib/api.ts) it returns ALL ads,
//   including paused/expired ones — the same rows GET /api/admin/ads
//   serves. ?placement= filters to one placement (unknown placement
//   is a 400); no placement returns all (live, or all for admin).
// POST /api/ads — admin only (x-admin-passcode). Creates an ad.
//   title required; type/placement from allowlists; end_at after start_at;
//   price >= 0. start_at defaults to now, end_at to now + 30 days.
import { AD_PLACEMENTS, getSql, isDbConfigured, logAudit, mapAdvertisement, newId } from '@/lib/db';
import { validateAdInput } from '@/lib/ads';
import { fail, isAdmin, ok, parseBody, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const placement = sp.get('placement');
    if (placement !== null && !AD_PLACEMENTS.includes(placement as (typeof AD_PLACEMENTS)[number])) {
      return fail('Unknown placement', 400);
    }
    const sql = getSql();
    const admin = isAdmin(req);
    const rows = admin
      ? await sql`
          SELECT * FROM advertisements
          WHERE (${placement}::text IS NULL OR placement = ${placement})
          ORDER BY created_at DESC`
      : await sql`
          SELECT * FROM advertisements
          WHERE status = 'active'
            AND (start_at IS NULL OR start_at <= now())
            AND (end_at IS NULL OR end_at >= now())
            AND (${placement}::text IS NULL OR placement = ${placement})
          ORDER BY created_at ASC`;
    // isLive is computed again per row by the mapper — the SQL filter and
    // the mapper must agree; a row that slips through either gate is
    // dropped here as a belt-and-braces check (public callers only).
    const items = rows.map(mapAdvertisement).filter((a) => admin || a.isLive);
    return ok({ items, count: items.length });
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
    const { error, value } = validateAdInput(body, { partial: false });
    if (error) return fail(error, 400);
    const sql = getSql();
    const id = newId('ad');
    const now = new Date();
    const startAt = value.startAt ?? now.toISOString();
    const endAt = value.endAt ?? new Date(now.getTime() + 30 * 86400000).toISOString();
    if (new Date(endAt).getTime() <= new Date(startAt).getTime()) {
      return fail('end_at must be after start_at', 400);
    }
    const rows = await sql`
      INSERT INTO advertisements
        (id, title, type, target_type, target_id, image_url, link_url, placement,
         start_at, end_at, status, created_by, price)
      VALUES (${id}, ${value.title as string}, ${value.type ?? 'banner'},
        ${value.targetType ?? null}, ${value.targetId ?? null},
        ${value.imageUrl ?? null}, ${value.linkUrl ?? null},
        ${value.placement ?? 'homepage'}, ${startAt}, ${endAt},
        ${value.status ?? 'active'}, ${value.createdBy ?? 'admin'}, ${value.price ?? 0})
      RETURNING *`;
    const item = mapAdvertisement(rows[0]);
    await logAudit('ad.created', 'advertisement', id, item.title);
    return ok({ item }, 201);
  } catch (err) {
    return serverError(err);
  }
}
