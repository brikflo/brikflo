import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import BlogArticleClient from './BlogArticleClient';
import { JsonLd, breadcrumbJsonLd, pageMetadata } from '@/lib/seo';
import type { ApiBlogPost } from '@/lib/api';

async function fetchPost(id: string): Promise<ApiBlogPost | null> {
  try {
    const h = headers();
    const host = h.get('host') || 'localhost:3200';
    const proto = h.get('x-forwarded-proto') || 'http';
    const res = await fetch(`${proto}://${host}/api/blog/${encodeURIComponent(id)}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const d = (await res.json()) as { item?: ApiBlogPost };
    return d.item ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const post = await fetchPost(params.id);
  // Real 404 for an unknown post id (see city hub note).
  if (!post) notFound();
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
      <BlogArticleClient params={params} initialPost={post} />
    </>
  );
}
