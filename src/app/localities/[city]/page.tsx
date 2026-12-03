import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { CITIES } from '@/lib/data';
import { localityHref } from '@/lib/locality';
import { JsonLd, breadcrumbJsonLd, faqJsonLd, itemListJsonLd, pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

interface CityRow {
  locality: string;
  city: string;
  count: number;
  pincode: string | null;
  state: string | null;
  source: 'listing' | 'directory';
}

// City hub — NEW (Dec 2026). City hubs are the winnable long-tail target
// ("flats in Pune", "localities in Mumbai"): one page per city listing its
// localities with real counts from /api/localities. The API caps at 50 rows
// (live-listing localities first, then the pincode directory), so hubs show
// at most 50 localities and say so when the cap is hit — never invented.
async function fetchCityRows(city: string): Promise<CityRow[] | null> {
  try {
    const h = headers();
    const host = h.get('host') || 'localhost:3200';
    const proto = h.get('x-forwarded-proto') || 'http';
    const res = await fetch(`${proto}://${host}/api/localities?city=${encodeURIComponent(city)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const d = (await res.json()) as { items?: CityRow[] };
    return d.items ?? [];
  } catch {
    return null;
  }
}

export async function generateStaticParams() {
  return CITIES.map((city) => ({ city }));
}

export async function generateMetadata({ params }: { params: { city: string } }): Promise<Metadata> {
  const city = decodeURIComponent(params.city);
  const rows = await fetchCityRows(city);
  // 404 here, not in the page component: notFound() thrown inside the page
  // render is swallowed by the root loading.tsx Suspense boundary and the
  // route answers 200 with an empty shell (same pre-existing pattern on the
  // property/project/blog detail pages). generateMetadata runs outside that
  // boundary, so the 404 status is real. Only 404 when the API positively
  // returns zero rows — a failed fetch (null) still renders the error state.
  if (rows !== null && rows.length === 0) notFound();
  const withListings = (rows ?? []).filter((r) => r.count > 0);
  const state = rows?.find((r) => r.state)?.state;
  const desc =
    rows === null
      ? `Properties, localities and PIN codes in ${city}, India — live Brikflo listings by locality.`
      : withListings.length > 0
        ? `${withListings.length} ${withListings.length === 1 ? 'locality' : 'localities'} with live property listings in ${city}${state ? `, ${state}` : ''} on Brikflo — browse homes by locality, with PIN codes from the official pincode directory.`
        : `Localities in ${city}${state ? `, ${state}` : ''} with PIN codes from the official pincode directory — live Brikflo listings by locality, as they are added.`;
  return pageMetadata({
    title: `Flats & Homes in ${city} — Localities, PIN Codes & Listings`,
    description: desc,
    path: `/localities/${encodeURIComponent(city)}`,
    keywords: [`flats in ${city}`, `property in ${city}`, `localities in ${city}`, `${city} PIN codes`, `houses for rent ${city}`],
  });
}

export default async function CityHubPage({ params }: { params: { city: string } }) {
  const city = decodeURIComponent(params.city);
  const rows = await fetchCityRows(city);
  if (rows === null) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
        <Link href="/localities" className="text-sm font-bold text-dim hover:text-coral">← All localities</Link>
        <p className="mt-8 rounded-2xl bg-bgsoft p-8 text-center text-dim">Localities for {city} could not be loaded right now. Please try again.</p>
      </div>
    );
  }
  if (rows.length === 0) notFound();
  // City URLs are case-insensitive (QA Round 1 P2-3): /localities/pune
  // redirects to the canonical /localities/Pune so there is one URL per
  // city for SEO and bookmarks. The API match is case-insensitive too.
  const canonicalCity = rows[0]?.city;
  if (canonicalCity && canonicalCity !== city) redirect(`/localities/${encodeURIComponent(canonicalCity)}`);
  const state = rows.find((r) => r.state)?.state ?? null;
  const withListings = rows.filter((r) => r.count > 0);
  const directoryOnly = rows.filter((r) => r.count === 0);
  const capped = rows.length >= 50;
  const faqs = [
    {
      q: `How many localities in ${city} have property listings on Brikflo?`,
      a: withListings.length === 0
        ? `None yet — no live Brikflo listings in ${city} right now. The localities below come from the official All India Pincode Directory, and listings appear here as owners post them.`
        : `${withListings.length} ${withListings.length === 1 ? 'locality has' : 'localities have'} live Brikflo listings in ${city}${capped ? ' (showing the first 50 localities)' : ''}.`,
    },
    {
      q: `Where do the PIN codes on this page come from?`,
      a: `The official All India Pincode Directory (Department of Posts) — the same directory Brikflo uses for locality search. Listing counts come only from live Brikflo listings.`,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <JsonLd data={breadcrumbJsonLd([
        { name: 'Localities', path: '/localities' },
        { name: city, path: `/localities/${encodeURIComponent(city)}` },
      ])} />
      <JsonLd data={itemListJsonLd(withListings.map((r) => ({ name: `${r.locality}, ${city}`, path: localityHref(r.city, r.locality) })))} />
      <Link href="/localities" className="text-sm font-bold text-dim hover:text-coral">← All localities</Link>
      <h1 className="mt-4 text-3xl font-bold">Properties in {city}</h1>
      <p className="mt-2 max-w-2xl text-dim">
        {state ? `${city}, ${state} — ` : ''}localities with live Brikflo listings first, then the rest of the
        city from the official pincode directory. Each locality page shows its listings, its PIN code and
        the median asking price per sq.ft. once there are enough listings to compute one honestly.
      </p>
      <p className="mt-3 text-sm">
        <Link href={`/properties?city=${encodeURIComponent(city)}`} className="font-semibold text-coral hover:underline">All properties in {city} →</Link>
        {' · '}
        <Link href={`/verified-projects?q=${encodeURIComponent(city)}`} className="font-semibold text-coral hover:underline">RERA projects in {city} →</Link>
      </p>

      {withListings.length > 0 && (
        <>
          <h2 className="mt-10 text-xl font-bold">Localities with live listings</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {withListings.map((r) => (
              <Link key={`${r.city}-${r.locality}`} href={localityHref(r.city, r.locality)} className="bf-card bf-lift block rounded-2xl p-5">
                <h2 className="font-semibold">{r.locality}</h2>
                <p className="mt-1 text-sm text-dim">{r.city}{r.pincode ? ` · PIN ${r.pincode}` : ''}</p>
                <p className="mt-2 text-sm font-semibold text-brand">{r.count} live listing{r.count !== 1 ? 's' : ''} →</p>
              </Link>
            ))}
          </div>
        </>
      )}

      {directoryOnly.length > 0 && (
        <>
          <h2 className="mt-10 text-xl font-bold">More localities in {city}</h2>
          <p className="mt-1 max-w-2xl text-sm text-dim">
            From the official All India Pincode Directory — no live Brikflo listings in these localities yet.
            {capped ? ' Showing the first 50 localities.' : ''}
          </p>
          <ul className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
            {directoryOnly.map((r) => (
              <li key={`${r.city}-${r.locality}-${r.pincode ?? ''}`}>
                <Link href={localityHref(r.city, r.locality)} className="block px-4 py-3 hover:bg-surface2">
                  <span className="font-semibold">{r.locality}</span>
                  {r.pincode ? <span className="ml-2 text-sm text-dim">· PIN {r.pincode}</span> : null}
                  <span className="block text-sm text-dim">{r.city}{r.state ? `, ${r.state}` : ''} · No listings yet</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="mt-10 max-w-3xl">
        <h2 className="text-xl font-bold">Frequently asked questions — {city}</h2>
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
