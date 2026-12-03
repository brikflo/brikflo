// GET /api/localities — localities for autocomplete, merged from two sources
// (listings first, then the postal directory):
//  - Brikflo's own APPROVED listings (live counts; pincode attached from the
//    directory when it knows that locality+city).
//  - india_localities — the official All India Pincode Directory (Dept of
//    Posts via data.gov.in, GODL-India, snapshot 2025-10-03): locality +
//    pincode + district/city + state, count 0. This is what makes location
//    search work pan-India even with 0 listings.
// Optional ?q= filters by substring on locality (or a pincode prefix when
// q is digits), ?city= narrows to one city, ?pincode= exact 6-digit match.
// ?exact=1 switches q to an exact case-insensitive locality match (no
// substring, no pincode prefix) — used by the locality page's existence
// check, where a substring match + the 50-row cap could drop the exact row
// (a real locality whose name is a substring of many others in the city).
// Returns [{ locality, city, count, pincode, state, source }] where source
// is 'listing' | 'directory'. Directory rows that duplicate a listing
// locality are excluded (the listing row wins).
import { getSql, isDbConfigured } from '@/lib/db';
import { escapeLike, fail, likePattern, ok, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const q = (sp.get('q') || '').trim() || null;
    const city = sp.get('city') || null;
    const pin = sp.get('pincode') || null;
    const exact = sp.get('exact') === '1';
    if (pin !== null && !/^\d{6}$/.test(pin)) return fail('pincode must be 6 digits', 400);
    // Exact mode: escape wildcards but add no % wrapping, so ILIKE is an
    // exact case-insensitive match. Default mode keeps substring matching.
    const like = q ? (exact ? escapeLike(q) : likePattern(q)) : null;
    // A numeric query also matches pincode prefixes (e.g. "5600" finds
    // every locality whose PIN starts 5600) — substring mode only; exact
    // mode never matches on pincode.
    const pinPrefix = q && !exact && /^\d+$/.test(q) ? `${q}%` : null;
    const sql = getSql();
    // Pincode/state come from the directory by locality+city — but a
    // listing's city name need not match the directory's (Kochi listings
    // vs the directory's Ernakulam), so a locality-only fallback fills
    // the gap. The fallback only fires when the locality maps to exactly
    // ONE value in the directory (MIN + HAVING COUNT(DISTINCT)=1), so an
    // ambiguous locality name never guesses a wrong state or pincode.
    // NOTE: no `--` comments inside the sql template below — the Neon
    // driver rejects them (500, "syntax error at or near ...").
    const rows = await sql`
      SELECT locality, city, count, pincode, state, source FROM (
        SELECT p.locality AS locality, p.city AS city, count(*)::int AS count,
          COALESCE(
            (SELECT d.pincode FROM india_localities d
              WHERE d.locality = p.locality AND d.city = p.city LIMIT 1),
            (SELECT MIN(d.pincode) FROM india_localities d
              WHERE d.locality = p.locality HAVING COUNT(DISTINCT d.pincode) = 1)
          ) AS pincode,
          COALESCE(
            (SELECT d.state FROM india_localities d
              WHERE d.locality = p.locality AND d.city = p.city LIMIT 1),
            (SELECT MIN(d.state) FROM india_localities d
              WHERE d.locality = p.locality HAVING COUNT(DISTINCT d.state) = 1)
          ) AS state,
          'listing' AS source
        FROM properties p
        WHERE p.status = 'approved' AND p.locality <> ''
          AND (${like}::text IS NULL OR p.locality ILIKE ${like} ESCAPE '\')
          AND (${city}::text IS NULL OR LOWER(p.city) = LOWER(${city}))
          AND (${pin}::text IS NULL OR p.pincode = ${pin})
        GROUP BY p.locality, p.city
        UNION ALL
        SELECT d.locality AS locality, d.city AS city, 0 AS count,
          d.pincode AS pincode, d.state AS state, 'directory' AS source
        FROM india_localities d
        WHERE (${like}::text IS NULL OR d.locality ILIKE ${like} ESCAPE '\' OR d.pincode LIKE ${pinPrefix} ESCAPE '\')
          AND (${city}::text IS NULL OR LOWER(d.city) = LOWER(${city}))
          AND (${pin}::text IS NULL OR d.pincode = ${pin})
          AND NOT EXISTS (
            SELECT 1 FROM properties p2
            WHERE p2.status = 'approved' AND p2.locality = d.locality AND p2.city = d.city
          )
        LIMIT 50
      ) AS merged
      ORDER BY (source = 'listing') DESC, count DESC, locality ASC
      LIMIT 50`;
    return ok({ items: rows });
  } catch (err) {
    return serverError(err);
  }
}
