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
import TotalCostCard from '@/components/TotalCostCard';
import { localityHref } from '@/lib/locality';
import { SpecIcon } from '@/components/SpecIcon';

export default function PropertyDetail({ params, initialItem, preview }: { params: { id: string }; initialItem?: ApiProperty | Property; preview?: boolean }) {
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
  // Price per sq ft — sale listings only (rent is monthly, so a per-sq-ft
  // sale figure would mislead).
  const pricePerSqft = !isRental && p.area > 0 && p.price > 0 ? Math.round(p.price / p.area) : null;
  // Spec icon grid (D6): icon + label + value cells under the price.
  const specCells: { icon: string; label: string; value: string }[] = [
    { icon: 'area', label: 'Area', value: `${p.area.toLocaleString('en-IN')} sqft` },
    ...(p.bhk ? [{ icon: 'bed', label: 'Bedrooms', value: `${p.bhk} BHK` }] : []),
    ...(p.baths ? [{ icon: 'bath', label: 'Bathrooms', value: `${p.baths} Bath` }] : []),
    // A Plot has no furnishing — the field is meaningless there, so the
    // row is omitted instead of showing a defaulted "Semi-Furnished".
    ...(p.type === 'Plot' ? [] : [{ icon: 'sofa', label: 'Furnishing', value: p.furnishing }]),
    ...(attrs.floorNo != null ? [{ icon: 'floor', label: 'Floor', value: `Floor ${attrs.floorNo}` }] : []),
    ...(attrs.facing ? [{ icon: 'compass', label: 'Facing', value: attrs.facing }] : []),
    ...(attrs.possessionStatus ? [{ icon: 'key', label: 'Possession', value: attrs.possessionStatus }] : []),
    { icon: 'user', label: 'Posted by', value: p.postedBy },
  ];
  // Key details table (D4): the first content block — every spec as a
  // label/value row. Missing values say "Not specified", never a guess.
  const keyDetails: { label: string; value: string }[] = [
    { label: 'Configuration', value: p.bhk ? `${p.bhk} BHK · ${p.type}` : p.type },
    { label: 'Area', value: `${p.area.toLocaleString('en-IN')} sqft` },
    { label: 'Price', value: pricePerSqft ? `${p.priceLabel} (${inr(pricePerSqft)} per sq ft)` : p.priceLabel },
    { label: 'Floor', value: attrs.floorNo != null ? `Floor ${attrs.floorNo}` : 'Not specified' },
    { label: 'Facing', value: attrs.facing ?? 'Not specified' },
    ...(p.type === 'Plot' ? [] : [{ label: 'Furnishing', value: p.furnishing }]),
    { label: 'Possession', value: attrs.possessionStatus ? (attrs.possessionDate ? `${attrs.possessionStatus} · ${attrs.possessionDate}` : attrs.possessionStatus) : 'Not specified' },
    { label: 'Age', value: attrs.ageYears != null ? (attrs.ageYears === 0 ? 'New construction' : `${attrs.ageYears} yr${attrs.ageYears === 1 ? '' : 's'} old`) : 'Not specified' },
    { label: 'Posted by', value: p.postedBy },
    { label: 'Posted on', value: postedDate ?? 'Not specified' },
    { label: 'RERA', value: p.rera ? 'Approved' : 'Not specified' },
  ];
  // Highlights chips (D4): the strongest selling facts, derived from the
  // listing's own data — nothing invented.
  const highlights: string[] = [
    ...(p.rera ? ['RERA Approved'] : []),
    ...(attrs.possessionStatus === 'Ready to move' ? ['Ready to move'] : []),
    ...(p.type === 'Plot' ? [] : (p.furnishing === 'Furnished' ? ['Fully furnished'] : p.furnishing === 'Semi-Furnished' ? ['Semi-furnished'] : [])),
    ...(p.postedBy === 'Owner' ? ['Direct from owner'] : []),
    ...(attrs.ageYears === 0 ? ['New construction'] : []),
    ...(pricePerSqft ? [`${inr(pricePerSqft)} per sq ft`] : []),
  ];
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/properties" className="text-sm font-bold text-dim hover:text-coral">← All properties</Link>
      {preview && !apiItem && !initialItem && (
        <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
          Pending review — only you can see this preview. It will appear in Properties once approved.
        </p>
      )}
      <div className="mt-4 grid gap-8 lg:grid-cols-3">
        <div className="min-w-0 lg:col-span-2">
          <Gallery images={attrs.images ?? []} main={p.img} alt={p.title} />
          <h1 className="mt-5 text-3xl font-bold">{p.title}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-brand px-3 py-1 text-xs font-bold text-white">{p.listingType}</span>
            {p.rera && <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-800">RERA Approved</span>}
            {'mine' in p && p.mine && <span className="rounded-full bg-coral/10 px-3 py-1 text-xs font-semibold text-brand">Your listing</span>}
          </p>
          <p className="mt-2 text-dim"><Link href={localityHref(p.city, p.locality)} className="font-semibold text-coral hover:underline">{p.locality}</Link>, {p.city} · {p.type}{postedDate ? ` · Posted ${postedDate}` : ''}</p>
          <p className="mt-3 text-3xl font-bold text-brand">{p.priceLabel}</p>
          {pricePerSqft && <p className="mt-1 text-sm font-semibold text-dim">{inr(pricePerSqft)} per sq ft</p>}
          {/* Spec icon grid (D6) — the key facts under the price, no scroll needed. */}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {specCells.map((c) => (
              <div key={c.label} className="flex items-center gap-2.5 rounded-xl border border-line bg-white px-3 py-2.5">
                <span className="shrink-0 text-coral"><SpecIcon name={c.icon} /></span>
                <span className="min-w-0">
                  <span className="block text-[11px] font-bold uppercase tracking-wide text-faint">{c.label}</span>
                  <span className="block truncate text-[13.5px] font-bold text-text">{c.value}</span>
                </span>
              </div>
            ))}
          </div>
          {/* Key details table (D4) — the first content block after the price. */}
          <h2 className="mt-8 text-xl font-bold">Key details</h2>
          <dl className="mt-3 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
            {keyDetails.map((row) => (
              <div key={row.label} className="flex justify-between gap-4 px-4 py-2.5 text-sm">
                <dt className="text-faint">{row.label}</dt>
                <dd className="text-right font-medium text-text">{row.value}</dd>
              </div>
            ))}
          </dl>
          {highlights.length > 0 && (
            <>
              <h2 className="mt-8 text-xl font-bold">Highlights</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {highlights.map((h) => (
                  <span key={h} className="rounded-full bg-coral/10 px-3.5 py-1.5 text-[13px] font-bold text-coral">✓ {h}</span>
                ))}
              </div>
            </>
          )}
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
                <img src={attrs.floorPlan} alt={`Floor plan of ${p.title}`} width={1200} height={900} loading="lazy" decoding="async" className="w-full object-contain" />
              </div>
            </>
          ) : null}
          {p.listingType === 'PG' && (
            <>
              <h2 className="mt-8 text-xl font-bold">PG details</h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-4"><dt className="text-faint">Occupancy</dt><dd className="font-medium">{attrs.pgOccupancy || 'Not specified'}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-faint">For</dt><dd className="font-medium">{attrs.pgGender || 'Not specified'}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-faint">Food included</dt><dd className="font-medium">{attrs.pgFood != null ? (attrs.pgFood ? 'Yes' : 'No') : 'Not specified'}</dd></div>
              </dl>
            </>
          )}
          {p.listingType === 'Commercial' && (
            <>
              <h2 className="mt-8 text-xl font-bold">Commercial details</h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-4"><dt className="text-faint">Workstations / seats</dt><dd className="font-medium">{attrs.commercialSeats != null ? attrs.commercialSeats : 'Not specified'}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-faint">Pre-leased</dt><dd className="font-medium">{attrs.commercialPreleased != null ? (attrs.commercialPreleased ? 'Yes — already tenanted' : 'No') : 'Not specified'}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-faint">Parking</dt><dd className="font-medium">{attrs.commercialParking || 'Not specified'}</dd></div>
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
        <div className="min-w-0 space-y-5 lg:sticky lg:top-24 lg:self-start">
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
          <div className="bf-lift" id="contact"><ContactForm postedBy={p.postedBy} itemTitle={p.title} itemId={p.id} /></div>
          <div className="bf-card rounded-2xl p-5">
            <h3 className="font-semibold">Guides</h3>
            <p className="mt-1 text-sm text-dim">Buying, RERA basics and more from the Brikflo blog.</p>
            <p className="mt-2 text-sm"><Link href="/guides" className="font-semibold text-coral hover:underline">Buyer &amp; renter guides →</Link></p>
          </div>
          <ReportButton itemId={p.id} itemType="property" title={p.title} />
        </div>
      </div>
      {/* Spacer so the fixed summary bar never covers the similar listings. */}
      <div className="h-24" aria-hidden />
      {/* Sticky summary bar (D4): price + primary action, always one tap away.
          Sits above the mobile bottom bar (bottom-16) and at the very bottom
          on desktop (bottom-0). */}
      <div className="fixed inset-x-0 bottom-16 z-40 border-t border-line bg-white/95 shadow-[0_-12px_28px_-12px_rgba(0,0,0,0.35)] backdrop-blur md:bottom-0">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-[13px] font-bold text-text">{p.title}</p>
            <p className="text-lg font-extrabold leading-tight text-brand">{p.priceLabel}</p>
          </div>
          <a href="#contact" className="shrink-0 rounded-xl bg-[#D92323] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#b91e1e]">
            Contact {p.postedBy === 'Owner' ? 'owner' : p.postedBy.toLowerCase()}
          </a>
        </div>
      </div>
    </div>
  );
}
