'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { JsonLd, faqJsonLd } from '@/lib/seo';

interface VerifiedProject {
  id: string; state: string; district: string; taluka: string; locality: string;
  pincode: string | null; reraId: string; projectName: string; promoterName: string;
  projectType: string; status: string; registrationDate: string | null;
  proposedCompletion: string | null; totalUnits: number | null;
  source: string; sourceUrl: string | null; lastSyncedAt: string;
}

interface Counts {
  total: number;
  byState: { state: string; count: number }[];
  byDistrict: { state: string; district: string; count: number }[];
  byStatus: { status: string; count: number }[];
  byMetro: { metro: string; count: number }[];
}

const PAGE_SIZE = 12;

const VP_FAQS = [
  { q: 'What is a RERA-registered project?', a: 'A real estate project registered with the state Real Estate Regulatory Authority under the RERA Act, 2016. Registration means the promoter has filed the project details — including the promoter, layout, approvals and completion timeline — with the regulator.' },
  { q: 'What does Brikflo show for each project?', a: 'Only what the official state RERA record lists: the RERA number, promoter name, project type, status, registration date, proposed completion date, total units where listed, and the district, locality and PIN code. RERA records carry no sale price and no photos, so none are shown here.' },
  { q: 'How do I verify a project before paying anything?', a: 'Open the project page and use the \u201cVerify on official portal\u201d link to check the same RERA number on the official state portal. Never pay a booking amount on the basis of a listing alone.' },
  { q: 'Why can\u2019t I find a project here?', a: 'Brikflo syncs records from the state RERA portals’ published records, starting with the major metros. If a project is missing, it may not be in the synced set yet — check the official portal for that state directly.' },
];



function fmtDate(d: string | null): string {
  if (!d) return 'Not listed';
  const parsed = new Date(d.length === 10 ? `${d}T00:00:00` : d);
  if (Number.isNaN(parsed.getTime())) return d;
  return parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Neutral placeholder — a drawn building, never a photo claimed to be the project. */
/** Human label for a (lowercased) status value: "ongoing_extended" → "Ongoing extended". */
function formatStatus(s: string): string {
  const words = s.replace(/_/g, ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function ProjectTile() {
  return (
    <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-coral/10 text-coral" aria-hidden>
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <rect x="4" y="2" width="16" height="20" rx="2" /><path d="M9 22v-4h6v4" />
        <path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01" />
      </svg>
    </span>
  );
}

export default function VerifiedProjectsPage({
  initial,
  initialFilters,
}: {
  initial?: { counts: Counts | null; items: VerifiedProject[]; total: number; pageCount: number } | null;
  initialFilters?: { q: string; state: string; district: string };
}) {
  // SSR initial data (QA Round 7): the server page fetched the first
  // page + counts. These are initial state only — the effects below
  // still re-fetch for freshness.
  const [counts, setCounts] = useState<Counts | null>(initial?.counts ?? null);
  const [items, setItems] = useState<VerifiedProject[]>(initial?.items ?? []);
  const [total, setTotal] = useState(initial?.total ?? 0);
  const [pageCount, setPageCount] = useState(initial?.pageCount ?? 1);
  const [loading, setLoading] = useState(!initial);
  const [loadError, setLoadError] = useState('');
  const [q, setQ] = useState(initialFilters?.q ?? '');
  const [state, setState] = useState(initialFilters?.state ?? '');
  const [district, setDistrict] = useState(initialFilters?.district ?? '');
  const [locality, setLocality] = useState('');
  const [status, setStatus] = useState('');
  const [metro, setMetro] = useState('');
  const [page, setPage] = useState(1);

  // Deep links: /verified-projects?q=Baner or ?district=Pune pre-fill the
  // filters (same pattern as the properties page reading ?city=).
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('q')) setQ(sp.get('q') || '');
    if (sp.get('district')) setDistrict(sp.get('district') || '');
    if (sp.get('state')) setState(sp.get('state') || '');
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/verified-projects/counts', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => { if (!cancelled) setCounts(d); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // The mount fetch must not flash "Loading…" over SSR data: the first
  // fetch after mount keeps the server-rendered list visible and only
  // swaps in fresher rows when they arrive. Later fetches (filter or
  // page changes) show the loading state as before.
  const skipLoadingOnce = useRef(Boolean(initial));
  useEffect(() => {
    let cancelled = false;
    const skipLoading = skipLoadingOnce.current;
    skipLoadingOnce.current = false;
    if (!skipLoading) setLoading(true);
    setLoadError('');
    const sp = new URLSearchParams();
    if (q.trim()) sp.set('q', q.trim());
    if (state) sp.set('state', state);
    if (district) sp.set('district', district);
    if (locality.trim()) sp.set('locality', locality.trim());
    if (status) sp.set('status', status);
    if (metro) sp.set('metro', metro);
    sp.set('page', String(page));
    sp.set('limit', String(PAGE_SIZE));
    fetch(`/api/verified-projects?${sp.toString()}`, { cache: 'no-store' })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (cancelled) return;
        if (!ok) { setLoadError(d.error || 'Could not load verified projects.'); setItems([]); setTotal(0); setPageCount(1); return; }
        setItems(d.items ?? []);
        setTotal(d.total ?? 0);
        setPageCount(d.pageCount ?? 1);
      })
      .catch(() => { if (!cancelled) setLoadError('Could not load verified projects. Please try again.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [q, state, district, locality, status, metro, page]);

  // Back to page 1 whenever a filter changes.
  useEffect(() => { setPage(1); }, [q, state, district, locality, status, metro]);

  const districtsForState = useMemo(
    () => (counts?.byDistrict ?? []).filter((d) => !state || d.state === state),
    [counts, state],
  );
  const activeFilters = [
    ...(q.trim() ? [{ key: 'q', label: `"${q.trim()}"`, clear: () => setQ('') }] : []),
    ...(metro ? [{ key: 'metro', label: metro, clear: () => setMetro('') }] : []),
    ...(state ? [{ key: 'state', label: state, clear: () => { setState(''); setDistrict(''); } }] : []),
    ...(district ? [{ key: 'district', label: district, clear: () => setDistrict('') }] : []),
    ...(locality.trim() ? [{ key: 'locality', label: locality.trim(), clear: () => setLocality('') }] : []),
    ...(status ? [{ key: 'status', label: formatStatus(status), clear: () => setStatus('') }] : []),
  ];
  const clearAll = () => { setQ(''); setState(''); setDistrict(''); setLocality(''); setStatus(''); setMetro(''); };

  const pageNumbers = useMemo(() => {
    if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1);
    const start = Math.max(1, Math.min(page - 3, pageCount - 6));
    return Array.from({ length: 7 }, (_, i) => start + i);
  }, [page, pageCount]);

  const sel = 'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-medium text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25';

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-10">
      <Link href="/" className="text-sm font-bold text-dim hover:text-coral">← Back to Home</Link>
      <h1 className="mt-3 font-display text-3xl font-extrabold text-text">Verified RERA Projects</h1>
      <p className="mt-2 max-w-3xl text-[15px] text-dim">
        Real project registrations from official state RERA portals — project name, promoter,
        RERA number, status and dates. These are registration records, not homes for sale:
        RERA records list no sale price and no photos, so none are shown here.
      </p>

      {counts && counts.total > 0 && (
        <div className="mt-6">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-dim">Browse by metro city</p>
          <div className="flex flex-wrap gap-2">
            {counts.byMetro.map((m) => (
              <button key={m.metro} type="button" onClick={() => { setMetro(metro === m.metro ? '' : m.metro); setState(''); setDistrict(''); }}
                aria-pressed={metro === m.metro}
                className={`rounded-full px-3.5 py-2 text-[13px] font-bold ${metro === m.metro ? 'bg-navy text-white' : 'bg-white text-dim hover:bg-surface2 hover:text-text'}`}>
                {m.metro} <span className={metro === m.metro ? 'text-white/70' : 'text-faint'}>({m.count.toLocaleString('en-IN')})</span>
              </button>
            ))}
          </div>
          <p className="mb-2 mt-5 text-[11px] font-bold uppercase tracking-wider text-dim">Browse by state</p>
          <div className="flex flex-wrap gap-2">
            {counts.byState.map((s) => (
              <button key={s.state} type="button" onClick={() => { setState(s.state); setDistrict(''); setMetro(''); }}
                aria-pressed={state === s.state}
                className={`rounded-full px-3.5 py-2 text-[13px] font-bold ${state === s.state ? 'bg-navy text-white' : 'bg-white text-dim hover:bg-surface2 hover:text-text'}`}>
                {s.state} <span className={state === s.state ? 'text-white/70' : 'text-faint'}>({s.count.toLocaleString('en-IN')})</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6 flex flex-col gap-5 lg:flex-row">
        <aside className="bf-card shrink-0 rounded-2xl p-4 lg:sticky lg:top-24 lg:h-fit lg:w-[260px]">
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="vp-q">Search project or promoter</label>
              <input id="vp-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Project, promoter or RERA no…" className={sel} autoComplete="off" />
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="vp-state">State</label>
              <select id="vp-state" className={sel} value={state} onChange={(e) => { setState(e.target.value); setDistrict(''); setMetro(''); }}>
                <option value="">All states</option>
                {(counts?.byState ?? []).map((s) => <option key={s.state} value={s.state}>{s.state} ({s.count.toLocaleString('en-IN')})</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="vp-district">District</label>
              <select id="vp-district" className={sel} value={district} onChange={(e) => setDistrict(e.target.value)}>
                <option value="">All districts</option>
                {districtsForState.map((d) => <option key={`${d.state}-${d.district}`} value={d.district}>{d.district} ({d.count.toLocaleString('en-IN')})</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="vp-locality">Locality</label>
              <input id="vp-locality" value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="e.g. Andheri West" className={sel} autoComplete="off" />
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="vp-status">Status</label>
              <select id="vp-status" className={sel} value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="">All statuses</option>
                {(counts?.byStatus ?? []).map((s) => <option key={s.status} value={s.status}>{formatStatus(s.status)} ({s.count.toLocaleString('en-IN')})</option>)}
              </select>
            </div>
            {activeFilters.length > 0 && (
              <button onClick={clearAll} className="w-full rounded-xl border border-line px-3 py-2.5 text-sm font-bold text-text hover:border-coral hover:text-coral">
                Clear all filters ({activeFilters.length})
              </button>
            )}
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <p className="text-sm text-dim">
            {loading ? 'Loading…' : `${total.toLocaleString('en-IN')} verified project${total !== 1 ? 's' : ''}${pageCount > 1 ? ` · page ${page} of ${pageCount}` : ''}`}
          </p>

          {activeFilters.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2" aria-label="Active filters">
              {activeFilters.map((c) => (
                <button key={c.key} onClick={c.clear} title={`Remove filter: ${c.label}`} className="rounded-full bg-navy px-3 py-1 text-xs font-bold text-white hover:bg-coral">
                  {c.label} ✕
                </button>
              ))}
              <button onClick={clearAll} className="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-dim hover:text-coral">Clear all</button>
            </div>
          )}

          {loadError && <p className="mt-4 rounded-2xl bg-red-50 p-4 text-sm text-red-800">{loadError}</p>}

          {!loading && !loadError && items.length === 0 && (
            <p className="mt-4 rounded-2xl bg-bgsoft p-8 text-center text-dim">
              {total === 0 && !q && !state && !district && !locality && !status
                ? 'No verified projects imported yet — RERA records are being added, starting with the major metros. Check back soon.'
                : 'No verified projects match these filters. Try clearing a filter.'}
            </p>
          )}

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {items.map((p) => (
              <Link key={p.id} href={`/verified-projects/${encodeURIComponent(p.id)}`} className="bf-card bf-lift flex min-w-0 gap-4 rounded-2xl p-4">
                <ProjectTile />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="min-w-0 flex-1 truncate font-display text-[16px] font-bold text-text">{p.projectName}</h2>
                    {p.status && <span className="shrink-0 rounded-full bg-surface2 px-2.5 py-1 text-[11px] font-bold text-dim">{p.status}</span>}
                  </div>
                  <p className="mt-0.5 truncate text-sm text-dim">{p.promoterName || 'Promoter not listed'}</p>
                  <p className="mt-1 text-[13px] font-semibold text-coral">RERA: {p.reraId}</p>
                  <p className="mt-1 text-[13px] text-dim">
                    {[p.locality, p.district, p.state].filter(Boolean).join(', ')}
                    {p.pincode ? ` · ${p.pincode}` : ''}
                  </p>
                  <p className="mt-1 text-xs text-faint">
                    {p.projectType || 'Type not listed'} · Registered {fmtDate(p.registrationDate)}
                  </p>
                </div>
              </Link>
            ))}
          </div>

          {pageCount > 1 && (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              <button disabled={page === 1} onClick={() => setPage(page - 1)} className="rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-bold disabled:opacity-40">← Prev</button>
              {pageNumbers.map((n) => (
                <button key={n} onClick={() => setPage(n)} aria-current={page === n ? 'page' : undefined} className={`rounded-xl px-3.5 py-2 text-sm font-bold ${page === n ? 'bg-navy text-white' : 'border border-line bg-white text-dim hover:text-text'}`}>{n}</button>
              ))}
              <button disabled={page === pageCount} onClick={() => setPage(page + 1)} className="rounded-xl border border-line bg-white px-3.5 py-2 text-sm font-bold disabled:opacity-40">Next →</button>
            </div>
          )}
          <section className="mt-10">
            <h2 className="text-xl font-bold">Frequently asked questions</h2>
            <div className="mt-4 space-y-4">
              {VP_FAQS.map((f) => (
                <details key={f.q} className="bf-card rounded-2xl p-5">
                  <summary className="cursor-pointer font-semibold">{f.q}</summary>
                  <p className="mt-2 text-sm leading-relaxed text-dim">{f.a}</p>
                </details>
              ))}
            </div>
            <JsonLd data={faqJsonLd(VP_FAQS)} />
          </section>
          <p className="mt-6 text-xs text-faint">
            Source: official state RERA portals. Records show registration details only — no prices,
            no photos, no availability. Always verify a project on the official portal before paying anything.
          </p>
        </div>
      </div>
    </div>
  );
}
