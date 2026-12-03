import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { inr } from '@/lib/data';
import { getRentomojoUrl, fromRent, RENTOMOJO_CATEGORY_LABELS, type RentomojoListing } from '@/lib/rentomojo';
import { rentomojoImage } from '@/components/rentomojo/fallbackImages';
import { TenureSelector } from '@/components/rentomojo/TenureSelector';
import { RentomojoDisclosure } from '@/components/rentomojo/RentomojoDisclosure';

export const dynamic = 'force-dynamic';

// Server-side lookup so an unknown slug returns a real HTTP 404 instead of
// a 200 with a "Loading…" shell. A 404 from the API is definitive.
async function fetchItem(slug: string): Promise<RentomojoListing | null | 'unavailable'> {
  try {
    const h = headers();
    const host = h.get('host') || 'localhost:3200';
    const proto = h.get('x-forwarded-proto') || 'http';
    const res = await fetch(`${proto}://${host}/api/rentomojo/${encodeURIComponent(slug)}`, {
      cache: 'no-store',
    });
    if (res.status === 404) return null;
    if (!res.ok) return 'unavailable';
    const data = await res.json().catch(() => ({}));
    return (data as { item?: RentomojoListing | null }).item ?? null;
  } catch {
    return 'unavailable';
  }
}

// Saved affiliate template (public config endpoint). Null when none is
// saved or the config is unreachable — the link then falls back to the
// env var, the listing URL, or the Rentomojo homepage (see getRentomojoUrl).
async function fetchTemplate(): Promise<string | null> {
  try {
    const h = headers();
    const host = h.get('host') || 'localhost:3200';
    const proto = h.get('x-forwarded-proto') || 'http';
    const res = await fetch(`${proto}://${host}/api/rentomojo/config`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json().catch(() => ({}));
    const t = (data as { template?: unknown }).template;
    return typeof t === 'string' && t.trim() !== '' ? t : null;
  } catch {
    return null;
  }
}

const SERVICE_NOTES = [
  { title: 'Free delivery & installation', body: 'Rentomojo delivers and installs at no extra cost.' },
  { title: 'Free maintenance', body: 'Repairs and upkeep are covered while you rent.' },
  { title: 'Free relocation', body: 'Moving cities? Rentomojo relocates your rented furniture free.' },
  { title: '100% refundable deposit', body: 'About 1 month\u2019s rent, returned in full when you return the item.' },
  { title: 'Flexible tenures', body: 'Rent for 3 to 36 months — upgrade, swap or return as plans change.' },
];

export default async function RentomojoDetailPage({ params }: { params: { slug: string } }) {
  const fetched = await fetchItem(params.slug);
  if (fetched === null) notFound();
  if (fetched === 'unavailable') {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
        <Link href="/marketplace/rentomojo" className="text-sm font-bold text-dim hover:text-coral">← Back to Rentals</Link>
        <p className="mt-8 rounded-2xl bg-bgsoft p-8 text-center text-dim">
          This rental could not be loaded right now — please try again shortly.
        </p>
      </div>
    );
  }
  const item = fetched;
  const template = await fetchTemplate();
  // Single source of truth for the "from" price (see fromRent).
  const from = fromRent(item);
  const cities = item.cities ?? [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/marketplace/rentomojo" className="text-sm font-bold text-dim hover:text-coral">← Back to Rentals</Link>

      <div className="mt-4 grid gap-8 lg:grid-cols-2">
        <div>
          <div className="bf-card overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={rentomojoImage(item)} alt={item.title} className="aspect-[4/3] w-full object-cover" />
          </div>
          <RentomojoDisclosure className="mt-4" />
        </div>

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-navy px-2.5 py-1 text-[11px] font-bold text-white">
              {RENTOMOJO_CATEGORY_LABELS[item.category]}
            </span>
            {item.subcategory && (
              <span className="rounded-full bg-surface2 px-2.5 py-1 text-[11px] font-bold text-dim">{item.subcategory}</span>
            )}
            <span className="rounded-full bg-coral px-2.5 py-1 text-[11px] font-bold text-white">For rent via Rentomojo</span>
          </div>

          <h1 className="mt-3 font-display text-3xl font-extrabold text-text">{item.title}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-dim">{item.description}</p>

          <p className="mt-4 font-display text-2xl font-extrabold text-text">
            from {inr(from.rent)} <span className="font-sans text-sm font-semibold text-dim">/month</span>
          </p>
          <p className="text-[12px] font-semibold text-coral">Indicative rent{from.tenure ? ` · ${from.tenure}-month plan` : ''} — final price confirmed on Rentomojo</p>

          <div className="mt-6">
            <TenureSelector listing={item} />
          </div>

          {cities.length > 0 && (
            <div className="mt-6">
              <p className="text-sm font-bold text-text">Available in</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {cities.map((c) => (
                  <span key={c} className="rounded-full bg-surface2 px-3 py-1.5 text-[12.5px] font-medium text-dim">{c}</span>
                ))}
              </div>
            </div>
          )}

          <a
            href={getRentomojoUrl(item, template)}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="bf-btn-3d mt-6 block rounded-xl px-6 py-3.5 text-center text-base font-bold text-white"
          >
            Rent on Rentomojo →
          </a>
          <p className="mt-2 text-center text-xs text-faint">
            You&apos;ll complete the rental on rentomojo.com. Brikflo may earn a commission if you rent through our link.
          </p>
        </div>
      </div>

      <div className="mt-10">
        <h2 className="font-display text-xl font-extrabold text-text">What&apos;s included</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICE_NOTES.map((n) => (
            <div key={n.title} className="bf-card bf-lift p-4">
              <p className="font-display text-[15px] font-bold text-text">{n.title}</p>
              <p className="mt-1 text-[13.5px] leading-relaxed text-dim">{n.body}</p>
            </div>
          ))}
          <div className="bf-card bf-lift p-4">
            <p className="font-display text-[15px] font-bold text-text">Minimum tenure 3 months</p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-dim">
              Rent for as little as 3 months, up to 36 months, with the monthly rent confirmed on Rentomojo.
            </p>
          </div>
        </div>
      </div>

      <RentomojoDisclosure className="mt-8 border-t border-line pt-4" />
    </div>
  );
}
