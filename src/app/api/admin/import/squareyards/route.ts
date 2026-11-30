// POST /api/admin/import/squareyards — admin-only, licence-gated batch import
// of PRE-FETCHED Square Yards listing objects.
//
//   POST /api/admin/import/squareyards  { listings: [ {...}, ... ] }
//
// This endpoint NEVER fetches anything: no calls to squareyards.com, no
// calls to Scrappa / Anakin / PerceptLayer or any other scraper service, and
// no external HTTP at all. The caller supplies listing JSON it obtained
// under a Square Yards licence (see docs/SQUAREYARDS_IMPORT.md); this
// endpoint only maps those objects (src/lib/squareyards.ts) and inserts
// them, deduped on source_url.
//
// Two gates, both must pass:
//   1. Admin header (requireAdmin — the x-admin-passcode header checked
//      server-side against ADMIN_PASSCODE), exactly like every other admin
//      route. 503 when the passcode is not configured, 401 without it.
//   2. Licence gate: env var SQUAREYARDS_LICENSED must be exactly 'true'.
//      Default (unset / any other value) is DISABLED: the endpoint refuses
//      with 503 and inserts nothing. Set it to 'true' ONLY after a Square
//      Yards licence/agreement is on file and verified — a subscription to
//      a scraper service is NOT a licence and does not satisfy this gate.
//
// Also refuses with 503 until scripts/squareyards-migrate.ts has been run
// (the source_url / source_listing_id columns and the dedupe index must
// exist). At most 500 listings per request. Every inserted row is
// status='pending' (admin approval before it appears publicly) and carries
// source='squareyards' + source_url + source_listing_id, so the import is
// fully traceable. Re-importing the same URL is a no-op (skipped, counted).
import { getSql, isDbConfigured, logAudit } from '@/lib/db';
import { fail, ok, requireAdmin, serverError } from '@/lib/http';
import { mapSquareYardsListing } from '@/lib/squareyards';

export const dynamic = 'force-dynamic';

const MAX_LISTINGS = 500;
const MAX_ERRORS_REPORTED = 50;

function isDuplicateKey(err: unknown): boolean {
  return err instanceof Error && err.message.includes('duplicate key');
}

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    if (process.env.SQUAREYARDS_LICENSED !== 'true') {
      return fail(
        'Square Yards import is disabled: licence proof not verified. ' +
          'Set SQUAREYARDS_LICENSED=true only after a Square Yards agreement is on file — ' +
          'see docs/SQUAREYARDS_IMPORT.md. A scraper-service subscription is not a licence.',
        503,
      );
    }
    const sql = getSql();
    // Pre-flight: the migration must have been applied first.
    const cols = await sql`SELECT column_name FROM information_schema.columns
      WHERE table_name = 'properties' AND column_name IN ('source_url', 'source_listing_id')`;
    if (cols.length < 2) {
      return fail('Square Yards migration not applied — run `npx tsx scripts/squareyards-migrate.ts` first.', 503);
    }
    const idx = await sql`SELECT indexname FROM pg_indexes
      WHERE tablename = 'properties' AND indexname = 'idx_properties_source_url'`;
    if (idx.length === 0) {
      return fail('Square Yards dedupe index missing — run `npx tsx scripts/squareyards-migrate.ts` first.', 503);
    }
    const body = (await req.json().catch(() => null)) as { listings?: unknown } | null;
    const listings = body?.listings;
    if (!Array.isArray(listings)) return fail('Body must be { listings: [...] } of Square Yards listing objects.', 400);
    if (listings.length === 0) return fail('listings must not be empty.', 400);
    if (listings.length > MAX_LISTINGS) {
      return fail(`listings must contain at most ${MAX_LISTINGS} items per request.`, 400);
    }
    let inserted = 0;
    const errors: { index: number; reason: string }[] = [];
    for (let i = 0; i < listings.length; i++) {
      const mapped = mapSquareYardsListing(listings[i]);
      // NOTE: `mapped.ok === false`, not `!mapped.ok` — this repo compiles
      // with strict:false, under which `!x.ok` does not narrow a
      // boolean-literal discriminated union.
      if (mapped.ok === false) {
        errors.push({ index: i, reason: mapped.reason });
        continue;
      }
      const r = mapped.row;
      try {
        const done = await sql`INSERT INTO properties
          (id, title, city, locality, price, price_label, bhk, baths, area, type,
           furnishing, posted_by, rera, img, amenities, description, rating, views,
           listing_type, status, source, source_url, source_listing_id,
           images, floor_plan, lat, lng, state, pincode, floor_no, facing)
          VALUES (${r.id}, ${r.title}, ${r.city}, ${r.locality}, ${r.price}, ${r.priceLabel},
            ${r.bhk}, ${r.baths}, ${r.area}, ${r.type}, ${r.furnishing}, ${r.postedBy},
            ${r.rera}, ${r.img}, ${JSON.stringify(r.amenities)}, ${r.description},
            ${r.rating}, ${r.views}, ${r.listingType}, ${r.status}, ${r.source},
            ${r.sourceUrl}, ${r.sourceListingId}, ${r.images}, ${r.floorPlan},
            ${r.lat}, ${r.lng}, ${r.state}, ${r.pincode}, ${r.floorNo}, ${r.facing})
          ON CONFLICT (source_url) DO NOTHING
          RETURNING id`;
        if (done.length === 0) {
          errors.push({ index: i, reason: 'duplicate source_url — already imported' });
        } else {
          inserted++;
        }
      } catch (err) {
        // Same listing id under a changed URL hits the primary key instead of
        // the source_url index: still a duplicate, not a failure.
        if (isDuplicateKey(err)) {
          errors.push({ index: i, reason: 'duplicate listing id — already imported' });
        } else {
          throw err;
        }
      }
    }
    await logAudit(
      'squareyards.import',
      'property',
      `batch:${inserted}`,
      `Square Yards import: ${inserted} inserted, ${errors.length} skipped of ${listings.length} received`,
      'admin',
    );
    return ok({
      ok: true,
      received: listings.length,
      inserted,
      skipped: errors.length,
      errors: errors.slice(0, MAX_ERRORS_REPORTED),
    });
  } catch (err) {
    return serverError(err);
  }
}
