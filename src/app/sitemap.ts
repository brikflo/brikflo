import type { MetadataRoute } from 'next';
import { PROPERTIES, BLOG_POSTS } from '@/lib/data';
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
      return entries;
    }
  } catch (err) {
    // Fall through to the seed-data sitemap below.
    console.error('[sitemap] DB sitemap failed, using seed data', err instanceof Error ? err.message : 'unknown error');
  }
  for (const p of PROPERTIES) entries.push({ url: `${BASE}/properties/${p.id}`, lastModified: now, changeFrequency: 'weekly' as const, priority: 0.6 });
  for (const b of BLOG_POSTS) entries.push({ url: `${BASE}/blog/${b.id}`, lastModified: now, changeFrequency: 'monthly' as const, priority: 0.5 });
  return entries;
}
