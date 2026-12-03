// Sitemap index + shards (3 Dec 2026).
// /sitemap.xml is an index listing /sitemaps/main.xml (static routes,
// properties, blog, city hubs, locality pages) and one shard per RERA
// state/district (43 districts, 52,516 projects). Shards are generated
// dynamically from the Neon DB and cached 1h (revalidate = 3600 in the
// route handlers), so the weekly Sunday RERA sync flows into the
// sitemaps within an hour — no build-time snapshot to go stale.
// Marketplace/Stays stay out per Prince 3 Dec 2026 (hidden from public UI).
import { PROPERTIES, BLOG_POSTS, CITIES } from '@/lib/data';
import { getSql, isDbConfigured } from '@/lib/db';
import { SITE_URL } from '@/lib/site';

export const BASE = SITE_URL;

export interface SitemapEntry { url: string; lastmod?: string; }

export function toIso(v: unknown): string | undefined {
  if (v instanceof Date) return v.toISOString();
  const d = new Date(String(v ?? ''));
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

export function escXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function urlsetXml(entries: SitemapEntry[]): string {
  const body = entries
    .map((e) => `  <url><loc>${escXml(e.url)}</loc>${e.lastmod ? `<lastmod>${escXml(e.lastmod)}</lastmod>` : ''}</url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>`;
}

export function sitemapIndexXml(entries: SitemapEntry[]): string {
  const body = entries
    .map((e) => `  <sitemap><loc>${escXml(e.url)}</loc>${e.lastmod ? `<lastmod>${escXml(e.lastmod)}</lastmod>` : ''}</sitemap>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>`;
}

/** URL-safe slug for a (state, district) pair. Empty district → 'unknown'. */
export function reraShardSlug(state: string, district: string): string {
  const d = district === '' ? 'unknown' : district;
  const slug = `${state}-${d}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return slug || 'unknown';
}

export interface ReraShard {
  slug: string;
  state: string;
  district: string;
  count: number;
  lastSynced: string | undefined;
}

/** One shard per distinct (state, district) in verified_projects.
 *  Slugs are made unique deterministically (sorted order, '-2'/'-3'
 *  suffix on collision) so the index and the shard route always agree. */
export async function listReraShards(): Promise<ReraShard[]> {
  const sql = getSql();
  const rows = await sql`SELECT state, district, count(*)::int AS n, max(last_synced_at) AS last_synced FROM verified_projects GROUP BY state, district ORDER BY state, district`;
  const used = new Set<string>();
  const shards: ReraShard[] = [];
  for (const r of rows) {
    const state = String(r.state ?? '');
    const district = String(r.district ?? '');
    const base = reraShardSlug(state, district);
    let slug = base;
    let i = 2;
    while (used.has(slug)) slug = `${base}-${i++}`;
    used.add(slug);
    shards.push({ slug, state, district, count: Number(r.n), lastSynced: toIso(r.last_synced) });
  }
  return shards;
}

export async function getReraShard(slug: string): Promise<ReraShard | null> {
  const shards = await listReraShards();
  return shards.find((s) => s.slug === slug) ?? null;
}

// ---------------------------------------------------------------- main shard
// Same URL set as the old flat sitemap.ts (static routes + approved
// properties + blog + city hubs + locality pages). Built from live DB rows
// with real timestamps; falls back to seed data if the DB is unreachable.

/* Hidden for now per Prince 3 Dec 2026 — /marketplace, /marketplace/post,
   /stays, /stays/host and all /marketplace/:id + /stays/:id entries removed
   from the sitemap. Re-enable by restoring them below. */
const STATIC_ROUTES = ['', '/properties', '/properties/post', '/verified-projects', '/localities', '/search', '/tools', '/guides', '/blog', '/auth', '/help', '/contact', '/about', '/terms', '/privacy', '/wishlist', '/compare', '/chat', '/notifications'];

export async function getMainEntries(): Promise<SitemapEntry[]> {
  const now = new Date().toISOString();
  const entries: SitemapEntry[] = STATIC_ROUTES.map((r) => ({ url: `${BASE}${r}`, lastmod: now }));
  try {
    if (isDbConfigured()) {
      const sql = getSql();
      const [props, posts] = await Promise.all([
        sql`SELECT id, updated_at, created_at FROM properties WHERE status = 'approved' ORDER BY created_at ASC`,
        sql`SELECT id, created_at FROM blog_posts WHERE status = 'approved' ORDER BY created_at ASC`,
      ]);
      const lastmod = (r: Record<string, unknown>): string | undefined => toIso(r.updated_at ?? r.created_at) ?? now;
      for (const p of props) entries.push({ url: `${BASE}/properties/${String(p.id)}`, lastmod: lastmod(p as Record<string, unknown>) });
      for (const b of posts) entries.push({ url: `${BASE}/blog/${String(b.id)}`, lastmod: lastmod(b as Record<string, unknown>) });
      // City hubs (one per known city) + locality pages from live approved
      // listings. Locality pages are the long-tail target ("flats in Baner,
      // Pune"), so every locality with a live listing gets an entry.
      for (const c of CITIES) entries.push({ url: `${BASE}/localities/${encodeURIComponent(c)}`, lastmod: now });
      const locs = await sql`SELECT DISTINCT city, locality, max(updated_at) AS u FROM properties WHERE status = 'approved' AND locality <> '' GROUP BY city, locality ORDER BY u DESC LIMIT 500`;
      for (const l of locs) entries.push({ url: `${BASE}/localities/${encodeURIComponent(String(l.city))}/${encodeURIComponent(String(l.locality))}`, lastmod: lastmod(l as Record<string, unknown>) });
      return entries;
    }
  } catch (err) {
    // Fall through to the seed-data sitemap below.
    console.error('[sitemap] DB sitemap failed, using seed data', err instanceof Error ? err.message : 'unknown error');
  }
  for (const p of PROPERTIES) entries.push({ url: `${BASE}/properties/${p.id}`, lastmod: now });
  for (const c of CITIES) entries.push({ url: `${BASE}/localities/${encodeURIComponent(c)}`, lastmod: now });
  for (const b of BLOG_POSTS) entries.push({ url: `${BASE}/blog/${b.id}`, lastmod: now });
  return entries;
}
