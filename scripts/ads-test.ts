// Advertisements round-trip tests — run against a LOCAL dev server
// (`npm run dev`, default http://localhost:3000) backed by live Neon.
// Usage: BASE=http://localhost:3000 npx tsx scripts/ads-test.ts
// Reads ADMIN_PASSCODE + DATABASE_URL_UNPOOLED from .env.local / env.
// NEVER prints the passcode or connection string.
// Every test row it creates is deleted afterwards; settings
// (featuredListingIds / featuredLimit) are restored to their original
// values. Exits non-zero on any failure. Prints PASS/FAIL per check
// plus a final "X/Y passed" count.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function loadEnvFile(file: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    out[m[1]] = v;
  }
  return out;
}

const env = { ...loadEnvFile(path.join(root, '.env.local')), ...process.env };
const BASE = process.env.BASE || 'http://localhost:3000';
const PASSCODE = env.ADMIN_PASSCODE || '';
if (!PASSCODE) { console.error('No ADMIN_PASSCODE in .env.local / environment.'); process.exit(1); }

// Direct-DB import for the featured helper (server-side, no HTTP route).
// Loaded inside main() — top-level await is not available (CJS package).
process.env.DATABASE_URL_UNPOOLED = env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL_UNPOOLED || '';
process.env.DATABASE_URL = env.DATABASE_URL || process.env.DATABASE_URL || '';
let getSql: typeof import('../src/lib/db').getSql;
let getFeaturedListingIds: typeof import('../src/lib/db').getFeaturedListingIds;

let passed = 0;
let failed = 0;
const check = (name: string, cond: boolean, extra = '') => {
  if (cond) { passed++; console.log(`PASS: ${name}`); }
  else { failed++; console.log(`FAIL: ${name}${extra ? ` — ${extra}` : ''}`); }
};

async function req(method: string, p: string, body?: unknown, admin = false) {
  const res = await fetch(`${BASE}${p}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(admin ? { 'x-admin-passcode': PASSCODE } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data: data as Record<string, unknown> & { items?: unknown[]; item?: Record<string, unknown> } };
}

const createdAdIds: string[] = [];
const createdPromoIds: string[] = [];
let origFeaturedIds: string[] = [];
let origLimit = 5;
let snapshotTaken = false;

async function cleanup() {
  // Delete test ads + promotions (admin + direct SQL for promotions,
  // which have no DELETE route).
  for (const id of createdAdIds) {
    await req('DELETE', `/api/ads/${encodeURIComponent(id)}`, undefined, true);
  }
  const sql = getSql();
  if (createdPromoIds.length > 0) {
    await sql.query('DELETE FROM promotion_requests WHERE id = ANY($1::text[])', [createdPromoIds]);
  }
  // Restore settings to their original values (only when snapshotted).
  if (snapshotTaken) {
    await req('PATCH', '/api/admin/settings', { featuredListingIds: origFeaturedIds, featuredLimit: origLimit }, true);
  }
}

async function main() {
  const db = await import('../src/lib/db');
  getSql = db.getSql;
  getFeaturedListingIds = db.getFeaturedListingIds;
  const sql = getSql();
  // Snapshot original settings.
  const settingsRes = await req('GET', '/api/admin/settings', undefined, true);
  origFeaturedIds = ((settingsRes.data.item as Record<string, unknown>)?.featuredListingIds as string[]) ?? [];
  origLimit = Number(((settingsRes.data.item as Record<string, unknown>)?.featuredLimit as number) ?? 5);
  snapshotTaken = true;
  console.log(`Original settings: featuredLimit=${origLimit}, featuredIds=${JSON.stringify(origFeaturedIds)}`);

  // Baseline: house seeds present, no test rows.
  const baseAds = await sql.query('SELECT count(*)::int AS n FROM advertisements');
  check('baseline ads table has exactly the 3 house seeds', Number((baseAds[0] as { n: number }).n) === 3);

  // --- 1. Public GET returns the house ad, live -----------------------
  const pubHome = await req('GET', '/api/ads?placement=homepage');
  const homeItems = (pubHome.data.items as Record<string, unknown>[]) ?? [];
  check('public GET /api/ads?placement=homepage is 200', pubHome.status === 200, `got ${pubHome.status}`);
  check('public homepage ads include house ad ad-house-list', homeItems.some((a) => a.id === 'ad-house-list'));
  check('house ad carries isLive=true', homeItems.find((a) => a.id === 'ad-house-list')?.isLive === true);
  const badPlacement = await req('GET', '/api/ads?placement=nowhere');
  check('unknown placement is 400', badPlacement.status === 400, `got ${badPlacement.status}`);

  // --- 2. Create ad → public GET returns it ---------------------------
  const now = Date.now();
  const createRes = await req('POST', '/api/ads', {
    title: 'TEST Ad — live window', type: 'banner', placement: 'homepage',
    startDate: new Date(now - 3600000).toISOString(),
    endDate: new Date(now + 3600000).toISOString(),
    advertiser: 'TEST (delete me)', price: 0,
  }, true);
  check('POST /api/ads (admin) is 201', createRes.status === 201, `got ${createRes.status} ${JSON.stringify(createRes.data)}`);
  const testAdId = String(createRes.data.item?.id ?? '');
  if (testAdId) createdAdIds.push(testAdId);
  check('created ad has an id', testAdId.length > 0);
  const pubAfterCreate = await req('GET', '/api/ads?placement=homepage');
  check('public GET includes the new live ad', ((pubAfterCreate.data.items as Record<string, unknown>[]) ?? []).some((a) => a.id === testAdId));

  // --- 3. Validation + auth on POST ------------------------------------
  check('POST without admin header is 401', (await req('POST', '/api/ads', { title: 'x' })).status === 401);
  check('POST missing title is 400', (await req('POST', '/api/ads', { type: 'banner', placement: 'homepage' }, true)).status === 400);
  check('POST bad type is 400', (await req('POST', '/api/ads', { title: 'x', type: 'video', placement: 'homepage' }, true)).status === 400);
  check('POST bad placement is 400', (await req('POST', '/api/ads', { title: 'x', type: 'banner', placement: 'moon' }, true)).status === 400);
  check('POST end before start is 400', (await req('POST', '/api/ads', {
    title: 'x', type: 'banner', placement: 'homepage',
    startDate: new Date(now + 3600000).toISOString(), endDate: new Date(now - 3600000).toISOString(),
  }, true)).status === 400);
  check('POST negative price is 400', (await req('POST', '/api/ads', { title: 'x', type: 'banner', placement: 'homepage', price: -1 }, true)).status === 400);

  // --- 4. Pause → disappears from public GET, stays in admin GET ------
  const pauseRes = await req('PATCH', `/api/ads/${encodeURIComponent(testAdId)}`, { status: 'paused' }, true);
  check('PATCH pause is 200', pauseRes.status === 200, `got ${pauseRes.status}`);
  const pubAfterPause = await req('GET', '/api/ads?placement=homepage');
  check('paused ad disappears from public GET', !((pubAfterPause.data.items as Record<string, unknown>[]) ?? []).some((a) => a.id === testAdId));
  const adminAds = await req('GET', '/api/admin/ads', undefined, true);
  check('admin GET /api/admin/ads still lists the paused ad', ((adminAds.data.items as Record<string, unknown>[]) ?? []).some((a) => a.id === testAdId));
  check('GET /api/admin/ads without admin is 401', (await req('GET', '/api/admin/ads')).status === 401);
  // Admin view of /api/ads also lists it (the getAds call).
  const adminView = await req('GET', '/api/ads?placement=homepage', undefined, true);
  check('admin GET /api/ads lists the paused ad', ((adminView.data.items as Record<string, unknown>[]) ?? []).some((a) => a.id === testAdId));

  // --- 5. Expired ad → never in public GET -----------------------------
  const expRes = await req('POST', '/api/ads', {
    title: 'TEST Ad — expired', type: 'banner', placement: 'homepage',
    startDate: new Date(now - 7200000).toISOString(),
    endDate: new Date(now - 3600000).toISOString(),
  }, true);
  check('POST expired-window ad is 201', expRes.status === 201, `got ${expRes.status}`);
  const expAdId = String(expRes.data.item?.id ?? '');
  if (expAdId) createdAdIds.push(expAdId);
  const pubAfterExpired = await req('GET', '/api/ads?placement=homepage');
  check('expired ad is NOT in public GET', !((pubAfterExpired.data.items as Record<string, unknown>[]) ?? []).some((a) => a.id === expAdId));
  const adminAfterExpired = await req('GET', '/api/ads?placement=homepage', undefined, true);
  const expRow = ((adminAfterExpired.data.items as Record<string, unknown>[]) ?? []).find((a) => a.id === expAdId);
  check('expired ad IS in admin GET with isLive=false', expRow !== undefined && expRow.isLive === false);
  // Stored-status lie: flip the expired ad's stored status to 'active'
  // (it already is) — covered above; also verify a stored-'active' ad
  // whose window ended is never live. (Same row: status active + past end.)
  check('expired ad stored status is active yet isLive=false', expRow?.status === 'active' && expRow?.isLive === false);

  // PATCH validation: inverted window on the merged row is a 400.
  check('PATCH moving start past stored end is 400',
    (await req('PATCH', `/api/ads/${encodeURIComponent(expAdId)}`, { startDate: new Date(now + 3600000).toISOString() }, true)).status === 400);
  check('PATCH unknown ad is 404', (await req('PATCH', '/api/ads/ad-does-not-exist', { title: 'x' }, true)).status === 404);
  check('DELETE unknown ad is 404', (await req('DELETE', '/api/ads/ad-does-not-exist', undefined, true)).status === 404);
  check('PATCH without admin is 401', (await req('PATCH', `/api/ads/${encodeURIComponent(testAdId)}`, { title: 'x' })).status === 401);

  // --- 6. Promotions ----------------------------------------------------
  // Pick 7 real approved properties as promotion targets.
  const props = await sql.query("SELECT id FROM properties WHERE status = 'approved' ORDER BY id ASC LIMIT 7");
  const propIds = (props as { id: string }[]).map((r) => r.id);
  check('found 7 approved properties for promotion tests', propIds.length === 7, `got ${propIds.length}`);
  // Invalid promotion attempts.
  check('POST promotion bad duration is 400',
    (await req('POST', '/api/promotions', { listingType: 'property', listingId: propIds[0], durationDays: 5 })).status === 400);
  check('POST promotion unknown listing is 400',
    (await req('POST', '/api/promotions', { listingType: 'property', listingId: 'p-does-not-exist', durationDays: 7 })).status === 400);
  check('POST promotion bad listingType is 400',
    (await req('POST', '/api/promotions', { listingType: 'castle', listingId: propIds[0], durationDays: 7 })).status === 400);

  // Clear settings featured ids so the cap test measures promotions only.
  const clearRes = await req('PATCH', '/api/admin/settings', { featuredListingIds: [] }, true);
  check('settings featured ids cleared for cap test', clearRes.status === 200, `got ${clearRes.status}`);

  // Create 7 promotion requests (7 days each).
  for (let i = 0; i < 7; i++) {
    const r = await req('POST', '/api/promotions', {
      listingType: 'property', listingId: propIds[i], durationDays: 7, ownerId: 'TEST-owner', note: 'TEST promotion — delete me',
    });
    check(`promotion ${i + 1}/7 created (201)`, r.status === 201, `got ${r.status}`);
    if (r.data.item?.id) createdPromoIds.push(String(r.data.item.id));
  }
  // Approve the first 6, reject the 7th.
  for (let i = 0; i < 6; i++) {
    const r = await req('PATCH', `/api/admin/promotions/${encodeURIComponent(createdPromoIds[i])}`, { status: 'approved' }, true);
    check(`promotion ${i + 1}/6 approved`, r.status === 200 && (r.data.item as Record<string, unknown>)?.status === 'approved', `got ${r.status}`);
    check(`approved promotion ${i + 1} has featuredUntil in future`,
      typeof (r.data.item as Record<string, unknown>)?.featuredUntil === 'string'
      && Date.parse(String((r.data.item as Record<string, unknown>).featuredUntil)) > Date.now());
  }
  const rejRes = await req('PATCH', `/api/admin/promotions/${encodeURIComponent(createdPromoIds[6])}`, { status: 'rejected' }, true);
  check('7th promotion rejected', rejRes.status === 200 && (rejRes.data.item as Record<string, unknown>)?.status === 'rejected');
  check('rejected promotion has featuredUntil null', (rejRes.data.item as Record<string, unknown>)?.featuredUntil === null);
  check('re-review of a decided request is 400',
    (await req('PATCH', `/api/admin/promotions/${encodeURIComponent(createdPromoIds[0])}`, { status: 'rejected' }, true)).status === 400);
  check('admin promotions list without admin is 401', (await req('GET', '/api/admin/promotions')).status === 401);
  const adminPromoList = await req('GET', '/api/admin/promotions?status=approved', undefined, true);
  check('admin promotions ?status=approved lists 6', ((adminPromoList.data.items as unknown[]) ?? []).length === 6, `got ${((adminPromoList.data.items as unknown[]) ?? []).length}`);
  const ownerList = await req('GET', `/api/promotions?listingId=${encodeURIComponent(propIds[0])}`);
  check('owner GET /api/promotions?listingId= returns the request', ((ownerList.data.items as Record<string, unknown>[]) ?? []).some((p) => p.listingId === propIds[0]));

  // Helper: 6 approved, limit 5 (default) → exactly 5, rejected excluded.
  const featured5 = await getFeaturedListingIds(sql);
  check('helper with 6 approved + limit 5 returns exactly 5', featured5.length === 5, `got ${featured5.length}: ${JSON.stringify(featured5)}`);
  check('helper result excludes the rejected listing', !featured5.includes(propIds[6]));
  check('helper result is the first 5 approved (created_at order)', JSON.stringify(featured5) === JSON.stringify(propIds.slice(0, 5)));

  // 7th approval attempt would exceed the cap — approve a 7th via a new
  // request for the 7th property is already rejected; instead approve an
  // extra one: create + approve an 8th promotion on a stay, then the
  // helper must STILL return exactly 5.
  const stays = await sql.query("SELECT id FROM stays WHERE status = 'approved' ORDER BY id ASC LIMIT 1");
  const stayId = (stays[0] as { id: string }).id;
  const extra = await req('POST', '/api/promotions', { listingType: 'stay', listingId: stayId, durationDays: 30, ownerId: 'TEST-owner' });
  if (extra.data.item?.id) createdPromoIds.push(String(extra.data.item.id));
  const extraApprove = await req('PATCH', `/api/admin/promotions/${encodeURIComponent(String(extra.data.item?.id ?? ''))}`, { status: 'approved' }, true);
  check('8th promotion (stay) approved', extraApprove.status === 200);
  const featuredStill5 = await getFeaturedListingIds(sql);
  check('helper with 7 approved + limit 5 still returns exactly 5', featuredStill5.length === 5, `got ${featuredStill5.length}`);

  // Expired promotion: move the 6th approved promotion's featured_until
  // into the past directly; it must drop out of the helper.
  await sql.query("UPDATE promotion_requests SET featured_until = now() - INTERVAL '1 day' WHERE id = $1", [createdPromoIds[5]]);
  const featuredAfterExpiry = await getFeaturedListingIds(sql);
  check('expired promotion drops out of helper', !featuredAfterExpiry.includes(propIds[5]) && featuredAfterExpiry.length === 5, `got ${JSON.stringify(featuredAfterExpiry)}`);
  // (7 approved, 1 expired → 6 live, capped at 5.)
  await sql.query("UPDATE promotion_requests SET featured_until = now() + INTERVAL '7 days' WHERE id = $1", [createdPromoIds[5]]);

  // --- 7. Featured limit settings ---------------------------------------
  const limit3 = await req('PATCH', '/api/admin/settings', { featuredLimit: 3 }, true);
  check('PATCH featuredLimit 3 is 200', limit3.status === 200, `got ${limit3.status}`);
  const featured3 = await getFeaturedListingIds(sql);
  check('helper with limit 3 returns exactly 3', featured3.length === 3, `got ${featured3.length}`);
  check('PATCH featuredLimit 2 is 400', (await req('PATCH', '/api/admin/settings', { featuredLimit: 2 }, true)).status === 400);
  check('PATCH featuredLimit 6 is 400', (await req('PATCH', '/api/admin/settings', { featuredLimit: 6 }, true)).status === 400);
  check('PATCH featuredLimit 2.5 (non-integer) is 400', (await req('PATCH', '/api/admin/settings', { featuredLimit: 2.5 }, true)).status === 400);
  const limitBack = await req('PATCH', '/api/admin/settings', { featuredLimit: 5 }, true);
  check('PATCH featuredLimit 5 restores default', limitBack.status === 200);
  // Settings ids take precedence: put 2 settings ids in, helper returns
  // them first, then promotions, still capped at 5.
  const withSettings = await req('PATCH', '/api/admin/settings', { featuredListingIds: [propIds[6], stayId] }, true);
  check('settings featured ids set (2)', withSettings.status === 200);
  const featuredMixed = await getFeaturedListingIds(sql);
  check('helper puts settings ids first', featuredMixed[0] === propIds[6] && featuredMixed[1] === stayId, `got ${JSON.stringify(featuredMixed)}`);
  check('helper mixed set still capped at 5', featuredMixed.length === 5, `got ${featuredMixed.length}`);

  console.log(`\n${passed} passed, ${failed} failed`);
}

main().then(async () => {
  await cleanup();
  // Final state verification (after cleanup).
  const sql = getSql();
  const ads = await sql.query('SELECT id FROM advertisements ORDER BY id');
  const promos = await sql.query('SELECT count(*)::int AS n FROM promotion_requests');
  const settings = await sql.query('SELECT featured_listing_ids, featured_limit FROM settings WHERE id = \'default\'');
  console.log('final ads:', JSON.stringify((ads as { id: string }[]).map((r) => r.id)));
  console.log('final promotion_requests:', JSON.stringify(promos[0]));
  console.log('final settings:', JSON.stringify(settings[0]));
  const finalAdsOk = (ads as { id: string }[]).map((r) => r.id).join(',') === 'ad-house-list,ad-house-marketplace,ad-house-stays';
  const finalPromosOk = Number((promos[0] as { n: number }).n) === 0;
  const finalSettingsOk = JSON.stringify((settings[0] as { featured_listing_ids: string[] }).featured_listing_ids) === JSON.stringify(origFeaturedIds)
    && Number((settings[0] as { featured_limit: number }).featured_limit) === origLimit;
  console.log(`cleanup check: ads=${finalAdsOk ? 'OK' : 'FAIL'} promos=${finalPromosOk ? 'OK' : 'FAIL'} settings=${finalSettingsOk ? 'OK' : 'FAIL'}`);
  if (!finalAdsOk || !finalPromosOk || !finalSettingsOk) failed++;
  console.log(`\nTOTAL: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}).catch(async (err) => {
  console.error('TEST RUN CRASHED:', err instanceof Error ? err.message : err);
  try { await cleanup(); } catch { /* best effort */ }
  process.exit(1);
});
