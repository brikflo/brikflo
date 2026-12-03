import VerifiedProjectsClient from './VerifiedProjectsClient';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'RERA Verified Projects in India — Check Registration',
  description: 'Search RERA-registered real estate projects across India on Brikflo. Check a project\u2019s RERA number, promoter, status and registration details before you book.',
  path: '/verified-projects',
  keywords: ['RERA projects India', 'RERA registered projects', 'check RERA number', 'MahaRERA project search', 'UP RERA projects'],
});

export default function VerifiedProjectsPage() {
  return <VerifiedProjectsClient />;
}
