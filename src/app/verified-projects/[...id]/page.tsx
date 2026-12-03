import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { ALL_CITIES } from '@/lib/locations';
import { JsonLd, breadcrumbJsonLd, pageMetadata } from '@/lib/seo';

export const dynamic = 'force-dynamic';

interface VerifiedProject {
  id: string; state: string; district: string; taluka: string; locality: string;
  pincode: string | null; reraId: string; projectName: string; promoterName: string;
  projectType: string; status: string; registrationDate: string | null;
  proposedCompletion: string | null; totalUnits: number | null;
  source: string; sourceUrl: string | null; lastSyncedAt: string;
}

// Server-side lookup so an unknown id returns a real HTTP 404 instead of
// a 200 with a "Loading…" shell. A 404 from the API is definitive.
async function fetchItem(id: string): Promise<VerifiedProject | null | 'unavailable'> {
  try {
    const h = headers();
    const host = h.get('host') || 'localhost:3200';
    const proto = h.get('x-forwarded-proto') || 'http';
    const res = await fetch(`${proto}://${host}/api/verified-projects/${encodeURIComponent(id)}`, {
      cache: 'no-store',
    });
    if (res.status === 404) return null;
    if (!res.ok) return 'unavailable';
    const data = await res.json().catch(() => ({}));
    return (data as { item?: VerifiedProject }).item ?? null;
  } catch {
    return 'unavailable';
  }
}

function fmtDate(d: string | null): string {
  if (!d) return 'Not listed';
  const parsed = new Date(d.length === 10 ? `${d}T00:00:00` : d);
  if (Number.isNaN(parsed.getTime())) return d;
  return parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function fmtSynced(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Official state RERA portals, by state code. The "Verify on official
 * portal" button must go to the OFFICIAL portal for the project's state —
 * never to the third-party mirror the record was synced from (askrera /
 * upreratracker). A state with no portal listed here gets no link rather
 * than a mirror link. Search the RERA number shown on this page once there.
 */
const OFFICIAL_RERA_PORTALS: Record<string, string> = {
  MH: 'https://maharera.mahaonline.gov.in/',
  UP: 'https://www.up-rera.in/',
  HR: 'https://haryanarera.gov.in/',
  GJ: 'https://gujrera.gujarat.gov.in/',
};

function officialPortalUrl(state: string): string | null {
  return OFFICIAL_RERA_PORTALS[(state || '').toUpperCase()] ?? null;
}

async function fetchSimilar(district: string, selfId: string): Promise<VerifiedProject[]> {
  if (!district) return [];
  try {
    const h = headers();
    const host = h.get('host') || 'localhost:3200';
    const proto = h.get('x-forwarded-proto') || 'http';
    const res = await fetch(
      `${proto}://${host}/api/verified-projects?district=${encodeURIComponent(district)}&limit=7&sort=name`,
      { cache: 'no-store' },
    );
    if (!res.ok) return [];
    const d = (await res.json()) as { items?: VerifiedProject[] };
    return (d.items ?? []).filter((x) => x.id !== selfId).slice(0, 6);
  } catch {
    return [];
  }
}

// The id is a RERA number, and RERA numbers contain '/' and spaces
// (UP 'UPRERAPRJ438937/04/2026', HR '232 OF 2017', GJ 'PR/GJ/...').
// Links therefore carry it percent-encoded, and a plain [id] segment
// cannot match a literal '/' at all, so this is a catch-all route: a
// request may arrive as one encoded segment or as several literal
// segments, and both must resolve to the same DB id. Next also hands
// params to the page still percent-encoded ('%20' / '%2F' intact), so
// decode exactly once before re-encoding for the API call — encoding
// the raw param double-encodes ('%2520') and the API 404s (this was
// the live bug: MH ids, with no special chars, worked; UP/HR/GJ 404d).
function resolveId(params: { id: string | string[] }): string {
  const raw = Array.isArray(params.id) ? params.id.join('/') : params.id;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export async function generateMetadata({ params }: { params: { id: string | string[] } }): Promise<Metadata> {
  const id = resolveId(params);
  const fetched = await fetchItem(id);
  // Real 404 for an unknown id (see city hub note). An 'unavailable' fetch
  // (API down) still renders the retry state instead of a 404.
  if (fetched === null) notFound();
  if (fetched === 'unavailable') {
    return pageMetadata({
      title: 'RERA project — Brikflo',
      description: 'This RERA-registered project record could not be loaded right now.',
      path: `/verified-projects/${encodeURIComponent(id)}`,
    });
  }
  const place = [fetched.locality, fetched.district].filter(Boolean).join(', ') || fetched.state;
  return pageMetadata({
    title: `${fetched.projectName}, ${place} — ${fetched.reraId}`,
    description: `RERA registration record for ${fetched.projectName} in ${place}: RERA number ${fetched.reraId}, promoter ${fetched.promoterName || 'not listed'}, status ${fetched.status || 'not listed'}. Verify on the official portal before paying anything.`,
    path: `/verified-projects/${encodeURIComponent(fetched.id)}`,
    keywords: [`${fetched.projectName} RERA`, `${fetched.reraId}`, `RERA projects ${fetched.district}`, 'check RERA number'],
  });
}

export default async function VerifiedProjectPage({ params }: { params: { id: string | string[] } }) {
  const fetched = await fetchItem(resolveId(params));
  if (fetched === null) notFound();
  if (fetched === 'unavailable') {
    return (
      <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
        <Link href="/verified-projects" className="text-sm font-bold text-dim hover:text-coral">← All verified projects</Link>
        <p className="mt-8 rounded-2xl bg-bgsoft p-8 text-center text-dim">This project could not be loaded right now. Please try again.</p>
      </div>
    );
  }
  const p = fetched;
  const portalUrl = officialPortalUrl(p.state);
  const similar = await fetchSimilar(p.district, p.id);
  // A locality page needs a real city. Only link it when the district is a
  // known city name; otherwise the district filter on the index is the link.
  const localityCity = p.locality && ALL_CITIES.includes(p.district) ? p.district : null;
  const rows: { label: string; value: string }[] = [
    { label: 'RERA number', value: p.reraId },
    { label: 'Promoter', value: p.promoterName || 'Not listed' },
    { label: 'Project type', value: p.projectType || 'Not listed' },
    { label: 'Status', value: p.status || 'Not listed' },
    { label: 'Registration date', value: fmtDate(p.registrationDate) },
    { label: 'Proposed completion', value: fmtDate(p.proposedCompletion) },
    { label: 'Total units', value: p.totalUnits != null ? p.totalUnits.toLocaleString('en-IN') : 'Not listed' },
    { label: 'State', value: p.state },
    { label: 'District', value: p.district || 'Not listed' },
    { label: 'Taluka', value: p.taluka || 'Not listed' },
    { label: 'Locality', value: p.locality || 'Not listed' },
    { label: 'Pincode', value: p.pincode || 'Not listed' },
    { label: 'Source', value: p.source || 'Official state RERA portal' },
    { label: 'Last synced', value: fmtSynced(p.lastSyncedAt) },
  ];

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:py-10">
      <JsonLd data={breadcrumbJsonLd([
        { name: 'Verified projects', path: '/verified-projects' },
        { name: p.projectName, path: `/verified-projects/${encodeURIComponent(p.id)}` },
      ])} />
      <Link href="/verified-projects" className="text-sm font-bold text-dim hover:text-coral">← All verified projects</Link>

      <div className="bf-card mt-4 rounded-2xl p-5 sm:p-8">
        <div className="flex flex-wrap items-start gap-4">
          <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-coral/10 text-coral" aria-hidden>
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <rect x="4" y="2" width="16" height="20" rx="2" /><path d="M9 22v-4h6v4" />
              <path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01" />
            </svg>
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl font-extrabold text-text sm:text-3xl">{p.projectName}</h1>
            <p className="mt-1 text-[15px] text-dim">{p.promoterName || 'Promoter not listed'}</p>
            <p className="mt-1 text-sm text-dim">
              {[p.locality, p.district, p.state].filter(Boolean).join(', ')}
              {p.pincode ? ` · ${p.pincode}` : ''}
            </p>
            {p.status && (
              <span className="mt-3 inline-block rounded-full bg-surface2 px-3 py-1 text-xs font-bold text-dim">{p.status}</span>
            )}
          </div>
        </div>

        <p className="mt-5 rounded-xl bg-bgsoft p-3 text-[13px] text-dim">
          This is a registration record from {p.source || 'the official state RERA portal'} — not a
          home for sale. RERA records list no sale price and no photos, so none are shown here.
        </p>

        <dl className="mt-5 divide-y divide-line">
          {rows.map((r) => (
            <div key={r.label} className="grid grid-cols-[160px_1fr] gap-3 py-3 sm:grid-cols-[220px_1fr]">
              <dt className="text-sm font-bold text-dim">{r.label}</dt>
              <dd className="text-sm font-medium text-text">{r.value}</dd>
            </div>
          ))}
        </dl>

        {portalUrl ? (
          <a href={portalUrl} target="_blank" rel="noopener noreferrer"
            className="bf-btn-3d mt-5 inline-block rounded-xl px-5 py-3 text-sm font-bold text-white">
            Verify on official portal ↗
          </a>
        ) : (
          <p className="mt-5 text-sm text-faint">No official portal link was recorded for this project.</p>
        )}
        <p className="mt-3 text-xs text-faint">
          Record id {p.id} · last synced {fmtSynced(p.lastSyncedAt)} · always verify on the
          official portal before paying anything.
        </p>

        <div className="mt-6 rounded-xl bg-bgsoft p-4">
          <h2 className="text-base font-bold">About this RERA record</h2>
          <p className="mt-2 text-sm leading-relaxed text-dim">
            This page shows the registration record for {p.projectName} as synced from{' '}
            {p.source || 'the official state RERA portal'} on {fmtSynced(p.lastSyncedAt)}. A RERA
            record lists registration details only — the RERA number, promoter, status, registration
            date{p.proposedCompletion ? ', proposed completion date' : ''} and total units where the
            portal lists them. It is not a home for sale: there is no sale price, no photos and no
            availability here, and Brikflo does not sell this project. Before paying any booking
            amount, check the same RERA number {p.reraId} on the official portal.
          </p>
          <p className="mt-3 text-sm">
            {localityCity && (
              <>
                <Link href={`/localities/${encodeURIComponent(localityCity)}/${encodeURIComponent(p.locality)}`} className="font-semibold text-coral hover:underline">
                  Properties in {p.locality}, {localityCity} →
                </Link>
                {' · '}
              </>
            )}
            <Link href={`/verified-projects?district=${encodeURIComponent(p.district)}`} className="font-semibold text-coral hover:underline">
              More RERA projects in {p.district || p.state} →
            </Link>
            {' · '}
            <Link href="/verified-projects" className="font-semibold text-coral hover:underline">All verified projects →</Link>
          </p>
        </div>

        {similar.length > 0 && (
          <div className="mt-6">
            <h2 className="text-base font-bold">Similar RERA projects in {p.district}</h2>
            <ul className="mt-3 space-y-2">
              {similar.map((x) => (
                <li key={x.id}>
                  <Link href={`/verified-projects/${encodeURIComponent(x.id)}`} className="block rounded-xl border border-line bg-white px-4 py-3 hover:bg-surface2">
                    <span className="font-semibold">{x.projectName}</span>
                    <span className="block text-sm text-dim">{x.promoterName || 'Promoter not listed'} · RERA {x.reraId}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
