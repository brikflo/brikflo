'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { adminHeaders, ApiError, getSettings, isAuthError, patchSettings } from '@/lib/api';
import {
  RENTOMOJO_AFFILIATE_ENV_VAR,
  RENTOMOJO_AFFILIATE_SETTINGS_KEY,
  RENTOMOJO_CATEGORIES,
  RENTOMOJO_CATEGORY_LABELS,
  RENTOMOJO_CITIES,
  RENTOMOJO_INDICATIVE_NOTE,
  RENTOMOJO_SUBCATEGORIES,
  TENURES,
  fromRent,
  getRentomojoUrl,
  isRentomojoCategory,
  validateRentByTenure,
  type RentomojoCategory,
  type RentomojoListing,
} from '@/lib/rentomojo';

// ---------------------------------------------------------------------------
// Rentomojo admin — shared CRUD UI.
//
// Used by the standalone page at /admin/rentomojo, and wired into the
// main admin portal as its "Rentomojo" tab:
//   import { RentomojoAdmin } from '@/components/admin/RentomojoAdmin';
//   {tab === 'Rentomojo' && <RentomojoAdmin onAuthFailed={authFailed} />}
// (Assumes the caller already gated on the admin passcode; a 401/503 from
// the API is reported back through onAuthFailed so the caller can sign
// the admin out, exactly like the main portal does.)
//
// API contract (Worker A — src/lib/rentomojo.ts is the source of truth for
// the listing shape; routes live under src/app/api/rentomojo):
//   GET    /api/rentomojo?status=all        -> { items, total } (admin header;
//                                              honours ?status=all|active|
//                                              paused via resolveStatusParam,
//                                              so paused listings DO appear
//                                              in this admin list)
//   POST   /api/rentomojo                   -> { item }  (admin header)
//   PATCH  /api/rentomojo/:slug             -> { item }  (admin header;
//                                              keyed by SLUG, and slug itself
//                                              is not updatable via PATCH)
//   DELETE /api/rentomojo/:slug             -> {}        (admin header)
// Bodies use the snake_case shape from RentomojoListing. Cities must be a
// subset of the 8 verified RENTOMOJO_CITIES (anything else is a 400), and
// an empty cities array is a 400 — so this form omits `cities` when none
// are ticked (POST defaults to all 8; PATCH keeps the current value).
// Blank optional URLs are omitted, never sent as '' (the server would
// store the empty string instead of its default). All rents are
// INDICATIVE — never presented as live Rentomojo prices.
// ---------------------------------------------------------------------------

const btn = 'rounded-lg border border-line px-3 py-1.5 text-xs font-bold text-text hover:border-coral hover:text-coral disabled:opacity-40';
const btnDanger = 'rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-40';
const btnPrimary = 'bf-btn-3d rounded-xl px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50';
const th = 'px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-faint';
const td = 'px-3 py-3 align-top text-sm text-text';
const inputCls = 'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25';
const labelCls = 'mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim';

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

/** Local-storage key for the affiliate-template draft (browser only). */
const TEMPLATE_DRAFT_KEY = 'brikflo-rentomojo-affiliate-template-draft';

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data as { error?: unknown } | null)?.error;
    throw new ApiError(res.status, typeof msg === 'string' && msg ? msg : `Request failed (${res.status})`);
  }
  return data as T;
}

const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

type FormState = {
  title: string;
  slug: string;
  category: RentomojoCategory;
  subcategory: string;
  description: string;
  monthlyRentFrom: string;
  rents: Record<string, string>;
  depositMonths: string;
  cities: string[];
  imageUrl: string;
  rentomojoUrl: string;
  sortOrder: string;
  isActive: boolean;
};

const emptyForm = (): FormState => ({
  title: '',
  slug: '',
  category: 'furniture',
  subcategory: '',
  description: '',
  monthlyRentFrom: '',
  rents: {},
  depositMonths: '1',
  cities: [...RENTOMOJO_CITIES],
  imageUrl: '',
  rentomojoUrl: '',
  sortOrder: '',
  isActive: true,
});

function formFromListing(l: RentomojoListing): FormState {
  const rents: Record<string, string> = {};
  for (const t of TENURES) {
    const v = l.rent_by_tenure?.[String(t)];
    if (typeof v === 'number' && v > 0) rents[String(t)] = String(v);
  }
  const known = l.cities.filter((c) => RENTOMOJO_CITIES.includes(c));
  return {
    title: l.title,
    slug: l.slug,
    category: l.category,
    subcategory: l.subcategory ?? '',
    description: l.description ?? '',
    monthlyRentFrom: String(l.monthly_rent_from),
    rents,
    depositMonths: String(l.deposit_months ?? 1),
    cities: known,
    imageUrl: l.image_url ?? '',
    rentomojoUrl: l.rentomojo_url ?? '',
    sortOrder: l.sort_order != null ? String(l.sort_order) : '',
    isActive: l.is_active,
  };
}

/** Build the API body from the form. Returns an error message, or null.
 * `original` is the listing being edited (undefined when creating).
 * Blank optional URLs are omitted, never sent as '' — the server stores a
 * sent '' verbatim instead of applying its default. On PATCH the slug is
 * not sent at all: it is the URL key and is not updatable via the API. */
function buildBody(f: FormState, original?: RentomojoListing): { body: Record<string, unknown> } | { error: string } {
  const title = f.title.trim();
  if (!title) return { error: 'Title is required.' };
  const slug = f.slug.trim() || slugify(title);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    return { error: 'Slug must be lowercase letters, numbers and hyphens only (e.g. queen-bed-with-mattress).' };
  }
  if (!isRentomojoCategory(f.category)) return { error: 'Pick a category.' };
  const monthlyRentFrom = Number(f.monthlyRentFrom);
  if (!Number.isInteger(monthlyRentFrom) || monthlyRentFrom <= 0) {
    return { error: 'Monthly rent (from) must be a positive whole number of rupees.' };
  }
  const rentByTenure: Record<string, number> = {};
  for (const t of TENURES) {
    const raw = (f.rents[String(t)] ?? '').trim();
    if (!raw) continue;
    const n = Number(raw);
    if (!Number.isInteger(n) || n <= 0) return { error: `Rent for ${t} months must be a positive whole number.` };
    rentByTenure[String(t)] = n;
  }
  const ladderErr = validateRentByTenure(rentByTenure);
  if (ladderErr) return { error: ladderErr };
  // One source of truth for the "from" price: when tenure rents are
  // given, the "from" rent must equal the lowest of them — otherwise the
  // public card would advertise a price no tenure actually offers.
  const tenureValues = Object.values(rentByTenure);
  if (tenureValues.length > 0) {
    const lowest = Math.min(...tenureValues);
    if (monthlyRentFrom !== lowest) {
      const tenure = Object.entries(rentByTenure).find(([, v]) => v === lowest)?.[0];
      return { error: `Monthly rent (from) must equal the lowest tenure rent — ₹${lowest.toLocaleString('en-IN')} for ${tenure} months. The "from" price shown everywhere is that lowest rent.` };
    }
  }
  const depositMonths = Number(f.depositMonths);
  if (!Number.isInteger(depositMonths) || depositMonths < 0 || depositMonths > 12) {
    return { error: 'Deposit must be a whole number of months between 0 and 12.' };
  }
  const cities = [...new Set(f.cities)];
  const sortOrder = f.sortOrder.trim() === '' ? undefined : Number(f.sortOrder);
  if (sortOrder !== undefined && (!Number.isInteger(sortOrder) || sortOrder < 0)) {
    return { error: 'Sort order must be a whole number (0 or more), or blank.' };
  }
  const imageUrl = f.imageUrl.trim();
  const rentomojoUrl = f.rentomojoUrl.trim();
  const body: Record<string, unknown> = {
    title,
    category: f.category,
    subcategory: f.subcategory.trim(),
    description: f.description.trim(),
    monthly_rent_from: monthlyRentFrom,
    rent_by_tenure: rentByTenure,
    deposit_months: depositMonths,
    ...(cities.length > 0 ? { cities } : {}),
    ...(sortOrder !== undefined ? { sort_order: sortOrder } : {}),
    is_active: f.isActive,
  };
  if (original === undefined) {
    // Create: slug is required; blank URLs are omitted so the server
    // applies its defaults (category Rentomojo URL, NULL image).
    body.slug = slug;
    if (imageUrl) body.image_url = imageUrl;
    if (rentomojoUrl) body.rentomojo_url = rentomojoUrl;
  } else {
    // Edit: slug is not updatable; a blank Rentomojo URL keeps the current
    // one; a blank image URL clears the image only when one was set.
    if (imageUrl) body.image_url = imageUrl;
    else if (original.image_url) body.image_url = null;
    if (rentomojoUrl) body.rentomojo_url = rentomojoUrl;
  }
  return { body };
}

export function RentomojoAdmin({ onAuthFailed }: { onAuthFailed: () => void }) {
  const [listings, setListings] = useState<RentomojoListing[] | null>(null);
  const [apiReady, setApiReady] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [noticeError, setNoticeError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [editingOriginal, setEditingOriginal] = useState<RentomojoListing | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formErr, setFormErr] = useState('');
  // Affiliate link template — saved to the server (settings row) when the
  // API answers; the browser-only draft is only a fallback for when the
  // API is unreachable (see the template section below).
  const [template, setTemplate] = useState('');
  const [templateSaved, setTemplateSaved] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiJson<{ items: RentomojoListing[] }>(
        '/api/rentomojo?status=all',
        { headers: adminHeaders() },
      );
      setListings(Array.isArray(data.items) ? data.items : []);
      setApiReady(true);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        // Worker A's routes have not landed yet — not an auth problem.
        setApiReady(false);
        setListings([]);
      } else if (isAuthError(err)) {
        onAuthFailed();
        return;
      } else {
        setApiReady(false);
        setListings([]);
        setNoticeError(true);
        setNotice(err instanceof Error ? `Could not load Rentomojo listings: ${err.message}` : 'Could not load Rentomojo listings.');
      }
    } finally {
      setLoading(false);
    }
  }, [onAuthFailed]);

  useEffect(() => {
    load();
    // Server-saved template first (PATCH /api/admin/settings); fall back
    // to the old browser-only draft when the server has none or is down.
    getSettings()
      .then((s) => {
        if (s.rentomojoAffiliateTemplate) { setTemplate(s.rentomojoAffiliateTemplate); return; }
        try { setTemplate(window.localStorage.getItem(TEMPLATE_DRAFT_KEY) ?? ''); } catch { /* localStorage unavailable */ }
      })
      .catch(() => {
        try { setTemplate(window.localStorage.getItem(TEMPLATE_DRAFT_KEY) ?? ''); } catch { /* localStorage unavailable */ }
      });
  }, [load]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      if (isAuthError(err)) { onAuthFailed(); return; }
      setNoticeError(true);
      setNotice(err instanceof Error ? `Failed: ${err.message}` : 'Failed: something went wrong. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const refresh = async (msg: string) => {
    setNoticeError(false);
    setNotice(msg);
    await load();
  };

  const openAdd = () => {
    setEditingSlug(null);
    setEditingOriginal(null);
    setForm(emptyForm());
    setFormErr('');
    setShowForm(true);
  };
  const openEdit = (l: RentomojoListing) => {
    setEditingSlug(l.slug);
    setEditingOriginal(l);
    setForm(formFromListing(l));
    setFormErr('');
    setShowForm(true);
  };

  const save = async () => {
    const built = buildBody(form, editingOriginal ?? undefined);
    if ('error' in built) { setFormErr(built.error); return; }
    setFormErr('');
    await run('save', async () => {
      if (editingSlug) {
        await apiJson(`/api/rentomojo/${encodeURIComponent(editingSlug)}`, {
          method: 'PATCH',
          body: JSON.stringify(built.body),
          headers: adminHeaders(),
        });
        setShowForm(false);
        await refresh(`"${form.title.trim()}" saved.`);
      } else {
        await apiJson('/api/rentomojo', {
          method: 'POST',
          body: JSON.stringify(built.body),
          headers: adminHeaders(),
        });
        setShowForm(false);
        await refresh(`"${form.title.trim()}" added — it is live on /marketplace/rentomojo when active.`);
      }
    });
  };

  const toggleActive = (l: RentomojoListing) =>
    run(`toggle-${l.slug}`, async () => {
      await apiJson(`/api/rentomojo/${encodeURIComponent(l.slug)}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !l.is_active }),
        headers: adminHeaders(),
      });
      await refresh(l.is_active ? `"${l.title}" paused — hidden from the public page.` : `"${l.title}" is live again.`);
    });

  const removeListing = (l: RentomojoListing) =>
    run(`del-${l.slug}`, async () => {
      await apiJson(`/api/rentomojo/${encodeURIComponent(l.slug)}`, {
        method: 'DELETE',
        headers: adminHeaders(),
      });
      await refresh(`"${l.title}" removed permanently.`);
    });

  // Saves the template to the server (settings.rentomojo_affiliate_template).
  // An empty template clears the stored one.
  const saveTemplate = async () => {
    setTemplateSaved(false);
    await run('template-save', async () => {
      await patchSettings({ rentomojoAffiliateTemplate: template.trim() });
      try { window.localStorage.removeItem(TEMPLATE_DRAFT_KEY); } catch { /* ignore */ }
      setTemplateSaved(true);
    });
  };

  const previewListing = listings && listings.length > 0 ? listings[0] : null;
  const previewUrl = previewListing && template.trim()
    ? getRentomojoUrl(previewListing, template.trim())
    : null;

  const activeCount = listings?.filter((l) => l.is_active).length ?? 0;

  return (
    <div>
      {apiReady === false && (
        <p className="rounded-xl bg-amber-50 p-3 text-[13px] leading-relaxed text-amber-900">
          The Rentomojo API (<code>/api/rentomojo</code>) is not answering yet — the routes are not deployed, or
          the <code>rentomojo_listings</code> table has not been created in the database. This page is ready,
          but adding, editing, pausing or deleting is disabled until the API answers. The affiliate template
          below also needs the API — it saves to the server once the API is back.
        </p>
      )}

      {notice && (
        <p className={`bf-fade-up mt-3 rounded-xl p-3 text-sm font-medium ${noticeError ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-800'}`}>{notice}</p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-text">Rentomojo listings</h2>
          <p className="mt-0.5 text-[13px] text-dim">
            {loading ? 'Loading…' : `${listings?.length ?? 0} listing${(listings?.length ?? 0) === 1 ? '' : 's'} · ${activeCount} active · ${RENTOMOJO_INDICATIVE_NOTE}`}
          </p>
        </div>
        <button onClick={openAdd} disabled={apiReady === false} className={btnPrimary}>
          + Add Rentomojo listing
        </button>
      </div>

      {showForm && (
        <div className="bf-card mt-4 rounded-2xl p-5">
          <h3 className="font-semibold text-text">{editingSlug ? 'Edit listing' : 'New Rentomojo listing'}</h3>
          <p className="mt-1 text-[13px] leading-relaxed text-dim">
            All rents are <strong>indicative only</strong> — the public page labels them as such and the
            visitor confirms the live price on Rentomojo. No Rentomojo content is copied here: titles and
            descriptions are written by us, and the image must be our own photo or a licensed stock photo —
            never a scraped Rentomojo photo.
          </p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelCls} htmlFor="rj-title">Title *</label>
              <input id="rj-title" value={form.title} onChange={(e) => {
                const title = e.target.value;
                setForm((f) => ({ ...f, title, slug: editingSlug ? f.slug : slugify(title) }));
              }} placeholder="e.g. Queen Bed with Mattress" className={inputCls} />
            </div>
            <div>
              <label className={labelCls} htmlFor="rj-slug">Slug *</label>
              <input id="rj-slug" value={form.slug} disabled={editingSlug !== null} onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))} placeholder="queen-bed-with-mattress" className={`${inputCls} disabled:opacity-60`} />
              <p className="mt-1 text-xs text-faint">Public URL: /marketplace/rentomojo/{form.slug || '…'}{editingSlug ? ' · slugs cannot be changed after creation' : ''}</p>
            </div>
            <div>
              <label className={labelCls} htmlFor="rj-category">Category *</label>
              <select id="rj-category" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as RentomojoCategory, subcategory: '' }))} className={inputCls}>
                {RENTOMOJO_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{RENTOMOJO_CATEGORY_LABELS[c]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls} htmlFor="rj-subcategory">Subcategory</label>
              <input id="rj-subcategory" list="rj-subcats" value={form.subcategory} onChange={(e) => setForm((f) => ({ ...f, subcategory: e.target.value }))} placeholder="e.g. Beds" className={inputCls} />
              <datalist id="rj-subcats">
                {RENTOMOJO_SUBCATEGORIES[form.category].map((s) => <option key={s} value={s} />)}
              </datalist>
            </div>
            <div className="md:col-span-2">
              <label className={labelCls} htmlFor="rj-description">Description</label>
              <textarea id="rj-description" rows={3} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Short, original description — do not copy Rentomojo's listing text." className={inputCls} />
            </div>
            <div>
              <label className={labelCls} htmlFor="rj-rent-from">Monthly rent — from (₹) *</label>
              <input id="rj-rent-from" type="number" min={1} step={1} inputMode="numeric" value={form.monthlyRentFrom} onChange={(e) => setForm((f) => ({ ...f, monthlyRentFrom: e.target.value }))} placeholder="e.g. 499" className={inputCls} />
              <p className="mt-1 text-xs text-faint">Lowest indicative monthly rent across tenures.</p>
            </div>
            <div>
              <label className={labelCls} htmlFor="rj-deposit">Deposit (months of rent)</label>
              <input id="rj-deposit" type="number" min={0} max={12} step={1} inputMode="numeric" value={form.depositMonths} onChange={(e) => setForm((f) => ({ ...f, depositMonths: e.target.value }))} placeholder="1" className={inputCls} />
              <p className="mt-1 text-xs text-faint">Rentomojo deposit is ~1 month, 100% refundable.</p>
            </div>
            <div className="md:col-span-2">
              <span className={labelCls}>Indicative monthly rent per tenure (₹) — leave blank to fall back to the &ldquo;from&rdquo; rent</span>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {TENURES.map((t) => (
                  <div key={t}>
                    <label className="mb-1 block text-xs font-bold text-dim" htmlFor={`rj-rent-${t}`}>{t} months</label>
                    <input id={`rj-rent-${t}`} type="number" min={1} step={1} inputMode="numeric" value={form.rents[String(t)] ?? ''} onChange={(e) => setForm((f) => ({ ...f, rents: { ...f.rents, [String(t)]: e.target.value } }))} placeholder="—" className={inputCls} />
                  </div>
                ))}
              </div>
              <p className="mt-1 text-xs text-faint">Longer tenures must not cost more per month than shorter ones.</p>
            </div>
            <div className="md:col-span-2">
              <span className={labelCls}>Cities served</span>
              <div className="flex flex-wrap gap-2">
                {RENTOMOJO_CITIES.map((city) => {
                  const on = form.cities.includes(city);
                  return (
                    <button key={city} type="button" aria-pressed={on} onClick={() => setForm((f) => ({ ...f, cities: on ? f.cities.filter((c) => c !== city) : [...f.cities, city] }))} className={`rounded-full border px-3 py-1.5 text-xs font-bold ${on ? 'border-coral bg-coral text-white' : 'border-line bg-white text-dim hover:border-coral'}`}>
                      {city}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1 text-xs text-faint">Unticking every city leaves the current cities unchanged (an empty list is rejected by the API).</p>
            </div>
            <div>
              <label className={labelCls} htmlFor="rj-image">Image URL</label>
              <input id="rj-image" type="url" value={form.imageUrl} onChange={(e) => setForm((f) => ({ ...f, imageUrl: e.target.value }))} placeholder="https://… (our photo or licensed stock — blank uses the category placeholder)" className={inputCls} />
            </div>
            <div>
              <label className={labelCls} htmlFor="rj-url">Rentomojo URL</label>
              <input id="rj-url" type="url" value={form.rentomojoUrl} onChange={(e) => setForm((f) => ({ ...f, rentomojoUrl: e.target.value }))} placeholder="https://www.rentomojo.com/… (blank links to the Rentomojo homepage)" className={inputCls} />
            </div>
            <div>
              <label className={labelCls} htmlFor="rj-sort">Sort order (optional)</label>
              <input id="rj-sort" type="number" min={0} step={1} inputMode="numeric" value={form.sortOrder} onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))} placeholder="Lower shows first" className={inputCls} />
            </div>
            <div className="flex items-end pb-1">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-text">
                <input type="checkbox" checked={form.isActive} onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))} />
                Active (visible on the public page)
              </label>
            </div>
          </div>
          {formErr && <p className="mt-3 text-sm font-semibold text-coral">{formErr}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={save} disabled={busy === 'save'} className={btnPrimary}>{busy === 'save' ? 'Saving…' : editingSlug ? 'Save changes' : 'Add listing'}</button>
            <button onClick={() => setShowForm(false)} className={btn}>Cancel</button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="bf-card mt-4 rounded-2xl p-5" aria-busy="true" aria-label="Loading Rentomojo listings">
          <p className="text-sm font-semibold text-text">Loading Rentomojo listings…</p>
          <div className="mt-4 space-y-3">
            <div className="h-4 animate-pulse rounded bg-surface2" />
            <div className="h-4 w-5/6 animate-pulse rounded bg-surface2" />
          </div>
        </div>
      ) : (listings?.length ?? 0) === 0 ? (
        <p className="bf-card mt-4 rounded-2xl p-5 text-sm text-dim">
          {apiReady === false
            ? 'No listings to show — the API is not up yet, so nothing could be loaded.'
            : 'No Rentomojo listings yet. Add the first one above — it appears on /marketplace/rentomojo as soon as it is active.'}
        </p>
      ) : (
        <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[720px]">
            <thead>
              <tr className="border-b border-line">
                <th className={th}>Listing</th>
                <th className={th}>Category</th>
                <th className={th}>Indicative rent</th>
                <th className={th}>Cities</th>
                <th className={th}>Status</th>
                <th className={th}>Action</th>
              </tr>
            </thead>
            <tbody>
              {listings!.map((l) => {
                const rent12 = l.rent_by_tenure?.['12'];
                // Single source of truth for the "from" price (see fromRent):
                // the lowest tenure rent, labelled with its tenure.
                const from = fromRent(l);
                return (
                  <tr key={l.id} className="border-t border-line">
                    <td className={td}>
                      <Link href={`/marketplace/rentomojo/${encodeURIComponent(l.slug)}`} className="font-semibold text-coral hover:underline">{l.title}</Link>
                      <span className="block text-xs text-faint">{l.slug}{l.subcategory ? ` · ${l.subcategory}` : ''}</span>
                    </td>
                    <td className={td}>{RENTOMOJO_CATEGORY_LABELS[l.category] ?? l.category}</td>
                    <td className={td}>
                      {inr(from.rent)}/mo from{from.tenure ? ` · ${from.tenure}-mo plan` : ''}
                      <span className="block text-xs text-faint">{rent12 ? `12-mo: ${inr(rent12)}/mo · ` : ''}deposit {l.deposit_months} mo · indicative</span>
                    </td>
                    <td className={td}>{l.cities.length > 0 ? l.cities.join(', ') : '—'}</td>
                    <td className={td}>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${l.is_active ? 'bg-coral/10 text-coral' : 'bg-surface2 text-dim'}`}>
                        {l.is_active ? 'Active' : 'Paused'}
                      </span>
                    </td>
                    <td className={td}>
                      <div className="flex flex-wrap gap-2">
                        <button className={btn} disabled={apiReady === false || busy === `toggle-${l.slug}`} onClick={() => toggleActive(l)}>
                          {busy === `toggle-${l.slug}` ? '…' : l.is_active ? 'Pause' : 'Resume'}
                        </button>
                        <button className={btn} disabled={apiReady === false} onClick={() => openEdit(l)}>Edit</button>
                        <button className={btnDanger} disabled={apiReady === false || busy === `del-${l.slug}`} onClick={() => { if (window.confirm(`Permanently remove "${l.title}"? This cannot be undone.`)) removeListing(l); }}>
                          {busy === `del-${l.slug}` ? '…' : 'Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* ---------------------------------------------------------- affiliate */}
      <div className="bf-card mt-6 rounded-2xl p-5">
        <h2 className="font-semibold text-text">Affiliate link template</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-dim">
          <strong>No affiliate ID exists yet.</strong> Prince has not joined Rentomojo&apos;s affiliate
          program, so there is no affiliate link to use today — every &ldquo;Rent on Rentomojo&rdquo; button
          currently goes to the listing&apos;s own Rentomojo URL (or the Rentomojo homepage). This template
          only takes effect <strong>once Prince joins the program</strong> and gets an affiliate ID.
        </p>
        <p className="mt-2 text-[13px] leading-relaxed text-dim">
          How it works when that day comes: the live link is built by <code>getRentomojoUrl</code> in{' '}
          <code>src/lib/rentomojo.ts</code>, in this priority — (1) the{' '}
          <code>{RENTOMOJO_AFFILIATE_ENV_VAR}</code> environment variable, (2) a settings template, (3) the
          listing&apos;s own <code>rentomojo_url</code>, (4) the Rentomojo homepage. The template may contain{' '}
          <code>{'{slug}'}</code> and <code>{'{id}'}</code> placeholders, replaced per listing — for example{' '}
          <code>https://www.rentomojo.com/{'{slug}'}?ref=YOUR_AFFILIATE_ID</code> (example format only, not a
          working link).
        </p>
        <p className="mt-2 rounded-xl bg-green-50 p-3 text-[13px] leading-relaxed text-green-900">
          Storage status: this template <strong>saves to the server</strong> (settings key{' '}
          <code>{RENTOMOJO_AFFILIATE_SETTINGS_KEY}</code>, via{' '}
          <code>PATCH /api/admin/settings</code>) and loads back whenever this page opens. The public
          Rentomojo detail page reads it from <code>/api/rentomojo/config</code> and uses it as the
          outbound link — after the <code>{RENTOMOJO_AFFILIATE_ENV_VAR}</code> environment variable,
          which still wins when it is set.
        </p>
        <label className={`${labelCls} mt-4`} htmlFor="rj-template">Affiliate link template</label>
        <input
          id="rj-template"
          value={template}
          onChange={(e) => { setTemplate(e.target.value); setTemplateSaved(false); }}
          placeholder="https://www.rentomojo.com/{slug}?ref=YOUR_AFFILIATE_ID"
          className={inputCls}
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button onClick={saveTemplate} disabled={busy === 'template-save'} className={btnPrimary}>{busy === 'template-save' ? 'Saving…' : 'Save template'}</button>
          {templateSaved && <span className="text-sm font-semibold text-green-700">Saved to the server.</span>}
        </div>
        {previewUrl && (
          <p className="mt-3 text-[13px] text-dim">
            Preview with this template (first listing, &ldquo;{previewListing!.title}&rdquo;):{' '}
            <a href={previewUrl} target="_blank" rel="noreferrer" className="font-semibold break-all text-coral hover:underline">{previewUrl}</a>
          </p>
        )}
      </div>
    </div>
  );
}
