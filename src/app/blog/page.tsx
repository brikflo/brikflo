import BlogClient from './BlogClient';
import { pageMetadata } from '@/lib/seo';

export const metadata = pageMetadata({
  title: 'Brikflo Blog — Property Guides & News',
  description: 'Property guides and explainers from Brikflo — buying, selling, renting, home loans and RERA, in plain English.',
  path: '/blog',
  keywords: ['property blog India', 'real estate guides India', 'home loan guides'],
});

export default function BlogPage() {
  return <BlogClient />;
}
