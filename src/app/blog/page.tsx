import BlogClient from './BlogClient';
import { pageMetadata } from '@/lib/seo';
import { getBlogInitial } from '@/lib/serverData';

export const metadata = pageMetadata({
  title: 'Brikflo Blog — Property Guides & News',
  description: 'Property guides and explainers from Brikflo — buying, selling, renting, home loans and RERA, in plain English.',
  path: '/blog',
  keywords: ['property blog India', 'real estate guides India', 'home loan guides'],
});

// SSR (QA Round 7): the article list is in the HTML — crawlers and
// no-JS visitors see real articles instead of an empty grid.
// Revalidated every 5 minutes (same pattern as the sitemaps); the
// client still re-fetches on mount for freshness, and search (?q=)
// and localStorage merges stay client-only.
export const revalidate = 300;

export default async function BlogPage() {
  const initialPosts = await getBlogInitial();
  return <BlogClient initialPosts={initialPosts} />;
}
