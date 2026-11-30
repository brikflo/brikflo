# Square Yards import — gated pipeline skeleton

Status: **skeleton only, DISABLED. No data has been fetched or imported.**
Branch: `feature/squareyards-import` (not merged). The import runs only
after a Square Yards licence is verified — see "Licence gate" below.

## What this pipeline does

Square Yards listings (obtained under licence) are imported into Brikflo's
`properties` table as ordinary listings with full provenance:

- `source = 'squareyards'`, `source_url` = the Square Yards page (the
  dedupe key — one URL imports exactly once), `source_listing_id` = the
  Square Yards listing id. Row ids are deterministic: `sq-<listing id>`.
- Every imported row is `status = 'pending'`: an admin must approve it
  before it appears publicly, exactly like a user post.
- Mapping is conservative (`src/lib/squareyards.ts`): unknown or missing
  fields become null / the schema default, never an invented value. No
  price, photo, contact or rating is ever invented; a listing is skipped
  when its id, URL, title, city, INR price or listing type is missing or
  invalid. Agent contact details are never stored (these payloads carry
  no phone numbers). Nothing is marked RERA-registered — the payload
  carries no such flag.

## What it does NOT do

- **No fetching.** Neither the endpoint nor the mapper makes any HTTP
  call — no squareyards.com, no Scrappa, no Anakin, no PerceptLayer.
  The endpoint accepts only pre-fetched listing JSON in the request body.
- **No scraping.** There is no scraper in this pipeline, and none is
  planned. Listings arrive only through a licensed Square Yards feed or
  an export supplied under a Square Yards agreement.

## Licence gate

Two gates, both must pass before a single row can be inserted:

1. **Admin header** — the `x-admin-passcode` header, checked server-side
   against `ADMIN_PASSCODE`, like every other admin route (503 when the
   passcode is not configured, 401 without it).
2. **Licence env var** — `SQUAREYARDS_LICENSED` must be exactly `true`.
   Unset or any other value = the endpoint refuses with 503 and inserts
   nothing. Set it to `true` in Vercel (Production) only after the proof
   below is verified. It is deliberately NOT set in the repo or in any
   committed env file.

### Proof needed before enabling

A Square Yards agreement or feed — one of:

- a written distribution / data-licence agreement from Square Yards
  naming Brikflo (Mekyek Global Services Pvt Ltd) and permitting use of
  its listings on brikflo-eight.vercel.app; or
- Square Yards-issued feed access (partner login / official API key)
  supplied through the secure vault.

**Not proof:** a subscription to Scrappa, Anakin Wire, PerceptLayer or
any other third-party scraper service. Those services copy Square Yards
listings without Square Yards' permission; paying them does not license
the content, and their output must never be fed to this endpoint.

## Files

| File | Purpose |
| --- | --- |
| `src/lib/schema.sql` | `properties.source` CHECK widened to `('seed','user','squareyards')`; `source_url` / `source_listing_id` columns + unique dedupe index on `source_url`. |
| `scripts/squareyards-migrate.ts` | Idempotent migration runner (reads the DDL from `schema.sql`; also widens the `source` CHECK on existing databases). Run: `npx tsx scripts/squareyards-migrate.ts`. Imports no data. |
| `src/lib/squareyards.ts` | Mapper: Square Yards listing JSON → Brikflo property row. |
| `src/app/api/admin/import/squareyards/route.ts` | `POST /api/admin/import/squareyards` — admin + licence gated batch import of pre-fetched JSON. |
| `docs/SQUAREYARDS_IMPORT.md` | This file. |

The `source` type in `src/lib/db.ts` (`ApiProperty`) and `src/lib/api.ts`
was widened to `'seed' | 'user' | 'squareyards'` so imported rows typecheck
through the read path. Frontend `source === 'user'` ("mine") checks are
unaffected — an imported row is never "mine".

## Running a first import (once licensed)

1. Verify the licence proof above; keep the agreement on file.
2. Run the migration (once): `npx tsx scripts/squareyards-migrate.ts`.
3. Set `SQUAREYARDS_LICENSED=true` in Vercel → Production env vars and
   redeploy (or set it locally for a one-off run).
4. Obtain listing JSON under the licence (official feed / export). Do not
   use scraper-service output.
5. POST it (admin header required), at most 500 listings per request:
   `POST /api/admin/import/squareyards` with body `{ "listings": [ ... ] }`.
   Response: `{ ok, received, inserted, skipped, errors: [{ index, reason }] }`.
6. Review the imported rows in `/admin` (they arrive as `pending`) and
   approve the genuine ones. Re-posting the same URLs is a no-op
   (counted as skipped duplicates).

## Field mapping (summary)

| Square Yards field | Brikflo column | Notes |
| --- | --- | --- |
| `id` | `id` (`sq-<id>`), `source_listing_id` | Required |
| `url` | `source_url` | Required; must be a squareyards.com page; dedupe key |
| `title` | `title` | Required, ≤ 500 chars |
| `city` | `city` | Required |
| `locality` | `locality` | |
| `price` (₹) | `price`, `price_label` | Required, > 0, INR only; label computed server-side |
| `listing_type` sale/rent | `listing_type` Buy/Rent | Unknown value → skipped |
| `bedrooms` / `bathrooms` | `bhk` / `baths` | Missing → 0 |
| `area` + `area_unit` | `area` (sq ft) | sq.m ×10.7639, sq.yd ×9; unknown unit → 0 |
| `property_type` | `type` | Mapped to the post-form allow-list; unknown → `Apartment` (schema default) |
| `facing` | `facing` | Only the 8 compass values; else null |
| `floor` | `floor_no` | Integer, or `Ground` → 0; else null |
| `image` / `images[]` | `img` / `images` | Valid http(s) URLs only, max 6 |
| `highlights[]` | `amenities` | Feature phrases, max 20 |
| `description` | `description` | Passed through when present, never generated |
| `latitude` / `longitude` | `lat` / `lng` | Valid ranges only, else null |
| `agent` | — | Not stored (no contact details in payloads) |
| `project_name`, `parking`, `locality_id`, `unit_type`, `currency`, `price_display` | — | Not stored; `currency` must be INR (or absent) |
| — | `posted_by` | `'Square Yards'` |
| — | `rera` | `false` (never claimed) |
| — | `rating` / `views` | `0` (never invented) |
| — | `status` | `'pending'` (admin approval required) |
