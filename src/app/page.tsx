import HomeClient from './HomeClient';
import { JsonLd, itemListJsonLd, pageMetadata } from '@/lib/seo';
import { CITIES } from '@/lib/data';
import { getHomeInitialData } from '@/lib/serverData';

export const metadata = pageMetadata({
  // Absolute: the root page sits in the same segment as the root layout,
  // so the layout's title template does NOT apply to it (it does apply to
  // every child segment). Spell the suffix out to match the other pages.
  title: 'Buy, Sell & Rent Verified Properties in India — Brikflo',
  description: 'Buy, sell and rent homes across India on Brikflo — verified properties, RERA-registered projects and locality guides, all in one place.',
  path: '/',
  keywords: ['properties India', 'buy home India', 'rent home India', 'flats for sale India', 'RERA projects'],
});

// SSR (QA Round 7): the first paint carries real data — properties,
// stats, the RERA strip and counts — instead of empty states waiting
// on client fetches. Revalidated every 5 minutes (same pattern as the
// sitemaps); the client still re-fetches on mount for freshness, and
// localStorage behaviour stays client-only.
export const revalidate = 300;

// City hubs are the winnable long-tail target ("flats in Pune", "localities
// in Mumbai"): expose the hub list to crawlers even though the hero renders
// them client-side.
const CITY_HUBS = CITIES.map((c) => ({ name: `Properties in ${c}`, path: `/localities/${encodeURIComponent(c)}` }));

export default async function HomePage() {
  const initial = await getHomeInitialData();
  return (<><JsonLd data={itemListJsonLd(CITY_HUBS)} /><HomeClient initial={initial} /></>);
}
