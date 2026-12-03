'use client';
import { useEffect, useState } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { BLOG_POSTS } from '@/lib/data';
import { store } from '@/lib/store';
import { getBlogPost, getBlogPosts, ApiError, type ApiBlogPost } from '@/lib/api';
import { useMounted } from '@/lib/useMounted';


export default function BlogArticle({ params, initialPost }: { params: { id: string }; initialPost?: ApiBlogPost | null }) {
  const [apiPost, setApiPost] = useState<ApiBlogPost | null>(null);
  const [apiPosts, setApiPosts] = useState<ApiBlogPost[] | null>(null);
  const [notFoundApi, setNotFoundApi] = useState(false);
  // True once the API check for this id has settled. The article must NOT
  // 404 on first render: the seed list is empty, so `post` is null until
  // the fetch lands — that synchronous notFound() during SSR is what made
  // every article page 404 (QA Round 1 P0-1). The server-rendered
  // initialPost (when present) means there is never a loading flash.
  const [apiChecked, setApiChecked] = useState(false);
  // API is the source of truth; seed data is the offline fallback.
  useEffect(() => {
    let cancelled = false;
    getBlogPost(params.id)
      .then((item) => { if (!cancelled) setApiPost(item); })
      .catch((e) => { if (!cancelled && e instanceof ApiError && e.status === 404) setNotFoundApi(true); })
      .finally(() => { if (!cancelled) setApiChecked(true); });
    getBlogPosts().then((items) => { if (!cancelled) setApiPosts(items); }).catch(() => {});
    return () => { cancelled = true; };
  }, [params.id]);
  const post = apiPost ?? initialPost ?? BLOG_POSTS.find((b) => b.id === params.id);
  const mounted = useMounted();
  const [hidden, setHidden] = useState(false);
  useEffect(() => { setHidden(store.isHidden('blog', params.id)); }, [params.id]);
  // Only 404 once the API has answered (or the server already proved the
  // post exists via initialPost). While the check is pending, show a
  // loading state instead of a false 404.
  if (apiChecked && (!post || hidden || notFoundApi)) notFound();
  if (!post) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <p className="text-sm text-dim">Loading article…</p>
      </div>
    );
  }
  const allPosts = apiPosts ?? BLOG_POSTS;
  const related = allPosts.filter((b) => b.id !== post.id && (!mounted || !store.isHidden('blog', b.id))).slice(0, 3);
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link href="/blog" className="text-sm font-medium text-brand hover:underline">← All articles</Link>
      <span className="ml-3 rounded-full bg-coral/10 px-3 py-1 text-xs font-semibold text-brand">{post.tag}</span>
      <h1 className="mt-4 text-3xl font-bold leading-tight">{post.title}</h1>
      <p className="mt-2 text-sm text-faint">{post.date} · {Math.max(1, Math.ceil(post.body.join(' ').split(/\s+/).filter(Boolean).length / 200))} min read</p>
      <p className="mt-6 text-lg leading-relaxed text-dim">{post.excerpt}</p>
      <div className="mt-6 space-y-4">
        {post.body.map((para, i) => <p key={i} className="leading-relaxed text-dim">{para}</p>)}
      </div>
      <h2 className="mt-12 text-xl font-bold">Read next</h2>
      <div className="mt-4 space-y-3">
        {related.map((r) => (
          <Link key={r.id} href={`/blog/${r.id}`} className="bf-card bf-lift block rounded-2xl p-5 hover:border-brand">
            <p className="font-semibold">{r.title}</p>
            <p className="mt-1 text-sm text-dim">{r.excerpt}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
