import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { PROPERTIES, type Property } from '@/lib/data';
import type { ApiProperty } from '@/lib/api';
import PropertyDetail from './Detail';
import type { Metadata } from 'next';
import { JsonLd, breadcrumbJsonLd, pageMetadata, realEstateListingJsonLd } from '@/lib/seo';

export const dynamic = 'force-dynamic';

// Server-side lookup so an unknown id returns a real HTTP 404 instead of a
// 200 with a "Loading…" shell. The API is the source of truth; the seed
// catalogue is only the fallback when the API itself is unreachable (a 404
// from the API is definitive — no seed fallback). `?status=all` previews
// unapproved listings (admin preview; the API requires the admin header,
// forwarded here from the cookie set at admin sign-in).
async function fetchItem(id: string, includeAll: boolean): Promise<unknown | null | 'unavailable'> {
  try {
    const h = headers();
    const host = h.get('host') || 'localhost:3200';
    const proto = h.get('x-forwarded-proto') || 'http';
    const cookie = h.get('cookie') ?? '';
    const passcode = /(?:^|;\s*)brikflo-admin-passcode=([^;]*)/.exec(cookie)?.[1];
    const res = await fetch(`${proto}://${host}/api/properties/${encodeURIComponent(id)}${includeAll ? '?status=all' : ''}`, {
      cache: 'no-store',
      ...(passcode ? { headers: { 'x-admin-passcode': decodeURIComponent(passcode) } } : {}),
    });
    if (res.status === 404) return null;
    if (!res.ok) return 'unavailable';
    const data = await res.json().catch(() => ({}));
    return (data as { item?: unknown }).item ?? null;
  } catch {
    return 'unavailable';
  }
}

// Owner preview claim (F-D): does this browser's cookie name this id as
// a property it posted? The cookie carries ids only, never listing data —
// the preview itself renders solely from the owner's localStorage mirror,
// so a forged cookie yields an empty shell that 404s client-side.
function ownerPreviewClaimed(id: string): boolean {
  try {
    const cookie = headers().get('cookie') ?? '';
    const raw = /(?:^|;\s*)brikflo-owner-preview=([^;]*)/.exec(cookie)?.[1] ?? '';
    return decodeURIComponent(raw).split(',').filter(Boolean).includes(id);
  } catch {
    return false;
  }
}

export async function generateMetadata({ params, searchParams }: { params: { id: string }; searchParams?: { status?: string } }): Promise<Metadata> {
  const fetched = await fetchItem(params.id, searchParams?.status === 'all');
  const item = fetched === 'unavailable' ? PROPERTIES.find((x) => x.id === params.id) ?? null : (fetched as ApiProperty | null);
  // Owner preview (F-D): the row exists but is pending, and this browser
  // claims it. Metadata stays generic — the pending title/description
  // must not appear in the server payload for anyone.
  if (!item) {
    if (ownerPreviewClaimed(params.id)) {
      return {
        title: 'Your listing preview — Brikflo',
        description: 'Preview of your property listing while it is under review.',
        robots: { index: false, follow: false },
      };
    }
    notFound();
  }
  const verb = item.listingType === 'Rent' ? 'for Rent' : item.listingType === 'PG' ? 'PG' : item.listingType === 'Plot' ? 'for Sale' : item.listingType === 'Commercial' ? 'for Sale' : 'for Sale';
  return pageMetadata({
    title: `${item.title} in ${item.locality}, ${item.city} ${verb} — ${item.priceLabel}`,
    description: `${item.title} in ${item.locality}, ${item.city} — ${item.bhk > 0 ? `${item.bhk} BHK, ` : ''}${item.area ? `${item.area.toLocaleString('en-IN')} sq.ft, ` : ''}${item.priceLabel}${item.listingType === 'Rent' ? ' per month' : ''}. ${item.desc ? item.desc.slice(0, 120) : 'View photos, amenities and details on Brikflo.'}`,
    path: `/properties/${item.id}`,
    keywords: [`${item.type} in ${item.locality}`, `property in ${item.locality} ${item.city}`, `${item.bhk > 0 ? `${item.bhk} BHK ` : ''}${item.listingType === 'Rent' ? 'rent' : 'sale'} ${item.city}`],
    ogImage: item.img || undefined,
  });
}

export default async function PropertyPage({ params, searchParams }: { params: { id: string }; searchParams?: { status?: string } }) {
  const includeAll = searchParams?.status === 'all';
  const fetched = await fetchItem(params.id, includeAll);
  const item: ApiProperty | Property | null = fetched === 'unavailable'
    ? PROPERTIES.find((x) => x.id === params.id) ?? null
    : (fetched as ApiProperty | null);
  if (!item) {
    // Owner preview (F-D): the row exists but is pending, so the API
    // 404s it — yet this browser posted it. Render the client detail
    // with NO item: it mounts from the owner's local mirror only.
    // Anonymous visitors (no claim cookie) still get a real 404, and
    // no pending-row data is in this server payload either way.
    if (ownerPreviewClaimed(params.id)) return <PropertyDetail params={params} preview />;
    notFound();
  }
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([
        { name: 'Properties', path: '/properties' },
        { name: `${item.locality}, ${item.city}`, path: `/localities/${encodeURIComponent(item.city)}/${encodeURIComponent(item.locality)}` },
        { name: item.title, path: `/properties/${item.id}` },
      ])} />
      <JsonLd data={realEstateListingJsonLd({
        id: item.id, title: item.title, desc: item.desc, price: item.price,
        priceLabel: item.priceLabel, city: item.city, locality: item.locality,
        bhk: item.bhk, baths: item.baths, area: item.area, type: item.type,
        listingType: item.listingType, img: item.img,
      })} />
      <PropertyDetail params={params} initialItem={item} />
    </>
  );
}
