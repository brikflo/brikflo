import { headers } from 'next/headers';
import Link from 'next/link';
import { notFound } from 'next/navigation';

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

/** Only render the outbound link when source_url is a real http(s) URL. */
function safePortalUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

export default async function VerifiedProjectPage({ params }: { params: { id: string } }) {
  const fetched = await fetchItem(params.id);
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
  const portalUrl = safePortalUrl(p.sourceUrl);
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
      </div>
    </div>
  );
}
