import LocalitiesClient from './LocalitiesClient';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Localities in India — PIN Codes & Property Listings',
  description: 'Find any locality in India with its PIN code from the official pincode directory, and see live Brikflo property listings there.',
  path: '/localities',
  keywords: ['localities India', 'pincode search', 'flats in locality', 'property by locality India'],
});

export default function LocalitiesPage() {
  return <LocalitiesClient />;
}
