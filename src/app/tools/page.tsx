import ToolsClient from './ToolsClient';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Home Loan EMI Calculator, Stamp Duty & Affordability Tools',
  description: 'Free home-buying calculators from Brikflo — EMI, loan eligibility, affordability, stamp duty and registration charges, rent vs buy and prepayment.',
  path: '/tools',
  keywords: ['home loan EMI calculator', 'stamp duty calculator India', 'home loan eligibility calculator', 'rent vs buy calculator'],
});

export default function ToolsPage() {
  return <ToolsClient />;
}
