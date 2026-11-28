import Link from 'next/link';
import { BLOG_POSTS } from '@/lib/data';

export default function BlogPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-3xl font-bold">Brikflo Blog</h1>
      <p className="mt-1 text-gray-600">Guides for buyers, sellers and travellers.</p>
      <div className="mt-6 grid gap-5 md:grid-cols-2">
        {BLOG_POSTS.map((b) => (
          <Link key={b.id} href={`/blog/${b.id}`} className="block rounded-2xl border border-gray-100 bg-white p-6 shadow-sm hover:border-brand">
            <span className="rounded-full bg-brand-light px-3 py-1 text-xs font-semibold text-brand">{b.tag}</span>
            <h2 className="mt-3 text-xl font-bold leading-snug">{b.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-gray-600">{b.excerpt}</p>
            <p className="mt-3 text-xs text-gray-500">{b.date} · 5 min read</p>
            <p className="mt-3 text-sm font-semibold text-brand">Read the full guide →</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
