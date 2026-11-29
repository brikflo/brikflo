'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PROPERTIES, PRODUCTS, STAYS } from '@/lib/data';
import { store } from '@/lib/store';
import { useMounted } from '@/lib/useMounted';
import { useSaved } from '@/lib/saved';
import { PropertyCard, ProductCard, StayCard } from '@/components/Cards';

export default function WishlistPage() {
  const { saved } = useSaved();
  const mounted = useMounted();
  const [myAds, setMyAds] = useState(() => [] as ReturnType<typeof store.getListings>);
  const [myProps, setMyProps] = useState<ReturnType<typeof store.getMyProperties>>([]);
  const [myStays, setMyStays] = useState<ReturnType<typeof store.getMyStays>>([]);
  useEffect(() => { setMyAds(store.getListings()); setMyProps(store.getMyProperties()); setMyStays(store.getMyStays()); }, [mounted]);
  const isHidden = (kind: string, id: string) => mounted && store.isHidden(kind, id);
  const props = [...myProps, ...PROPERTIES].filter((p) => saved.includes(p.id) && !isHidden('property', p.id));
  const prods = PRODUCTS.filter((m) => saved.includes(m.id) && !isHidden('product', m.id));
  const stays = [...myStays, ...STAYS].filter((s) => saved.includes(s.id) && !isHidden('stay', s.id));
  const ads = myAds.filter((m) => saved.includes(m.id));
  const empty = props.length + prods.length + stays.length + ads.length === 0;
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
          {ads.length > 0 && <section><h2 className="text-xl font-bold">Your ads</h2><div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{ads.map((m) => <ProductCard key={m.id} m={m} />)}</div></section>}
          {stays.length > 0 && <section><h2 className="text-xl font-bold">Stays</h2><div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{stays.map((s) => <StayCard key={s.id} s={s} />)}</div></section>}
        </div>
      )}
      <p className="mt-8"><Link href="/compare" className="font-semibold text-brand hover:underline">Compare saved properties →</Link></p>
    </div>
  );
}
