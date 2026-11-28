import { notFound } from 'next/navigation';
import Link from 'next/link';
import { BLOG_POSTS } from '@/lib/data';

export function generateStaticParams() { return BLOG_POSTS.map((b) => ({ id: b.id })); }

export default function BlogArticle({ params }: { params: { id: string } }) {
  const post = BLOG_POSTS.find((b) => b.id === params.id);
  if (!post) notFound();
  const related = BLOG_POSTS.filter((b) => b.id !== post.id).slice(0, 3);
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link href="/blog" className="text-sm font-medium text-brand hover:underline">← All articles</Link>
      <span className="ml-3 rounded-full bg-brand-light px-3 py-1 text-xs font-semibold text-brand">{post.tag}</span>
      <h1 className="mt-4 text-3xl font-bold leading-tight">{post.title}</h1>
      <p className="mt-2 text-sm text-gray-500">{post.date} · 5 min read</p>
      <p className="mt-6 text-lg leading-relaxed text-gray-700">{post.excerpt}</p>
      <div className="mt-6 space-y-4">
        {post.body.map((para, i) => <p key={i} className="leading-relaxed text-gray-700">{para}</p>)}
      </div>
      <h2 className="mt-12 text-xl font-bold">Read next</h2>
      <div className="mt-4 space-y-3">
        {related.map((r) => (
          <Link key={r.id} href={`/blog/${r.id}`} className="block rounded-2xl border border-gray-100 p-5 hover:border-brand">
            <p className="font-semibold">{r.title}</p>
            <p className="mt-1 text-sm text-gray-600">{r.excerpt}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
