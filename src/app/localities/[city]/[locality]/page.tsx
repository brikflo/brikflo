import type { Metadata } from 'next';
import { headers } from 'next/headers';
import LocalityClient from './LocalityClient';
import { JsonLd, breadcrumbJsonLd, pageMetadata } from '@/lib/seo';

// Server-side metadata from the live APIs: listing count for this exact
// locality+city (never guessed), PIN/state from the pincode directory.
async function fetchLocalityMeta(city: string, locality: string) {
  try {
    const h = headers();
    const host = h.get('host') || 'localhost:3200';
    const proto = h.get('x-forwarded-proto') || 'http';
    const res = await fetch(
      `${proto}://${host}/api/localities?q=${encodeURIComponent(locality)}&city=${encodeURIComponent(city)}`,
      { cache: 'no-store' },
    );
    if (!res.ok) return null;
    const d = (await res.json()) as { items?: { locality: string; city: string; count: number; pincode: string | null; state: string | null }[] };
    const row = (d.items ?? []).find((r) => r.locality.toLowerCase() === locality.toLowerCase());
    return row ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: { city: string; locality: string } }): Promise<Metadata> {
  const city = decodeURIComponent(params.city);
  const locality = decodeURIComponent(params.locality);
  const row = await fetchLocalityMeta(city, locality);
  const count = row?.count ?? 0;
  const state = row?.state ? `, ${row.state}` : '';
  const desc =
    count > 0
      ? `${count} live propert${count === 1 ? 'y' : 'ies'} for sale and rent in ${locality}, ${city}${state} on Brikflo — with the median asking price per sq.ft computed from those live listings only.`
      : `Properties for sale and rent in ${locality}, ${city}${state} — live Brikflo listings, PIN code and resident reviews. No listings yet? The page says so instead of inventing a price.`;
  return pageMetadata({
    title: `Properties in ${locality}, ${city}`,
    description: desc,
    path: `/localities/${encodeURIComponent(city)}/${encodeURIComponent(locality)}`,
    keywords: [`flats in ${locality}`, `property in ${locality} ${city}`, `${locality} ${city} PIN code`, `houses for rent ${locality}`],
  });
}

export default function LocalityPage({ params }: { params: { city: string; locality: string } }) {
  const city = decodeURIComponent(params.city);
  const locality = decodeURIComponent(params.locality);
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([
        { name: 'Localities', path: '/localities' },
        { name: city, path: `/localities/${encodeURIComponent(city)}` },
        { name: locality, path: `/localities/${encodeURIComponent(city)}/${encodeURIComponent(locality)}` },
      ])} />
      <LocalityClient params={params} />
    </>
  );
}
