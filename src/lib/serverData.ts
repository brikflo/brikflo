// Server-side initial-data fetchers for SSR (QA Round 7, pre-launch).
//
// These run ONLY in server components (page.tsx). Every query below is
// the exact query its /api route already runs — same table, same status
// gate, same ORDER BY, same mapper — so a page can fetch its initial
// list without an HTTP round-trip to its own API. The route file is
// cited above each query; if a route changes, change this file to match.
// Nothing here invents data: any DB failure returns null and the client
// component falls back to its existing client fetch / seed data, exactly
// as it does today — a DB outage must never 500 a public page.
//
// Ratings: properties go through attachRealRatings, exactly like
// GET /api/properties — ratings/review counts come only from real
// reviews (Round 6, 17b0846), never the stored seed totals.
import { attachRealRatings, clampFeaturedLimit, FEATURED_LIMIT_DEFAULT, getFeaturedListingIds, getSql, isDbConfigured, mapBlogPost, mapProperty } from '@/lib/db';
import type { ApiBlogPost, ApiProperty } from '@/lib/api';
import { mapVerifiedProject, metroCaseSql, type ApiVerifiedProject } from '@/lib/verifiedProjects';
import { resolveAppConfig, type AppConfig } from '@/lib/appConfig';
import { likePattern } from '@/lib/http';

/** Browse counts for /verified-projects — same shape as
 *  GET /api/verified-projects/counts. */
export interface VerifiedCounts {
  total: number;
  byState: { state: string; count: number }[];
  byDistrict: { state: string; district: string; count: number }[];
  byStatus: { status: string; count: number }[];
  byMetro: { metro: string; count: number }[];
}

/** Everything the homepage needs for its first paint. Every field is
 *  null when its source failed, so the client renders exactly as it
 *  does today (client fetch / defaults) instead of breaking. */
export interface HomeInitialData {
  properties: ApiProperty[] | null;
  blog: ApiBlogPost[] | null;
  stats: { verifiedProjects: number; localities: number } | null;
  recentRera: ApiVerifiedProject[] | null;
  reraCounts: VerifiedCounts | null;
  featured: { ids: string[]; limit: number } | null;
  appConfig: AppConfig | null;
  maintenanceBanner: string | null;
}

/** First page of /verified-projects — same envelope the client keeps
 *  in state (items / total / pageCount), plus the browse counts. */
export interface VerifiedProjectsInitial {
  counts: VerifiedCounts | null;
  items: ApiVerifiedProject[];
  total: number;
  pageCount: number;
}

type Row = Record<string, unknown>;

/** The mapped rows are the identical JSON shape GET /api/properties
 *  and GET /api/blog return, which the clients already consume as the
 *  api.ts types — the cast mirrors what fetch(...).json() does today.
 *  (db.ts mappers type furnishing/postedBy/listingType as plain string,
 *  while the client types carry the literal unions.) */
const asApiBlogPosts = (rows: Row[]): ApiBlogPost[] =>
  (rows.map(mapBlogPost) as unknown as ApiBlogPost[]);

/** Live counts for the homepage stats band — same single query as
 *  GET /api/stats (src/app/api/stats/route.ts). */
async function fetchStats(): Promise<HomeInitialData['stats']> {
  try {
    if (!isDbConfigured()) return null;
    const sql = getSql();
    const [rows] = await sql`
      SELECT
        (SELECT count(*)::int FROM verified_projects) AS verified_projects,
        (SELECT count(*)::int FROM india_localities) AS localities,
        (SELECT count(*)::int FROM properties WHERE status = 'approved') AS properties`;
    return {
      verifiedProjects: Number((rows as Row).verified_projects ?? 0),
      localities: Number((rows as Row).localities ?? 0),
    };
  } catch {
    return null;
  }
}

/** Browse counts — the same five queries as
 *  GET /api/verified-projects/counts
 *  (src/app/api/verified-projects/counts/route.ts). */
async function fetchReraCounts(): Promise<VerifiedCounts | null> {
  try {
    if (!isDbConfigured()) return null;
    const sql = getSql();
    const [totalRows, byState, byDistrict, byStatus, byMetro] = await Promise.all([
      sql`SELECT count(*)::int AS total FROM verified_projects`,
      sql`SELECT state, count(*)::int AS count FROM verified_projects GROUP BY state ORDER BY count DESC, state ASC`,
      sql`SELECT state, district, count(*)::int AS count FROM verified_projects WHERE district <> '' GROUP BY state, district ORDER BY count DESC, district ASC`,
      sql`SELECT LOWER(status) AS status, count(*)::int AS count FROM verified_projects WHERE status <> '' GROUP BY LOWER(status) ORDER BY count DESC, status ASC`,
      sql.query(
        `SELECT metro, count(*)::int AS count FROM (SELECT ${metroCaseSql()} AS metro FROM verified_projects) t WHERE metro IS NOT NULL GROUP BY metro ORDER BY count DESC, metro ASC`,
      ),
    ]);
    return {
      total: Number((totalRows[0] as Row).total ?? 0),
      byState: (byState as Row[]).map((r) => ({ state: String(r.state ?? ''), count: Number(r.count ?? 0) })),
      byDistrict: (byDistrict as Row[]).map((r) => ({ state: String(r.state ?? ''), district: String(r.district ?? ''), count: Number(r.count ?? 0) })),
      byStatus: (byStatus as Row[]).map((r) => ({ status: String(r.status ?? ''), count: Number(r.count ?? 0) })),
      byMetro: (byMetro as Row[]).map((r) => ({ metro: String(r.metro ?? ''), count: Number(r.count ?? 0) })),
    };
  } catch {
    return null;
  }
}

/** Newest verified projects for the homepage strip — the same query as
 *  GET /api/verified-projects?sort=newest&limit=8
 *  (src/app/api/verified-projects/route.ts, SORTS.newest). */
async function fetchRecentRera(limit = 8): Promise<ApiVerifiedProject[] | null> {
  try {
    if (!isDbConfigured()) return null;
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM verified_projects
      ORDER BY last_synced_at DESC, project_name ASC
      LIMIT ${limit}`;
    return (rows as Row[]).map(mapVerifiedProject);
  } catch {
    return null;
  }
}

/** Effective featured ids + limit — the same source of truth as
 *  GET /api/featured (src/app/api/featured/route.ts): settings ids
 *  UNION live approved promotions, server-capped at featured_limit. */
async function fetchFeatured(): Promise<HomeInitialData['featured']> {
  try {
    if (!isDbConfigured()) return null;
    const sql = getSql();
    const ids = await getFeaturedListingIds(sql);
    const rows = await sql`SELECT featured_limit FROM settings WHERE id = 'default'`;
    const limit = rows.length > 0 ? clampFeaturedLimit(rows[0].featured_limit) : FEATURED_LIMIT_DEFAULT;
    return { ids, limit };
  } catch {
    return null;
  }
}

/** Remote app config (section order/toggles, banners, accent) — the
 *  same rows + resolver as GET /api/app-config
 *  (src/app/api/app-config/route.ts). No DDL here: if the table does
 *  not exist yet the client falls back to the defaults, as today. */
async function fetchAppConfig(): Promise<AppConfig | null> {
  try {
    if (!isDbConfigured()) return null;
    const sql = getSql();
    const rows = await sql`SELECT key, value FROM app_config`;
    const stored: Record<string, unknown> = {};
    for (const r of rows as { key: string; value: unknown }[]) stored[r.key] = r.value;
    return resolveAppConfig(stored);
  } catch {
    return null;
  }
}

/** Admin maintenance banner (settings.maintenance_banner) — the one
 *  settings field the homepage renders. Read straight from the row:
 *  GET /api/admin/settings is admin-gated, so anonymous visitors never
 *  saw the banner even when the admin set one. */
async function fetchMaintenanceBanner(): Promise<string | null> {
  try {
    if (!isDbConfigured()) return null;
    const sql = getSql();
    const rows = await sql`SELECT maintenance_banner FROM settings WHERE id = 'default'`;
    const banner = rows.length > 0 ? (rows[0] as Row).maintenance_banner : null;
    return typeof banner === 'string' && banner ? banner : null;
  } catch {
    return null;
  }
}

/** All approved properties — the same query as GET /api/properties
 *  with no filters (src/app/api/properties/route.ts): status gate
 *  'approved', default order created_at ASC, real ratings attached.
 *  This is exactly what the homepage's getProperties() fetches. */
async function fetchAllProperties(): Promise<ApiProperty[] | null> {
  try {
    if (!isDbConfigured()) return null;
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM properties
      WHERE status = 'approved'
      ORDER BY created_at ASC`;
    // Real ratings first (db rows carry a required rating), then the
    // cast to the api type (see asApiProperties).
    const rated = await attachRealRatings((rows as Row[]).map(mapProperty), 'property');
    return rated as unknown as ApiProperty[];
  } catch {
    return null;
  }
}

/** All approved blog posts — the same query as GET /api/blog with no
 *  filters (src/app/api/blog/route.ts): status 'approved', order
 *  created_at ASC. This is exactly what getBlogPosts() fetches. */
async function fetchAllBlogPosts(): Promise<ApiBlogPost[] | null> {
  try {
    if (!isDbConfigured()) return null;
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM blog_posts
      WHERE status = 'approved'
      ORDER BY created_at ASC`;
    return asApiBlogPosts(rows as Row[]);
  } catch {
    return null;
  }
}

/** Homepage first paint: properties, blog, stats, newest RERA strip,
 *  RERA counts, featured ids, remote app config, maintenance banner.
 *  Fetched in parallel; each source fails independently to null. */
export async function getHomeInitialData(): Promise<HomeInitialData> {
  const [properties, blog, stats, recentRera, reraCounts, featured, appConfig, maintenanceBanner] =
    await Promise.all([
      fetchAllProperties(),
      fetchAllBlogPosts(),
      fetchStats(),
      fetchRecentRera(8),
      fetchReraCounts(),
      fetchFeatured(),
      fetchAppConfig(),
      fetchMaintenanceBanner(),
    ]);
  return { properties, blog, stats, recentRera, reraCounts, featured, appConfig, maintenanceBanner };
}

/** First page of the default unfiltered /properties list — the same
 *  query as GET /api/properties?limit=200
 *  (src/app/api/properties/route.ts), ordered by the client's default
 *  sort ('popular' → views DESC, SORTS.popular) so the SSR first page
 *  matches the view hydration renders, with real ratings attached. */
export async function getPropertiesInitial(): Promise<ApiProperty[] | null> {
  try {
    if (!isDbConfigured()) return null;
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM properties
      WHERE status = 'approved'
      ORDER BY views DESC
      LIMIT 200`;
    const rated = await attachRealRatings((rows as Row[]).map(mapProperty), 'property');
    return rated as unknown as ApiProperty[];
  } catch {
    return null;
  }
}

/** First page of /verified-projects — the same query as
 *  GET /api/verified-projects (src/app/api/verified-projects/route.ts):
 *  same WHERE clause (copied verbatim, same $1–$8 params), default
 *  sort project_name ASC, page 1, limit 12. The q / state / district
 *  filters are the ones the client pre-fills from the URL, so a deep
 *  link SSR-renders its own first page. */
export async function getVerifiedProjectsInitial(filters: {
  q?: string; state?: string; district?: string;
}): Promise<VerifiedProjectsInitial> {
  const empty: VerifiedProjectsInitial = { counts: null, items: [], total: 0, pageCount: 1 };
  try {
    if (!isDbConfigured()) return empty;
    const sql = getSql();
    const q = filters.q?.trim() ? filters.q.trim() : null;
    const state = filters.state || null;
    const district = filters.district || null;
    const like = q ? likePattern(q) : null;
    const where = `($1::text IS NULL OR project_name ILIKE $1 ESCAPE '\\' OR promoter_name ILIKE $1 ESCAPE '\\' OR rera_id ILIKE $1 ESCAPE '\\' OR locality ILIKE $1 ESCAPE '\\' OR district ILIKE $1 ESCAPE '\\' OR taluka ILIKE $1 ESCAPE '\\')
        AND ($2::text IS NULL OR state = $2)
        AND ($3::text IS NULL OR district = $3)
        AND ($4::text IS NULL OR taluka = $4)
        AND ($5::text IS NULL OR locality = $5)
        AND ($6::text IS NULL OR pincode = $6)
        AND ($7::text IS NULL OR LOWER(status) = LOWER($7))
        AND ($8::text IS NULL OR ${metroCaseSql()} = $8)`;
    const params = [like, state, district, null, null, null, null, null];
    const [counts, totalRows, rows] = await Promise.all([
      fetchReraCounts(),
      sql.query(`SELECT count(*)::int AS total FROM verified_projects WHERE ${where}`, params),
      sql.query(
        `SELECT * FROM verified_projects WHERE ${where} ORDER BY project_name ASC LIMIT $9 OFFSET $10`,
        [...params, 12, 0],
      ),
    ]);
    const total = Number(((totalRows as Row[])[0] as Row).total ?? 0);
    return {
      counts,
      items: (rows as Row[]).map(mapVerifiedProject),
      total,
      pageCount: Math.max(1, Math.ceil(total / 12)),
    };
  } catch {
    return empty;
  }
}

/** Blog article list — the same query as GET /api/blog
 *  (src/app/api/blog/route.ts). */
export async function getBlogInitial(): Promise<ApiBlogPost[] | null> {
  return fetchAllBlogPosts();
}
