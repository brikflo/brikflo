import { headers } from 'next/headers';
import Link from 'next/link';
import type { RentomojoListing } from '@/lib/rentomojo';
import { RentomojoBrowser } from '@/components/rentomojo/RentomojoBrowser';
import { RentomojoDisclosure } from '@/components/rentomojo/RentomojoDisclosure';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Rent Furniture & Appliances — Brikflo x Rentomojo',
  description:
    'Rent sofas, beds, TVs, fridges, washing machines and full home packages by the month via Rentomojo. Free delivery, installation and maintenance. Prices indicative.',
};

/** Server-side fetch of the live Rentomojo catalogue (Neon-backed API),
 * cache: 'no-store' per repo convention. Returns [] when the API is
 * unreachable so the page degrades to an empty state, not a crash. */
async function fetchListings(): Promise<RentomojoListing[]> {
  try {
    const h = headers();
    const host = h.get('host') || 'localhost:3200';
    const proto = h.get('x-forwarded-proto') || 'http';
    const res = await fetch(`${proto}://${host}/api/rentomojo`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json().catch(() => ({}));
    const items = (data as { items?: unknown }).items;
    return Array.isArray(items) ? (items as RentomojoListing[]) : [];
  } catch {
    return [];
  }
}

export default async function RentomojoPage() {
  const items = await fetchListings();
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/marketplace" className="text-sm font-bold text-dim hover:text-coral">← Back to Marketplace</Link>
      <h1 className="mt-3 font-display text-3xl font-extrabold text-text">Rent furniture &amp; appliances</h1>
      <p className="mt-1 max-w-2xl text-[15px] text-dim">
        Furnish your home by the month — sofas, beds, TVs, fridges, washing machines and full home packages,
        rented via Rentomojo with free delivery, installation and maintenance.
      </p>

      <div className="mt-4 grid gap-3 rounded-2xl border border-line bg-bgsoft p-4 text-[13.5px] text-dim sm:grid-cols-2 lg:grid-cols-4">
        <p><span className="font-bold text-text">Tenures 3–36 months</span><br />Minimum 3 months, flexible upgrades</p>
        <p><span className="font-bold text-text">100% refundable deposit</span><br />About 1 month&apos;s rent, returned in full</p>
        <p><span className="font-bold text-text">Free delivery &amp; installation</span><br />Plus free maintenance while you rent</p>
        <p><span className="font-bold text-text">Free relocation</span><br />Move cities and take your furniture along</p>
      </div>

      {items.length === 0 ? (
        <p className="mt-8 rounded-2xl bg-bgsoft p-8 text-center text-dim">
          Rentals are unavailable right now — please check back soon.
        </p>
      ) : (
        <RentomojoBrowser items={items} />
      )}

      <RentomojoDisclosure className="mt-8 border-t border-line pt-4" />
    </div>
  );
}
