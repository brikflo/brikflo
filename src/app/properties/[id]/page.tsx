import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { PROPERTIES, type Property } from '@/lib/data';
import type { ApiProperty } from '@/lib/api';
import PropertyDetail from './Detail';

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

export default async function PropertyPage({ params, searchParams }: { params: { id: string }; searchParams?: { status?: string } }) {
  const includeAll = searchParams?.status === 'all';
  const fetched = await fetchItem(params.id, includeAll);
  const item: ApiProperty | Property | null = fetched === 'unavailable'
    ? PROPERTIES.find((x) => x.id === params.id) ?? null
    : (fetched as ApiProperty | null);
  if (!item) notFound();
  return <PropertyDetail params={params} initialItem={item} />;
}
