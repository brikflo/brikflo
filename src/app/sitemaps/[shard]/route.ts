import { getSql } from '@/lib/db';
import { BASE, getMainEntries, getReraShard, toIso, urlsetXml } from '@/lib/sitemap';

// Shard sitemaps (3 Dec 2026). /sitemaps/main.xml = static routes +
// properties + blog + city hubs + locality pages. /sitemaps/rera-<slug>.xml
// = every verified RERA project in one state/district. Cached 1h so the
// weekly Sunday RERA sync flows in within an hour; unknown shards 404.
// A DB outage returns 503 (crawlers retry) rather than a wrong sitemap.
export const revalidate = 3600;

const xml = (body: string) =>
  new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });

export async function GET(_req: Request, { params }: { params: { shard: string } }) {
  const name = params.shard.replace(/\.xml$/i, '');
  try {
    if (name === 'main') {
      return xml(urlsetXml(await getMainEntries()));
    }
    if (name.startsWith('rera-')) {
      const def = await getReraShard(name.slice('rera-'.length));
      if (!def) return new Response('Not found', { status: 404 });
      const sql = getSql();
      const rows = await sql`SELECT id, last_synced_at FROM verified_projects WHERE state = ${def.state} AND district = ${def.district} ORDER BY id ASC`;
      return xml(urlsetXml(rows.map((r) => ({
        url: `${BASE}/verified-projects/${encodeURIComponent(String(r.id))}`,
        lastmod: toIso(r.last_synced_at),
      }))));
    }
  } catch (err) {
    console.error('[sitemap] shard failed', name, err instanceof Error ? err.message : 'unknown error');
    return new Response('Service unavailable', { status: 503 });
  }
  return new Response('Not found', { status: 404 });
}
