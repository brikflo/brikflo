import GuidesClient from './GuidesClient';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Buyer & Renter Guides — Buying a Home in India',
  description: 'Plain-English guides from Brikflo on buying, renting and selling a home in India — budgets, home loans, RERA basics and legal checks.',
  path: '/guides',
  keywords: ['how to buy home India', 'home buying guide India', 'RERA guide', 'renting guide India'],
});

export default function GuidesPage() {
  return <GuidesClient />;
}
