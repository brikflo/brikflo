import type { MetadataRoute } from 'next';
import { PROPERTIES, BLOG_POSTS, CITIES } from '@/lib/data';
import { getSql, isDbConfigured } from '@/lib/db';
import { SITE_URL } from '@/lib/site';

const BASE = SITE_URL;

/* Hidden for now per Prince 3 Dec 2026 — /marketplace, /marketplace/post,
   /stays, /stays/host and all /marketplace/:id + /stays/:id entries removed
   from the sitemap. Re-enable by restoring them below. */
const STATIC_ROUTES = ['', '/properties', '/properties/post', '/verified-projects', '/localities', '/search', '/tools', '/guides', '/blog', '/auth', '/help', '/contact', '/about', '/terms', '/privacy', '/wishlist', '/compare', '/chat', '/notifications'];

// Sitemap is built from live DB rows (approved listings + blog posts) with
// real updated_at/created_at as lastModified. If the DB is unreachable at
// build/request time (e.g. no DATABASE_URL in the build env), it falls back
// to the seed data so the build can never fail on the sitemap.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = STATIC_ROUTES.map((r) => ({ url: `${BASE}${r}`, lastModified: now, changeFrequency: 'daily' as const, priority: r === '' ? 1 : 0.8 }));
  try {
    if (isDbConfigured()) {
      const sql = getSql();
      const [props, posts] = await Promise.all([
        sql`SELECT id, updated_at, created_at FROM properties WHERE status = 'approved' ORDER BY created_at ASC`,
        sql`SELECT id, created_at FROM blog_posts WHERE status = 'approved' ORDER BY created_at ASC`,
      ]);
      const lastModified = (r: Record<string, unknown>): Date => {
        const v = r.updated_at ?? r.created_at;
        if (v instanceof Date) return v;
        const d = new Date(String(v ?? ''));
        return Number.isNaN(d.getTime()) ? now : d;
      };
      for (const p of props) entries.push({ url: `${BASE}/properties/${String(p.id)}`, lastModified: lastModified(p as Record<string, unknown>), changeFrequency: 'weekly' as const, priority: 0.6 });
      for (const b of posts) entries.push({ url: `${BASE}/blog/${String(b.id)}`, lastModified: lastModified(b as Record<string, unknown>), changeFrequency: 'monthly' as const, priority: 0.5 });
      // City hubs (one per known city) + top locality pages from live
      // approved listings. Locality pages are the long-tail target
      // ("flats in Baner, Pune"), so every locality with a live listing
      // gets an entry (36 listings today — a few dozen URLs, not thousands).
      for (const c of CITIES) entries.push({ url: `${BASE}/localities/${encodeURIComponent(c)}`, lastModified: now, changeFrequency: 'weekly' as const, priority: 0.7 });
      const locs = await sql`SELECT DISTINCT city, locality, max(updated_at) AS u FROM properties WHERE status = 'approved' AND locality <> '' GROUP BY city, locality ORDER BY u DESC LIMIT 500`;
      for (const l of locs) entries.push({ url: `${BASE}/localities/${encodeURIComponent(String(l.city))}/${encodeURIComponent(String(l.locality))}`, lastModified: lastModified(l as Record<string, unknown>), changeFrequency: 'weekly' as const, priority: 0.6 });
      // Verified RERA projects: 52,516 in the DB, but a single sitemap is
      // capped at 50,000 URLs — so only the 5,000 most recently synced
      // projects are listed here. Full coverage needs a sitemap index
      // (one sitemap per state/district shard); that is the follow-up.
      const projects = await sql`SELECT id, last_synced_at FROM verified_projects ORDER BY last_synced_at DESC LIMIT 5000`;
      for (const v of projects) entries.push({ url: `${BASE}/verified-projects/${encodeURIComponent(String(v.id))}`, lastModified: lastModified(v as Record<string, unknown>), changeFrequency: 'monthly' as const, priority: 0.5 });
      return entries;
    }
  } catch (err) {
    // Fall through to the seed-data sitemap below.
    console.error('[sitemap] DB sitemap failed, using seed data', err instanceof Error ? err.message : 'unknown error');
  }
  for (const p of PROPERTIES) entries.push({ url: `${BASE}/properties/${p.id}`, lastModified: now, changeFrequency: 'weekly' as const, priority: 0.6 });
  for (const c of CITIES) entries.push({ url: `${BASE}/localities/${encodeURIComponent(c)}`, lastModified: now, changeFrequency: 'weekly' as const, priority: 0.7 });
  for (const b of BLOG_POSTS) entries.push({ url: `${BASE}/blog/${b.id}`, lastModified: now, changeFrequency: 'monthly' as const, priority: 0.5 });
  return entries;
}
