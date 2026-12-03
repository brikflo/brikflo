import { BASE, listReraShards, sitemapIndexXml, type SitemapEntry } from '@/lib/sitemap';

// Sitemap index (3 Dec 2026): lists the main shard plus one shard per RERA
// state/district. Cached 1h — the weekly Sunday RERA sync flows in within
// an hour. If the DB is unreachable, the index still lists the main shard
// so crawlers never get an error page.
export const revalidate = 3600;

export async function GET() {
  const entries: SitemapEntry[] = [{ url: `${BASE}/sitemaps/main.xml` }];
  try {
    const shards = await listReraShards();
    for (const s of shards) {
      entries.push({ url: `${BASE}/sitemaps/rera-${s.slug}.xml`, lastmod: s.lastSynced });
    }
  } catch (err) {
    console.error('[sitemap] index DB lookup failed, listing main only', err instanceof Error ? err.message : 'unknown error');
  }
  return new Response(sitemapIndexXml(entries), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}
