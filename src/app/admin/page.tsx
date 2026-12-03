'use client';
import { Fragment, useEffect, useState } from 'react';
import Link from 'next/link';
import { PROPERTIES, PRODUCTS, STAYS, BLOG_POSTS, inr } from '@/lib/data';
import { store } from '@/lib/store';
import {
  getProperties, getProducts, getStays, getBlogPosts, getBookings, getOffers,
  getEnquiries, getReports, getUsers, getStats, getAudit, getCoupons, getSettings,
  getNotifications, getAllReviews, getContactMessages, getOrders, adminSearch,
  getAdminPasscode, setAdminPasscode, clearAdminPasscode, isAuthError, adminHeaders, ApiError,
  patchListingStatus, deleteListing, cancelBooking, deleteOfferApi,
  deleteEnquiryApi, deleteReportApi, deleteReview, patchReviewHidden,
  cancelOrder, createBlogPost, deleteBlogPost, deleteCoupon,
  deleteContactMessage, patchUserStatus, patchReport,
  createCoupon, patchCoupon, patchSettings, broadcastNotification, bulkAdmin,
  getAds, createAd, patchAd, deleteAd, getAdminPromotions, reviewPromotion,
  type ApiProperty, type ApiProduct, type ApiStay, type ApiBlogPost,
  type ApiBooking, type ApiOffer, type ApiEnquiry, type ApiReport, type ApiUser,
  type ApiCoupon, type ApiSettings, type ApiNotification, type AdminStats,
  type ApiReview, type ApiContactMessage, type ApiOrder,
  type AdminSearchResult, type ApiAd, type ApiPromotion,
} from '@/lib/api';
import { PARTNER_LABELS, type PriceSourceLabel } from '@/lib/priceSources';
import PushNotificationComposer from '@/components/admin/PushNotificationComposer';
import AppSettings from '@/components/admin/AppSettings';
import {
  createPriceSource, deletePriceSource, getPriceSources, todayIso,
  updatePriceSource, validatePriceSourceInput, type PriceSource,
} from '@/lib/priceSourcesApi';
import { RentomojoAdmin } from '@/components/admin/RentomojoAdmin';

const TABS = ['Overview', 'Approvals', 'Analytics', 'Verified Projects', 'Properties', 'Marketplace', 'Rentomojo', 'Stays', 'Bookings', 'Orders', 'Offers & Enquiries', 'Reports', 'Reviews', 'Messages', 'Blog', 'Users', 'Coupons', 'Ads', 'Notifications', 'Settings', 'Audit', 'App Settings'] as const;
type Tab = (typeof TABS)[number];

const btn = 'rounded-lg border border-line px-3 py-1.5 text-xs font-bold text-text hover:border-coral hover:text-coral disabled:opacity-40';
const btnDanger = 'rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-40';
const btnPrimary = 'bf-btn-3d rounded-xl px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50';
const th = 'px-3 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-faint';
const td = 'px-3 py-3 align-top text-sm text-text';
const inputCls = 'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25';
const labelCls = 'mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim';

function BarChart({ data }: { data: [string, number][] }) {
  const max = Math.max(1, ...data.map((d) => d[1]));
  return (
    <div className="space-y-3">
      {data.map(([label, v]) => (
        <div key={label} className="flex items-center gap-3">
          <span className="w-24 text-xs text-faint">{label}</span>
          <div className="h-6 flex-1 overflow-hidden rounded bg-surface2"><div className="h-full rounded bg-gradient-to-r from-coral-dark via-coral to-[#ff5a5a] shadow-[0_2px_8px_rgba(217,35,35,0.45)]" style={{ width: `${Math.round((v / max) * 100)}%` }} /></div>
          <span className="w-10 text-right text-sm font-semibold text-text">{v}</span>
        </div>
      ))}
    </div>
  );
}

/** Download a CSV file built from API data, entirely in the browser. */
function downloadCsv(filename: string, header: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [header, ...rows].map((r) => r.map(esc).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

type AuditEntry = { id: string; actor: string; action: string; entityType: string; entityId: string; detail: string | null; createdAt: string };

// Verified Projects (real RERA data) — status payload from
// GET /api/admin/verified-projects. RERA records carry NO prices, so
// there is deliberately no price field anywhere in these types.
type VpSourceStatus = {
  key: string; label: string; kind: 'csv' | 'api'; free: boolean;
  lastSyncAt: string | null; recordsTotal: number;
  creditUsed: number | null; creditLimit: number | null; creditRemaining: number | null;
  notes: string | null;
};
type VerifiedProjectsStatus = {
  tablesReady: boolean; totalRecords: number;
  states: { state: string; count: number }[];
  metros: { metro: string; count: number }[];
  sources: VpSourceStatus[];
  credit: { used: number; limit: number; remaining: number; exhausted: boolean };
  lastSyncAt: string | null;
};
type VpSyncResult = {
  ok: boolean; source: string; runCsv: boolean; runIpr: boolean;
  iprSkippedReason: string | null;
  credit: { used: number; limit: number; remaining: number; exhausted: boolean };
  runnerInstalled: boolean; message: string;
};

async function fetchVerifiedProjectsStatus(): Promise<VerifiedProjectsStatus> {
  const res = await fetch('/api/admin/verified-projects', { headers: adminHeaders() });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error || `Request failed (${res.status})`);
  return data as VerifiedProjectsStatus;
}

async function triggerVerifiedProjectsSync(source: 'csv' | 'ipr'): Promise<VpSyncResult> {
  const res = await fetch('/api/admin/verified-projects/sync', {
    method: 'POST',
    headers: { ...adminHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ source }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error || (data as { message?: string }).message || `Request failed (${res.status})`);
  return data as VpSyncResult;
}

const fmtSyncDate = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-IN') : 'Never synced');
// Short readable date for admin tables (ad windows, promotion end dates) —
// never a raw ISO timestamp.
const fmtDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

export default function AdminPortal() {
  const [authed, setAuthed] = useState(false);
  const [code, setCode] = useState('');
  const [codeErr, setCodeErr] = useState('');
  const [tab, setTab] = useState<Tab>('Overview');
  const [q, setQ] = useState('');
  const [notice, setNotice] = useState('');
  const [noticeError, setNoticeError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [apiUp, setApiUp] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  // Global search (across listings, bookings, users, offers).
  const [gq, setGq] = useState('');
  const [gResults, setGResults] = useState<AdminSearchResult | null>(null);
  const [gSearching, setGSearching] = useState(false);
  const [gError, setGError] = useState('');
  // API rows (null = API unreachable, fall back to seed + local store).
  const [apiProps, setApiProps] = useState<ApiProperty[] | null>(null);
  const [apiProds, setApiProds] = useState<ApiProduct[] | null>(null);
  const [apiStays, setApiStays] = useState<ApiStay[] | null>(null);
  const [apiBlog, setApiBlog] = useState<ApiBlogPost[] | null>(null);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [apiUsers, setApiUsers] = useState<ApiUser[] | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [coupons, setCoupons] = useState<ApiCoupon[] | null>(null);
  const [settings, setSettings] = useState<ApiSettings | null>(null);
  const [notifs, setNotifs] = useState<ApiNotification[] | null>(null);
  // Local-store rows (fallback + legacy browser-only items).
  const [hiddenProps, setHiddenProps] = useState<string[]>([]);
  const [hiddenProds, setHiddenProds] = useState<string[]>([]);
  const [hiddenStays, setHiddenStays] = useState<string[]>([]);
  const [hiddenBlog, setHiddenBlog] = useState<string[]>([]);
  const [bookings, setBookings] = useState<ReturnType<typeof store.getBookings>>([]);
  const [apiBookings, setApiBookings] = useState<ApiBooking[] | null>(null);
  const [apiBookingIds, setApiBookingIds] = useState<Record<string, string>>({});
  const [cancelledCodes, setCancelledCodes] = useState<Set<string>>(new Set());
  const [offers, setOffers] = useState<ReturnType<typeof store.getOffers>>([]);
  const [apiOffers, setApiOffers] = useState<ApiOffer[] | null>(null);
  const [enquiries, setEnquiries] = useState<ReturnType<typeof store.getEnquiries>>([]);
  const [apiEnquiries, setApiEnquiries] = useState<ApiEnquiry[] | null>(null);
  const [reports, setReports] = useState<ReturnType<typeof store.getReports>>([]);
  const [apiReports, setApiReports] = useState<ApiReport[] | null>(null);
  const [apiReviews, setApiReviews] = useState<ApiReview[] | null>(null);
  const [apiMessages, setApiMessages] = useState<ApiContactMessage[] | null>(null);
  const [apiOrders, setApiOrders] = useState<ApiOrder[] | null>(null);
  const [myListings, setMyListings] = useState<ReturnType<typeof store.getListings>>([]);
  const [myProps, setMyProps] = useState<ReturnType<typeof store.getMyProperties>>([]);
  const [myStays, setMyStays] = useState<ReturnType<typeof store.getMyStays>>([]);
  const [auth, setAuth] = useState<ReturnType<typeof store.getAuth>>(null);
  // Bulk selection per listing table.
  const [selProps, setSelProps] = useState<Set<string>>(new Set());
  const [selProds, setSelProds] = useState<Set<string>>(new Set());
  const [selStays, setSelStays] = useState<Set<string>>(new Set());
  // Coupon form + inline edit.
  const [newCode, setNewCode] = useState('');
  const [newPct, setNewPct] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [editCode, setEditCode] = useState<string | null>(null);
  const [editPct, setEditPct] = useState('');
  const [editDesc, setEditDesc] = useState('');
  // Broadcast form.
  const [bcTitle, setBcTitle] = useState('');
  const [bcBody, setBcBody] = useState('');
  // Blog "New post" form.
  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostTag, setNewPostTag] = useState('');
  const [newPostExcerpt, setNewPostExcerpt] = useState('');
  const [newPostBody, setNewPostBody] = useState('');
  // Settings form (local draft, saved to the API). Only the settings the
  // site actually enforces are editable here: platform fee, featured
  // listings and the maintenance banner.
  const [feePct, setFeePct] = useState('');
  const [banner, setBanner] = useState('');
  const [featPick, setFeatPick] = useState('');
  const [auditFilter, setAuditFilter] = useState('');
  // Compare prices (Stays tab): per-stay partner price sources. One
  // panel open at a time; rows are host/admin-entered only, never
  // invented or scraped, and Brikflo Direct is derived, never stored.
  const [psStayId, setPsStayId] = useState<string | null>(null);
  const [psSources, setPsSources] = useState<PriceSource[] | null>(null);
  const [psNewSource, setPsNewSource] = useState<PriceSourceLabel>('Booking.com');
  const [psNewPrice, setPsNewPrice] = useState('');
  const [psNewUrl, setPsNewUrl] = useState('');
  const [psNewDate, setPsNewDate] = useState(todayIso());
  const [psEditId, setPsEditId] = useState<string | null>(null);
  const [psEditPrice, setPsEditPrice] = useState('');
  const [psEditUrl, setPsEditUrl] = useState('');
  const [psEditDate, setPsEditDate] = useState('');
  // Verified Projects (real RERA data) sync status.
  const [vpStatus, setVpStatus] = useState<VerifiedProjectsStatus | null>(null);
  const [vpError, setVpError] = useState('');
  // Advertisements (Ads tab): API rows (null = API unreachable or the
  // ads routes are not deployed yet — the tab says so, never fakes rows).
  const [apiAds, setApiAds] = useState<ApiAd[] | null>(null);
  const [adsError, setAdsError] = useState('');
  const [apiPromos, setApiPromos] = useState<ApiPromotion[] | null>(null);
  const [promosError, setPromosError] = useState('');
  // Ad create/edit form (one form; editingAd set = editing that ad).
  const [editingAd, setEditingAd] = useState<ApiAd | null>(null);
  const [adTitle, setAdTitle] = useState('');
  const [adType, setAdType] = useState('banner');
  const [adPlacement, setAdPlacement] = useState('homepage');
  const [adAdvertiser, setAdAdvertiser] = useState('');
  const [adPrice, setAdPrice] = useState('');
  const [adStart, setAdStart] = useState('');
  const [adEnd, setAdEnd] = useState('');
  const [adImageUrl, setAdImageUrl] = useState('');
  const [adLinkUrl, setAdLinkUrl] = useState('');
  // Featured-limit control (Ads tab): 3–5, default 5; synced from settings.
  const [featLimit, setFeatLimit] = useState('5');

  // Auth failed on the server (wrong/expired passcode): drop the stored
  // passcode and send the admin back to the sign-in screen.
  const authFailed = () => {
    clearAdminPasscode();
    document.cookie = 'brikflo-admin-passcode=; path=/; max-age=0; SameSite=Strict';
    store.setAdmin(false);
    setAuthed(false);
    setCode('');
    setCodeErr('Admin authorisation failed — re-enter the passcode.');
  };

  // API is the source of truth; seed data + local store are the offline fallback.
  const loadAll = async () => {
    setLoading(true);
    const [props, prods, stays, blog, bks, ofs, enq, rep, usr, st, aud, cps, setg, nts, rv, msgs, ords, vp, ads, prm] = await Promise.allSettled([
      getProperties('?status=all', { admin: true }), getProducts('?status=all', { admin: true }), getStays('?status=all', { admin: true }),
      getBlogPosts('?status=all', { admin: true }), getBookings(), getOffers(), getEnquiries(), getReports(),
      getUsers(), getStats(), getAudit(), getCoupons(), getSettings(), getNotifications(),
      getAllReviews(), getContactMessages(), getOrders(), fetchVerifiedProjectsStatus(), getAds(), getAdminPromotions(),
    ]);
    // A 401/503 from an admin call means the passcode was rejected.
    if ([st, aud, setg, rv, msgs, vp, ads, prm].some((r) => r.status === 'rejected' && isAuthError(r.reason))) {
      setLoading(false);
      authFailed();
      return;
    }
    const anyOk = [props, prods, stays, blog, bks, ofs, enq, rep, usr, st].some((r) => r.status === 'fulfilled');
    setApiUp(anyOk);
    if (props.status === 'fulfilled') {
      setApiProps(props.value);
      setHiddenProps(props.value.filter((p) => p.status === 'hidden').map((p) => p.id));
    } else setHiddenProps(store.getHidden('property'));
    if (prods.status === 'fulfilled') {
      setApiProds(prods.value);
      setHiddenProds(prods.value.filter((p) => p.status === 'hidden').map((p) => p.id));
    } else setHiddenProds(store.getHidden('product'));
    if (stays.status === 'fulfilled') {
      setApiStays(stays.value);
      setHiddenStays(stays.value.filter((s) => s.status === 'hidden').map((s) => s.id));
    } else setHiddenStays(store.getHidden('stay'));
    if (blog.status === 'fulfilled') {
      setApiBlog(blog.value);
      setHiddenBlog(blog.value.filter((b) => b.status === 'hidden').map((b) => b.id));
    } else setHiddenBlog(store.getHidden('blog'));
    if (bks.status === 'fulfilled') {
      const map: Record<string, string> = {};
      setApiBookings(bks.value);
      setBookings(bks.value.map((x: ApiBooking) => {
        map[x.code] = x.id;
        return { code: x.code, stay: x.stay, city: x.city, room: x.room, nights: x.nights, guests: x.guests, total: x.total, method: x.method, date: x.date };
      }));
      setApiBookingIds(map);
      setCancelledCodes(new Set(bks.value.filter((x: ApiBooking) => x.status === 'cancelled').map((x: ApiBooking) => x.code)));
    } else { setApiBookings(null); setBookings(store.getBookings()); }
    if (ofs.status === 'fulfilled') {
      setApiOffers(ofs.value);
      setOffers(ofs.value.map((x: ApiOffer) => ({ id: x.id, productId: x.productId, title: x.title, amount: x.amount, seller: x.seller, date: x.date, status: x.status, counter: x.counter ?? undefined })));
    } else { setApiOffers(null); setOffers(store.getOffers()); }
    if (enq.status === 'fulfilled') {
      setApiEnquiries(enq.value);
      setEnquiries(enq.value.map((x: ApiEnquiry) => ({ kind: x.kind, item: x.item, name: x.name, phone: x.phone, date: x.date })));
    } else { setApiEnquiries(null); setEnquiries(store.getEnquiries()); }
    if (rep.status === 'fulfilled') {
      setApiReports(rep.value);
      setReports(rep.value.map((x: ApiReport) => ({ productId: x.productId, title: x.title, reason: x.reason, date: x.date })));
    } else { setApiReports(null); setReports(store.getReports()); }
    if (usr.status === 'fulfilled') setApiUsers(usr.value);
    else setApiUsers(null);
    if (st.status === 'fulfilled') setStats(st.value);
    else setStats(null);
    if (aud.status === 'fulfilled') setAudit(aud.value);
    if (cps.status === 'fulfilled') setCoupons(cps.value);
    else setCoupons(null);
    if (setg.status === 'fulfilled') {
      setSettings(setg.value);
      setFeePct(String(setg.value.platformFeePercent ?? 0));
      setBanner(setg.value.maintenanceBanner ?? '');
      setFeatLimit(String(setg.value.featuredLimit ?? 5));
    }
    if (nts.status === 'fulfilled') setNotifs(nts.value);
    else setNotifs(null);
    if (rv.status === 'fulfilled') setApiReviews(rv.value);
    else setApiReviews(null);
    if (msgs.status === 'fulfilled') setApiMessages(msgs.value);
    else setApiMessages(null);
    if (ords.status === 'fulfilled') setApiOrders(ords.value);
    else setApiOrders(null);
    if (vp.status === 'fulfilled') { setVpStatus(vp.value); setVpError(''); }
    else { setVpStatus(null); setVpError('Verified-projects status is unavailable right now — the API did not return it. No figures are shown rather than guessed ones.'); }
    if (ads.status === 'fulfilled') { setApiAds(ads.value); setAdsError(''); }
    else {
      setApiAds(null);
      setAdsError(ads.reason instanceof Error ? ads.reason.message : 'Ads could not be loaded.');
    }
    if (prm.status === 'fulfilled') { setApiPromos(prm.value); setPromosError(''); }
    else {
      setApiPromos(null);
      setPromosError(prm.reason instanceof Error ? prm.reason.message : 'Promotion requests could not be loaded.');
    }
    setMyListings(store.getListings());
    setMyProps(store.getMyProperties());
    setMyStays(store.getMyStays());
    setAuth(store.getAuth());
    setLoading(false);
  };
  useEffect(() => {
    // Stay signed in across reloads in this tab only (sessionStorage).
    if (getAdminPasscode()) {
      setAuthed(true);
      loadAll();
    } else {
      setLoading(false);
    }
  }, []);

  // Debounced global search against the API.
  useEffect(() => {
    if (gq.trim().length < 2) { setGResults(null); setGError(''); return; }
    setGSearching(true);
    setGError('');
    const t = setTimeout(() => {
      adminSearch(gq.trim()).then((r) => { setGResults(r); setGSearching(false); }).catch((err: unknown) => {
        setGSearching(false);
        if (isAuthError(err)) authFailed();
        else setGError('Search failed — the API returned an error. Please try again.');
      });
    }, 350);
    return () => clearTimeout(t);
  }, [gq]);

  const refresh = async (msg: string) => { setNoticeError(false); setNotice(msg); await loadAll(); };
  /** Run an async admin action with a loading state on its button. Failures
   *  surface in the notice banner — never an unhandled rejection, and the
   *  button always stops spinning. */
  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); } catch (err) {
      if (isAuthError(err)) { authFailed(); return; }
      setNoticeError(true);
      setNotice(err instanceof Error ? `Failed: ${err.message}` : 'Failed: something went wrong. Please try again.');
    } finally { setBusy(null); }
  };

  const signIn = () => {
    if (!code.trim()) { setCodeErr('Enter the admin passcode.'); return; }
    // The passcode itself is never checked in this browser — it is stored
    // for this tab only and verified by the server on the first admin call.
    setAdminPasscode(code.trim());
    // Server-component detail previews (?status=all) cannot read
    // sessionStorage, so the passcode also travels in a SameSite cookie
    // (same trust level) for those preview fetches only.
    document.cookie = `brikflo-admin-passcode=${encodeURIComponent(code.trim())}; path=/; max-age=86400; SameSite=Strict`;
    store.setAdmin(true);
    setAuthed(true);
    setCodeErr('');
    loadAll();
  };
  const signOut = () => { clearAdminPasscode(); document.cookie = 'brikflo-admin-passcode=; path=/; max-age=0; SameSite=Strict'; store.setAdmin(false); setAuthed(false); setCode(''); };

  if (!authed) {
    return (
      <div className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-4 py-10">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-coral text-xl font-extrabold text-white">B</span>
        <h1 className="mt-4 font-display text-2xl font-extrabold text-text">Brikflo Admin Portal</h1>
        <p className="mt-1 text-center text-sm text-dim">Control centre for the whole platform — listings, bookings, offers, enquiries, blog and users.</p>
        <div className="bf-card mt-6 w-full rounded-2xl p-5">
          <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim" htmlFor="admin-code">Admin passcode</label>
          <input id="admin-code" type="password" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && signIn()} placeholder="Enter passcode" className="w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-medium text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" />
          {codeErr && <p className="mt-2 text-sm font-semibold text-coral">{codeErr}</p>}
          <button onClick={signIn} className="mt-4 w-full rounded-xl bg-coral px-4 py-2.5 text-sm font-bold text-white hover:bg-coral-dark">Enter admin portal →</button>
          <p className="mt-3 rounded-xl bg-bgsoft p-3 text-xs leading-relaxed text-dim">The passcode is checked against the server and kept only in this tab — closing the tab signs you out of the admin portal.</p>
        </div>
        <Link href="/" className="mt-4 text-sm font-bold text-dim hover:text-coral">← Back to Home</Link>
      </div>
    );
  }

  // Effective lists: API rows when available, else seed + local store.
  const propsList = apiProps ?? [...myProps, ...PROPERTIES];
  const prodsList = apiProds ?? [...myListings, ...PRODUCTS];
  const staysList = apiStays ?? [...myStays, ...STAYS];
  const blogList = apiBlog ?? BLOG_POSTS;
  const isHidden = (kind: 'property' | 'product' | 'stay' | 'blog', id: string, status?: string) =>
    status ? status === 'hidden' : kind === 'property' ? hiddenProps.includes(id) : kind === 'product' ? hiddenProds.includes(id) : kind === 'stay' ? hiddenStays.includes(id) : hiddenBlog.includes(id);
  const isMine = (item: object) => {
    const x = item as { source?: string; mine?: boolean };
    return x.source === 'user' || x.mine === true;
  };
  const statusOf = (item: { status?: string }) => item.status ?? 'approved';
  const pendingProps = propsList.filter((p) => statusOf(p as ApiProperty) === 'pending');
  const pendingProds = prodsList.filter((p) => statusOf(p as ApiProduct) === 'pending');
  const pendingStays = staysList.filter((s) => statusOf(s as ApiStay) === 'pending');
  const pendingTotal = pendingProps.length + pendingProds.length + pendingStays.length;
  const openReports = apiReports ? apiReports.filter((r) => r.status === 'open') : null;

  const c = stats?.counts;
  const kpis: [string, string][] = c ? [
    ['Properties live', `${c.properties_live} / ${c.properties_total}`],
    ['Marketplace live', `${c.products_live} / ${c.products_total}`],
    ['Stays live', `${c.stays_live} / ${c.stays_total}`],
    ['Bookings', String(c.bookings_total)],
    ['Offers', String(c.offers_total)],
    ['Enquiries', String(c.enquiries_total)],
    ['Reports', String(c.reports_open)],
    ['Pending review', String(pendingTotal)],
    ['Hidden items', String(propsList.filter((p) => isHidden('property', p.id, (p as ApiProperty).status)).length + prodsList.filter((p) => isHidden('product', p.id, (p as ApiProduct).status)).length + staysList.filter((s) => isHidden('stay', s.id, (s as ApiStay).status)).length + blogList.filter((b) => isHidden('blog', b.id, (b as ApiBlogPost).status)).length)],
  ] : [
    ['Properties live', `${propsList.filter((p) => statusOf(p as ApiProperty) === 'approved').length} / ${propsList.length}`],
    ['Marketplace live', `${prodsList.filter((p) => statusOf(p as ApiProduct) === 'approved').length} / ${prodsList.length}`],
    ['Stays live', `${staysList.filter((s) => statusOf(s as ApiStay) === 'approved').length} / ${staysList.length}`],
    ['Bookings', String(bookings.length)],
    ['Offers', String(offers.length)],
    ['Enquiries', String(enquiries.length)],
    ['Reports', String(reports.length)],
    ['User-posted ads', String(myListings.length)],
    ['Hidden items', String(hiddenProps.length + hiddenProds.length + hiddenStays.length + hiddenBlog.length)],
  ];

  const match = (s: string) => !q || s.toLowerCase().includes(q.toLowerCase());

  const hideShow = async (kind: 'property' | 'product' | 'stay' | 'blog', id: string, title: string, hidden: boolean) => {
    await patchListingStatus(kind, id, hidden ? 'approved' : 'hidden');
    await refresh(hidden ? `"${title}" is live again.` : `"${title}" is now hidden from the whole site.`);
  };
  const removeListing = async (kind: 'property' | 'product' | 'stay', id: string, title: string) => {
    await deleteListing(kind, id);
    await refresh(`"${title}" removed permanently.`);
  };
  const approveReject = async (kind: 'property' | 'product' | 'stay', id: string, title: string, approve: boolean) => {
    await patchListingStatus(kind, id, approve ? 'approved' : 'rejected');
    await refresh(approve ? `"${title}" approved — now live on the site.` : `"${title}" rejected — it stays hidden from the public site.`);
  };
  const bulkAction = async (kind: 'property' | 'product' | 'stay', ids: string[], action: 'hide' | 'show' | 'approve' | 'reject' | 'delete') => {
    const res = await bulkAdmin(kind, ids, action);
    if (kind === 'property') setSelProps(new Set());
    if (kind === 'product') setSelProds(new Set());
    if (kind === 'stay') setSelStays(new Set());
    await refresh(`Bulk ${action}: ${res.affected} of ${ids.length} ${kind} listings updated.`);
  };
  // ---- Compare prices (Stays tab) ----
  const openPsPanel = (stayId: string) => {
    if (psStayId === stayId) { setPsStayId(null); setPsSources(null); setPsEditId(null); return; }
    setPsStayId(stayId);
    setPsSources(null);
    setPsEditId(null);
    setPsNewSource('Booking.com');
    setPsNewPrice('');
    setPsNewUrl('');
    setPsNewDate(todayIso());
    run(`ps-load-${stayId}`, async () => { setPsSources(await getPriceSources(stayId)); });
  };
  const psAdd = async (stayId: string) => {
    // If the selected platform already has a row (e.g. the panel was
    // opened before the list loaded), fall back to the first free one.
    const used = new Set((psSources ?? []).map((r) => r.source));
    const source = used.has(psNewSource) ? (PARTNER_LABELS.find((l) => !used.has(l)) ?? psNewSource) : psNewSource;
    const bad = validatePriceSourceInput({
      source,
      price: psNewPrice.trim() === '' ? null : Number(psNewPrice),
      bookingUrl: psNewUrl.trim() === '' ? null : psNewUrl.trim(),
      checkedAt: psNewDate,
    });
    if (bad) {
      setNoticeError(true);
      setNotice(`Compare prices: ${bad === 'blank' ? 'add a price or a booking link.' : bad}`);
      return;
    }
    await run(`ps-add-${stayId}`, async () => {
      await createPriceSource(stayId, {
        source,
        price: psNewPrice.trim() === '' ? null : Number(psNewPrice),
        bookingUrl: psNewUrl.trim() === '' ? null : psNewUrl.trim(),
        checkedAt: psNewDate,
      }, { admin: true });
      setPsNewPrice('');
      setPsNewUrl('');
      setPsNewDate(todayIso());
      setPsSources(await getPriceSources(stayId));
      setNoticeError(false);
      setNotice('Compare price added.');
    });
  };
  const psSaveEdit = async (stayId: string, row: PriceSource) => {
    const price = psEditPrice.trim() === '' ? null : Number(psEditPrice);
    const url = psEditUrl.trim() === '' ? null : psEditUrl.trim();
    const bad = validatePriceSourceInput({ source: row.source, price, bookingUrl: url, checkedAt: psEditDate });
    if (bad) {
      setNoticeError(true);
      setNotice(`Compare prices: ${bad === 'blank' ? 'a row needs a price or a booking link.' : bad}`);
      return;
    }
    await run(`ps-save-${row.id}`, async () => {
      await updatePriceSource(stayId, row.id, { price, bookingUrl: url, checkedAt: psEditDate }, { admin: true });
      setPsEditId(null);
      setPsSources(await getPriceSources(stayId));
      setNoticeError(false);
      setNotice('Compare price updated.');
    });
  };
  const psDelete = (stayId: string, row: PriceSource) => {
    if (!window.confirm(`Remove the ${row.source} compare price for this stay? This cannot be undone.`)) return;
    run(`ps-del-${row.id}`, async () => {
      await deletePriceSource(stayId, row.id);
      setPsSources(await getPriceSources(stayId));
      setNoticeError(false);
      setNotice(`${row.source} compare price removed.`);
    });
  };
  // ---- Advertisements (Ads tab) ----
  const resetAdForm = () => {
    setEditingAd(null);
    setAdTitle(''); setAdType('banner'); setAdPlacement('homepage');
    setAdAdvertiser(''); setAdPrice(''); setAdStart(''); setAdEnd('');
    setAdImageUrl(''); setAdLinkUrl('');
  };
  const startAdEdit = (ad: ApiAd) => {
    setEditingAd(ad);
    setAdTitle(ad.title); setAdType(ad.type); setAdPlacement(ad.placement);
    setAdAdvertiser(ad.advertiser ?? ''); setAdPrice(ad.price == null ? '' : String(ad.price));
    setAdStart(ad.startDate ?? ''); setAdEnd(ad.endDate ?? '');
    setAdImageUrl(ad.imageUrl ?? ''); setAdLinkUrl(ad.linkUrl ?? '');
  };
  /** Client-side validation mirroring the server rules. Returns an error
   *  message, or null when the form is valid. */
  const adFormError = (): string | null => {
    if (!adTitle.trim()) return 'Give the ad a title.';
    if (!adType.trim()) return 'Choose an ad type.';
    if (!adPlacement.trim()) return 'Choose a placement.';
    if (adPrice.trim() !== '' && !(+adPrice >= 0)) return 'Price must be ₹0 or more.';
    if (adStart && adEnd && adEnd < adStart) return 'End date must be on or after the start date.';
    if (adImageUrl.trim() !== '' && !/^https?:\/\//.test(adImageUrl.trim())) return 'Image URL must start with http:// or https://.';
    if (adLinkUrl.trim() !== '' && !/^https?:\/\//.test(adLinkUrl.trim())) return 'Link URL must start with http:// or https://.';
    return null;
  };
  const saveAd = () => {
    const bad = adFormError();
    if (bad) { setNoticeError(true); setNotice(`Ad: ${bad}`); return; }
    const body = {
      title: adTitle.trim(), type: adType, placement: adPlacement.trim(),
      advertiser: adAdvertiser.trim() || undefined,
      price: adPrice.trim() === '' ? null : Math.round(+adPrice),
      startDate: adStart || null, endDate: adEnd || null,
      imageUrl: adImageUrl.trim() || undefined, linkUrl: adLinkUrl.trim() || undefined,
    };
    if (editingAd) {
      run(`ad-save-${editingAd.id}`, async () => {
        await patchAd(editingAd.id, body);
        resetAdForm();
        await refresh(`Ad "${body.title}" updated.`);
      });
    } else {
      run('ad-create', async () => {
        await createAd(body);
        resetAdForm();
        await refresh(`Ad "${body.title}" created.`);
      });
    }
  };
  const toggleAdPause = (ad: ApiAd) => {
    const toPaused = ad.status === 'active';
    run(`ad-toggle-${ad.id}`, async () => {
      await patchAd(ad.id, { status: toPaused ? 'paused' : 'active' });
      await refresh(toPaused ? `Ad "${ad.title}" paused — it no longer shows on the site.` : `Ad "${ad.title}" resumed — it shows on the site again.`);
    });
  };
  const removeAd = (ad: ApiAd) => {
    if (!window.confirm(`Permanently delete the ad "${ad.title}"? This cannot be undone.`)) return;
    run(`ad-del-${ad.id}`, async () => {
      await deleteAd(ad.id);
      if (editingAd?.id === ad.id) resetAdForm();
      await refresh(`Ad "${ad.title}" deleted.`);
    });
  };
  // Pending promotion requests, for the Ads tab badge.
  const pendingPromos = (apiPromos ?? []).filter((p) => p.status === 'pending').length;
  // Honest ad counts only — no impressions or clicks exist (no tracking).
  const adsByStatus = (apiAds ?? []).reduce<Record<string, number>>((m, a) => { m[a.status] = (m[a.status] ?? 0) + 1; return m; }, {});
  const adsByPlacement = (apiAds ?? []).reduce<Record<string, number>>((m, a) => { m[a.placement] = (m[a.placement] ?? 0) + 1; return m; }, {});
  const promosByStatus = (apiPromos ?? []).reduce<Record<string, number>>((m, p) => { m[p.status] = (m[p.status] ?? 0) + 1; return m; }, {});
  const sortedPromos = [...(apiPromos ?? [])].sort((a, b) => {
    const rank = (s: string) => (s === 'pending' ? 0 : s === 'approved' ? 1 : 2);
    return rank(a.status) - rank(b.status) || String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? ''));
  });

  const toggleSel = (set: Set<string>, setter: (s: Set<string>) => void, id: string) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id); else next.add(id);
    setter(next);
  };

  const searching = gq.trim().length >= 2;
  const gTotal = gResults ? gResults.properties.length + gResults.products.length + gResults.stays.length + gResults.bookings.length + gResults.users.length + gResults.offers.length + (gResults.enquiries?.length ?? 0) + (gResults.reports?.length ?? 0) + (gResults.blog?.length ?? 0) + (gResults.coupons?.length ?? 0) : 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-bold text-dim"><Link href="/" className="hover:text-coral">← Home</Link> / Admin Portal</p>
        <button onClick={signOut} className="rounded-full border border-line px-3 py-1.5 text-[13px] font-bold text-dim hover:border-coral hover:text-coral">Sign out of admin</button>
      </div>
      <h1 className="mt-3 font-display text-2xl font-extrabold text-text">Admin Portal</h1>
      <p className="mt-1 rounded-xl bg-amber-50 p-3 text-[13px] leading-relaxed text-amber-900">Hiding, removing or cancelling here takes effect across the whole site for everyone — listings, bookings and reports are stored in the database. {apiUp ? 'API connected.' : 'API unreachable right now — changes apply in this browser only until it returns.'}</p>

      {notice && <p className={`bf-fade-up mt-3 rounded-xl p-3 text-sm font-medium ${noticeError ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-800'}`}>{notice}</p>}

      {/* Global admin search — listings, bookings, users, offers. */}
      <div className="mt-4">
        <input value={gq} onChange={(e) => setGq(e.target.value)} placeholder="Search everything — listings, bookings, users, offers… (min 2 characters)" className={inputCls} aria-label="Global admin search" />
        {searching && gSearching && <p className="mt-2 text-xs text-faint">Searching…</p>}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[230px_1fr]">
        <aside className="bf-card flex h-fit gap-1 overflow-x-auto rounded-2xl p-2 lg:sticky lg:top-24 lg:block">
          {TABS.map((t) => (
            <button key={t} onClick={() => { setTab(t); setQ(''); setNotice(''); setGq(''); window.scrollTo({ top: 0 }); }} className={`shrink-0 rounded-xl px-3.5 py-2.5 text-left text-[13.5px] font-bold lg:block lg:w-full ${t === tab ? 'bg-coral text-white' : 'text-dim hover:bg-surface2'}`}>{t}{t === 'Approvals' && pendingTotal > 0 ? ` (${pendingTotal})` : ''}{t === 'Ads' && pendingPromos > 0 ? ` (${pendingPromos})` : ''}{t === 'Reports' && (openReports ? openReports.length : reports.length) > 0 ? ` (${openReports ? openReports.length : reports.length})` : ''}</button>
          ))}
          <div className="mt-2 hidden shrink-0 border-t border-line px-3.5 py-3 lg:block">
            <p className="text-xs font-bold text-dim">Quick links</p>
            <Link href="/dashboard/admin" className="mt-1.5 block text-[13px] font-medium text-coral hover:underline">Role dashboard (Admin)</Link>
            <Link href="/marketplace/post" className="mt-1 block text-[13px] font-medium text-coral hover:underline">Post an ad</Link>
            <Link href="/blog" className="mt-1 block text-[13px] font-medium text-coral hover:underline">View blog</Link>
          </div>
        </aside>

        <div className="min-w-0">
          {loading ? (
            <div className="bf-card mt-4 rounded-2xl p-5" aria-busy="true" aria-label="Loading admin data">
              <p className="text-sm font-semibold text-text">Loading admin data…</p>
              <div className="mt-4 space-y-3">
                <div className="h-4 animate-pulse rounded bg-surface2" />
                <div className="h-4 w-5/6 animate-pulse rounded bg-surface2" />
                <div className="h-4 w-2/3 animate-pulse rounded bg-surface2" />
              </div>
            </div>
          ) : searching ? (
            <div className="bf-card bf-lift mt-4 rounded-2xl p-4">
              <h2 className="font-semibold text-text">Search results for “{gq.trim()}” {gResults ? `(${gTotal})` : ''}</h2>
              <button className={btn + ' mt-2'} onClick={() => { setGq(''); setGResults(null); }}>Clear search</button>
              {!gResults ? <p className="mt-3 text-sm text-dim">{gSearching ? 'Searching…' : gError ? gError : 'Search is unavailable right now — the API did not return results. Please try again.'}</p> : gTotal === 0 ? (
                <p className="mt-3 text-sm text-dim">Nothing matched “{gq.trim()}”.</p>
              ) : (
                <div className="mt-3 space-y-4 text-sm">
                  {gResults.properties.length > 0 && <div><p className="font-bold text-dim">Properties</p>{gResults.properties.map((p) => <p key={p.id} className="mt-1"><Link href={`/properties/${p.id}?status=all&preview=1`} className="font-semibold text-coral hover:underline">{p.title}</Link> · {p.city} · {p.status}</p>)}</div>}
                  {gResults.products.length > 0 && <div><p className="font-bold text-dim">Marketplace</p>{gResults.products.map((p) => <p key={p.id} className="mt-1"><Link href={`/marketplace/${p.id}?status=all&preview=1`} className="font-semibold text-coral hover:underline">{p.title}</Link> · {p.city} · {p.status}</p>)}</div>}
                  {gResults.stays.length > 0 && <div><p className="font-bold text-dim">Stays</p>{gResults.stays.map((s) => <p key={s.id} className="mt-1"><Link href={`/stays/${s.id}?status=all&preview=1`} className="font-semibold text-coral hover:underline">{s.name}</Link> · {s.city} · {s.status}</p>)}</div>}
                  {gResults.bookings.length > 0 && <div><p className="font-bold text-dim">Bookings</p>{gResults.bookings.map((b) => <p key={b.id} className="mt-1"><strong>{b.code}</strong> · {b.stay} · {b.guestName} · {inr(b.total)} · {b.status}</p>)}</div>}
                  {gResults.users.length > 0 && <div><p className="font-bold text-dim">Users</p>{gResults.users.map((u) => <p key={u.id} className="mt-1"><strong>{u.name}</strong>{u.email ? ` · ${u.email}` : ''} · {u.role} · {u.status}</p>)}</div>}
                  {gResults.offers.length > 0 && <div><p className="font-bold text-dim">Offers</p>{gResults.offers.map((o) => <p key={o.id} className="mt-1"><strong>{inr(o.amount)}</strong> on {o.title} · {o.status} · {o.date}</p>)}</div>}
                  {(gResults.enquiries?.length ?? 0) > 0 && <div><p className="font-bold text-dim">Enquiries</p>{gResults.enquiries!.map((e) => <p key={e.id} className="mt-1"><strong>{e.kind === 'visit' ? 'Visit' : 'Contact'}</strong> · {e.item} · {e.name} · {e.date}</p>)}</div>}
                  {(gResults.reports?.length ?? 0) > 0 && <div><p className="font-bold text-dim">Reports</p>{gResults.reports!.map((r) => <p key={r.id} className="mt-1"><strong>{r.title}</strong> · {r.reason} · {r.status} · {r.date}</p>)}</div>}
                  {(gResults.blog?.length ?? 0) > 0 && <div><p className="font-bold text-dim">Blog</p>{gResults.blog!.map((b) => <p key={b.id} className="mt-1"><Link href={`/blog/${b.id}`} className="font-semibold text-coral hover:underline">{b.title}</Link> · {b.tag} · {b.date}</p>)}</div>}
                  {(gResults.coupons?.length ?? 0) > 0 && <div><p className="font-bold text-dim">Coupons</p>{gResults.coupons!.map((cp) => <p key={cp.code} className="mt-1"><strong>{cp.code}</strong> · {cp.percentOff}% off · {cp.active ? 'Active' : 'Disabled'}</p>)}</div>}
                </div>
              )}
            </div>
          ) : (
          <>
          {tab !== 'Overview' && tab !== 'Approvals' && tab !== 'Analytics' && tab !== 'Verified Projects' && tab !== 'Coupons' && tab !== 'Ads' && tab !== 'Notifications' && tab !== 'Settings' && tab !== 'Audit' && tab !== 'App Settings' && (
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${tab.toLowerCase()}…`} className="w-full rounded-xl border border-line bg-white px-4 py-2.5 text-sm text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25" />
          )}

          {tab === 'Overview' && (
            <>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                {kpis.map(([label, value]) => (
                  <div key={label} className="bf-card bf-lift rounded-2xl p-4">
                    <p className="font-display text-2xl font-extrabold text-text">{value}</p>
                    <p className="text-[13px] text-dim">{label}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div className="bf-card bf-lift rounded-2xl p-4">
                  <h2 className="font-semibold text-text">Live listings by segment</h2>
                  <div className="mt-4"><BarChart data={[['Properties', propsList.filter((p) => statusOf(p as ApiProperty) === 'approved').length], ['Marketplace', prodsList.filter((p) => statusOf(p as ApiProduct) === 'approved').length], ['Stays', staysList.filter((s) => statusOf(s as ApiStay) === 'approved').length], ['Blog posts', blogList.filter((b) => statusOf(b as ApiBlogPost) === 'approved').length]]} /></div>
                  {stats && (
                    <div className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
                      <p className="flex justify-between"><span className="text-dim">Booking revenue (confirmed)</span><strong>{inr(stats.revenue.bookingRevenue)}</strong></p>
                      <p className="flex justify-between"><span className="text-dim">Accepted offer value</span><strong>{inr(stats.revenue.acceptedOfferValue)}</strong></p>
                      <p className="flex justify-between"><span className="text-dim">Top property city</span><strong>{stats.topCities[0] ? `${stats.topCities[0].city} (${stats.topCities[0].count})` : '—'}</strong></p>
                      <p className="flex justify-between"><span className="text-dim">Top marketplace category</span><strong>{stats.topCategories[0] ? `${stats.topCategories[0].category} (${stats.topCategories[0].count})` : '—'}</strong></p>
                      <p className="flex justify-between"><span className="text-dim">Views → bookings conversion</span><strong>{stats.conversionPct}% ({stats.viewsTotal.toLocaleString('en-IN')} views)</strong></p>
                    </div>
                  )}
                </div>
                <div className="bf-card bf-lift rounded-2xl p-4">
                  <h2 className="font-semibold text-text">Latest activity</h2>
                  {bookings.length + offers.length + enquiries.length === 0 && <p className="mt-3 text-sm text-dim">No bookings, offers or enquiries yet. They appear here the moment a visitor makes one.</p>}
                  <ul className="mt-3 space-y-2 text-sm">
                    {bookings.slice(0, 3).map((b) => <li key={b.code} className="rounded-xl bg-bgsoft px-3 py-2"><strong>{b.stay}</strong> · {b.city} · {b.code} · {inr(b.total)}</li>)}
                    {offers.slice(0, 3).map((o) => <li key={o.productId + o.date} className="rounded-xl bg-bgsoft px-3 py-2"><strong>Offer {inr(o.amount)}</strong> on {o.title} · {o.date}</li>)}
                    {enquiries.slice(0, 3).map((e) => <li key={e.item + e.date} className="rounded-xl bg-bgsoft px-3 py-2"><strong>{e.kind === 'visit' ? 'Visit' : 'Contact'} enquiry</strong> · {e.item} · {e.name} · {e.date}</li>)}
                  </ul>
                  {pendingTotal > 0 && <button onClick={() => setTab('Approvals')} className="mt-3 rounded-xl bg-coral px-4 py-2 text-sm font-bold text-white hover:bg-coral-dark">{pendingTotal} listing{pendingTotal === 1 ? '' : 's'} waiting for review →</button>}
                </div>
              </div>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div className="bf-card bf-lift rounded-2xl p-4">
                  <h2 className="font-semibold text-text">Platform health</h2>
                  <ul className="mt-3 space-y-2 text-sm text-dim">
                    <li className="flex items-center justify-between rounded-xl bg-bgsoft px-3 py-2"><span>Catalogue</span><strong className="text-text">{propsList.length + prodsList.length + staysList.length} listings</strong></li>
                    <li className="flex items-center justify-between rounded-xl bg-bgsoft px-3 py-2"><span>Blog</span><strong className="text-text">{blogList.filter((b) => statusOf(b as ApiBlogPost) === 'approved').length} live posts</strong></li>
                    <li className="flex items-center justify-between rounded-xl bg-bgsoft px-3 py-2"><span>Hidden by admin</span><strong className="text-text">{hiddenProps.length + hiddenProds.length + hiddenStays.length + hiddenBlog.length} items</strong></li>
                    <li className="flex items-center justify-between rounded-xl bg-bgsoft px-3 py-2"><span>Data mode</span><strong className="text-text">{apiUp ? 'API + Postgres' : 'Offline — browser only'}</strong></li>
                  </ul>
                </div>
                <div className="bf-card bf-lift rounded-2xl p-4">
                  <h2 className="font-semibold text-text">Quick actions</h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link href="/marketplace/post" className="bf-btn-3d rounded-xl px-4 py-2.5 text-sm font-bold text-white">+ Post an ad</Link>
                    <button onClick={() => setTab('Bookings')} className="rounded-xl border border-line px-4 py-2.5 text-sm font-bold text-text hover:border-coral">Review bookings</button>
                    <button onClick={() => setTab('Offers & Enquiries')} className="rounded-xl border border-line px-4 py-2.5 text-sm font-bold text-text hover:border-coral">Review offers</button>
                    <Link href="/" className="rounded-xl border border-line px-4 py-2.5 text-sm font-bold text-text hover:border-coral">View live site →</Link>
                  </div>
                  <p className="mt-3 text-[13px] leading-relaxed text-dim">Tip: hiding a listing removes it from search, the homepage rails and its category page at once. Use the tabs on the left to manage each section.</p>
                </div>
              </div>
              {audit.length > 0 && (
                <div className="bf-card bf-lift mt-4 rounded-2xl p-4">
                  <h2 className="font-semibold text-text">Recent admin activity</h2>
                  <ul className="mt-3 space-y-2 text-sm">
                    {audit.slice(0, 8).map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-bgsoft px-3 py-2">
                        <span><strong>{a.action}</strong> · {a.entityType} {a.entityId} {a.detail ? `· ${a.detail}` : ''}</span>
                        <span className="text-xs text-faint">{new Date(a.createdAt).toLocaleString('en-IN')}</span>
                      </li>
                    ))}
                  </ul>
                  <button onClick={() => setTab('Audit')} className="mt-3 text-sm font-bold text-coral hover:underline">View full audit log →</button>
                </div>
              )}
            </>
          )}

          {tab === 'Analytics' && (
            <>
              {!stats ? <p className="bf-card mt-4 rounded-2xl p-5 text-sm text-dim">Analytics need the API — it is unreachable right now, so no figures are shown rather than guessed ones.</p> : (
                <>
                  <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                    {([
                      ['Booking revenue', inr(stats.revenue.bookingRevenue)],
                      ['Accepted offer value', inr(stats.revenue.acceptedOfferValue)],
                      ['Confirmed bookings', String(stats.counts.bookings_confirmed ?? 0)],
                      ['Views → bookings', `${stats.conversionPct}%`],
                    ] as [string, string][]).map(([label, value]) => (
                      <div key={label} className="bf-card bf-lift rounded-2xl p-4">
                        <p className="font-display text-2xl font-extrabold text-text">{value}</p>
                        <p className="text-[13px] text-dim">{label}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 grid gap-4 lg:grid-cols-2">
                    <div className="bf-card bf-lift rounded-2xl p-4">
                      <h2 className="font-semibold text-text">Bookings — last 14 days</h2>
                      <p className="text-xs text-faint">Confirmed bookings per day, from real booking rows.</p>
                      <div className="mt-4"><BarChart data={stats.trend.map((t) => [t.date.slice(5), t.bookings])} /></div>
                    </div>
                    <div className="bf-card bf-lift rounded-2xl p-4">
                      <h2 className="font-semibold text-text">Revenue — last 14 days</h2>
                      <p className="text-xs text-faint">Confirmed booking revenue per day.</p>
                      <ul className="mt-4 space-y-2 text-sm">
                        {stats.trend.filter((t) => t.bookings > 0).length === 0 && <li className="text-dim">No confirmed bookings in the last 14 days.</li>}
                        {stats.trend.filter((t) => t.bookings > 0).map((t) => (
                          <li key={t.date} className="flex justify-between rounded-xl bg-bgsoft px-3 py-2"><span>{t.date} · {t.bookings} booking{t.bookings === 1 ? '' : 's'}</span><strong>{inr(t.revenue)}</strong></li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div className="mt-4 grid gap-4 lg:grid-cols-2">
                    <div className="bf-card bf-lift rounded-2xl p-4">
                      <h2 className="font-semibold text-text">Top property cities</h2>
                      <div className="mt-4"><BarChart data={stats.topCities.map((t) => [t.city, t.count])} /></div>
                    </div>
                    <div className="bf-card bf-lift rounded-2xl p-4">
                      <h2 className="font-semibold text-text">Top marketplace categories</h2>
                      <div className="mt-4"><BarChart data={stats.topCategories.map((t) => [t.category, t.count])} /></div>
                      <h2 className="mt-6 font-semibold text-text">Top stay cities</h2>
                      <div className="mt-4"><BarChart data={stats.topStayCities.map((t) => [t.city, t.count])} /></div>
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-faint">Conversion = confirmed stay bookings ÷ total recorded property-listing views ({stats.viewsTotal.toLocaleString('en-IN')} views). All figures are computed from database rows — nothing here is estimated or invented.</p>
                </>
              )}
            </>
          )}

          {tab === 'Verified Projects' && (
            <>
              <div className="bf-card bf-lift mt-4 rounded-2xl p-4">
                <h2 className="font-semibold text-text">Verified Projects — genuine RERA records</h2>
                <p className="mt-1 text-[13px] leading-relaxed text-dim">Projects imported from free public RERA lists (MahaRERA CSV, state RERA portals, IndiaPropertyRegister). RERA records carry no prices — this section never shows one. A weekly sync runs automatically every Sunday 02:00 UTC: the free CSV re-import always runs; the IndiaPropertyRegister sync only while free credit remains.</p>
                {!vpStatus ? (
                  <>
                    <p className="mt-4 text-sm text-dim">{vpError || 'Loading verified-projects status…'}</p>
                    <button className={btn + ' mt-3'} disabled={busy === 'vp-retry'} onClick={() => run('vp-retry', async () => { await loadAll(); })}>{busy === 'vp-retry' ? 'Retrying…' : 'Retry'}</button>
                  </>
                ) : (
                  <>
                    {!vpStatus.tablesReady && (
                      <p className="mt-3 rounded-xl bg-amber-50 p-3 text-[13px] leading-relaxed text-amber-900">The verified-projects tables are not set up in the database yet — run the migration (scripts/verified-projects-migrate.ts) and the first import before syncing. The source list and free-credit balance below are still shown.</p>
                    )}
                    <div className="mt-4 grid grid-cols-2 gap-3 xl:grid-cols-4">
                      {([
                        ['Verified projects', String(vpStatus.totalRecords)],
                        ['States covered', String(vpStatus.states.length)],
                        ['Metro cities covered', String(vpStatus.metros.length)],
                        ['Free credit remaining', `${vpStatus.credit.remaining} / ${vpStatus.credit.limit}`],
                      ] as [string, string][]).map(([label, value]) => (
                        <div key={label} className="rounded-2xl bg-bgsoft p-4">
                          <p className="font-display text-2xl font-extrabold text-text">{value}</p>
                          <p className="text-[13px] text-dim">{label}</p>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 grid gap-4 lg:grid-cols-2">
                      <div>
                        <h3 className="font-semibold text-text">Records per state</h3>
                        {vpStatus.states.length === 0
                          ? <p className="mt-2 text-sm text-dim">No verified records yet — run the first sync below.</p>
                          : <div className="mt-3"><BarChart data={vpStatus.states.slice(0, 8).map((s) => [s.state, s.count])} /></div>}
                      </div>
                      <div>
                        <h3 className="font-semibold text-text">Records per metro city</h3>
                        {vpStatus.metros.length === 0
                          ? <p className="mt-2 text-sm text-dim">No metro records yet — run the first sync below.</p>
                          : <div className="mt-3"><BarChart data={vpStatus.metros.map((m) => [m.metro, m.count])} /></div>}
                      </div>
                    </div>
                    <h3 className="mt-5 font-semibold text-text">Sources</h3>
                    <div className="mt-2 overflow-x-auto">
                      <table className="w-full min-w-[640px]">
                        <thead><tr className="border-b border-line"><th className={th}>Source</th><th className={th}>Type</th><th className={th}>Last sync</th><th className={th}>Records</th><th className={th}>Free credit</th><th className={th}>Notes</th></tr></thead>
                        <tbody>
                          {vpStatus.sources.map((s) => (
                            <tr key={s.key} className="border-t border-line">
                              <td className={td}><strong>{s.label}</strong>{s.free ? <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-bold text-green-800">Free</span> : null}</td>
                              <td className={td}>{s.kind === 'api' ? 'API' : 'CSV import'}</td>
                              <td className={td}>{fmtSyncDate(s.lastSyncAt)}</td>
                              <td className={td}>{s.recordsTotal}</td>
                              <td className={td}>{s.creditRemaining === null ? '—' : `${s.creditRemaining} left (${s.creditUsed ?? 0}/${s.creditLimit ?? 0} used)`}</td>
                              <td className={td}>{s.notes ?? <span className="text-faint">—</span>}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="mt-3 text-xs text-faint">Last sync across all sources: {fmtSyncDate(vpStatus.lastSyncAt)}.</p>
                    <h3 className="mt-5 font-semibold text-text">Re-run sync</h3>
                    <p className="mt-1 text-[13px] text-dim">The CSV re-import is free and always allowed. The IndiaPropertyRegister sync spends free credit and is refused by the server once the allowance ({vpStatus.credit.limit} calls) is used up — no call is made.</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button className={btnPrimary} disabled={busy === 'vp-sync-csv' || !vpStatus.tablesReady} onClick={() => run('vp-sync-csv', async () => { const r = await triggerVerifiedProjectsSync('csv'); await refresh(r.message); })}>{busy === 'vp-sync-csv' ? 'Syncing…' : 'Re-run CSV re-import (free)'}</button>
                      <button className={btnPrimary} disabled={busy === 'vp-sync-ipr' || !vpStatus.tablesReady || vpStatus.credit.exhausted} onClick={() => run('vp-sync-ipr', async () => { const r = await triggerVerifiedProjectsSync('ipr'); await refresh(r.message); })}>{busy === 'vp-sync-ipr' ? 'Syncing…' : vpStatus.credit.exhausted ? 'IndiaPropertyRegister sync — credit exhausted' : `Run IndiaPropertyRegister sync (${vpStatus.credit.remaining} free calls left)`}</button>
                    </div>
                    {!vpStatus.tablesReady && <p className="mt-2 text-[13px] text-dim">Sync is disabled until the tables are set up.</p>}
                  </>
                )}
              </div>
            </>
          )}

          {tab === 'Approvals' && (
            <div className="bf-card bf-lift mt-4 rounded-2xl p-4">
              <h2 className="font-semibold text-text">Pending review ({pendingTotal})</h2>
              <p className="mt-1 text-[13px] text-dim">New user posts land here and stay hidden from the public site until approved. Approve puts a listing live; Reject keeps it hidden permanently.</p>
              {pendingTotal === 0 ? <p className="mt-4 text-sm text-dim">Nothing waiting — every listing is reviewed.</p> : (
                <div className="mt-4 space-y-3">
                  {([
                    ['property', pendingProps],
                    ['product', pendingProds],
                    ['stay', pendingStays],
                  ] as const).flatMap(([kind, items]) => items.map((item) => {
                    const id = item.id;
                    const title = 'title' in item ? (item as ApiProperty).title : 'name' in item ? (item as ApiStay).name : (item as ApiProduct).title;
                    const city = item.city;
                    const href = kind === 'property' ? `/properties/${id}?status=all&preview=1` : kind === 'product' ? `/marketplace/${id}?status=all&preview=1` : `/stays/${id}?status=all&preview=1`;
                    const key = `${kind}-${id}`;
                    return (
                      <div key={key} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-bgsoft px-3 py-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-text">{title} <span className="ml-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">{kind}</span></p>
                          <p className="text-xs text-faint">{city} · posted by a user · pending</p>
                        </div>
                        <div className="flex gap-2">
                          <Link href={href} className={btn}>Preview</Link>
                          <button className={btn} disabled={busy === key + '-a'} onClick={() => run(key + '-a', () => approveReject(kind, id, title, true))}>{busy === key + '-a' ? 'Approving…' : 'Approve'}</button>
                          <button className={btnDanger} disabled={busy === key + '-r'} onClick={() => { if (window.confirm(`Reject "${title}"? It will stay hidden from the public site.`)) run(key + '-r', () => approveReject(kind, id, title, false)); }}>{busy === key + '-r' ? 'Rejecting…' : 'Reject'}</button>
                        </div>
                      </div>
                    );
                  }))}
                </div>
              )}
            </div>
          )}

          {tab === 'Properties' && (
            <>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button className={btn} onClick={() => downloadCsv('brikflo-properties.csv', ['id', 'title', 'city', 'locality', 'type', 'price', 'status', 'source'], propsList.map((p) => [p.id, p.title, p.city, p.locality, p.listingType, p.price, statusOf(p as ApiProperty), (p as ApiProperty).source ?? '']))}>↓ Export CSV</button>
                {selProps.size > 0 && (
                  <span className="flex flex-wrap items-center gap-2 rounded-xl bg-coral/10 px-3 py-2 text-sm font-semibold text-text">
                    {selProps.size} selected
                    <button className={btn} disabled={busy === 'bulk-props-hide'} onClick={() => run('bulk-props-hide', () => bulkAction('property', [...selProps], 'hide'))}>{busy === 'bulk-props-hide' ? 'Hiding…' : 'Hide'}</button>
                    <button className={btn} disabled={busy === 'bulk-props-show'} onClick={() => run('bulk-props-show', () => bulkAction('property', [...selProps], 'show'))}>{busy === 'bulk-props-show' ? 'Showing…' : 'Show'}</button>
                    <button className={btn} disabled={busy === 'bulk-props-approve'} onClick={() => run('bulk-props-approve', () => bulkAction('property', [...selProps], 'approve'))}>{busy === 'bulk-props-approve' ? 'Approving…' : 'Approve'}</button>
                    <button className={btn} disabled={busy === 'bulk-props-reject'} onClick={() => { if (window.confirm(`Reject ${selProps.size} selected propert${selProps.size === 1 ? 'y' : 'ies'}? They will stay hidden from the public site.`)) run('bulk-props-reject', () => bulkAction('property', [...selProps], 'reject')); }}>{busy === 'bulk-props-reject' ? 'Rejecting…' : 'Reject'}</button>
                    <button className={btnDanger} disabled={busy === 'bulk-props-del'} onClick={() => { if (window.confirm(`Permanently delete ${selProps.size} selected propert${selProps.size === 1 ? 'y' : 'ies'}? This cannot be undone.`)) run('bulk-props-del', () => bulkAction('property', [...selProps], 'delete')); }}>{busy === 'bulk-props-del' ? 'Deleting…' : 'Delete'}</button>
                  </span>
                )}
              </div>
              <div className="bf-card mt-3 overflow-x-auto rounded-2xl">
                <table className="w-full min-w-[640px]">
                  <thead><tr className="border-b border-line"><th className={th}><input type="checkbox" aria-label="Select all properties on this page" checked={propsList.filter((p) => match(`${p.title} ${p.city} ${p.locality}`)).length > 0 && propsList.filter((p) => match(`${p.title} ${p.city} ${p.locality}`)).every((p) => selProps.has(p.id))} onChange={(e) => { const rows = propsList.filter((p) => match(`${p.title} ${p.city} ${p.locality}`)); setSelProps(e.target.checked ? new Set(rows.map((p) => p.id)) : new Set()); }} /></th><th className={th}>Listing</th><th className={th}>City</th><th className={th}>Type</th><th className={th}>Price</th><th className={th}>Status</th><th className={th}>Action</th></tr></thead>
                  <tbody>
                    {propsList.filter((p) => match(`${p.title} ${p.city} ${p.locality}`)).map((p) => {
                      const hidden = isHidden('property', p.id, (p as ApiProperty).status);
                      const mine = isMine(p);
                      const status = statusOf(p as ApiProperty);
                      return (
                        <tr key={p.id} className="border-t border-line">
                          <td className={td}><input type="checkbox" aria-label={`Select ${p.title}`} checked={selProps.has(p.id)} onChange={() => toggleSel(selProps, setSelProps, p.id)} /></td>
                          <td className={td}><Link href={`/properties/${p.id}`} className="font-semibold text-coral hover:underline">{p.title}</Link><span className="block text-xs text-faint">{p.locality}{mine ? ' · Your listing' : ''}</span></td>
                          <td className={td}>{p.city}</td>
                          <td className={td}>{p.listingType}</td>
                          <td className={td}>{p.priceLabel}</td>
                          <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${hidden ? 'bg-surface2 text-dim' : status === 'pending' ? 'bg-amber-100 text-amber-800' : status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-coral/10 text-coral'}`}>{hidden ? 'Hidden' : status === 'pending' ? 'Pending' : status === 'rejected' ? 'Rejected' : 'Live'}</span></td>
                          <td className={td}><div className="flex gap-2">
                            {status === 'pending' && <button className={btn} disabled={busy === `ap-${p.id}`} onClick={() => run(`ap-${p.id}`, () => approveReject('property', p.id, p.title, true))}>{busy === `ap-${p.id}` ? '…' : 'Approve'}</button>}
                            {hidden
                              ? <button className={btn} disabled={busy === `hs-${p.id}`} onClick={() => run(`hs-${p.id}`, () => hideShow('property', p.id, p.title, true))}>{busy === `hs-${p.id}` ? '…' : 'Show'}</button>
                              : <button className={btn} disabled={busy === `hs-${p.id}`} onClick={() => run(`hs-${p.id}`, () => hideShow('property', p.id, p.title, false))}>{busy === `hs-${p.id}` ? '…' : 'Hide'}</button>}
                            {mine && <button className={btnDanger} disabled={busy === `rm-${p.id}`} onClick={() => { if (window.confirm(`Permanently remove "${p.title}"? This cannot be undone.`)) run(`rm-${p.id}`, () => removeListing('property', p.id, p.title)); }}>{busy === `rm-${p.id}` ? '…' : 'Remove'}</button>}
                          </div></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === 'Marketplace' && (
            <>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button className={btn} onClick={() => downloadCsv('brikflo-marketplace.csv', ['id', 'title', 'category', 'city', 'price', 'seller', 'status', 'source'], prodsList.map((m) => [m.id, m.title, m.category, m.city, m.price, m.seller, statusOf(m as ApiProduct), (m as ApiProduct).source ?? '']))}>↓ Export CSV</button>
                {selProds.size > 0 && (
                  <span className="flex flex-wrap items-center gap-2 rounded-xl bg-coral/10 px-3 py-2 text-sm font-semibold text-text">
                    {selProds.size} selected
                    <button className={btn} disabled={busy === 'bulk-prods-hide'} onClick={() => run('bulk-prods-hide', () => bulkAction('product', [...selProds], 'hide'))}>{busy === 'bulk-prods-hide' ? 'Hiding…' : 'Hide'}</button>
                    <button className={btn} disabled={busy === 'bulk-prods-show'} onClick={() => run('bulk-prods-show', () => bulkAction('product', [...selProds], 'show'))}>{busy === 'bulk-prods-show' ? 'Showing…' : 'Show'}</button>
                    <button className={btn} disabled={busy === 'bulk-prods-approve'} onClick={() => run('bulk-prods-approve', () => bulkAction('product', [...selProds], 'approve'))}>{busy === 'bulk-prods-approve' ? 'Approving…' : 'Approve'}</button>
                    <button className={btn} disabled={busy === 'bulk-prods-reject'} onClick={() => { if (window.confirm(`Reject ${selProds.size} selected item${selProds.size === 1 ? '' : 's'}? They will stay hidden from the public site.`)) run('bulk-prods-reject', () => bulkAction('product', [...selProds], 'reject')); }}>{busy === 'bulk-prods-reject' ? 'Rejecting…' : 'Reject'}</button>
                    <button className={btnDanger} disabled={busy === 'bulk-prods-del'} onClick={() => { if (window.confirm(`Permanently delete ${selProds.size} selected item${selProds.size === 1 ? '' : 's'}? This cannot be undone.`)) run('bulk-prods-del', () => bulkAction('product', [...selProds], 'delete')); }}>{busy === 'bulk-prods-del' ? 'Deleting…' : 'Delete'}</button>
                  </span>
                )}
              </div>
              <div className="bf-card mt-3 overflow-x-auto rounded-2xl">
                <table className="w-full min-w-[640px]">
                  <thead><tr className="border-b border-line"><th className={th}><input type="checkbox" aria-label="Select all marketplace items on this page" checked={prodsList.filter((m) => match(`${m.title} ${m.category} ${m.city} ${m.seller}`)).length > 0 && prodsList.filter((m) => match(`${m.title} ${m.category} ${m.city} ${m.seller}`)).every((m) => selProds.has(m.id))} onChange={(e) => { const rows = prodsList.filter((m) => match(`${m.title} ${m.category} ${m.city} ${m.seller}`)); setSelProds(e.target.checked ? new Set(rows.map((m) => m.id)) : new Set()); }} /></th><th className={th}>Item</th><th className={th}>Category</th><th className={th}>City</th><th className={th}>Price</th><th className={th}>Seller</th><th className={th}>Status</th><th className={th}>Action</th></tr></thead>
                  <tbody>
                    {prodsList.filter((m) => match(`${m.title} ${m.category} ${m.city} ${m.seller}`)).map((m) => {
                      const hidden = isHidden('product', m.id, (m as ApiProduct).status);
                      const mine = isMine(m);
                      const status = statusOf(m as ApiProduct);
                      return (
                        <tr key={m.id} className={`border-t border-line ${mine ? 'bg-coral/[0.03]' : ''}`}>
                          <td className={td}><input type="checkbox" aria-label={`Select ${m.title}`} checked={selProds.has(m.id)} onChange={() => toggleSel(selProds, setSelProds, m.id)} /></td>
                          <td className={td}><Link href={`/marketplace/${m.id}`} className="font-semibold text-coral hover:underline">{m.title}</Link>{mine && <span className="block text-xs text-faint">User-posted ad</span>}</td>
                          <td className={td}>{m.category}</td>
                          <td className={td}>{m.city}</td>
                          <td className={td}>{inr(m.price)}</td>
                          <td className={td}>{m.seller}{m.verified ? ' ✓' : ''}</td>
                          <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${hidden ? 'bg-surface2 text-dim' : status === 'pending' ? 'bg-amber-100 text-amber-800' : status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-coral/10 text-coral'}`}>{hidden ? 'Hidden' : status === 'pending' ? 'Pending' : status === 'rejected' ? 'Rejected' : 'Live'}</span></td>
                          <td className={td}><div className="flex gap-2">
                            {status === 'pending' && <button className={btn} disabled={busy === `ap-${m.id}`} onClick={() => run(`ap-${m.id}`, () => approveReject('product', m.id, m.title, true))}>{busy === `ap-${m.id}` ? '…' : 'Approve'}</button>}
                            {hidden
                              ? <button className={btn} disabled={busy === `hs-${m.id}`} onClick={() => run(`hs-${m.id}`, () => hideShow('product', m.id, m.title, true))}>{busy === `hs-${m.id}` ? '…' : 'Show'}</button>
                              : <button className={btn} disabled={busy === `hs-${m.id}`} onClick={() => run(`hs-${m.id}`, () => hideShow('product', m.id, m.title, false))}>{busy === `hs-${m.id}` ? '…' : 'Hide'}</button>}
                            {mine && <button className={btnDanger} disabled={busy === `rm-${m.id}`} onClick={() => { if (window.confirm(`Permanently remove "${m.title}"? This cannot be undone.`)) run(`rm-${m.id}`, () => removeListing('product', m.id, m.title)); }}>{busy === `rm-${m.id}` ? '…' : 'Remove'}</button>}
                          </div></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === 'Rentomojo' && <RentomojoAdmin onAuthFailed={authFailed} />}

          {tab === 'Stays' && (
            <>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button className={btn} onClick={() => downloadCsv('brikflo-stays.csv', ['id', 'name', 'city', 'area', 'type', 'price', 'rating', 'status', 'source'], staysList.map((s) => [s.id, s.name, s.city, s.area, s.type, s.price, s.rating, statusOf(s as ApiStay), (s as ApiStay).source ?? '']))}>↓ Export CSV</button>
                {selStays.size > 0 && (
                  <span className="flex flex-wrap items-center gap-2 rounded-xl bg-coral/10 px-3 py-2 text-sm font-semibold text-text">
                    {selStays.size} selected
                    <button className={btn} disabled={busy === 'bulk-stays-hide'} onClick={() => run('bulk-stays-hide', () => bulkAction('stay', [...selStays], 'hide'))}>{busy === 'bulk-stays-hide' ? 'Hiding…' : 'Hide'}</button>
                    <button className={btn} disabled={busy === 'bulk-stays-show'} onClick={() => run('bulk-stays-show', () => bulkAction('stay', [...selStays], 'show'))}>{busy === 'bulk-stays-show' ? 'Showing…' : 'Show'}</button>
                    <button className={btn} disabled={busy === 'bulk-stays-approve'} onClick={() => run('bulk-stays-approve', () => bulkAction('stay', [...selStays], 'approve'))}>{busy === 'bulk-stays-approve' ? 'Approving…' : 'Approve'}</button>
                    <button className={btn} disabled={busy === 'bulk-stays-reject'} onClick={() => { if (window.confirm(`Reject ${selStays.size} selected stay${selStays.size === 1 ? '' : 's'}? They will stay hidden from the public site.`)) run('bulk-stays-reject', () => bulkAction('stay', [...selStays], 'reject')); }}>{busy === 'bulk-stays-reject' ? 'Rejecting…' : 'Reject'}</button>
                    <button className={btnDanger} disabled={busy === 'bulk-stays-del'} onClick={() => { if (window.confirm(`Permanently delete ${selStays.size} selected stay${selStays.size === 1 ? '' : 's'}? This cannot be undone.`)) run('bulk-stays-del', () => bulkAction('stay', [...selStays], 'delete')); }}>{busy === 'bulk-stays-del' ? 'Deleting…' : 'Delete'}</button>
                  </span>
                )}
              </div>
              <div className="bf-card mt-3 overflow-x-auto rounded-2xl">
                <table className="w-full min-w-[640px]">
                  <thead><tr className="border-b border-line"><th className={th}><input type="checkbox" aria-label="Select all stays on this page" checked={staysList.filter((s) => match(`${s.name} ${s.city} ${s.area}`)).length > 0 && staysList.filter((s) => match(`${s.name} ${s.city} ${s.area}`)).every((s) => selStays.has(s.id))} onChange={(e) => { const rows = staysList.filter((s) => match(`${s.name} ${s.city} ${s.area}`)); setSelStays(e.target.checked ? new Set(rows.map((s) => s.id)) : new Set()); }} /></th><th className={th}>Stay</th><th className={th}>City</th><th className={th}>Type</th><th className={th}>Price / night</th><th className={th}>Rating</th><th className={th}>Status</th><th className={th}>Action</th></tr></thead>
                  <tbody>
                    {staysList.filter((s) => match(`${s.name} ${s.city} ${s.area}`)).map((s) => {
                      const hidden = isHidden('stay', s.id, (s as ApiStay).status);
                      const mine = isMine(s);
                      const paused = 'available' in s && !s.available;
                      const status = statusOf(s as ApiStay);
                      return (
                        <Fragment key={s.id}>
                        <tr className="border-t border-line">
                          <td className={td}><input type="checkbox" aria-label={`Select ${s.name}`} checked={selStays.has(s.id)} onChange={() => toggleSel(selStays, setSelStays, s.id)} /></td>
                          <td className={td}><Link href={`/stays/${s.id}`} className="font-semibold text-coral hover:underline">{s.name}</Link><span className="block text-xs text-faint">{s.area}{mine ? ' · Your listing' : ''}</span></td>
                          <td className={td}>{s.city}</td>
                          <td className={td}>{s.type}</td>
                          <td className={td}>{inr(s.price)}</td>
                          <td className={td}>{s.rating} ★ ({s.reviews})</td>
                          <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${hidden ? 'bg-surface2 text-dim' : paused ? 'bg-amber-100 text-amber-800' : status === 'pending' ? 'bg-amber-100 text-amber-800' : status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-coral/10 text-coral'}`}>{hidden ? 'Hidden' : paused ? 'Paused by host' : status === 'pending' ? 'Pending' : status === 'rejected' ? 'Rejected' : 'Live'}</span></td>
                          <td className={td}><div className="flex gap-2">
                            <button className={btn} disabled={busy === `ps-load-${s.id}`} onClick={() => openPsPanel(s.id)}>{psStayId === s.id ? 'Hide prices' : 'Prices'}</button>
                            {status === 'pending' && <button className={btn} disabled={busy === `ap-${s.id}`} onClick={() => run(`ap-${s.id}`, () => approveReject('stay', s.id, s.name, true))}>{busy === `ap-${s.id}` ? '…' : 'Approve'}</button>}
                            {hidden
                              ? <button className={btn} disabled={busy === `hs-${s.id}`} onClick={() => run(`hs-${s.id}`, () => hideShow('stay', s.id, s.name, true))}>{busy === `hs-${s.id}` ? '…' : 'Show'}</button>
                              : <button className={btn} disabled={busy === `hs-${s.id}`} onClick={() => run(`hs-${s.id}`, () => hideShow('stay', s.id, s.name, false))}>{busy === `hs-${s.id}` ? '…' : 'Hide'}</button>}
                            {mine && <button className={btnDanger} disabled={busy === `rm-${s.id}`} onClick={() => { if (window.confirm(`Permanently remove "${s.name}"? This cannot be undone.`)) run(`rm-${s.id}`, () => removeListing('stay', s.id, s.name)); }}>{busy === `rm-${s.id}` ? '…' : 'Remove'}</button>}
                          </div></td>
                        </tr>
                        {psStayId === s.id && (
                          <tr className="border-t border-line bg-bgsoft">
                            <td colSpan={8} className={td}>
                              <p className="font-bold">Compare prices — {s.name}</p>
                              <p className="mt-1 text-xs text-dim">Partner prices entered by a host or admin, with the date last checked. “Brikflo Direct” is the stay’s own price above and is never entered here. A row with no stored price shows as a “Check price” link on the stay page, never as a price.</p>
                              {psSources === null ? (
                                <p className="mt-2 text-sm text-dim">{busy === `ps-load-${s.id}` ? 'Loading…' : 'Could not load compare prices — close and reopen this panel to retry.'}</p>
                              ) : psSources.length === 0 ? (
                                <p className="mt-2 text-sm text-dim">No compare prices yet for this stay.</p>
                              ) : (
                                <ul className="mt-2 space-y-2">
                                  {psSources.map((row) => (
                                    <li key={row.id} className="rounded-xl border border-line bg-white p-3 text-sm">
                                      {psEditId === row.id ? (
                                        <div className="flex flex-wrap items-end gap-2">
                                          <label className="text-xs text-faint">Price / night ₹<input type="number" min={1} step={1} value={psEditPrice} onChange={(e) => setPsEditPrice(e.target.value)} placeholder="e.g. 5200" className="ml-1 w-28 rounded border border-line bg-white px-2 py-1 text-sm text-text" /></label>
                                          <label className="text-xs text-faint">Booking link<input type="url" inputMode="url" value={psEditUrl} onChange={(e) => setPsEditUrl(e.target.value)} placeholder="https://…" className="ml-1 w-56 rounded border border-line bg-white px-2 py-1 text-sm text-text" /></label>
                                          <label className="text-xs text-faint">Checked on<input type="date" value={psEditDate} onChange={(e) => setPsEditDate(e.target.value)} className="ml-1 rounded border border-line bg-white px-2 py-1 text-sm text-text" /></label>
                                          <button className={btn} disabled={busy === `ps-save-${row.id}`} onClick={() => psSaveEdit(s.id, row)}>{busy === `ps-save-${row.id}` ? 'Saving…' : 'Save'}</button>
                                          <button className={btn} onClick={() => setPsEditId(null)}>Cancel</button>
                                        </div>
                                      ) : (
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                          <strong>{row.source}</strong>
                                          <span>{row.price !== null ? `${inr(row.price)}/night` : 'No price — check link'}</span>
                                          {row.bookingUrl && <a href={row.bookingUrl} target="_blank" rel="noreferrer" className="font-semibold text-coral hover:underline">Booking link ↗</a>}
                                          {row.checkedAt && <span className="text-xs text-faint">Checked {row.checkedAt.slice(0, 10)}</span>}
                                          <span className="flex gap-2">
                                            <button className={btn} onClick={() => { setPsEditId(row.id); setPsEditPrice(row.price === null ? '' : String(row.price)); setPsEditUrl(row.bookingUrl ?? ''); setPsEditDate(row.checkedAt ? row.checkedAt.slice(0, 10) : todayIso()); }}>Edit</button>
                                            <button className={btnDanger} disabled={busy === `ps-del-${row.id}`} onClick={() => psDelete(s.id, row)}>{busy === `ps-del-${row.id}` ? 'Deleting…' : 'Delete'}</button>
                                          </span>
                                        </div>
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              )}
                              {(() => {
                                const used = new Set((psSources ?? []).map((r) => r.source));
                                const free = PARTNER_LABELS.filter((l) => !used.has(l));
                                if (psSources !== null && free.length === 0) return <p className="mt-3 text-xs text-dim">Every platform already has a row for this stay.</p>;
                                return (
                                  <div className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border border-line bg-white p-3">
                                    <label className="text-xs text-faint">Platform
                                      <select value={free.includes(psNewSource) ? psNewSource : (free[0] ?? psNewSource)} onChange={(e) => setPsNewSource(e.target.value as PriceSourceLabel)} className="ml-1 rounded border border-line bg-white px-2 py-1 text-sm text-text">
                                        {free.map((l) => <option key={l}>{l}</option>)}
                                      </select>
                                    </label>
                                    <label className="text-xs text-faint">Price / night ₹<input type="number" min={1} step={1} value={psNewPrice} onChange={(e) => setPsNewPrice(e.target.value)} placeholder="e.g. 5200" className="ml-1 w-28 rounded border border-line bg-white px-2 py-1 text-sm text-text" /></label>
                                    <label className="text-xs text-faint">Booking link<input type="url" inputMode="url" value={psNewUrl} onChange={(e) => setPsNewUrl(e.target.value)} placeholder="https://…" className="ml-1 w-56 rounded border border-line bg-white px-2 py-1 text-sm text-text" /></label>
                                    <label className="text-xs text-faint">Checked on<input type="date" value={psNewDate} onChange={(e) => setPsNewDate(e.target.value)} className="ml-1 rounded border border-line bg-white px-2 py-1 text-sm text-text" /></label>
                                    <button className={btn} disabled={busy === `ps-add-${s.id}`} onClick={() => psAdd(s.id)}>{busy === `ps-add-${s.id}` ? 'Adding…' : 'Add price'}</button>
                                    <span className="w-full text-xs text-faint">At least a price or a booking link per row. Only enter prices you (or the host) actually verified — never guess.</span>
                                  </div>
                                );
                              })()}
                            </td>
                          </tr>
                        )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {tab === 'Bookings' && (
            <>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button className={btn} onClick={() => downloadCsv('brikflo-bookings.csv', ['code', 'stay', 'city', 'room', 'nights', 'guests', 'total', 'method', 'guest_name', 'guest_email', 'coupon_code', 'status', 'date'], ((apiBookings ?? bookings.map((b) => ({ ...b, guestName: '', guestEmail: '', couponCode: null as string | null, status: cancelledCodes.has(b.code) ? 'cancelled' as const : 'confirmed' as const })))).map((b) => [b.code, b.stay, b.city, b.room, b.nights, b.guests, b.total, b.method, b.guestName, b.guestEmail, b.couponCode ?? '', b.status, b.date]))}>↓ Export CSV</button>
              </div>
              <div className="bf-card mt-3 overflow-x-auto rounded-2xl">
                {bookings.length === 0 ? <p className="p-5 text-sm text-dim">No bookings yet. Bookings made on the Stays pages will show up here with a cancel option.</p> : (
                  <table className="w-full min-w-[720px]">
                    <thead><tr className="border-b border-line"><th className={th}>Code</th><th className={th}>Stay</th><th className={th}>City</th><th className={th}>Nights · Guests</th><th className={th}>Total</th><th className={th}>Coupon</th><th className={th}>Date</th><th className={th}>Action</th></tr></thead>
                    <tbody>
                      {bookings.filter((b) => match(`${b.stay} ${b.city} ${b.code}`)).map((b) => {
                        const apiB = apiBookings?.find((x) => x.code === b.code);
                        return (
                          <tr key={b.code} className="border-t border-line">
                            <td className={td}><strong>{b.code}</strong></td>
                            <td className={td}>{b.stay}<span className="block text-xs text-faint">{b.room}</span></td>
                            <td className={td}>{b.city}</td>
                            <td className={td}>{b.nights} · {b.guests}</td>
                            <td className={td}>{inr(b.total)}</td>
                            <td className={td}>{apiB?.couponCode ? <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-bold text-green-800">{apiB.couponCode}</span> : <span className="text-faint">—</span>}</td>
                            <td className={td}>{b.date}</td>
                            <td className={td}>{cancelledCodes.has(b.code)
                              ? <span className="rounded-full bg-surface2 px-2.5 py-1 text-xs font-semibold text-dim">Cancelled</span>
                              : <button className={btnDanger} disabled={busy === `cx-${b.code}`} onClick={() => { if (window.confirm(`Cancel booking ${b.code} (${b.stay})?`)) run(`cx-${b.code}`, async () => { await cancelBooking(apiBookingIds[b.code] ?? b.code, b.code); await refresh(`Booking ${b.code} cancelled.`); }); }}>{busy === `cx-${b.code}` ? 'Cancelling…' : 'Cancel'}</button>}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}

          {tab === 'Orders' && (
            <>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button className={btn} onClick={() => downloadCsv('brikflo-orders.csv', ['code', 'buyer_name', 'buyer_email', 'items', 'total', 'payment_method', 'coupon_code', 'status', 'date'], (apiOrders ?? []).map((o) => [o.code, o.buyerName, o.buyerEmail, o.items.map((i) => `${i.title} x${i.qty}`).join('; '), o.total, o.paymentMethod ?? '', o.couponCode ?? '', o.status, o.createdAt]))}>↓ Export CSV</button>
              </div>
              <div className="bf-card mt-3 overflow-x-auto rounded-2xl">
                {apiOrders === null ? <p className="p-5 text-sm text-dim">Orders are only available when the API is reachable — the local store keeps no order copies.</p> : apiOrders.length === 0 ? <p className="p-5 text-sm text-dim">No marketplace orders yet. Orders placed from the marketplace checkout will show up here.</p> : (
                  <table className="w-full min-w-[720px]">
                    <thead><tr className="border-b border-line"><th className={th}>Code</th><th className={th}>Buyer</th><th className={th}>Items</th><th className={th}>Total</th><th className={th}>Payment</th><th className={th}>Status</th><th className={th}>Date</th><th className={th}>Action</th></tr></thead>
                    <tbody>
                      {apiOrders.filter((o) => match(`${o.code} ${o.buyerName} ${o.buyerEmail}`)).map((o) => (
                        <tr key={o.code} className="border-t border-line">
                          <td className={td}><strong>{o.code}</strong></td>
                          <td className={td}>{o.buyerName}<span className="block text-xs text-faint">{o.buyerEmail}</span></td>
                          <td className={td}>{o.items.map((i) => `${i.title} × ${i.qty}`).join(', ')}</td>
                          <td className={td}>{inr(o.total)}</td>
                          <td className={td}>{o.paymentMethod ?? '—'}</td>
                          <td className={td}>{o.status === 'cancelled' ? <span className="rounded-full bg-surface2 px-2.5 py-1 text-xs font-semibold text-dim">Cancelled</span> : <span className="rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-800">Placed</span>}</td>
                          <td className={td}>{o.createdAt.slice(0, 10)}</td>
                          <td className={td}>{o.status === 'cancelled' ? <span className="text-xs text-faint">—</span> : <button className={btnDanger} disabled={busy === `ord-${o.id}`} onClick={() => { if (window.confirm(`Cancel order ${o.code} (${inr(o.total)})? This cannot be undone.`)) run(`ord-${o.id}`, async () => { await cancelOrder(o.id); await refresh(`Order ${o.code} cancelled.`); }); }}>{busy === `ord-${o.id}` ? 'Cancelling…' : 'Cancel'}</button>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}

          {tab === 'Offers & Enquiries' && (
            <>
              <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
                <h2 className="px-4 pt-4 font-semibold text-text">Offers</h2>
                {offers.length === 0 ? <p className="p-4 text-sm text-dim">No offers yet.</p> : (
                  <table className="w-full min-w-[560px]">
                    <thead><tr className="border-b border-line"><th className={th}>Item</th><th className={th}>Amount</th><th className={th}>Seller</th><th className={th}>Date</th><th className={th}>Status</th><th className={th}>Action</th></tr></thead>
                    <tbody>
                      {offers.filter((o) => match(o.title)).map((o) => {
                        const api = apiOffers?.find((x) => (o.id ? x.id === o.id : x.productId === o.productId && x.date === o.date));
                        const rowKey = o.id ?? o.productId + o.date;
                        return (
                          <tr key={rowKey} className="border-t border-line">
                            <td className={td}>{o.title}</td>
                            <td className={td}>{inr(o.amount)}</td>
                            <td className={td}>{o.seller}</td>
                            <td className={td}>{o.date}</td>
                            <td className={td}>{o.status === 'Countered' ? `Countered ${inr(o.counter || o.amount)}` : (o.status || 'Sent')}</td>
                            <td className={td}><button className={btnDanger} disabled={busy === `of-${rowKey}`} onClick={() => { if (window.confirm(`Remove the offer of ${inr(o.amount)} on "${o.title}"?`)) run(`of-${rowKey}`, async () => { if (api) await deleteOfferApi(api); else if (o.id) store.removeOfferById(o.id); else store.removeOffer(o.productId, o.date); await refresh('Offer removed.'); }); }}>{busy === `of-${rowKey}` ? 'Removing…' : 'Remove'}</button></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
              <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
                <h2 className="px-4 pt-4 font-semibold text-text">Enquiries</h2>
                {enquiries.length === 0 ? <p className="p-4 text-sm text-dim">No enquiries yet.</p> : (
                  <table className="w-full min-w-[560px]">
                    <thead><tr className="border-b border-line"><th className={th}>Type</th><th className={th}>Item</th><th className={th}>Name</th><th className={th}>Phone</th><th className={th}>Date</th><th className={th}>Action</th></tr></thead>
                    <tbody>
                      {enquiries.filter((e) => match(`${e.item} ${e.name}`)).map((e) => {
                        const api = apiEnquiries?.find((x) => x.item === e.item && x.date === e.date);
                        return (
                          <tr key={e.item + e.date} className="border-t border-line">
                            <td className={td}>{e.kind === 'visit' ? 'Visit' : 'Contact'}</td>
                            <td className={td}>{e.item}</td>
                            <td className={td}>{e.name}</td>
                            <td className={td}>{e.phone}</td>
                            <td className={td}>{e.date}</td>
                            <td className={td}><button className={btnDanger} disabled={busy === `en-${e.item}-${e.date}`} onClick={() => { if (window.confirm(`Remove the enquiry from ${e.name} about "${e.item}"?`)) run(`en-${e.item}-${e.date}`, async () => { if (api) await deleteEnquiryApi(api); else store.removeEnquiry(e.item, e.date); await refresh('Enquiry removed.'); }); }}>{busy === `en-${e.item}-${e.date}` ? 'Removing…' : 'Remove'}</button></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}

          {tab === 'Reports' && (
            <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
              <h2 className="px-4 pt-4 font-semibold text-text">Reported ads — moderation queue</h2>
              <p className="px-4 pt-1 text-[13px] text-dim">Dismiss report keeps the listing live and closes the report. Hide takes the listing down and closes the report. Remove deletes the listing permanently and closes the report.</p>
              {(openReports ? openReports.length === 0 : reports.length === 0) ? <p className="p-4 text-sm text-dim">No open reports. New reports from visitors land here.</p> : (
                <table className="w-full min-w-[640px]">
                  <thead><tr className="border-b border-line"><th className={th}>Item</th><th className={th}>Reason</th><th className={th}>Date</th><th className={th}>Actions</th></tr></thead>
                  <tbody>
                    {(openReports ?? reports.map((r) => ({ ...r, id: '', status: 'open' as const }))).filter((r) => match(r.title)).map((r) => {
                      const api = apiReports?.find((x) => x.productId === r.productId && x.date === r.date);
                      const key = api?.id ?? r.productId + r.date;
                      // Reports cover products, properties and stays — link
                      // and moderate against the reported kind, not always a product.
                      const kind = (api?.itemType ?? r.itemType ?? 'product') as 'product' | 'property' | 'stay';
                      const href = kind === 'property' ? `/properties/${r.productId}` : kind === 'stay' ? `/stays/${r.productId}` : `/marketplace/${r.productId}`;
                      return (
                        <tr key={key} className="border-t border-line">
                          <td className={td}><Link href={href} className="font-semibold text-coral hover:underline">{r.title}</Link><span className="block text-xs text-faint">{kind}</span></td>
                          <td className={td}>{r.reason}</td>
                          <td className={td}>{r.date}</td>
                          <td className={td}>
                            <div className="flex flex-wrap gap-2">
                              <button className={btn} disabled={busy === `rp-ap-${key}`} onClick={() => run(`rp-ap-${key}`, async () => { if (api) await patchReport(api.id, 'dismissed'); else store.removeReport(r.productId, r.date); await refresh(`Report on "${r.title}" dismissed — listing stays live.`); })}>{busy === `rp-ap-${key}` ? '…' : 'Dismiss report'}</button>
                              <button className={btnDanger} disabled={busy === `rp-hd-${key}`} onClick={() => run(`rp-hd-${key}`, async () => { await patchListingStatus(kind, r.productId, 'hidden'); if (api) await patchReport(api.id, 'actioned'); else store.removeReport(r.productId, r.date); await refresh(`"${r.title}" hidden from the site.`); })}>{busy === `rp-hd-${key}` ? '…' : 'Hide listing'}</button>
                              <button className={btnDanger} disabled={busy === `rp-rm-${key}`} onClick={() => { if (window.confirm(`Permanently remove "${r.title}" and close this report? This cannot be undone.`)) run(`rp-rm-${key}`, async () => { await deleteListing(kind, r.productId); if (api) await patchReport(api.id, 'actioned'); else store.removeReport(r.productId, r.date); await refresh(`"${r.title}" removed permanently.`); }); }}>{busy === `rp-rm-${key}` ? '…' : 'Remove listing'}</button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'Reviews' && (
            <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
              <h2 className="px-4 pt-4 font-semibold text-text">All reviews</h2>
              <p className="px-4 pt-1 text-[13px] text-dim">Every review left on the site. Reviews need no approval — Hide pulls one from public lists without deleting it; Delete removes it permanently. Hidden reviews are marked below.</p>
              {!apiReviews ? <p className="p-4 text-sm text-dim">Reviews need the API — it is unreachable right now.</p> : apiReviews.filter((r) => match(`${r.name} ${r.text} ${r.itemId}`)).length === 0 ? <p className="p-4 text-sm text-dim">No reviews yet.</p> : (
                <table className="w-full min-w-[640px]">
                  <thead><tr className="border-b border-line"><th className={th}>Item</th><th className={th}>Author</th><th className={th}>Rating</th><th className={th}>Review</th><th className={th}>Date</th><th className={th}>Action</th></tr></thead>
                  <tbody>
                    {apiReviews.filter((r) => match(`${r.name} ${r.text} ${r.itemId}`)).map((r) => {
                      const isLocalityReview = r.itemType === 'locality';
                      const locParts = isLocalityReview ? r.itemId.split(':').slice(1) : [];
                      const item = isLocalityReview ? undefined : r.itemType === 'stay' ? staysList.find((s) => s.id === r.itemId) : r.itemType === 'property' ? propsList.find((p) => p.id === r.itemId) : prodsList.find((m) => m.id === r.itemId);
                      const label = isLocalityReview ? (locParts.length >= 2 ? `${locParts[1]}, ${locParts[0]}` : r.itemId) : item ? ('title' in item ? item.title : item.name) : r.itemId;
                      const href = isLocalityReview ? `/localities/${encodeURIComponent(locParts[0] ?? '')}/${encodeURIComponent(locParts[1] ?? '')}` : r.itemType === 'stay' ? `/stays/${r.itemId}?status=all&preview=1` : r.itemType === 'property' ? `/properties/${r.itemId}?status=all&preview=1` : `/marketplace/${r.itemId}?status=all&preview=1`;
                      return (
                        <tr key={r.id} className="border-t border-line">
                          <td className={td}><Link href={href} className="font-semibold text-coral hover:underline">{label}</Link><span className="block text-xs text-faint">{r.itemType}</span></td>
                          <td className={td}>{r.name}</td>
                          <td className={td}>{r.rating} ★{r.hidden ? <span className="ml-1 rounded-full bg-surface2 px-2 py-0.5 text-[11px] font-semibold text-dim">Hidden</span> : null}</td>
                          <td className={td}>{r.text}</td>
                          <td className={td}>{r.date}</td>
                          <td className={td}>
                            <div className="flex flex-wrap gap-2">
                              <button className={btn} disabled={busy === `rv-hd-${r.id}`} onClick={() => run(`rv-hd-${r.id}`, async () => { await patchReviewHidden(r.id, !r.hidden); await refresh(r.hidden ? 'Review shown again.' : 'Review hidden from public lists.'); })}>{busy === `rv-hd-${r.id}` ? '…' : r.hidden ? 'Show' : 'Hide'}</button>
                              <button className={btnDanger} disabled={busy === `rv-del-${r.id}`} onClick={() => { if (window.confirm(`Permanently delete this review by ${r.name}? This cannot be undone.`)) run(`rv-del-${r.id}`, async () => { await deleteReview(r.id); await refresh('Review deleted.'); }); }}>{busy === `rv-del-${r.id}` ? 'Deleting…' : 'Delete'}</button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'Messages' && (
            <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
              <h2 className="px-4 pt-4 font-semibold text-text">Contact messages</h2>
              <p className="px-4 pt-1 text-[13px] text-dim">Messages sent via the contact form. Delete removes one permanently.</p>
              {!apiMessages ? <p className="p-4 text-sm text-dim">Messages need the API — it is unreachable right now.</p> : apiMessages.filter((m) => match(`${m.name} ${m.email} ${m.message}`)).length === 0 ? <p className="p-4 text-sm text-dim">No contact messages yet.</p> : (
                <table className="w-full min-w-[640px]">
                  <thead><tr className="border-b border-line"><th className={th}>Name</th><th className={th}>Email</th><th className={th}>Message</th><th className={th}>Date</th><th className={th}>Action</th></tr></thead>
                  <tbody>
                    {apiMessages.filter((m) => match(`${m.name} ${m.email} ${m.message}`)).map((m) => (
                      <tr key={m.id} className="border-t border-line">
                        <td className={td}><strong>{m.name}</strong></td>
                        <td className={td}>{m.email}</td>
                        <td className={td}>{m.message}</td>
                        <td className={td}>{m.createdAt.slice(0, 10)}</td>
                        <td className={td}><button className={btnDanger} disabled={busy === `msg-${m.id}`} onClick={() => { if (window.confirm(`Permanently delete the message from ${m.name}? This cannot be undone.`)) run(`msg-${m.id}`, async () => { await deleteContactMessage(m.id); await refresh('Message deleted.'); }); }}>{busy === `msg-${m.id}` ? 'Deleting…' : 'Delete'}</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'Blog' && (
            <>
              <div className="bf-card bf-lift mt-4 rounded-2xl p-4">
                <h2 className="font-semibold text-text">New post</h2>
                <form className="mt-3 grid gap-3" onSubmit={(e) => { e.preventDefault(); if (!newPostTitle.trim()) return; run('blog-create', async () => { await createBlogPost({ title: newPostTitle.trim(), tag: newPostTag.trim(), excerpt: newPostExcerpt.trim(), body: newPostBody.split('\n').map((s) => s.trim()).filter(Boolean) }); setNewPostTitle(''); setNewPostTag(''); setNewPostExcerpt(''); setNewPostBody(''); await refresh(`Post "${newPostTitle.trim()}" published.`); }); }}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div><label className={labelCls} htmlFor="bp-title">Title</label><input id="bp-title" value={newPostTitle} onChange={(e) => setNewPostTitle(e.target.value)} placeholder="Post title" className={inputCls} /></div>
                    <div><label className={labelCls} htmlFor="bp-tag">Tag</label><input id="bp-tag" value={newPostTag} onChange={(e) => setNewPostTag(e.target.value)} placeholder="e.g. Properties" className={inputCls} /></div>
                  </div>
                  <div><label className={labelCls} htmlFor="bp-excerpt">Excerpt</label><input id="bp-excerpt" value={newPostExcerpt} onChange={(e) => setNewPostExcerpt(e.target.value)} placeholder="One-line summary" className={inputCls} /></div>
                  <div><label className={labelCls} htmlFor="bp-body">Body — one paragraph per line</label><textarea id="bp-body" rows={4} value={newPostBody} onChange={(e) => setNewPostBody(e.target.value)} placeholder="First paragraph&#10;Second paragraph" className={inputCls} /></div>
                  <div><button type="submit" className={btnPrimary} disabled={busy === 'blog-create'}>{busy === 'blog-create' ? 'Publishing…' : 'Publish post'}</button></div>
                </form>
              </div>
            <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
              <table className="w-full min-w-[560px]">
                <thead><tr className="border-b border-line"><th className={th}>Post</th><th className={th}>Tag</th><th className={th}>Date</th><th className={th}>Status</th><th className={th}>Action</th></tr></thead>
                <tbody>
                  {blogList.filter((b) => match(b.title)).map((b) => {
                    const hidden = isHidden('blog', b.id, (b as ApiBlogPost).status);
                    return (
                      <tr key={b.id} className="border-t border-line">
                        <td className={td}><Link href={`/blog/${b.id}`} className="font-semibold text-coral hover:underline">{b.title}</Link></td>
                        <td className={td}>{b.tag}</td>
                        <td className={td}>{b.date}</td>
                        <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${hidden ? 'bg-surface2 text-dim' : 'bg-coral/10 text-coral'}`}>{hidden ? 'Hidden' : 'Live'}</span></td>
                        <td className={td}>
                          <div className="flex flex-wrap gap-2">
                            {hidden
                              ? <button className={btn} disabled={busy === `bl-${b.id}`} onClick={() => run(`bl-${b.id}`, () => hideShow('blog', b.id, b.title, true))}>{busy === `bl-${b.id}` ? '…' : 'Show'}</button>
                              : <button className={btn} disabled={busy === `bl-${b.id}`} onClick={() => run(`bl-${b.id}`, () => hideShow('blog', b.id, b.title, false))}>{busy === `bl-${b.id}` ? '…' : 'Hide'}</button>}
                            <button className={btnDanger} disabled={busy === `bl-del-${b.id}`} onClick={() => { if (window.confirm(`Permanently delete "${b.title}"? This cannot be undone.`)) run(`bl-del-${b.id}`, async () => { await deleteBlogPost(b.id); await refresh(`Post "${b.title}" deleted.`); }); }}>{busy === `bl-del-${b.id}` ? 'Deleting…' : 'Delete'}</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}

          {tab === 'Users' && (
            <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
              <h2 className="px-4 pt-4 font-semibold text-text">Users</h2>
              <p className="px-4 pt-1 text-[13px] text-dim">{apiUsers ? 'Registered users from the database. Blocked users cannot post or book.' : 'Users are unavailable — the API is unreachable right now, so no user data is shown here.'} The signed-in account in this browser is shown below when present.</p>
              <div className="px-4 pt-3">
                <button className={btn} disabled={!apiUsers} onClick={() => downloadCsv('brikflo-users.csv', ['id', 'name', 'email', 'role', 'status', 'created_at'], (apiUsers ?? []).map((u) => [u.id, u.name, u.email ?? '', u.role, u.status, u.createdAt]))}>↓ Export CSV</button>
                {!apiUsers && <p className="mt-2 text-xs text-dim">User export needs the API — it is unreachable right now, so no file is downloaded.</p>}
              </div>
              {apiUsers ? (
                <table className="w-full min-w-[560px]">
                  <thead><tr className="border-b border-line"><th className={th}>Name</th><th className={th}>Role</th><th className={th}>Status</th><th className={th}>Action</th></tr></thead>
                  <tbody>
                    {apiUsers.filter((u) => match(u.name)).map((u) => (
                      <tr key={u.id} className="border-t border-line">
                        <td className={td}><strong>{u.name}</strong>{u.email ? <span className="block text-xs text-faint">{u.email}</span> : null}</td>
                        <td className={td}>{u.role}</td>
                        <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${u.status === 'blocked' ? 'bg-red-100 text-red-700' : 'bg-coral/10 text-coral'}`}>{u.status}</span></td>
                        <td className={td}>
                          {u.status === 'blocked'
                            ? <button className={btn} disabled={busy === `usr-${u.id}`} onClick={() => run(`usr-${u.id}`, async () => { await patchUserStatus(u.id, 'active'); await refresh(`${u.name} unblocked.`); })}>{busy === `usr-${u.id}` ? '…' : 'Unblock'}</button>
                            : <button className={btnDanger} disabled={busy === `usr-${u.id}`} onClick={() => { if (window.confirm(`Block ${u.name}? They will not be able to post or book.`)) run(`usr-${u.id}`, async () => { await patchUserStatus(u.id, 'blocked'); await refresh(`${u.name} blocked.`); }); }}>{busy === `usr-${u.id}` ? '…' : 'Block'}</button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="p-5 text-sm text-dim">No user data to show — the API is unreachable right now. Try again when the connection returns; no demo users are shown in place of real ones.</p>
              )}
              <p className="border-t border-line px-4 py-3 text-[13px] text-dim">Signed in now: {auth ? `${auth.role} · via ${auth.method}${auth.kycFile ? ' · KYC uploaded' : ''}` : 'nobody in this browser'}.</p>
            </div>
          )}

          {tab === 'Coupons' && (
            <>
              <div className="bf-card bf-lift mt-4 rounded-2xl p-4">
                <h2 className="font-semibold text-text">Create a coupon</h2>
                <form className="mt-3 grid gap-3 sm:grid-cols-[1fr_120px_1fr_auto]" onSubmit={(e) => { e.preventDefault(); if (!newCode.trim() || !(+newPct > 0)) return; run('coupon-create', async () => { await createCoupon(newCode.trim().toUpperCase(), Math.round(+newPct), newDesc.trim() || undefined); setNewCode(''); setNewPct(''); setNewDesc(''); await refresh(`Coupon ${newCode.trim().toUpperCase()} created.`); }); }}>
                  <div><label className={labelCls} htmlFor="cp-code">Code</label><input id="cp-code" value={newCode} onChange={(e) => setNewCode(e.target.value.toUpperCase())} placeholder="e.g. FESTIVE20" className={inputCls} /></div>
                  <div><label className={labelCls} htmlFor="cp-pct">% off (1–100)</label><input id="cp-pct" type="number" min={1} max={100} value={newPct} onChange={(e) => setNewPct(e.target.value)} placeholder="10" className={inputCls} /></div>
                  <div><label className={labelCls} htmlFor="cp-desc">Description (optional)</label><input id="cp-desc" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Festive offer" className={inputCls} /></div>
                  <div className="flex items-end"><button type="submit" className={btnPrimary} disabled={busy === 'coupon-create'}>{busy === 'coupon-create' ? 'Creating…' : 'Create coupon'}</button></div>
                </form>
              </div>
              <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
                <h2 className="px-4 pt-4 font-semibold text-text">All coupons</h2>
                <p className="px-4 pt-1 text-[13px] text-dim">Usage = bookings recorded with that code (from the database, not the browser).</p>
                {!coupons ? <p className="p-4 text-sm text-dim">Coupons need the API — it is unreachable right now.</p> : coupons.length === 0 ? <p className="p-4 text-sm text-dim">No coupons yet.</p> : (
                  <table className="w-full min-w-[640px]">
                    <thead><tr className="border-b border-line"><th className={th}>Code</th><th className={th}>% off</th><th className={th}>Description</th><th className={th}>Used</th><th className={th}>Status</th><th className={th}>Actions</th></tr></thead>
                    <tbody>
                      {coupons.map((cp) => (
                        <tr key={cp.code} className="border-t border-line">
                          <td className={td}><strong>{cp.code}</strong></td>
                          <td className={td}>
                            {editCode === cp.code ? (
                              <input type="number" min={1} max={100} value={editPct} onChange={(e) => setEditPct(e.target.value)} className="w-20 rounded border border-line px-2 py-1 text-sm" aria-label="Percent off" />
                            ) : `${cp.percentOff}%`}
                          </td>
                          <td className={td}>
                            {editCode === cp.code ? (
                              <input value={editDesc} onChange={(e) => setEditDesc(e.target.value)} className="w-full min-w-[140px] rounded border border-line px-2 py-1 text-sm" aria-label="Description" />
                            ) : (cp.description ?? <span className="text-faint">—</span>)}
                          </td>
                          <td className={td}><strong>{cp.usageCount ?? 0}</strong> booking{(cp.usageCount ?? 0) === 1 ? '' : 's'}</td>
                          <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${cp.active ? 'bg-coral/10 text-coral' : 'bg-surface2 text-dim'}`}>{cp.active ? 'Active' : 'Disabled'}</span></td>
                          <td className={td}>
                            <div className="flex flex-wrap gap-2">
                              {editCode === cp.code ? (
                                <>
                                  <button className={btn} disabled={busy === `cp-${cp.code}`} onClick={() => run(`cp-${cp.code}`, async () => { await patchCoupon(cp.code, { percentOff: Math.round(+editPct), description: editDesc.trim() }); setEditCode(null); await refresh(`Coupon ${cp.code} updated.`); })}>{busy === `cp-${cp.code}` ? '…' : 'Save'}</button>
                                  <button className={btn} onClick={() => setEditCode(null)}>Cancel</button>
                                </>
                              ) : (
                                <button className={btn} onClick={() => { setEditCode(cp.code); setEditPct(String(cp.percentOff)); setEditDesc(cp.description ?? ''); }}>Edit</button>
                              )}
                              {cp.active
                                ? <button className={btnDanger} disabled={busy === `cpd-${cp.code}`} onClick={() => { if (window.confirm(`Disable coupon ${cp.code}? It will stop working at checkout.`)) run(`cpd-${cp.code}`, async () => { await patchCoupon(cp.code, { active: false }); await refresh(`Coupon ${cp.code} disabled.`); }); }}>{busy === `cpd-${cp.code}` ? '…' : 'Disable'}</button>
                                : <button className={btn} disabled={busy === `cpd-${cp.code}`} onClick={() => run(`cpd-${cp.code}`, async () => { await patchCoupon(cp.code, { active: true }); await refresh(`Coupon ${cp.code} enabled.`); })}>{busy === `cpd-${cp.code}` ? '…' : 'Enable'}</button>}
                              <button className={btnDanger} disabled={busy === `cpdel-${cp.code}`} onClick={() => { if (window.confirm(`Permanently delete coupon ${cp.code}? This cannot be undone.`)) run(`cpdel-${cp.code}`, async () => { await deleteCoupon(cp.code); await refresh(`Coupon ${cp.code} deleted.`); }); }}>{busy === `cpdel-${cp.code}` ? 'Deleting…' : 'Delete'}</button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </>
          )}

          {tab === 'Notifications' && (
            <>
              <div className="bf-card bf-lift mt-4 rounded-2xl p-4">
                <h2 className="font-semibold text-text">Broadcast a notice</h2>
                <p className="mt-1 text-[13px] text-dim">Sent to every user — it appears on the notifications page and lights up the header bell.</p>
                <form className="mt-3 space-y-3" onSubmit={(e) => { e.preventDefault(); if (!bcTitle.trim()) return; run('bc-send', async () => { await broadcastNotification(bcTitle.trim(), bcBody.trim()); setBcTitle(''); setBcBody(''); await refresh('Notice broadcast to all users.'); }); }}>
                  <div><label className={labelCls} htmlFor="bc-title">Title</label><input id="bc-title" value={bcTitle} onChange={(e) => setBcTitle(e.target.value)} placeholder="e.g. New: zero brokerage on owner listings" className={inputCls} /></div>
                  <div><label className={labelCls} htmlFor="bc-body">Message</label><textarea id="bc-body" value={bcBody} onChange={(e) => setBcBody(e.target.value)} placeholder="What should users know?" rows={3} className={inputCls} /></div>
                  <button type="submit" className={btnPrimary} disabled={busy === 'bc-send'}>{busy === 'bc-send' ? 'Sending…' : 'Broadcast to all users'}</button>
                </form>
              </div>
              <PushNotificationComposer />
              <div className="bf-card bf-lift mt-4 rounded-2xl p-4">
                <h2 className="font-semibold text-text">Recent notices</h2>
                {!notifs ? <p className="mt-3 text-sm text-dim">Notifications need the API — it is unreachable right now.</p> : notifs.length === 0 ? <p className="mt-3 text-sm text-dim">No notices yet.</p> : (
                  <ul className="mt-3 space-y-2 text-sm">
                    {notifs.slice(0, 20).map((n) => (
                      <li key={n.id} className="rounded-xl bg-bgsoft px-3 py-2">
                        <p><strong>{n.title}</strong> <span className="text-xs text-faint">{n.time}</span></p>
                        {n.body && <p className="text-dim">{n.body}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          )}

          {tab === 'Ads' && (
            <>
              {/* (a) Create / edit ad. Every ad renders on the site with an
                  "Ad" / "Sponsored" label — no ad runs unlabelled. Only
                  real advertisers: no invented brands or house copy
                  beyond the Brikflo house seed ads. */}
              <div className="bf-card bf-lift mt-4 rounded-2xl p-4">
                <h2 className="font-semibold text-text">{editingAd ? `Edit ad — ${editingAd.title}` : 'Create an ad'}</h2>
                <p className="mt-1 text-[13px] text-dim">Ads always render with an “Ad” / “Sponsored” label on the site. Use a real advertiser name — never invent a brand. Price is what the advertiser pays (₹, 0 = house ad).</p>
                <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); saveAd(); }}>
                  <div><label className={labelCls} htmlFor="ad-title">Title *</label><input id="ad-title" value={adTitle} onChange={(e) => setAdTitle(e.target.value)} placeholder="e.g. Brikflo — Zero brokerage weekend" className={inputCls} /></div>
                  <div><label className={labelCls} htmlFor="ad-advertiser">Advertiser (optional)</label><input id="ad-advertiser" value={adAdvertiser} onChange={(e) => setAdAdvertiser(e.target.value)} placeholder="Real advertiser name, or blank for a Brikflo house ad" className={inputCls} /></div>
                  <div>
                    <label className={labelCls} htmlFor="ad-type">Type *</label>
                    <select id="ad-type" value={adType} onChange={(e) => setAdType(e.target.value)} className={inputCls}>
                      <option value="banner">Banner</option>
                      <option value="hotel">Hotel (stay)</option>
                      <option value="product">Product (marketplace)</option>
                    </select>
                  </div>
                  <div>
                    <label className={labelCls} htmlFor="ad-placement">Placement *</label>
                    <select id="ad-placement" value={adPlacement} onChange={(e) => setAdPlacement(e.target.value)} className={inputCls}>
                      <option value="homepage">Homepage</option>
                      <option value="marketplace">Marketplace</option>
                      <option value="stays">Stays</option>
                      <option value="properties">Properties</option>
                    </select>
                  </div>
                  <div><label className={labelCls} htmlFor="ad-price">Price ₹ (optional)</label><input id="ad-price" type="number" min={0} value={adPrice} onChange={(e) => setAdPrice(e.target.value)} placeholder="0" className={inputCls} /></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><label className={labelCls} htmlFor="ad-start">Start date</label><input id="ad-start" type="date" value={adStart} onChange={(e) => setAdStart(e.target.value)} className={inputCls} /></div>
                    <div><label className={labelCls} htmlFor="ad-end">End date</label><input id="ad-end" type="date" value={adEnd} onChange={(e) => setAdEnd(e.target.value)} className={inputCls} /></div>
                  </div>
                  <div><label className={labelCls} htmlFor="ad-image">Image URL (optional)</label><input id="ad-image" value={adImageUrl} onChange={(e) => setAdImageUrl(e.target.value)} placeholder="https://…" className={inputCls} /></div>
                  <div><label className={labelCls} htmlFor="ad-link">Link URL (optional)</label><input id="ad-link" value={adLinkUrl} onChange={(e) => setAdLinkUrl(e.target.value)} placeholder="https://…" className={inputCls} /></div>
                  <div className="flex items-end gap-2 sm:col-span-2">
                    <button type="submit" className={btnPrimary} disabled={busy === 'ad-create' || (editingAd != null && busy === `ad-save-${editingAd.id}`)}>{editingAd ? (busy === `ad-save-${editingAd.id}` ? 'Saving…' : 'Save changes') : (busy === 'ad-create' ? 'Creating…' : 'Create ad')}</button>
                    {editingAd && <button type="button" className={btn} onClick={resetAdForm}>Cancel edit</button>}
                  </div>
                </form>
              </div>

              {/* (a) Ads table */}
              <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
                <h2 className="px-4 pt-4 font-semibold text-text">All ads</h2>
                <p className="px-4 pt-1 text-[13px] text-dim">Pause hides an ad at once; resume shows it again. Deleting is permanent.</p>
                {!apiAds ? <p className="p-4 text-sm text-dim">Ads need the ads API — it is unreachable right now{adsError ? ` (${adsError})` : ''}. The table will load once the /api/ads route is deployed.</p> : apiAds.length === 0 ? <p className="p-4 text-sm text-dim">No ads yet — create the first one above.</p> : (
                  <table className="w-full min-w-[760px]">
                    <thead><tr className="border-b border-line"><th className={th}>Title</th><th className={th}>Type</th><th className={th}>Placement</th><th className={th}>Dates</th><th className={th}>Price</th><th className={th}>Status</th><th className={th}>Actions</th></tr></thead>
                    <tbody>
                      {apiAds.filter((a) => match(a.title) || match(a.placement) || match(a.advertiser ?? '')).map((a) => (
                        <tr key={a.id} className="border-t border-line">
                          <td className={td}><strong>{a.title}</strong>{a.advertiser ? <span className="block text-xs text-faint">{a.advertiser}</span> : <span className="block text-xs text-faint">Brikflo house ad</span>}</td>
                          <td className={td}>{a.type}</td>
                          <td className={td}>{a.placement}</td>
                          <td className={td}>{fmtDate(a.startDate)} → {fmtDate(a.endDate)}</td>
                          <td className={td}>{a.price == null ? '—' : inr(a.price)}</td>
                          <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${a.status === 'active' ? 'bg-coral/10 text-coral' : a.status === 'paused' ? 'bg-amber-100 text-amber-800' : 'bg-surface2 text-dim'}`}>{a.status}</span>{a.isLive ? <span className="ml-1 rounded-full bg-green-100 px-2 py-1 text-xs font-semibold text-green-800">live now</span> : null}</td>
                          <td className={td}>
                            <div className="flex flex-wrap gap-2">
                              <button className={btn} onClick={() => startAdEdit(a)}>Edit</button>
                              {a.status === 'active'
                                ? <button className={btn} disabled={busy === `ad-toggle-${a.id}`} onClick={() => toggleAdPause(a)}>{busy === `ad-toggle-${a.id}` ? '…' : 'Pause'}</button>
                                : <button className={btn} disabled={busy === `ad-toggle-${a.id}`} onClick={() => toggleAdPause(a)}>{busy === `ad-toggle-${a.id}` ? '…' : 'Resume'}</button>}
                              <button className={btnDanger} disabled={busy === `ad-del-${a.id}`} onClick={() => removeAd(a)}>{busy === `ad-del-${a.id}` ? 'Deleting…' : 'Delete'}</button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* (b) Promotion-request queue — pending first */}
              <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
                <h2 className="px-4 pt-4 font-semibold text-text">Promotion requests {pendingPromos > 0 ? `(${pendingPromos} pending)` : ''}</h2>
                <p className="px-4 pt-1 text-[13px] text-dim">Owners ask to feature one of their own listings (free while in demo). Approving features the listing until the end date; rejecting keeps it unfeatured.</p>
                {!apiPromos ? <p className="p-4 text-sm text-dim">Promotion requests need the promotions API — it is unreachable right now{promosError ? ` (${promosError})` : ''}. The queue will load once the /api/admin/promotions route is deployed.</p> : apiPromos.length === 0 ? <p className="p-4 text-sm text-dim">No promotion requests yet.</p> : (
                  <table className="w-full min-w-[720px]">
                    <thead><tr className="border-b border-line"><th className={th}>Listing</th><th className={th}>Duration</th><th className={th}>Note</th><th className={th}>Status</th><th className={th}>Actions</th></tr></thead>
                    <tbody>
                      {sortedPromos.map((p) => (
                        <tr key={p.id} className="border-t border-line">
                          <td className={td}><strong>{p.listingTitle ?? p.listingId}</strong><span className="block text-xs text-faint">{p.listingType} · {p.listingId}</span>{p.createdAt ? <span className="block text-xs text-faint">{new Date(p.createdAt).toLocaleString('en-IN')}</span> : null}</td>
                          <td className={td}>{p.durationDays} days{p.featuredUntil ? <span className="block text-xs text-faint">Featured until {fmtDate(p.featuredUntil)}</span> : null}</td>
                          <td className={td}>{p.note ? p.note : <span className="text-faint">—</span>}</td>
                          <td className={td}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${p.status === 'approved' ? 'bg-green-100 text-green-800' : p.status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>{p.status}</span></td>
                          <td className={td}>
                            {p.status === 'pending' ? (
                              <div className="flex flex-wrap gap-2">
                                <button className={btn} disabled={busy === `promo-ok-${p.id}`} onClick={() => run(`promo-ok-${p.id}`, async () => { await reviewPromotion(p.id, 'approved'); await refresh(`Promotion approved — the listing is featured until its end date.`); })}>{busy === `promo-ok-${p.id}` ? '…' : 'Approve'}</button>
                                <button className={btnDanger} disabled={busy === `promo-no-${p.id}`} onClick={() => run(`promo-no-${p.id}`, async () => { await reviewPromotion(p.id, 'rejected'); await refresh('Promotion rejected.'); })}>{busy === `promo-no-${p.id}` ? '…' : 'Reject'}</button>
                              </div>
                            ) : <span className="text-xs text-faint">Decided</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* (c) Ad stats — honest counts only. There is no impression
                  or click tracking, so no such numbers are shown anywhere. */}
              <div className="bf-card bf-lift mt-4 rounded-2xl p-4">
                <h2 className="font-semibold text-text">Ad stats — counts only</h2>
                <p className="mt-1 text-[13px] text-dim">No impression or click tracking exists, so only real counts are shown — never invented engagement numbers.</p>
                {!apiAds && !apiPromos ? <p className="mt-3 text-sm text-dim">Stats need the ads API — it is unreachable right now.</p> : (
                  <div className="mt-3 grid gap-4 sm:grid-cols-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-dim">Ads by status</p>
                      <ul className="mt-2 space-y-1 text-sm">
                        {Object.keys(adsByStatus).length === 0 ? <li className="text-dim">No ads yet.</li> : Object.entries(adsByStatus).map(([s, n]) => <li key={s} className="flex justify-between"><span>{s}</span><strong>{n}</strong></li>)}
                        <li className="flex justify-between border-t border-line pt-1"><span>Total ads</span><strong>{(apiAds ?? []).length}</strong></li>
                      </ul>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-dim">Ads by placement</p>
                      <ul className="mt-2 space-y-1 text-sm">
                        {Object.keys(adsByPlacement).length === 0 ? <li className="text-dim">No ads yet.</li> : Object.entries(adsByPlacement).map(([s, n]) => <li key={s} className="flex justify-between"><span>{s}</span><strong>{n}</strong></li>)}
                      </ul>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-dim">Promotion requests</p>
                      <ul className="mt-2 space-y-1 text-sm">
                        {(['pending', 'approved', 'rejected'] as const).map((s) => <li key={s} className="flex justify-between"><span>{s}</span><strong>{promosByStatus[s] ?? 0}</strong></li>)}
                        <li className="flex justify-between border-t border-line pt-1"><span>Total requests</span><strong>{(apiPromos ?? []).length}</strong></li>
                      </ul>
                    </div>
                  </div>
                )}
              </div>

              {/* (d) Featured limit — at most N featured posts shown at once. */}
              <div className="bf-card bf-lift mt-4 rounded-2xl p-4">
                <h2 className="font-semibold text-text">Featured limit</h2>
                <p className="mt-1 text-[13px] text-dim">At most {settings?.featuredLimit ?? 5} featured posts are shown at once — the featured rail never shows more than this, however many listings are approved for featuring.</p>
                {!settings ? <p className="mt-3 text-sm text-dim">The limit needs the API — it is unreachable right now.</p> : (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <label className={labelCls} htmlFor="feat-limit">Max featured posts at once</label>
                    <select id="feat-limit" value={featLimit} onChange={(e) => setFeatLimit(e.target.value)} className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-text outline-none focus:border-coral" aria-label="Max featured posts at once">
                      {['3', '4', '5'].map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                    <button className={btnPrimary} disabled={busy === 'feat-limit-save'} onClick={() => run('feat-limit-save', async () => { await patchSettings({ featuredLimit: +featLimit }); await refresh(`Featured limit set to ${featLimit} — at most ${featLimit} featured posts show at once.`); })}>{busy === 'feat-limit-save' ? 'Saving…' : 'Save limit'}</button>
                    <span className="text-xs text-faint">Current: {settings.featuredLimit ?? 5} (allowed 3–5, default 5).</span>
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'Settings' && (
            <>
              <div className="bf-card bf-lift mt-4 rounded-2xl p-4">
                <h2 className="font-semibold text-text">Platform settings</h2>
                <p className="mt-1 text-[13px] text-dim">Saved to the database and applied across the site — the platform fee shows in checkout totals, the banner shows on the homepage when set.</p>
                {!settings ? <p className="mt-3 text-sm text-dim">Settings need the API — it is unreachable right now.</p> : (
                  <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); run('settings-save', async () => { await patchSettings({ platformFeePercent: Math.max(0, Math.min(30, Math.round(+feePct || 0))), maintenanceBanner: banner.trim() }); await refresh('Settings saved — fee and banner are live on the site.'); }); }}>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div><label className={labelCls} htmlFor="st-fee">Platform fee % on stay bookings (0–30)</label><input id="st-fee" type="number" min={0} max={30} value={feePct} onChange={(e) => setFeePct(e.target.value)} className={inputCls} /></div>
                      <div><label className={labelCls} htmlFor="st-banner">Maintenance banner (empty = no banner)</label><input id="st-banner" value={banner} onChange={(e) => setBanner(e.target.value)} placeholder="e.g. Scheduled maintenance tonight 2–3 AM" className={inputCls} /></div>
                    </div>
                    <button type="submit" className={btnPrimary} disabled={busy === 'settings-save'}>{busy === 'settings-save' ? 'Saving…' : 'Save settings'}</button>
                  </form>
                )}
              </div>
              <div className="bf-card bf-lift mt-4 rounded-2xl p-4">
                <h2 className="font-semibold text-text">Featured listings</h2>
                <p className="mt-1 text-[13px] text-dim">Featured listings get a ★ Featured badge in a rail on the homepage. Only live (approved) listings can be featured.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <select value={featPick} onChange={(e) => setFeatPick(e.target.value)} className="min-w-[260px] flex-1 rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-text outline-none focus:border-coral" aria-label="Pick a live listing to feature">
                    <option value="">Pick a live listing…</option>
                    {propsList.filter((p) => statusOf(p as ApiProperty) === 'approved').map((p) => <option key={`property-${p.id}`} value={p.id}>{p.title} — {p.city} (Property)</option>)}
                    {prodsList.filter((m) => statusOf(m as ApiProduct) === 'approved').map((m) => <option key={`product-${m.id}`} value={m.id}>{m.title} — {m.city} (Marketplace)</option>)}
                    {staysList.filter((s) => statusOf(s as ApiStay) === 'approved').map((s) => <option key={`stay-${s.id}`} value={s.id}>{s.name} — {s.city} (Stay)</option>)}
                  </select>
                  <button className={btnPrimary} disabled={!featPick || busy === 'feat-add'} onClick={() => run('feat-add', async () => { const ids = settings?.featuredListingIds ?? []; if (!ids.includes(featPick)) { await patchSettings({ featuredListingIds: [...ids, featPick] }); } setFeatPick(''); await refresh('Listing featured on the homepage.'); })}>{busy === 'feat-add' ? 'Adding…' : 'Feature it'}</button>
                </div>
                <ul className="mt-3 space-y-2 text-sm">
                  {(settings?.featuredListingIds ?? []).length === 0 && <li className="text-dim">No featured listings yet.</li>}
                  {(settings?.featuredListingIds ?? []).map((id) => {
                    const p = propsList.find((x) => x.id === id);
                    const m = prodsList.find((x) => x.id === id);
                    const s = staysList.find((x) => x.id === id);
                    const label = p ? `${p.title} (Property)` : m ? `${m.title} (Marketplace)` : s ? `${s.name} (Stay)` : `${id} (no longer listed)`;
                    return (
                      <li key={id} className="flex items-center justify-between gap-2 rounded-xl bg-bgsoft px-3 py-2">
                        <span><strong>★</strong> {label}</span>
                        <button className={btn} disabled={busy === `feat-rm-${id}`} onClick={() => run(`feat-rm-${id}`, async () => { await patchSettings({ featuredListingIds: (settings?.featuredListingIds ?? []).filter((x) => x !== id) }); await refresh('Listing removed from featured.'); })}>{busy === `feat-rm-${id}` ? '…' : 'Remove'}</button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </>
          )}

          {tab === 'Audit' && (
            <div className="bf-card mt-4 overflow-x-auto rounded-2xl">
              <h2 className="px-4 pt-4 font-semibold text-text">Audit log</h2>
              <p className="px-4 pt-1 text-[13px] text-dim">Every admin action, with timestamp and actor — recorded in the database as it happens.</p>
              <div className="px-4 pt-3">
                <input value={auditFilter} onChange={(e) => setAuditFilter(e.target.value)} placeholder="Filter by action, entity or detail…" className={inputCls} aria-label="Filter audit log" />
              </div>
              {audit.length === 0 ? <p className="p-4 text-sm text-dim">No audit entries yet — actions you take here (approve, hide, block, coupon, settings, broadcast…) will appear here.</p> : (
                <table className="w-full min-w-[640px]">
                  <thead><tr className="border-b border-line"><th className={th}>When</th><th className={th}>Actor</th><th className={th}>Action</th><th className={th}>Entity</th><th className={th}>Detail</th></tr></thead>
                  <tbody>
                    {audit.filter((a) => !auditFilter || `${a.action} ${a.entityType} ${a.entityId} ${a.detail ?? ''}`.toLowerCase().includes(auditFilter.toLowerCase())).map((a) => (
                      <tr key={a.id} className="border-t border-line">
                        <td className={td}>{new Date(a.createdAt).toLocaleString('en-IN')}</td>
                        <td className={td}>{a.actor}</td>
                        <td className={td}><strong>{a.action}</strong></td>
                        <td className={td}>{a.entityType} {a.entityId}</td>
                        <td className={td}>{a.detail ?? <span className="text-faint">—</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === 'App Settings' && (
            <AppSettings />
          )}
          </>
          )}
        </div>
      </div>
    </div>
  );
}
