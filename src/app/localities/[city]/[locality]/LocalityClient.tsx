'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { getProperties, type ApiProperty } from '@/lib/api';
import { PROPERTIES, inr } from '@/lib/data';
import { PropertyCard } from '@/components/Cards';
import ReviewsSection from '@/components/Reviews';
import { localityReviewId, median } from '@/lib/locality';
import { JsonLd, faqJsonLd } from '@/lib/seo';

/** Locality page — honest data ONLY: live Brikflo listings in this
 *  locality, median asking ₹/sq.ft from THOSE listings only (Buy listings
 *  with an area), and resident reviews submitted on Brikflo. Fewer than 3
 *  Buy listings => no price figure at all, never an invented trend. */
export default function LocalityPage({ params }: { params: { city: string; locality: string } }) {
  const city = decodeURIComponent(params.city);
  const locality = decodeURIComponent(params.locality);
  const [apiProps, setApiProps] = useState<ApiProperty[] | null>(null);
  const [pincodes, setPincodes] = useState<string[] | null>(null);
  const [dirState, setDirState] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    getProperties(`?city=${encodeURIComponent(city)}&limit=200`)
      .then((items) => { if (!cancelled) setApiProps(items); })
      .catch(() => {});
    // PIN code(s) from the official pincode directory — shown only when the
    // directory knows this exact locality in this city; never guessed.
    fetch(`/api/localities?q=${encodeURIComponent(locality)}&city=${encodeURIComponent(city)}`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        const rows = ((d.items ?? []) as { locality: string; pincode: string | null; state: string | null }[])
          .filter((row) => row.locality.toLowerCase() === locality.toLowerCase());
        const pins = [...new Set(rows.map((row) => row.pincode).filter((p): p is string => !!p))].sort();
        setPincodes(pins);
        setDirState(rows[0]?.state ?? null);
      })
      .catch(() => { if (!cancelled) setPincodes([]); });
    return () => { cancelled = true; };
  }, [city, locality]);
  const all = apiProps ?? PROPERTIES.filter((p) => p.city === city);
  const listings = useMemo(
    () => all.filter((p) => p.locality.toLowerCase() === locality.toLowerCase()),
    [all, locality],
  );
  const buyRates = useMemo(
    () => listings
      .filter((p) => p.listingType === 'Buy' && p.area > 0 && p.price > 0)
      .map((p) => Math.round(p.price / p.area)),
    [listings],
  );
  const med = median(buyRates);
  const faqs: { q: string; a: string }[] = [
    {
      q: `How many properties are listed in ${locality}?`,
      a: listings.length === 0
        ? `No live listings in ${locality}, ${city} on Brikflo yet — check back, or browse all properties in ${city}.`
        : `${listings.length} live listing${listings.length !== 1 ? 's' : ''} in ${locality}, ${city} on Brikflo.`,
    },
    ...(pincodes !== null && pincodes.length > 0
      ? [{ q: `What is the PIN code of ${locality}, ${city}?`, a: `${locality} uses PIN code${pincodes.length !== 1 ? 's' : ''} ${pincodes.join(', ')}, from the official All India Pincode Directory.` }]
      : []),
    {
      q: `How is the median price per sq.ft in ${locality} calculated?`,
      a: buyRates.length >= 3 && med !== null
        ? `From the ${buyRates.length} live Brikflo Buy listings in ${locality} with a price and an area — the median asking price per sq.ft. It is computed from those listings only, not a market index and not a valuation.`
        : `Brikflo shows a median only once there are at least 3 live Buy listings with a price per sq.ft. in the locality. Right now there ${buyRates.length === 1 ? 'is 1' : `are ${buyRates.length}`}, so no price figure is shown.`,
    },
  ];
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/localities" className="text-sm font-bold text-dim hover:text-coral">← All localities</Link>
      <h1 className="mt-4 text-3xl font-bold">{locality}</h1>
      <p className="mt-1 text-dim">{city}{dirState ? `, ${dirState}` : ''} · {listings.length} live listing{listings.length !== 1 ? 's' : ''} on Brikflo</p>
      {pincodes !== null && pincodes.length > 0 && (
        <p className="mt-2 text-sm font-semibold text-text">
          PIN code{pincodes.length !== 1 ? 's' : ''}: {pincodes.join(', ')}
          <span className="ml-2 font-normal text-faint">— from the official All India Pincode Directory</span>
        </p>
      )}

      <p className="mt-3 text-sm">
        <Link href={`/properties?city=${encodeURIComponent(city)}`} className="font-semibold text-coral hover:underline">All properties in {city} →</Link>
        {' · '}
        <Link href={`/search?q=${encodeURIComponent(locality)}`} className="font-semibold text-coral hover:underline">Search “{locality}” →</Link>
        {' · '}
        <Link href={`/verified-projects?q=${encodeURIComponent(locality)}`} className="font-semibold text-coral hover:underline">RERA projects in {locality} →</Link>
        {' · '}
        <Link href={`/localities/${encodeURIComponent(city)}`} className="font-semibold text-coral hover:underline">All localities in {city} →</Link>
      </p>

      <div className="bf-card mt-6 rounded-2xl p-5">
        <h2 className="font-semibold">Asking price here</h2>
        {buyRates.length >= 3 && med !== null ? (
          <>
            <p className="mt-2 text-2xl font-bold text-brand">{inr(med)} / sq.ft.</p>
            <p className="mt-1 text-sm text-dim">
              Median asking ₹/sq.ft across {buyRates.length} live Brikflo Buy listings in {locality}, {city}.
              Computed from these listings only — not a market index, and not a valuation.
            </p>
          </>
        ) : (
          <p className="mt-2 text-sm text-dim">
            Not enough listings yet for a price trend — {buyRates.length} Buy listing{buyRates.length !== 1 ? 's' : ''} with
            a price per sq.ft. in this locality. We show a median only once there are at least 3.
          </p>
        )}
      </div>

      <h2 className="mt-8 text-xl font-bold">Live listings in {locality}</h2>
      {listings.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-bgsoft p-8 text-center text-dim">No live listings in this locality yet.</p>
      ) : (
        <div className="mt-4 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {listings.map((p) => <PropertyCard key={p.id} p={p} />)}
        </div>
      )}

      <div className="mt-10 max-w-3xl">
        <h2 className="text-xl font-bold">Resident reviews — {locality}</h2>
        <p className="mt-1 text-sm text-dim">Reviews left by residents on Brikflo about living in this locality.</p>
        <div className="mt-4">
          <ReviewsSection itemId={localityReviewId(city, locality)} itemType="locality" />
        </div>
      </div>

      <div className="mt-10 max-w-3xl">
        <h2 className="text-xl font-bold">Frequently asked questions — {locality}</h2>
        <div className="mt-4 space-y-4">
          {faqs.map((f) => (
            <details key={f.q} className="bf-card rounded-2xl p-5">
              <summary className="cursor-pointer font-semibold">{f.q}</summary>
              <p className="mt-2 text-sm leading-relaxed text-dim">{f.a}</p>
            </details>
          ))}
        </div>
        <JsonLd data={faqJsonLd(faqs)} />
      </div>
    </div>
  );
}
