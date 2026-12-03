import SearchClient from './SearchClient';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Search Properties in India',
  description: 'Search verified homes for sale and rent across India on Brikflo — by city, locality, budget or BHK.',
  path: '/search',
  keywords: ['search property India', 'find flats India', 'property search'],
});

export default function SearchPage() {
  return <SearchClient />;
}
