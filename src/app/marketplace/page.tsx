'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { PRODUCTS, CATEGORIES, CITIES, mergeLocalApproved } from '@/lib/data';
import { ProductCard } from '@/components/Cards';
import { store } from '@/lib/store';
import { getProducts, markMine, type ApiProduct } from '@/lib/api';
import { AdSlot } from '@/components/AdSlot';
import { useMounted } from '@/lib/useMounted';
import { PullToRefresh } from '@/components/Motion';

const PAGE_SIZE = 12;

export default function MarketplacePage() {
  const [q, setQ] = useState('');
  const [homeCity, setHomeCity] = useState('');
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('q')) setQ(sp.get('q') || '');
    if (sp.get('city')) setHomeCity(sp.get('city') || '');
    const c = sp.get('cat');
    if (c && CATEGORIES.includes(c)) setCat(c);
    const mx = sp.get('max');
    if (mx && /^\d+$/.test(mx)) setMaxPrice(+mx);
    const mn = sp.get('min');
    if (mn && /^\d+$/.test(mn)) setMinPrice(+mn);
  }, []);
  const [cat, setCat] = useState('All');
  const [cond, setCond] = useState('All');
  const [sort, setSort] = useState('popular');
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [minPrice, setMinPrice] = useState<number | null>(null);
  const [mine, setMine] = useState<ReturnType<typeof store.getListings>>([]);
  const [apiProds, setApiProds] = useState<ApiProduct[] | null>(null);
  const [page, setPage] = useState(1);
  const [cartCount, setCartCount] = useState(0);
  const [addedId, setAddedId] = useState('');
  const mounted = useMounted();
  useEffect(() => { setMine(store.getListings()); }, [mounted]);
  // API is the source of truth; seed data is the offline fallback. Local
  // mirror items only surface when the API knows them (approved) — see
  // mergeLocalApproved — so pending ads stay off public lists.
  // Re-fetch used by pull-to-refresh (same call as the mount effect).
  const reload = useCallback(() => {
    getProducts('?limit=200').then((items) => setApiProds(items)).catch(() => {});
  }, []);
  useEffect(() => {
    let cancelled = false;
    getProducts('?limit=200').then((items) => { if (!cancelled) setApiProds(items); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    const update = () => setCartCount(store.getCartCount());
    update();
    window.addEventListener('brikflo:cart', update);
    return () => window.removeEventListener('brikflo:cart', update);
  }, []);
  const all = useMemo(() => (apiProds ? mergeLocalApproved(markMine(apiProds), mine) : [...mine, ...PRODUCTS]), [mine, apiProds]);
  const list = useMemo(() => {
    let out = all.filter((m) => {
      if (mounted && store.isHidden('product', m.id)) return false;
      if (q && !`${m.title} ${m.category} ${m.city}`.toLowerCase().includes(q.toLowerCase())) return false;
      if (homeCity && m.city !== homeCity) return false;
      if (cat !== 'All' && m.category !== cat) return false;
      if (cond !== 'All' && m.condition !== cond) return false;
      if (maxPrice !== null && m.price > maxPrice) return false;
      if (minPrice !== null && m.price < minPrice) return false;
      return true;
    });
    if (sort === 'low') out = [...out].sort((a, b) => a.price - b.price);
    if (sort === 'high') out = [...out].sort((a, b) => b.price - a.price);
    // "Most popular": products carry no view counts, so best-rated first
    // (highest rating, then title for a stable order).
    if (sort === 'popular') out = [...out].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || a.title.localeCompare(b.title));
    return out;
  }, [q, homeCity, cat, cond, sort, all, maxPrice, minPrice, mounted]);

  // Back to page 1 whenever the filters change.
  useEffect(() => { setPage(1); }, [q, homeCity, cat, cond, sort, maxPrice, minPrice]);
  const pageCount = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const pageSafe = Math.min(page, pageCount);
  const pageItems = list.slice((pageSafe - 1) * PAGE_SIZE, pageSafe * PAGE_SIZE);

  const sel = 'rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-medium text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25';
  return (
    <PullToRefresh onRefresh={reload}>
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/" className="text-sm font-bold text-dim hover:text-coral">← Back to Home</Link>
      <h1 className="mt-3 font-display text-3xl font-extrabold text-text">Marketplace</h1>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[15px] text-dim">New and used products, verified sellers, safe deals.</p>
        <div className="flex items-center gap-3">
          {cartCount > 0 && <Link href="/marketplace/checkout" className="rounded-xl bg-coral/10 px-4 py-2.5 text-sm font-bold text-brand hover:underline">🛒 Cart ({cartCount}) — checkout →</Link>}
          <Link href="/marketplace/post" className="bf-btn-3d rounded-xl px-4 py-2.5 text-sm font-bold text-white">+ Post an ad — FREE</Link>
        </div>
      </div>
      {/* NEW — Rentomojo rentals: monthly furniture & appliance rentals via Rentomojo. */}
      <Link href="/marketplace/rentomojo" className="bf-card bf-lift mt-6 flex flex-col gap-4 overflow-hidden p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="rounded-full bg-coral px-2.5 py-1 text-[11px] font-bold text-white">NEW · RENTALS</span>
          <h2 className="mt-2 font-display text-xl font-extrabold text-text">Rent furniture &amp; appliances</h2>
          <p className="mt-1 max-w-xl text-sm text-dim">
            Sofas, beds, TVs, fridges &amp; full home packages by the month via Rentomojo — free delivery,
            installation &amp; maintenance, 100% refundable deposit. Prices indicative.
          </p>
        </div>
        <span className="bf-btn-3d shrink-0 rounded-xl px-5 py-3 text-center text-sm font-bold text-white">Browse rentals →</span>
      </Link>
      <div className="mt-6 flex flex-wrap gap-2">
        {['All', ...CATEGORIES].map((c) => (
          <button key={c} onClick={() => setCat(c)} className={`rounded-full px-3.5 py-2 text-[13px] font-bold ${cat === c ? 'bg-navy text-white' : 'bg-white text-dim hover:bg-surface2'}`}>{c}</button>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products…" className="min-w-[220px] flex-1 rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" aria-label="Search products" />
        <select className={sel} value={homeCity} onChange={(e) => setHomeCity(e.target.value)} aria-label="City"><option value="">All cities</option>{CITIES.map((c) => <option key={c} value={c}>{c}</option>)}</select>
        <select className={sel} value={cond} onChange={(e) => setCond(e.target.value)} aria-label="Condition"><option>All</option><option>New</option><option>Used — Like New</option><option>Used — Good</option></select>
        <input type="number" min={0} value={minPrice ?? ''} onChange={(e) => setMinPrice(e.target.value === '' ? null : +e.target.value)} placeholder="Min ₹" aria-label="Minimum price" className={`${sel} w-28`} />
        <select className={sel} value={maxPrice === null ? 'Any' : String(maxPrice)} onChange={(e) => setMaxPrice(e.target.value === 'Any' ? null : +e.target.value)} aria-label="Maximum price">
          <option value="Any">Any price</option><option value="5000">Under ₹5,000</option><option value="25000">Under ₹25,000</option><option value="100000">Under ₹1,00,000</option><option value="500000">Under ₹5,00,000</option>
        </select>
        <select className={sel} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort"><option value="popular">Most popular</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option></select>
      </div>
      <p className="mt-4 text-sm text-dim">{list.length} results{mine.length > 0 ? ` — including ${mine.length} ad${mine.length !== 1 ? 's' : ''} you posted` : ''}{pageCount > 1 ? ` · page ${pageSafe} of ${pageCount}` : ''}</p>
      {/* Sponsored slot — one live house ad at most, above the organic grid.
          Renders nothing when no live ad exists. */}
      <AdSlot placement="marketplace" className="mt-4" />
      <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {pageItems.map((m, i) => (
          <div key={m.id} className="flex flex-col">
            <ProductCard m={m} index={i} className="w-full flex-1" />
            <button
              onClick={() => { store.addToCart(m.id, 1); setAddedId(m.id); }}
              className="mt-2 rounded-xl border border-line bg-white px-4 py-2 text-sm font-semibold hover:border-coral hover:text-coral"
            >
              {addedId === m.id ? '✓ Added to cart' : 'Add to cart'}
            </button>
          </div>
        ))}
      </div>
      {pageCount > 1 && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <button disabled={pageSafe === 1} onClick={() => setPage(pageSafe - 1)} className="rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-bold disabled:opacity-40">← Prev</button>
          {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
            <button key={n} onClick={() => setPage(n)} aria-current={pageSafe === n ? 'page' : undefined} className={`rounded-xl px-3.5 py-2 text-sm font-bold ${pageSafe === n ? 'bg-navy text-white' : 'border border-line bg-white text-dim hover:text-text'}`}>{n}</button>
          ))}
          <button disabled={pageSafe === pageCount} onClick={() => setPage(pageSafe + 1)} className="rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-bold disabled:opacity-40">Next →</button>
        </div>
      )}
      {list.length === 0 && <p className="mt-8 rounded-2xl bg-bgsoft p-8 text-center text-dim">No products match. Try another search.</p>}
    </div>
    </PullToRefresh>
  );
}
