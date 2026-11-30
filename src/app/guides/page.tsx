'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BLOG_POSTS } from '@/lib/data';
import { getBlogPosts, type ApiBlogPost } from '@/lib/api';

type GuidePost = { id: string; title: string; date: string; excerpt: string };

const GROUPS: { heading: string; intro: string; ids: string[] }[] = [
  {
    heading: 'Buying a home',
    intro: 'Budgeting for a purchase — what a loan really costs, and the stamp duty and registration charges on top of the price.',
    ids: ['b1', 'b5'],
  },
  {
    heading: 'Legal & RERA basics',
    intro: 'The one law every buyer should understand before booking — what RERA registration guarantees, and how to check a project.',
    ids: ['b4'],
  },
  {
    heading: 'Selling & marketplace',
    intro: 'How to tell a genuine seller from a risky one, and how to price what you sell so it actually moves.',
    ids: ['b2', 'b6'],
  },
  {
    heading: 'Stays & travel',
    intro: 'When to book, and what peak-season stays really cost.',
    ids: ['b3'],
  },
];

/** Buyer/renter guide hub — curates the EXISTING Brikflo blog posts into
 *  a guides index. No new copied content: only links to existing posts
 *  plus short original intro lines. */
export default function GuidesPage() {
  const [apiPosts, setApiPosts] = useState<ApiBlogPost[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    getBlogPosts().then((items) => { if (!cancelled) setApiPosts(items); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  const posts: GuidePost[] = (apiPosts ?? BLOG_POSTS).map((b) => ({
    id: b.id, title: b.title, date: b.date, excerpt: b.excerpt,
  }));
  const byId = new Map(posts.map((p) => [p.id, p]));
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:py-10">
      <Link href="/properties" className="text-sm font-bold text-dim hover:text-coral">← All properties</Link>
      <h1 className="mt-4 text-3xl font-bold">Buyer &amp; renter guides</h1>
      <p className="mt-2 text-dim">
        Short, plain-English guides from the Brikflo blog — buying, legal basics, and selling.
        Start with the calculators in the <Link href="/tools" className="font-semibold text-coral hover:underline">tools hub</Link> to
        set your budget, then read the guide that fits your next step.
      </p>
      {GROUPS.map((g) => {
        const items = g.ids.map((id) => byId.get(id)).filter((p): p is GuidePost => !!p);
        if (items.length === 0) return null;
        return (
          <section key={g.heading} className="mt-8">
            <h2 className="text-xl font-bold">{g.heading}</h2>
            <p className="mt-1 text-sm text-dim">{g.intro}</p>
            <div className="mt-4 space-y-3">
              {items.map((p) => (
                <Link key={p.id} href={`/blog/${p.id}`} className="bf-card bf-lift block rounded-2xl p-5">
                  <h3 className="font-semibold">{p.title}</h3>
                  <p className="mt-1 text-sm text-dim">{p.excerpt}</p>
                  <p className="mt-2 text-xs text-faint">{p.date} · Read the guide →</p>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
      <p className="mt-8 text-sm text-dim">
        Looking for a home? <Link href="/properties" className="font-semibold text-coral hover:underline">Browse properties</Link> or
        explore <Link href="/localities" className="font-semibold text-coral hover:underline">localities</Link>.
      </p>
    </div>
  );
}
