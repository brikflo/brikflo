import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import LocalityClient from './LocalityClient';
import { JsonLd, breadcrumbJsonLd, pageMetadata } from '@/lib/seo';

interface LocalityMetaRow {
  locality: string;
  city: string;
  count: number;
  pincode: string | null;
  state: string | null;
}

// Server-side metadata from the live APIs: listing count for this exact
// locality+city (never guessed), PIN/state from the pincode directory.
// Returns null when the API could not be reached (render the page
// normally — never 404 on an outage); { row: null } means the API
// positively answered and this locality has no listings AND no directory
// row in this city, i.e. it is unknown and must 404.
async function fetchLocalityMeta(city: string, locality: string): Promise<{ row: LocalityMetaRow | null } | null> {
  try {
    const h = headers();
    const host = h.get('host') || 'localhost:3200';
    const proto = h.get('x-forwarded-proto') || 'http';
    const res = await fetch(
      `${proto}://${host}/api/localities?q=${encodeURIComponent(locality)}&city=${encodeURIComponent(city)}&exact=1`,
      { cache: 'no-store' },
    );
    if (!res.ok) return null;
    const d = (await res.json()) as { items?: LocalityMetaRow[] };
    const row = (d.items ?? []).find((r) => r.locality.toLowerCase() === locality.toLowerCase());
    return { row: row ?? null };
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: { params: { city: string; locality: string } }): Promise<Metadata> {
  const city = decodeURIComponent(params.city);
  const locality = decodeURIComponent(params.locality);
  const meta = await fetchLocalityMeta(city, locality);
  // Real 404 (same pattern as the property/city-hub pages): notFound() in
  // generateMetadata runs server-side before streaming, so the status is a
  // real 404 — no loading.tsx wraps this route any more (only
  // search/loading.tsx remains, a different route). Only 404 when the API
  // positively returns no row; a failed fetch (null) still renders.
  if (meta && meta.row === null) notFound();
  const row = meta?.row ?? null;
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

export default async function LocalityPage({ params }: { params: { city: string; locality: string } }) {
  const city = decodeURIComponent(params.city);
  const locality = decodeURIComponent(params.locality);
  const meta = await fetchLocalityMeta(city, locality);
  if (meta && meta.row === null) notFound();
  // City/locality URLs are case-insensitive (QA Round 1 P2-3):
  // /localities/PUNE/Baner redirects to the canonical casing.
  if (meta?.row && (meta.row.city !== city || meta.row.locality !== locality)) {
    redirect(`/localities/${encodeURIComponent(meta.row.city)}/${encodeURIComponent(meta.row.locality)}`);
  }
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
