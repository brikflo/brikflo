'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { PropertyCard, ProductCard, StayCard } from '@/components/Cards';
import { SectionHead } from '@/components/Rail';
import { SearchSkeleton } from '@/components/Skeletons';
import { ALL_CITIES } from '@/lib/locations';
import type { DetectedLocation } from '@/lib/geolocate';
import UseMyLocationButton from '@/components/UseMyLocationButton';
import type { ApiBlogPost, ApiProduct, ApiProperty, ApiStay } from '@/lib/api';

type SearchResult = {
  properties: ApiProperty[];
  products: ApiProduct[];
  stays: ApiStay[];
  posts: ApiBlogPost[];
  counts: { properties: number; products: number; stays: number; posts: number; total: number };
};

function SearchInner() {
  const params = useSearchParams();
  const router = useRouter();
  const q = params.get('q') ?? '';
  const [box, setBox] = useState(q);
  const [result, setResult] = useState<SearchResult | null>(null);
  const [citySel, setCitySel] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => { setBox(q); }, [q]);

  useEffect(() => {
    if (q.trim().length < 2) { setResult(null); setError(false); setLoading(false); return; }
    let cancelled = false;
    setLoading(true);
    setError(false);
    fetch(`/api/search?q=${encodeURIComponent(q.trim())}`)
      .then((res) => {
        if (!res.ok) throw new Error(`Search failed (${res.status})`);
        return res.json() as Promise<SearchResult>;
      })
      .then((data) => { if (!cancelled) setResult(data); })
      .catch(() => { if (!cancelled) { setError(true); setResult(null); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [q]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(`/search?q=${encodeURIComponent(box.trim())}`);
  };

  // Location-aware search: a chosen city filters the location sections
  // (properties, marketplace, stays) to that city. Blog posts have no city
  // and are left unfiltered. Picking a city with no text query searches
  // that city instead.
  const applyCity = (c: string) => {
    setCitySel(c);
    if (c && q.trim().length < 2) {
      setBox(c);
      router.push(`/search?q=${encodeURIComponent(c)}`);
    }
  };
  const onDetected = (d: DetectedLocation) => {
    if (d.city) applyCity(d.city);
    else if (d.cityName) {
      setBox(d.cityName);
      router.push(`/search?q=${encodeURIComponent(d.cityName)}`);
    }
  };

  const display = useMemo(() => {
    if (!result || !citySel) return result;
    const inCity = <T extends { city: string }>(arr: T[]) => arr.filter((x) => x.city === citySel);
    const properties = inCity(result.properties);
    const products = inCity(result.products);
    const stays = inCity(result.stays);
    return {
      ...result,
      properties, products, stays,
      counts: {
        ...result.counts,
        properties: properties.length,
        products: products.length,
        stays: stays.length,
        total: properties.length + products.length + stays.length + result.counts.posts,
      },
    };
  }, [result, citySel]);

  const total = display?.counts.total ?? 0;
  const sections: { key: string; title: string; count: number; href: string }[] = display ? [
    { key: 'properties', title: 'Properties', count: result.counts.properties, href: `/properties?q=${encodeURIComponent(q)}` },
    { key: 'products', title: 'Marketplace', count: result.counts.products, href: `/marketplace?q=${encodeURIComponent(q)}` },
    { key: 'stays', title: 'Stays', count: result.counts.stays, href: `/stays?city=${encodeURIComponent(q)}` },
    { key: 'posts', title: 'Blog', count: result.counts.posts, href: `/blog?q=${encodeURIComponent(q)}` },
  ] : [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:py-10">
      <SectionHead kicker="Search" title="Search Brikflo" sub="Homes, pre-loved finds, stays and guides — in one place." />
      <form role="search" onSubmit={submit} className="flex flex-wrap items-start gap-2">
        <label htmlFor="search-box" className="sr-only">Search Brikflo</label>
        <input id="search-box" type="search" value={box} onChange={(e) => setBox(e.target.value)}
          placeholder="Try “Goa”, “iPhone”, “3 BHK”…"
          className="min-w-0 flex-1 rounded-xl border border-line bg-white px-4 py-3 text-[15px] font-medium text-text outline-none placeholder:text-faint focus:border-coral focus:ring-2 focus:ring-coral/25" />
        <label htmlFor="search-city" className="sr-only">Search in a city</label>
        <select id="search-city" value={citySel} onChange={(e) => applyCity(e.target.value)} aria-label="Search in a city"
          className="shrink-0 rounded-xl border border-line bg-white px-3 py-3 text-[15px] font-medium text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25">
          <option value="">All cities</option>
          {ALL_CITIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <UseMyLocationButton onDetected={onDetected} />
        <button type="submit" className="bf-btn-3d shrink-0 rounded-xl px-6 py-3 font-display text-[15px] font-bold text-white">Search</button>
      </form>
      {(q.trim() || citySel) && (
        <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Active filters">
          {q.trim() && (
            <button type="button" onClick={() => router.push('/search')} title="Clear search" className="rounded-full bg-navy px-3 py-1 text-xs font-bold text-white hover:bg-coral">
              &ldquo;{q.trim()}&rdquo; ✕
            </button>
          )}
          {citySel && (
            <button type="button" onClick={() => setCitySel('')} title={`Remove city filter: ${citySel}`} className="rounded-full bg-navy px-3 py-1 text-xs font-bold text-white hover:bg-coral">
              {citySel} ✕
            </button>
          )}
          <button type="button" onClick={() => { setCitySel(''); router.push('/search'); }} className="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-dim hover:text-coral">Clear all</button>
        </div>
      )}

      {q.trim().length < 2 ? (
        <p className="mt-8 rounded-2xl border border-line bg-bgsoft p-6 text-[15px] text-dim">
          Type at least 2 characters to search across properties, marketplace, stays and the blog.
        </p>
      ) : loading ? (
        <SearchSkeleton />
      ) : error ? (
        <div className="mt-8 rounded-2xl border border-line bg-bgsoft p-6">
          <p className="text-[15px] font-bold text-text">Search is unavailable right now.</p>
          <p className="mt-1 text-sm text-dim">Please try again in a moment, or browse a section directly.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/properties" className="rounded-full bg-navy px-4 py-2 text-[13px] font-bold text-white">Properties</Link>
            <Link href="/marketplace" className="rounded-full bg-navy px-4 py-2 text-[13px] font-bold text-white">Marketplace</Link>
            <Link href="/stays" className="rounded-full bg-navy px-4 py-2 text-[13px] font-bold text-white">Stays</Link>
          </div>
        </div>
      ) : display && total === 0 ? (
        <div className="mt-8 rounded-2xl border border-line bg-bgsoft p-6">
          <p className="text-[15px] font-bold text-text">No results for “{q.trim()}”.</p>
          <p className="mt-1 text-sm text-dim">Check the spelling, try a broader word (a city, a category or a type of home), or browse a section instead.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/properties" className="rounded-full bg-navy px-4 py-2 text-[13px] font-bold text-white">Browse properties</Link>
            <Link href="/marketplace" className="rounded-full bg-navy px-4 py-2 text-[13px] font-bold text-white">Browse marketplace</Link>
            <Link href="/stays" className="rounded-full bg-navy px-4 py-2 text-[13px] font-bold text-white">Browse stays</Link>
            <Link href="/blog" className="rounded-full bg-navy px-4 py-2 text-[13px] font-bold text-white">Read the blog</Link>
          </div>
        </div>
      ) : display ? (
        <>
          <p className="mt-8 text-[15px] text-dim" role="status">
            {total} result{total === 1 ? '' : 's'} for “{q.trim()}”{citySel ? ` in ${citySel}` : ''} — {sections.filter((s) => s.count > 0).map((s) => `${s.count} ${s.title.toLowerCase()}`).join(' · ')}
          </p>
          <nav className="mt-3 flex flex-wrap gap-2" aria-label="Result sections">
            {sections.map((s) => (
              <a key={s.key} href={`#results-${s.key}`} className="rounded-full border border-line bg-white px-3.5 py-2 text-[13px] font-bold text-text hover:border-coral">
                {s.title} ({s.count})
              </a>
            ))}
          </nav>

          {display.properties.length > 0 && (
            <section id="results-properties" className="mt-8">
              <SectionHead kicker="Properties" title={`Properties (${display.counts.properties})`} actionLabel="View all in Properties" actionHref={sections[0].href} />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {display.properties.map((p, i) => <PropertyCard key={p.id} p={p} index={i} />)}
              </div>
            </section>
          )}
          {display.products.length > 0 && (
            <section id="results-products" className="mt-10">
              <SectionHead kicker="Marketplace" title={`Marketplace (${display.counts.products})`} actionLabel="View all in Marketplace" actionHref={sections[1].href} />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {display.products.map((m, i) => <ProductCard key={m.id} m={m} index={i} />)}
              </div>
            </section>
          )}
          {display.stays.length > 0 && (
            <section id="results-stays" className="mt-10">
              <SectionHead kicker="Stays" title={`Stays (${display.counts.stays})`} actionLabel="View all stays" actionHref={sections[2].href} />
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {display.stays.map((s, i) => <StayCard key={s.id} s={s} index={i} />)}
              </div>
            </section>
          )}
          {display.posts.length > 0 && (
            <section id="results-posts" className="mt-10">
              <SectionHead kicker="Blog" title={`Blog (${display.counts.posts})`} actionLabel="View all posts" actionHref={sections[3].href} />
              <div className="grid gap-4 md:grid-cols-3">
                {display.posts.map((b) => (
                  <Link key={b.id} href={`/blog/${b.id}`} className="bf-card bf-lift block overflow-hidden p-5">
                    <span className="rounded-full bg-coral/10 px-2.5 py-1 text-[11.5px] font-bold text-coral">{b.tag}</span>
                    <span className="ml-2 text-[11.5px] text-faint">{b.date}</span>
                    <h3 className="mt-3 font-display text-[16.5px] font-bold leading-snug text-text">{b.title}</h3>
                    <p className="mt-2 line-clamp-2 text-[13.5px] leading-relaxed text-dim">{b.excerpt}</p>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10 text-[15px] text-dim" role="status">Loading search…</div>}>
      <SearchInner />
    </Suspense>
  );
}
