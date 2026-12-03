import PropertiesClient from './PropertiesClient';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Properties for Sale & Rent in India',
  description: 'Browse verified homes for sale and rent across India on Brikflo — flats, houses, plots and commercial spaces, listed by owners, agents and builders.',
  path: '/properties',
  keywords: ['flats for sale India', 'houses for rent India', 'property for sale India', 'buy flat India'],
});

export default function PropertiesPage() {
  return <PropertiesClient />;
}
