'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PROPERTIES, PRODUCTS, STAYS, CITIES } from '@/lib/data';
import { PropertyCard, ProductCard, StayCard } from '@/components/Cards';

type Segment = 'properties' | 'marketplace' | 'stays';

export default function HomePage() {
  const router = useRouter();
  const [segment, setSegment] = useState<Segment>('properties');
  const [query, setQuery] = useState('');
  const [city, setCity] = useState('');

  const goSearch = () => {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (city) params.set('city', city);
    const qs = params.toString();
    router.push(`/${segment}${qs ? `?${qs}` : ''}`);
  };

  const results = useMemo(() => {
    const q = query.toLowerCase();
    const match = (text: string) => (!q || text.toLowerCase().includes(q)) && (!city || text.includes(city));
    if (segment === 'properties') return PROPERTIES.filter((p) => match(`${p.title} ${p.city} ${p.locality}`)).slice(0, 6);
    if (segment === 'marketplace') return PRODUCTS.filter((m) => match(`${m.title} ${m.category} ${m.city}`)).slice(0, 6);
    return STAYS.filter((s) => match(`${s.name} ${s.city} ${s.area}`)).slice(0, 6);
  }, [segment, query, city]);

  const segBtn = (s: Segment, label: string) => (
    <button key={s} onClick={() => setSegment(s)} aria-pressed={segment === s}
      className={`rounded-full px-5 py-2 text-sm font-semibold ${segment === s ? 'bg-brand text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>{label}</button>
  );

  return (
    <div>
      <section className="bg-ink text-white">
        <div className="mx-auto max-w-7xl px-4 py-14">
          <h1 className="max-w-2xl text-4xl font-bold leading-tight md:text-5xl">Find your home, your deal, <span className="text-brand">your stay.</span></h1>
          <p className="mt-3 max-w-xl text-gray-300">Properties, marketplace and stays across India — in one super-app. No brokerage on owner listings.</p>
          <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Search segment">
            {segBtn('properties', 'Properties')}{segBtn('marketplace', 'Marketplace')}{segBtn('stays', 'Stays')}
          </div>
          <form className="mt-4 flex flex-col gap-2 rounded-2xl bg-white p-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); goSearch(); }}>
            <label className="sr-only" htmlFor="home-q">Search</label>
            <input id="home-q" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={segment === 'properties' ? 'Search locality, city or project…' : segment === 'marketplace' ? 'Search products, brands…' : 'Search destination or hotel…'} className="flex-1 rounded-xl px-4 py-3 text-gray-900 outline-none" />
            <select value={city} onChange={(e) => setCity(e.target.value)} className="rounded-xl border border-gray-200 px-3 py-3 text-gray-900" aria-label="City">
              <option value="">All cities</option>
              {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <button type="submit" className="rounded-xl bg-brand px-6 py-3 font-semibold text-white hover:bg-brand-dark">Search</button>
          </form>
          <div className="mt-8 grid grid-cols-2 gap-4 text-center md:grid-cols-4">
            {[[ '12.5L+', 'Happy users' ], [ '850+', 'Cities covered' ], [ '42L+', 'Listings' ], [ '96%', 'Verified owners' ]].map(([v, l]) => (
              <div key={l}><p className="text-2xl font-bold text-white">{v}</p><p className="text-sm text-gray-400">{l}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10">
        <div className="flex items-end justify-between">
          <h2 className="text-2xl font-bold">{segment === 'properties' ? 'Featured properties' : segment === 'marketplace' ? 'Trending in marketplace' : 'Popular stays'}</h2>
          <Link href={segment === 'properties' ? '/properties' : segment === 'marketplace' ? '/marketplace' : '/stays'} className="text-sm font-semibold text-brand hover:underline">View all →</Link>
        </div>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {segment === 'properties' && (results as typeof PROPERTIES).map((p) => <PropertyCard key={p.id} p={p} />)}
          {segment === 'marketplace' && (results as typeof PRODUCTS).map((m) => <ProductCard key={m.id} m={m} />)}
          {segment === 'stays' && (results as typeof STAYS).map((s) => <StayCard key={s.id} s={s} />)}
        </div>
        {results.length === 0 && <p className="mt-6 rounded-xl bg-gray-50 p-6 text-center text-gray-600">No matches — try a different search or city.</p>}

        <h2 className="mt-14 text-2xl font-bold">Browse by category</h2>
        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[{ label: 'Buy a home', href: '/properties', icon: '🏠' }, { label: 'Rent / PG', href: '/properties?type=Rent', icon: '🔑' }, { label: 'Buy & sell used', href: '/marketplace', icon: '🛍️' }, { label: 'Book a stay', href: '/stays', icon: '🏖️' }].map((c) => (
            <Link key={c.label} href={c.href} className="rounded-2xl border border-gray-100 p-5 shadow-sm hover:border-brand hover:shadow-md">
              <span className="text-2xl" aria-hidden>{c.icon}</span><p className="mt-2 font-semibold">{c.label}</p>
            </Link>
          ))}
        </div>

        <div className="mt-14 grid gap-5 md:grid-cols-3">
          <div className="rounded-2xl bg-brand-light p-6"><h3 className="font-bold">For owners &amp; sellers</h3><p className="mt-2 text-sm text-gray-600">List your property or product free. Get genuine leads, manage them in one dashboard.</p><Link href="/marketplace/post" className="mt-3 inline-block text-sm font-semibold text-brand hover:underline">Post a free ad →</Link></div>
          <div className="rounded-2xl bg-gray-50 p-6"><h3 className="font-bold">For agents &amp; builders</h3><p className="mt-2 text-sm text-gray-600">A CRM pipeline, lead tracking and RERA-verified badges that buyers trust.</p><Link href="/auth" className="mt-3 inline-block text-sm font-semibold text-brand hover:underline">Join as an agent →</Link></div>
          <div className="rounded-2xl bg-gray-50 p-6"><h3 className="font-bold">For hosts</h3><p className="mt-2 text-sm text-gray-600">List your hotel or homestay, set availability and get paid on time.</p><Link href="/auth" className="mt-3 inline-block text-sm font-semibold text-brand hover:underline">Become a host →</Link></div>
        </div>
      </section>
    </div>
  );
}
