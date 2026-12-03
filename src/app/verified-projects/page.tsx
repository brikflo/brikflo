import VerifiedProjectsClient from './VerifiedProjectsClient';
import { pageMetadata } from '@/lib/seo';
import { getVerifiedProjectsInitial } from '@/lib/serverData';

export const metadata = pageMetadata({
  title: 'RERA Verified Projects in India — Check Registration',
  description: 'Search RERA-registered real estate projects across India on Brikflo. Check a project\u2019s RERA number, promoter, status and registration details before you book.',
  path: '/verified-projects',
  keywords: ['RERA projects India', 'RERA registered projects', 'check RERA number', 'MahaRERA project search', 'UP RERA projects'],
});

// SSR (QA Round 7): the first page + browse counts are in the HTML —
// crawlers and no-JS visitors see real projects instead of an empty
// list. Revalidated every 5 minutes (same pattern as the sitemaps);
// the client still re-fetches on mount for freshness, and filters,
// search and pagination stay client-only. The ?q= / ?state= /
// ?district= deep links the client pre-fills are honoured server-side
// so they SSR-render their own first page.
export const revalidate = 300;

export default async function VerifiedProjectsPage({
  searchParams,
}: {
  searchParams: { q?: string | string[]; state?: string | string[]; district?: string | string[] };
}) {
  const first = (v: string | string[] | undefined): string =>
    typeof v === 'string' ? v : '';
  const filters = { q: first(searchParams.q), state: first(searchParams.state), district: first(searchParams.district) };
  const initial = await getVerifiedProjectsInitial(filters);
  return <VerifiedProjectsClient initial={initial} initialFilters={filters} />;
}
