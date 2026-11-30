'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PROPERTIES, PRODUCTS, STAYS, mergeLocalApproved } from '@/lib/data';
import { store } from '@/lib/store';
import { useMounted } from '@/lib/useMounted';
import { useSaved } from '@/lib/saved';
import { getProperties, getProducts, getStays, markMine, type ApiProperty, type ApiProduct, type ApiStay } from '@/lib/api';
import { PropertyCard, ProductCard, StayCard } from '@/components/Cards';

export default function WishlistPage() {
  const { saved } = useSaved();
  const mounted = useMounted();
  const [myAds, setMyAds] = useState(() => [] as ReturnType<typeof store.getListings>);
  const [myProps, setMyProps] = useState<ReturnType<typeof store.getMyProperties>>([]);
  const [myStays, setMyStays] = useState<ReturnType<typeof store.getMyStays>>([]);
  const [apiProps, setApiProps] = useState<ApiProperty[] | null>(null);
  const [apiProds, setApiProds] = useState<ApiProduct[] | null>(null);
  const [apiStays, setApiStays] = useState<ApiStay[] | null>(null);
  useEffect(() => {
    setMyAds(store.getListings());
    setMyProps(store.getMyProperties());
    setMyStays(store.getMyStays());
    let cancelled = false;
    getProperties('?limit=200').then((items) => { if (!cancelled) setApiProps(items); }).catch(() => {});
    getProducts('?limit=200').then((items) => { if (!cancelled) setApiProds(items); }).catch(() => {});
    getStays('?limit=200').then((items) => { if (!cancelled) setApiStays(items); }).catch(() => {});
    return () => { cancelled = true; };
  }, [mounted]);
  const isHidden = (kind: string, id: string) => mounted && store.isHidden(kind, id);
  // API first, seed fallback; local mirror items only when the API knows them.
  const props = (apiProps ? mergeLocalApproved(markMine(apiProps), myProps) : [...myProps, ...PROPERTIES])
    .filter((p) => saved.includes(p.id) && !isHidden('property', p.id));
  const prods = (apiProds ? mergeLocalApproved(markMine(apiProds), myAds) : [...myAds, ...PRODUCTS])
    .filter((m) => saved.includes(m.id) && !isHidden('product', m.id));
  const stays = (apiStays ? mergeLocalApproved(markMine(apiStays), myStays) : [...myStays, ...STAYS])
    .filter((s) => saved.includes(s.id) && !isHidden('stay', s.id));
  const empty = props.length + prods.length + stays.length === 0;
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <h1 className="text-3xl font-bold">My Wishlist</h1>
      <p className="mt-1 text-dim">Saved items are stored on this device (localStorage) — {saved.length} saved.</p>
      {empty ? (
        <div className="mt-8 rounded-2xl bg-bgsoft p-10 text-center">
          <p className="text-lg font-semibold">Nothing saved yet</p>
          <p className="mt-1 text-dim">Tap the ♡ on any property, product or stay to save it here.</p>
          <div className="mt-4 flex justify-center gap-3">
            <Link href="/properties" className="rounded-full bg-brand px-5 py-2.5 font-semibold text-white">Browse properties</Link>
            <Link href="/marketplace" className="rounded-full border border-line px-5 py-2.5 font-semibold">Marketplace</Link>
          </div>
        </div>
      ) : (
        <div className="mt-6 space-y-8">
          {props.length > 0 && <section><h2 className="text-xl font-bold">Properties</h2><div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{props.map((p) => <PropertyCard key={p.id} p={p} />)}</div></section>}
          {prods.length > 0 && <section><h2 className="text-xl font-bold">Marketplace</h2><div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{prods.map((m) => <ProductCard key={m.id} m={m} />)}</div></section>}
          {stays.length > 0 && <section><h2 className="text-xl font-bold">Stays</h2><div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{stays.map((s) => <StayCard key={s.id} s={s} />)}</div></section>}
        </div>
      )}
      <p className="mt-8"><Link href="/compare" className="font-semibold text-brand hover:underline">Compare saved properties →</Link></p>
    </div>
  );
}
