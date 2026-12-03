'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BLOG_POSTS } from '@/lib/data';
import { store } from '@/lib/store';
import { getBlogPosts, type ApiBlogPost } from '@/lib/api';

const BLOG_IMG: Record<string, string> = {
  b1: 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?w=800&q=80',
  b2: 'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=800&q=80',
  b3: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=800&q=80',
  b4: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&q=80',
  b5: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=800&q=80',
  b6: 'https://images.unsplash.com/photo-1617806118233-18e1de247200?w=800&q=80',
};

/** Read time from the article body (≈200 words/min, minimum 1 min). */
function readMinutes(body: string[]): number {
  const words = body.join(' ').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

export default function BlogPage({ initialPosts }: { initialPosts?: ApiBlogPost[] | null }) {
  const [hidden, setHidden] = useState<string[]>([]);
  // SSR initial data (QA Round 7): the server page fetched the article
  // list. It is initial state only — the effect below still re-fetches
  // for freshness.
  const [apiPosts, setApiPosts] = useState<ApiBlogPost[] | null>(initialPosts ?? null);
  const [q, setQ] = useState('');
  useEffect(() => { setHidden(store.getHidden('blog')); }, []);
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('q')) setQ(sp.get('q') || '');
  }, []);
  // API is the source of truth; seed data is the offline fallback.
  useEffect(() => {
    let cancelled = false;
    getBlogPosts().then((items) => { if (!cancelled) setApiPosts(items); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  const posts = (apiPosts ?? BLOG_POSTS)
    .filter((b) => !hidden.includes(b.id))
    // ?q= from search results ("View all posts") filters the list (QA Round 1 P2-8).
    .filter((b) => !q || `${b.title} ${b.excerpt} ${b.tag} ${b.body.join(' ')}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/" className="text-sm font-bold text-dim hover:text-coral">← Back to Home</Link>
      <h1 className="mt-3 font-display text-3xl font-extrabold text-text">Brikflo Blog</h1>
      <p className="mt-1 text-[15px] text-dim">Guides for buyers, sellers and travellers.</p>
      {q && <p className="mt-2 text-sm text-dim">{posts.length} {posts.length === 1 ? 'article' : 'articles'} matching “{q}” — <Link href="/blog" className="font-semibold text-coral hover:underline">show all</Link></p>}
      {posts.length === 0 && (
        <p className="mt-6 rounded-2xl bg-bgsoft p-8 text-center text-dim">
          {q ? `No articles match “${q}”.` : 'No articles yet.'}
        </p>
      )}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {posts.map((b) => (
          <Link key={b.id} href={`/blog/${b.id}`} className="bf-card group block overflow-hidden transition hover:-translate-y-1 hover:shadow-lift">
            <div className="h-44 overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={(b as ApiBlogPost).img || BLOG_IMG[b.id] || BLOG_IMG.b1} alt={b.title} width={800} height={450} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
            </div>
            <div className="p-5">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-coral/10 px-2.5 py-1 text-[11.5px] font-bold text-coral">{b.tag}</span>
                <span className="text-[11.5px] text-faint">{b.date} · {readMinutes(b.body)} min read</span>
              </div>
              <h2 className="mt-3 font-display text-[16.5px] font-bold leading-snug text-text">{b.title}</h2>
              <p className="mt-2 text-[13.5px] leading-relaxed text-dim">{b.excerpt}</p>
              <p className="mt-3 text-sm font-bold text-coral">Read the full guide →</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
