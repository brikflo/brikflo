import HomeClient from './HomeClient';
import { JsonLd, itemListJsonLd, pageMetadata } from '@/lib/seo';
import { CITIES } from '@/lib/data';

export const metadata = pageMetadata({
  title: 'Buy, Sell & Rent Verified Properties in India',
  description: 'Buy, sell and rent homes across India on Brikflo — verified properties, RERA-registered projects and locality guides, all in one place.',
  path: '/',
  keywords: ['properties India', 'buy home India', 'rent home India', 'flats for sale India', 'RERA projects'],
});

// City hubs are the winnable long-tail target ("flats in Pune", "localities
// in Mumbai"): expose the hub list to crawlers even though the hero renders
// them client-side.
const CITY_HUBS = CITIES.map((c) => ({ name: `Properties in ${c}`, path: `/localities/${encodeURIComponent(c)}` }));

export default function HomePage() {
  return (<><JsonLd data={itemListJsonLd(CITY_HUBS)} /><HomeClient /></>);
}
