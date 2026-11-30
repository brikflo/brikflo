'use client';
import { useEffect, useState } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { PROPERTIES, CITY_COORDS, type Property } from '@/lib/data';
import { store } from '@/lib/store';
import { getProperty, getProperties, type ApiProperty } from '@/lib/api';
import { useMounted } from '@/lib/useMounted';
import EmiCalculator from '@/components/EmiCalculator';
import ContactForm from '@/components/ContactForm';
import { PropertyCard } from '@/components/Cards';
import ReviewsSection from '@/components/Reviews';

const FALLBACK_IMG = 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?w=800&q=80';

export default function PropertyDetail({ params, initialItem }: { params: { id: string }; initialItem?: ApiProperty | Property }) {
  const [myProps, setMyProps] = useState<ReturnType<typeof store.getMyProperties>>([]);
  const [apiItem, setApiItem] = useState<ApiProperty | null>(null);
  const [apiList, setApiList] = useState<ApiProperty[] | null>(null);
  const [apiChecked, setApiChecked] = useState(false);
  const [storeLoaded, setStoreLoaded] = useState(false);
  // API is the source of truth; seed data + local store are the offline fallback.
  useEffect(() => {
    setMyProps(store.getMyProperties());
    setStoreLoaded(true);
    let cancelled = false;
    getProperty(params.id)
      .then((item) => { if (!cancelled) { setApiItem({ ...item, mine: item.source === 'user' }); setApiChecked(true); } })
      .catch(() => { if (!cancelled) setApiChecked(true); });
    getProperties().then((items) => { if (!cancelled) setApiList(items); }).catch(() => {});
    return () => { cancelled = true; };
  }, [params.id]);
  const p = apiItem ?? initialItem ?? PROPERTIES.find((x) => x.id === params.id) ?? myProps.find((x) => x.id === params.id);
  const mounted = useMounted();
  const [hidden, setHidden] = useState(false);
  useEffect(() => { setHidden(store.isHidden('property', params.id)); }, [params.id]);
  if (!p && apiChecked && storeLoaded) notFound();
  if (!p || hidden) {
    if (hidden) notFound();
    return <div className="mx-auto max-w-7xl px-4 py-16 text-dim">Loading property…</div>;
  }
  const allForSimilar = apiList ?? [...myProps, ...PROPERTIES];
  const similar = allForSimilar.filter((x) => x.id !== p.id && (!mounted || !store.isHidden('property', x.id)) && (x.city === p.city || x.bhk === p.bhk)).slice(0, 3);
  const coords = CITY_COORDS[p.city] || [20.5937, 78.9629];
  const mapSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${coords[1] - 0.06}%2C${coords[0] - 0.04}%2C${coords[1] + 0.06}%2C${coords[0] + 0.04}&layer=mapnik&marker=${coords[0]}%2C${coords[1]}`;
  const isRental = p.listingType === 'Rent' || p.listingType === 'PG';
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/properties" className="text-sm font-bold text-dim hover:text-coral">← All properties</Link>
      <div className="mt-4 grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.img} alt={p.title} onError={(e) => { const t = e.currentTarget; if (t.src !== FALLBACK_IMG) t.src = FALLBACK_IMG; }} className="h-72 w-full rounded-3xl object-cover sm:h-96" />
          <h1 className="mt-5 text-3xl font-bold">{p.title}</h1>
          <p className="mt-1 text-dim">{p.locality}, {p.city} · {p.type}</p>
          <p className="mt-3 text-3xl font-bold text-brand">{p.priceLabel}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="rounded-full bg-brand px-3 py-1 text-sm font-semibold text-white">{p.listingType}</span>            {p.bhk ? <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{p.bhk} BHK</span> : null}
            {p.baths ? <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{p.baths} Bath</span> : null}
            <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{p.area.toLocaleString('en-IN')} sqft</span>
            <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{p.furnishing}</span>
            <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{p.postedBy}</span>
            {p.rera && <span className="rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-800">RERA Approved</span>}
            {'mine' in p && p.mine && <span className="rounded-full bg-coral/10 px-3 py-1 text-sm font-semibold text-brand">Your listing</span>}
          </div>
          <h2 className="mt-8 text-xl font-bold">About this property</h2>
          <p className="mt-2 leading-relaxed text-dim">{p.desc}</p>
          <h2 className="mt-8 text-xl font-bold">Amenities</h2>
          <div className="mt-3 flex flex-wrap gap-2">{p.amenities.map((a) => <span key={a} className="rounded-full border border-line px-3 py-1 text-sm">{a}</span>)}</div>
          <h2 className="mt-8 text-xl font-bold">Locality</h2>
          <p className="mt-2 text-dim">{p.locality}, {p.city} — well connected by road and metro, with schools, hospitals and markets within 2 km.{p.rating != null ? ` ★ ${p.rating} from ${p.views.toLocaleString('en-IN')} views.` : ' Not rated yet.'}</p>
          <div className="mt-4 overflow-hidden rounded-2xl border border-line">
            <iframe title={`Map of ${p.locality}, ${p.city}`} src={mapSrc} className="h-72 w-full border-0" loading="lazy" />
            <p className="bg-bgsoft px-4 py-2 text-xs text-faint">Map: © OpenStreetMap contributors — {p.locality}, {p.city}.</p>
          </div>
          <div className="mt-8"><ReviewsSection itemId={p.id} itemType="property" seedCount={0} /></div>
          <h2 className="mt-8 text-xl font-bold">Similar listings</h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{similar.map((s) => <PropertyCard key={s.id} p={s} />)}</div>
        </div>
        <div className="space-y-5 lg:sticky lg:top-24 lg:self-start">
          {isRental ? (
            <div className="bf-card bf-lift rounded-2xl p-5">
              <h3 className="font-semibold">{p.listingType === 'PG' ? 'PG charges' : 'Rental summary'}</h3>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-faint">{p.listingType === 'PG' ? 'Monthly charge' : 'Monthly rent'}</dt><dd className="font-bold text-brand">{p.priceLabel}</dd></div>
                <div className="flex justify-between"><dt className="text-faint">Deposit</dt><dd className="font-medium">{p.listingType === 'PG' ? '1 month' : '2 months rent'}</dd></div>
                <div className="flex justify-between"><dt className="text-faint">Available</dt><dd className="font-medium">Immediately</dd></div>
              </dl>
              <p className="mt-3 text-xs text-faint">No brokerage on owner listings. Deposit terms are agreed directly with the owner.</p>
            </div>
          ) : <div className="bf-lift"><EmiCalculator price={p.price} /></div>}
          <div className="bf-lift"><ContactForm postedBy={p.postedBy} itemTitle={p.title} /></div>
        </div>
      </div>
    </div>
  );
}
