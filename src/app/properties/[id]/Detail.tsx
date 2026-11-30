'use client';
import { useEffect, useState } from 'react';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { PROPERTIES, CITY_COORDS, type Property } from '@/lib/data';
import { store } from '@/lib/store';
import { getProperty, getProperties, getReviews, type ApiProperty } from '@/lib/api';
import { useMounted } from '@/lib/useMounted';
import EmiCalculator from '@/components/EmiCalculator';
import ContactForm from '@/components/ContactForm';
import { PropertyCard } from '@/components/Cards';
import ReviewsSection from '@/components/Reviews';
import Gallery from '@/components/Gallery';
import ReportButton from '@/components/ReportButton';
import ShareButton from '@/components/ShareButton';
import TotalCostCard from '@/components/TotalCostCard';
import { localityHref } from '@/lib/locality';

export default function PropertyDetail({ params, initialItem }: { params: { id: string }; initialItem?: ApiProperty | Property }) {
  const [myProps, setMyProps] = useState<ReturnType<typeof store.getMyProperties>>([]);
  const [apiItem, setApiItem] = useState<ApiProperty | null>(null);
  const [apiList, setApiList] = useState<ApiProperty[] | null>(null);
  const [apiChecked, setApiChecked] = useState(false);
  const [storeLoaded, setStoreLoaded] = useState(false);
  // Real reviews listed for this property (API, local fallback when offline).
  // null = not loaded yet. The seed aggregate rating / review total is never
  // shown — only reviews actually listed here count.
  const [reviewCount, setReviewCount] = useState<number | null>(null);
  const [reviewAvg, setReviewAvg] = useState<string | null>(null);
  // API is the source of truth; seed data + local store are the offline fallback.
  useEffect(() => {
    setMyProps(store.getMyProperties());
    setStoreLoaded(true);
    let cancelled = false;
    getProperty(params.id)
      .then((item) => { if (!cancelled) { setApiItem({ ...item, mine: item.source === 'user' }); setApiChecked(true); } })
      .catch(() => { if (!cancelled) setApiChecked(true); });
    getProperties().then((items) => { if (!cancelled) setApiList(items); }).catch(() => {});
    getReviews(params.id)
      .then((items) => {
        if (cancelled) return;
        setReviewCount(items.length);
        setReviewAvg(items.length > 0 ? (items.reduce((a, r) => a + r.rating, 0) / items.length).toFixed(1) : null);
      })
      .catch(() => {
        if (cancelled) return;
        const local = store.getReviews(params.id);
        setReviewCount(local.length);
        setReviewAvg(local.length > 0 ? (local.reduce((a, r) => a + r.rating, 0) / local.length).toFixed(1) : null);
      });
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
  // Map pin: the LISTING's own coordinates when present. Otherwise the city
  // centre (labelled honestly below) — and no map at all when the city has
  // no coordinates either. Never silently pin the centre of India.
  const hasCoords = p.lat != null && p.lng != null;
  const cityCoords = CITY_COORDS[p.city];
  const coords: [number, number] | null = hasCoords ? [p.lat as number, p.lng as number] : cityCoords ?? null;
  const mapSrc = coords ? `https://www.openstreetmap.org/export/embed.html?bbox=${coords[1] - 0.06}%2C${coords[0] - 0.04}%2C${coords[1] + 0.06}%2C${coords[0] + 0.04}&layer=mapnik&marker=${coords[0]}%2C${coords[1]}` : null;
  const isRental = p.listingType === 'Rent' || p.listingType === 'PG';
  // Round 4 wave 2: seed Property rows predate these fields, so read them
  // off the API shape and treat anything missing as "not specified".
  const attrs = p as ApiProperty;
  const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
  const postedRaw = (p as ApiProperty).createdAt;
  const postedDate = postedRaw ? new Date(postedRaw).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null;
  const hasTerms = attrs.deposit != null || attrs.maintenanceMonthly != null || !!attrs.brokerage || !!attrs.availability;
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/properties" className="text-sm font-bold text-dim hover:text-coral">← All properties</Link>
      <div className="mt-4 grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Gallery images={attrs.images ?? []} main={p.img} alt={p.title} />
          <h1 className="mt-5 text-3xl font-bold">{p.title}</h1>
          <p className="mt-1 text-dim"><Link href={localityHref(p.city, p.locality)} className="font-semibold text-coral hover:underline">{p.locality}</Link>, {p.city} · {p.type}{postedDate ? ` · Posted ${postedDate}` : ''}</p>
          <p className="mt-3 text-3xl font-bold text-brand">{p.priceLabel}</p>
          <div className="mt-4"><ShareButton title={p.title} path={`/properties/${p.id}`} /></div>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="rounded-full bg-brand px-3 py-1 text-sm font-semibold text-white">{p.listingType}</span>            {p.bhk ? <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{p.bhk} BHK</span> : null}
            {p.baths ? <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{p.baths} Bath</span> : null}
            <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{p.area.toLocaleString('en-IN')} sqft</span>
            <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{p.furnishing}</span>
            <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{p.postedBy}</span>
            {attrs.possessionStatus && <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{attrs.possessionStatus}</span>}
            {attrs.possessionDate && <span className="rounded-full bg-surface2 px-3 py-1 text-sm">Possession {attrs.possessionDate}</span>}
            {attrs.floorNo != null && <span className="rounded-full bg-surface2 px-3 py-1 text-sm">Floor {attrs.floorNo}</span>}
            {attrs.facing && <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{attrs.facing} facing</span>}
            {attrs.ageYears != null && <span className="rounded-full bg-surface2 px-3 py-1 text-sm">{attrs.ageYears} yr{attrs.ageYears === 1 ? '' : 's'} old</span>}
            {p.rera && <span className="rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-800">RERA Approved</span>}
            {'mine' in p && p.mine && <span className="rounded-full bg-coral/10 px-3 py-1 text-sm font-semibold text-brand">Your listing</span>}
          </div>
          <h2 className="mt-8 text-xl font-bold">About this property</h2>
          <p className="mt-2 leading-relaxed text-dim">{p.desc}</p>
          <h2 className="mt-8 text-xl font-bold">Amenities</h2>
          <div className="mt-3 flex flex-wrap gap-2">{p.amenities.map((a) => <span key={a} className="rounded-full border border-line px-3 py-1 text-sm">{a}</span>)}</div>
          {attrs.floorPlan ? (
            <>
              <h2 className="mt-8 text-xl font-bold">Floor plan</h2>
              <p className="mt-1 text-sm text-dim">Plan image provided by the poster.</p>
              <div className="mt-3 overflow-hidden rounded-2xl border border-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={attrs.floorPlan} alt={`Floor plan of ${p.title}`} className="w-full object-contain" />
              </div>
            </>
          ) : null}
          {p.listingType === 'PG' && (attrs.pgOccupancy || attrs.pgFood != null || attrs.pgGender) && (
            <>
              <h2 className="mt-8 text-xl font-bold">PG details</h2>
              <dl className="mt-3 space-y-2 text-sm">
                {attrs.pgOccupancy && <div className="flex justify-between gap-4"><dt className="text-faint">Occupancy</dt><dd className="font-medium">{attrs.pgOccupancy}</dd></div>}
                {attrs.pgGender && <div className="flex justify-between gap-4"><dt className="text-faint">For</dt><dd className="font-medium">{attrs.pgGender}</dd></div>}
                {attrs.pgFood != null && <div className="flex justify-between gap-4"><dt className="text-faint">Food included</dt><dd className="font-medium">{attrs.pgFood ? 'Yes' : 'No'}</dd></div>}
              </dl>
            </>
          )}
          {p.listingType === 'Commercial' && (attrs.commercialSeats != null || attrs.commercialPreleased != null || attrs.commercialParking) && (
            <>
              <h2 className="mt-8 text-xl font-bold">Commercial details</h2>
              <dl className="mt-3 space-y-2 text-sm">
                {attrs.commercialSeats != null && <div className="flex justify-between gap-4"><dt className="text-faint">Workstations / seats</dt><dd className="font-medium">{attrs.commercialSeats}</dd></div>}
                {attrs.commercialPreleased != null && <div className="flex justify-between gap-4"><dt className="text-faint">Pre-leased</dt><dd className="font-medium">{attrs.commercialPreleased ? 'Yes — already tenanted' : 'No'}</dd></div>}
                {attrs.commercialParking && <div className="flex justify-between gap-4"><dt className="text-faint">Parking</dt><dd className="font-medium">{attrs.commercialParking}</dd></div>}
              </dl>
            </>
          )}
          <h2 className="mt-8 text-xl font-bold">Locality</h2>
          <p className="mt-2 text-dim">{p.locality}, {p.city}.{' '}
            {reviewCount === null ? `${p.views.toLocaleString('en-IN')} views`
              : reviewCount > 0 ? `★ ${reviewAvg} from ${reviewCount} review${reviewCount !== 1 ? 's' : ''} · ${p.views.toLocaleString('en-IN')} views`
              : `New — no reviews yet · ${p.views.toLocaleString('en-IN')} views`}
          </p>
          <p className="mt-2 text-sm"><Link href={localityHref(p.city, p.locality)} className="font-semibold text-coral hover:underline">See all live listings &amp; resident reviews in {p.locality} →</Link></p>
          {attrs.landmarks && <p className="mt-2 text-sm text-dim"><span className="font-semibold text-text">Nearby places — posted by owner:</span> {attrs.landmarks}</p>}
          {mapSrc && coords ? (
            <div className="mt-4 overflow-hidden rounded-2xl border border-line">
              <iframe title={`Map of ${p.locality}, ${p.city}`} src={mapSrc} className="h-72 w-full border-0" loading="lazy" />
              <p className="bg-bgsoft px-4 py-2 text-xs text-faint">Map: © OpenStreetMap contributors — {hasCoords ? `${p.locality}, ${p.city}.` : `Approximate area: ${p.city} centre — exact location shared on enquiry.`}</p>
              {hasCoords && (
                <p className="flex flex-wrap gap-4 bg-bgsoft px-4 pb-3 text-xs font-semibold">
                  <a href={`https://www.google.com/maps?q=${coords[0]},${coords[1]}`} target="_blank" rel="noreferrer" className="text-coral hover:underline">View on Google Maps ↗</a>
                  <a href={`https://www.openstreetmap.org/?mlat=${coords[0]}&mlon=${coords[1]}#map=16/${coords[0]}/${coords[1]}`} target="_blank" rel="noreferrer" className="text-coral hover:underline">Open in OpenStreetMap ↗</a>
                </p>
              )}
            </div>
          ) : (
            <p className="mt-4 rounded-2xl border border-line bg-bgsoft px-4 py-3 text-sm text-dim">Location not mapped yet — the exact location is shared on enquiry.</p>
          )}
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
                <div className="flex justify-between"><dt className="text-faint">Deposit</dt><dd className="font-medium">{attrs.deposit != null ? inr(attrs.deposit) : 'Not specified'}</dd></div>
                <div className="flex justify-between"><dt className="text-faint">Monthly maintenance</dt><dd className="font-medium">{attrs.maintenanceMonthly != null ? inr(attrs.maintenanceMonthly) : 'Not specified'}</dd></div>
                <div className="flex justify-between"><dt className="text-faint">Brokerage</dt><dd className="font-medium">{attrs.brokerage || 'Not specified'}</dd></div>
                <div className="flex justify-between"><dt className="text-faint">Available</dt><dd className="font-medium">{attrs.availability || 'Not specified'}</dd></div>
              </dl>
            </div>
          ) : (
            <>
              {hasTerms && (
                <div className="bf-card bf-lift rounded-2xl p-5">
                  <h3 className="font-semibold">Price &amp; terms</h3>
                  <dl className="mt-3 space-y-2 text-sm">
                    <div className="flex justify-between"><dt className="text-faint">Deposit</dt><dd className="font-medium">{attrs.deposit != null ? inr(attrs.deposit) : 'Not specified'}</dd></div>
                    <div className="flex justify-between"><dt className="text-faint">Monthly maintenance</dt><dd className="font-medium">{attrs.maintenanceMonthly != null ? inr(attrs.maintenanceMonthly) : 'Not specified'}</dd></div>
                    <div className="flex justify-between"><dt className="text-faint">Brokerage</dt><dd className="font-medium">{attrs.brokerage || 'Not specified'}</dd></div>
                    <div className="flex justify-between"><dt className="text-faint">Availability</dt><dd className="font-medium">{attrs.availability || 'Not specified'}</dd></div>
                  </dl>
                </div>
              )}
              <div className="bf-lift"><EmiCalculator price={p.price} /></div>
              {p.listingType === 'Buy' && <div className="bf-lift"><TotalCostCard price={p.price} city={p.city} /></div>}
              <p className="text-sm"><Link href="/tools" className="font-semibold text-coral hover:underline">More calculators — eligibility, affordability, stamp duty, rent vs buy →</Link></p>
            </>
          )}
          <div className="bf-lift"><ContactForm postedBy={p.postedBy} itemTitle={p.title} /></div>
          <div className="bf-card rounded-2xl p-5">
            <h3 className="font-semibold">Guides</h3>
            <p className="mt-1 text-sm text-dim">Buying, RERA basics and more from the Brikflo blog.</p>
            <p className="mt-2 text-sm"><Link href="/guides" className="font-semibold text-coral hover:underline">Buyer &amp; renter guides →</Link></p>
          </div>
          <ReportButton itemId={p.id} itemType="property" title={p.title} />
        </div>
      </div>
    </div>
  );
}
