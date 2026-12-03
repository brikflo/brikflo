import type { Metadata } from 'next';
import { headers } from 'next/headers';
import BlogArticleClient from './BlogArticleClient';
import { JsonLd, breadcrumbJsonLd, pageMetadata } from '@/lib/seo';

async function fetchPost(id: string) {
  try {
    const h = headers();
    const host = h.get('host') || 'localhost:3200';
    const proto = h.get('x-forwarded-proto') || 'http';
    const res = await fetch(`${proto}://${host}/api/blog/${encodeURIComponent(id)}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const d = (await res.json()) as { item?: { title: string; excerpt: string } };
    return d.item ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const post = await fetchPost(params.id);
  if (!post) {
    return pageMetadata({
      title: 'Blog post not found',
      description: 'This Brikflo blog post could not be found.',
      path: `/blog/${params.id}`,
    });
  }
  return pageMetadata({
    title: post.title,
    description: post.excerpt || post.title,
    path: `/blog/${params.id}`,
    keywords: ['Brikflo blog', 'property guide India'],
  });
}

export default async function BlogArticlePage({ params }: { params: { id: string } }) {
  const post = await fetchPost(params.id);
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([
        { name: 'Blog', path: '/blog' },
        { name: post?.title ?? 'Article', path: `/blog/${params.id}` },
      ])} />
      <BlogArticleClient params={params} />
    </>
  );
}
