import PropertiesClient from './PropertiesClient';
import { pageMetadata } from '@/lib/seo';
import { getPropertiesInitial } from '@/lib/serverData';

export const metadata = pageMetadata({
  title: 'Properties for Sale & Rent in India',
  description: 'Browse verified homes for sale and rent across India on Brikflo — flats, houses, plots and commercial spaces, listed by owners, agents and builders.',
  path: '/properties',
  keywords: ['flats for sale India', 'houses for rent India', 'property for sale India', 'buy flat India'],
});

// SSR (QA Round 7): the first page of the default unfiltered list is in
// the HTML — crawlers and no-JS visitors see real listings instead of an
// empty grid. Revalidated every 5 minutes (same pattern as the
// sitemaps); the client still re-fetches on mount for freshness, and
// filters, pagination and localStorage merges stay client-only.
export const revalidate = 300;

export default async function PropertiesPage() {
  const initialProps = await getPropertiesInitial();
  return <PropertiesClient initialProps={initialProps} />;
}
