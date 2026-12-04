'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PROPERTIES, PRODUCTS, STAYS, CITIES, BLOG_POSTS } from '@/lib/data';
import { store } from '@/lib/store';
import { getProperties, getProducts, getStays, getBlogPosts, getSettingsIfAdmin, mergeLocal, markMine, type ApiProperty, type ApiProduct, type ApiStay, type ApiBlogPost, type ApiSettings } from '@/lib/api';
import { applyAccent, DEFAULT_APP_CONFIG, fetchAppConfig, type AppConfig, type HomeSectionId } from '@/lib/appConfig';
import { useMounted } from '@/lib/useMounted';
import { PropertyCard } from '@/components/Cards';
import { AdSlot } from '@/components/AdSlot';
import { capFeaturedIds, fetchFeatured } from '@/lib/featured';
import type { HomeInitialData } from '@/lib/serverData';
import { Rail, SectionHead } from '@/components/Rail';
import { Reveal } from '@/components/Motion';

type Segment = 'properties' | 'marketplace' | 'stays';

/** Hero search tabs (Square Yards pattern): the tab IS the type selector —
 *  the old All/Buy/Rent/PG/Commercial chip row is gone. 'all' is the
 *  default so a first Search stays unfiltered (A5). */
type HeroTab = 'all' | 'buy' | 'rent' | 'pg' | 'commercial' | 'rera';
const HERO_TABS: { id: HeroTab; label: string; mode: string }[] = [
  { id: 'all', label: 'All homes', mode: 'All' },
  { id: 'buy', label: 'Buy', mode: 'Buy' },
  { id: 'rent', label: 'Rent', mode: 'Rent' },
  { id: 'pg', label: 'PG & Co-living', mode: 'PG' },
  { id: 'commercial', label: 'Commercial', mode: 'Commercial' },
  { id: 'rera', label: 'Verified Projects', mode: 'All' },
];
const HERO_TAB_COPY: Record<HeroTab, { h1: string; sub: string }> = {
  all: { h1: 'Find a home that fits your life', sub: 'Verified flats, villas, PGs and plots across India — RERA-checked projects, direct owner contact, zero surprises.' },
  buy: { h1: 'Buy a home that fits your life', sub: 'Flats, villas and plots for sale across India — RERA-checked projects, direct owner contact, zero surprises.' },
  rent: { h1: 'Rent a home you will love', sub: 'Flats and houses for rent across India — transparent monthly pricing, direct owner contact.' },
  pg: { h1: 'Paying-guest stays that feel like home', sub: 'PGs and co-living spaces across India — food, furnishing and house rules up front.' },
  commercial: { h1: 'Space for your business to grow', sub: 'Offices, shops and commercial spaces across India — direct owner contact.' },
  rera: { h1: 'Check any project before you book', sub: 'Search RERA-registered projects by name, RERA ID or promoter — free, no account needed.' },
};
// RERA state codes as stored in the DB → display names (unknown codes fall
// back to the raw code, so a new state never breaks the dropdown).
const RERA_STATE_NAMES: Record<string, string> = { GJ: 'Gujarat', MH: 'Maharashtra', UP: 'Uttar Pradesh', HR: 'Haryana' };

// Types for the two RERA fetches (newest-projects strip + state counts).
type ReraStripItem = { id: string; projectName: string; promoterName: string; reraId: string; district: string; state: string; status: string; proposedCompletion: string | null };
type ReraCounts = { total: number; byState: { state: string; count: number }[] };

const SEG_COLORS: Record<Segment, string> = { properties: '#D92323', marketplace: '#141414', stays: '#9B1C1C' };
const HERO_IMG = 'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=2000&q=80';

const MARQUEE = ['RERA-verified projects', 'Zero-brokerage listings marked clearly', 'Direct owner contact — no middlemen', 'Transparent pricing on every listing', 'Free to post your property'];

// Category tiles. Counts are computed live from the fetched catalogue
// (see catCount below) — never hard-coded.
// Hidden for now per Prince 3 Dec 2026 — Marketplace tiles (Cars, Mobiles,
// Furniture, Electronics) and Stays tiles (Hotels, Homestays, Resorts)
// removed. Re-enable by restoring them below; 4 categories, not 11.
const CATEGORIES: { label: string; href: string; seg: Segment; icon: string }[] = [
  { label: 'Flats & Apartments', href: '/properties?type=Buy', seg: 'properties', icon: 'home' },
  { label: 'PG & Co-living', href: '/properties?type=PG', seg: 'properties', icon: 'bed' },
  { label: 'Plots & Land', href: '/properties?type=Plot', seg: 'properties', icon: 'map' },
  { label: 'Commercial', href: '/properties?type=Commercial', seg: 'properties', icon: 'briefcase' },
];

// Intent cards (D1) — route visitors by goal before they search. All
// hrefs are Brikflo's own routes; the RERA sub-line uses the live count
// once /api/stats answers (see render below).
const INTENTS: { label: string; sub: string; href: string; icon: string; color: string }[] = [
  { label: 'Buy a home', sub: 'Flats, villas & plots', href: '/properties?type=Buy', icon: 'home', color: '#D92323' },
  { label: 'Rent a home', sub: 'Flats & houses for rent', href: '/properties?type=Rent', icon: 'bed', color: '#141414' },
  { label: 'PG & Co-living', sub: 'Paying-guest stays', href: '/properties?type=PG', icon: 'building', color: '#9B1C1C' },
  { label: 'Verified RERA projects', sub: 'RERA-verified across India', href: '/verified-projects', icon: 'shield', color: '#0a0a0a' },
  { label: 'Post a property', sub: 'List yours — free', href: '/properties/post', icon: 'plus', color: '#D92323' },
];

const CITIES_SHOWCASE = [
  { name: 'Mumbai', state: 'Maharashtra', img: 'https://images.unsplash.com/photo-1570168007204-dfb528c6958f?w=800&q=80', href: '/localities/Mumbai' },
  { name: 'Bengaluru', state: 'Karnataka', img: 'https://images.unsplash.com/photo-1596176530529-78163a4f7af2?w=800&q=80', href: '/localities/Bengaluru' },
  { name: 'Delhi', state: 'Delhi', img: 'https://images.unsplash.com/photo-1587474260584-136574528ed5?w=800&q=80', href: '/localities/Delhi' },
  { name: 'North Goa', state: 'Goa', img: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=800&q=80', href: '/localities/North%20Goa' },
  { name: 'Jaipur', state: 'Rajasthan', img: 'https://images.unsplash.com/photo-1599661046289-e31897846e41?w=800&q=80', href: '/localities/Jaipur' },
  { name: 'Hyderabad', state: 'Telangana', img: 'https://images.unsplash.com/photo-1572445271230-a78b5944a659?w=800&q=80', href: '/localities/Hyderabad' },
  { name: 'Pune', state: 'Maharashtra', img: 'https://images.unsplash.com/photo-1567157577867-05ccb1388e66?w=800&q=80', href: '/localities/Pune' },
];

// Testimonials removed 30 Nov 2026 (dummy-data cleanup): all four
// quotes were invented, attributed to invented people. Real
// testimonials only when real users supply them.

const BLOG_IMG: Record<string, string> = {
  b1: 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?w=800&q=80',
  b2: 'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?w=800&q=80',
  b3: 'https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?w=800&q=80',
  b4: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?w=800&q=80',
};

function CatIcon({ name }: { name: string }) {
  const svgProps = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  switch (name) {
    case 'bed': return (<svg {...svgProps}><path d="M2 4v16" /><path d="M2 8h18a2 2 0 0 1 2 2v10" /><path d="M2 17h20" /><path d="M6 8v9" /></svg>);
    case 'map': return (<svg {...svgProps}><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></svg>);
    case 'briefcase': return (<svg {...svgProps}><path d="M20 7H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2Z" /><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" /></svg>);
    case 'car': return (<svg {...svgProps}><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2" /><circle cx="7" cy="17" r="2" /><path d="M9 17h6" /><circle cx="17" cy="17" r="2" /></svg>);
    case 'phone': return (<svg {...svgProps}><rect x="5" y="2" width="14" height="20" rx="2" /><path d="M12 18h.01" /></svg>);
    case 'sofa': return (<svg {...svgProps}><path d="M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3" /><path d="M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z" /><path d="M4 18v2" /><path d="M20 18v2" /></svg>);
    case 'plug': return (<svg {...svgProps}><path d="M12 22v-5" /><path d="M9 8V2" /><path d="M15 8V2" /><path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z" /></svg>);
    case 'building': return (<svg {...svgProps}><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M9 22v-4h6v4" /><path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01" /></svg>);
    case 'shield': return (<svg {...svgProps}><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" /></svg>);
    case 'plus': return (<svg {...svgProps}><path d="M5 12h14" /><path d="M12 5v14" /></svg>);
    case 'villa': return (<svg {...svgProps}><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" /><path d="M12 2v3" /></svg>);
    case 'palm': return (<svg {...svgProps}><path d="M13 8c0 2.76-2.46 5-5.5 5S2 10.76 2 8c0-1.5.5-2.5 1-3 1.5 1 3.5 1.5 5.5 1.5" /><path d="M11 8c0-2.76 2.46-5 5.5-5S22 5.24 22 8c0 1.5-.5 2.5-1 3-1.5-1-3.5-1.5-5.5-1.5" /><path d="M12 8v13" /></svg>);
    default: return (<svg {...svgProps}><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" /></svg>);
  }
}

function ToolIcon({ name }: { name: string }) {
  const svgProps = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  switch (name) {
    case 'calc': return (<svg {...svgProps}><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M8 6h8" /><path d="M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h.01M16 19h.01" /></svg>);
    case 'percent': return (<svg {...svgProps}><path d="M19 5 5 19" /><circle cx="6.5" cy="6.5" r="2.5" /><circle cx="17.5" cy="17.5" r="2.5" /></svg>);
    case 'scale': return (<svg {...svgProps}><path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" /><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" /><path d="M7 21h10" /><path d="M12 3v18" /><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" /></svg>);
    case 'chart': return (<svg {...svgProps}><path d="M3 3v16a2 2 0 0 0 2 2h16" /><path d="M7 16v-5" /><path d="M12 16V8" /><path d="M17 16v-8" /></svg>);
    case 'wallet': return (<svg {...svgProps}><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" /><path d="M3 5v14a2 2 0 0 0 2 2h16v-5" /><path d="M18 12a2 2 0 0 0 0 4h4v-4Z" /></svg>);
    default: return (<svg {...svgProps}><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" /></svg>);
  }
}

function CountUp({ value, suffix, decimals = 0 }: { value: number; suffix: string; decimals?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  // SSR-first (QA Round 7): render the final value on the first paint —
  // and on hydration — so crawlers and no-JS visitors read the real
  // number, never a 0. The count-up animation runs only when the value
  // changes after mount (a live refresh), never by resetting a rendered
  // number back to 0 when the band scrolls into view.
  const [n, setN] = useState(value);
  const firstValue = useRef(value);
  useEffect(() => {
    if (value === firstValue.current) return;
    firstValue.current = value;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, (t - start) / 1400);
        setN(value * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [value]);
  return (
    <span ref={ref}>
      {decimals === 0 ? Math.round(n).toLocaleString('en-IN') : n.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
      {suffix}
    </span>
  );
}

/** Read time from an article body (≈200 words/min, minimum 1 min). */
function readMinutes(body: string[] | undefined): number {
  const words = (body ?? []).join(' ').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

/** Short date for RERA strips: "2031-02-01" → "1 Feb 2031". */
function fmtShortDate(d: string | null | undefined): string {
  if (!d) return '';
  const parsed = new Date(d.length === 10 ? `${d}T00:00:00` : d);
  if (Number.isNaN(parsed.getTime())) return d;
  return parsed.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

// SSR initial data (QA Round 7): the server page fetches the first
// paint's data and passes it in. These states start from it and the
// mount effect below still re-fetches everything for freshness — the
// props are initial state only, never a replacement for the live fetch.
export default function HomePage({ initial }: { initial?: HomeInitialData | null }) {
  const router = useRouter();
  const [segment] = useState<Segment>('properties');
  // Hero search tab — the tab is the type selector (see HERO_TABS above).
  const [heroTab, setHeroTab] = useState<HeroTab>('all');
  // RERA search form state (hero "Verified Projects" tab).
  const [reraQuery, setReraQuery] = useState('');
  const [reraState, setReraState] = useState('');
  // Recently synced RERA projects + per-state counts (new strip + hero
  // state dropdown). SSR-initialised when the server page passed them;
  // otherwise null until the API answers, and sections that need them
  // simply don't render before then.
  const [recentRera, setRecentRera] = useState<ReraStripItem[] | null>(initial?.recentRera ?? null);
  const [reraCounts, setReraCounts] = useState<ReraCounts | null>(initial?.reraCounts ?? null);
  const [scrollY, setScrollY] = useState(0);
  useEffect(() => {
    const onScroll = () => setScrollY(Math.min(window.scrollY, 550));
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Hero search defaults to UNFILTERED (A5): no city, no budget, no BHK
  // and no listing type pre-selected, so a first Search shows everything.
  const [mode, setMode] = useState('All');
  const [city, setCity] = useState('');
  const [locality, setLocality] = useState('');
  const [budget, setBudget] = useState('Any budget');
  const [bhk, setBhk] = useState('All');
  // Marketplace form state
  const [mCat, setMCat] = useState('All');
  const [mKeyword, setMKeyword] = useState('');
  const [mCity, setMCity] = useState('Bengaluru');
  const [mMax, setMMax] = useState('Under ₹25,000');
  // Stays form state
  const [dest, setDest] = useState('North Goa');
  const [checkIn, setCheckIn] = useState('2026-12-24');
  const [checkOut, setCheckOut] = useState('2026-12-27');
  const [guests, setGuests] = useState(2);
  const mounted = useMounted();
  const [hiddenProps, setHiddenProps] = useState<string[]>([]);
  const [hiddenProds, setHiddenProds] = useState<string[]>([]);
  const [hiddenStays, setHiddenStays] = useState<string[]>([]);
  const [hiddenBlog, setHiddenBlog] = useState<string[]>([]);
  const [myProps, setMyProps] = useState<ReturnType<typeof store.getMyProperties>>([]);
  const [myStays, setMyStays] = useState<ReturnType<typeof store.getMyStays>>([]);
  // API is the source of truth; seed data is the offline fallback.
  // SSR initial data (when the server page passed it) is the first
  // paint; the mount effect below re-fetches for freshness.
  const [apiProps, setApiProps] = useState<ApiProperty[] | null>(initial?.properties ?? null);
  const [apiProds, setApiProds] = useState<ApiProduct[] | null>(null);
  const [apiStays, setApiStays] = useState<ApiStay[] | null>(null);
  const [apiBlog, setApiBlog] = useState<ApiBlogPost[] | null>(initial?.blog ?? null);
  // Only the maintenance banner is read from settings; the SSR value
  // is a partial row (the full settings fetch is admin-gated, so
  // anonymous visitors never got it client-side).
  const [siteSettings, setSiteSettings] = useState<ApiSettings | null>(
    initial?.maintenanceBanner ? ({ maintenanceBanner: initial.maintenanceBanner } as ApiSettings) : null,
  );
  // Live DB counts for the stats band (/api/stats) — null until answered.
  const [liveStats, setLiveStats] = useState<{ verifiedProjects: number; localities: number } | null>(initial?.stats ?? null);
  // Effective featured ids (public endpoint) — see below.
  const [featured, setFeatured] = useState<{ ids: string[]; limit: number }>(initial?.featured ?? { ids: [], limit: 5 });
  // Remote app config (Admin → App Settings): banners, section order and
  // toggles, theme accent, maintenance mode, force-update. Fetched on every
  // load so an admin change reaches the app with no release. Until it loads
  // the defaults apply, so the page never waits on it. SSR initial config
  // (when passed) is the first paint; the mount fetch still refreshes it.
  const [appConfig, setAppConfig] = useState<AppConfig>(initial?.appConfig ?? DEFAULT_APP_CONFIG);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [props, prods, stays, blog, settings, feat, appCfg, statsRes, reraRes, countsRes] = await Promise.allSettled([
        getProperties(), getProducts(), getStays(), getBlogPosts(), getSettingsIfAdmin(), fetchFeatured(), fetchAppConfig(),
        // /api/stats: a 500 answers {error} with r.ok false — never let a
        // failed fetch overwrite live stats with 0 (the card would show
        // "0 verified projects"). Null keeps the '…' placeholder.
        fetch('/api/stats').then((r) => (r.ok ? r.json() : null)),
        fetch('/api/verified-projects?sort=newest&limit=8').then((r) => r.json()),
        fetch('/api/verified-projects/counts').then((r) => r.json()),
      ]);
      if (cancelled) return;
      if (props.status === 'fulfilled') setApiProps(props.value);
      if (prods.status === 'fulfilled') setApiProds(prods.value);
      if (stays.status === 'fulfilled') setApiStays(stays.value);
      if (blog.status === 'fulfilled') setApiBlog(blog.value);
      if (settings.status === 'fulfilled' && settings.value) setSiteSettings(settings.value);
      if (feat.status === 'fulfilled') setFeatured(feat.value);
      if (statsRes.status === 'fulfilled' && statsRes.value && Number.isFinite(Number(statsRes.value?.verifiedProjects)) && Number.isFinite(Number(statsRes.value?.localities))) setLiveStats({ verifiedProjects: Number(statsRes.value.verifiedProjects), localities: Number(statsRes.value.localities) });
      if (reraRes.status === 'fulfilled') {
        const items = (reraRes.value as { items?: unknown })?.items;
        setRecentRera(Array.isArray(items) ? (items as ReraStripItem[]) : null);
      }
      if (countsRes.status === 'fulfilled') setReraCounts(countsRes.value as ReraCounts);
      if (appCfg.status === 'fulfilled') {
        setAppConfig(appCfg.value);
        applyAccent(appCfg.value.theme.accent);
      }
    })();
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    setHiddenProps(store.getHidden('property'));
    setHiddenProds(store.getHidden('product'));
    setHiddenStays(store.getHidden('stay'));
    setHiddenBlog(store.getHidden('blog'));
    setMyProps(store.getMyProperties());
    setMyStays(store.getMyStays());
  }, [mounted]);
  const visibleProps = mergeLocal(markMine(apiProps ?? PROPERTIES), myProps).filter((p) => !hiddenProps.includes(p.id));
  const visibleProds = (apiProds ?? PRODUCTS).filter((m) => !hiddenProds.includes(m.id));
  const visibleStays = mergeLocal(markMine(apiStays ?? STAYS), myStays.filter((s) => s.available)).filter((s) => !hiddenStays.includes(s.id) && (s as { available?: boolean }).available !== false);
  const visibleBlog = (apiBlog ?? BLOG_POSTS).filter((b) => !hiddenBlog.includes(b.id));
  // Live catalogue counts — every number shown on this page comes from the
  // fetched (API) / seed catalogue, never from hard-coded scale claims.
  // Seed catalogue: 36 properties / 30 products / 16 stays / 6 blog posts.
  // Hidden for now per Prince 3 Dec 2026 — Marketplace and Stays are hidden
  // from public UI, so homepage counts cover properties only. Re-enable by
  // restoring the + visibleProds / + visibleStays terms below.
  const totalListings = visibleProps.length;
  // Compact Indian price: ₹45L, ₹1.2Cr, ₹32k — for the city price pills.
  const inrShort = (n: number): string => {
    const trim = (v: number) => (Math.round(v * 10) / 10).toString();
    if (n >= 10000000) return `₹${trim(n / 10000000)} Cr`;
    if (n >= 100000) return `₹${trim(n / 100000)} L`;
    if (n >= 1000) return `₹${trim(n / 1000)}k`;
    return `₹${n.toLocaleString('en-IN')}`;
  };
  // Price pill for a showcase city, computed live from the fetched
  // catalogue: Buy range when the city has homes for sale, else the
  // lowest monthly rent. Never mixes sale prices with monthly rent.
  const cityPriceRange = (city: string): string | null => {
    const buys = visibleProps.filter((p) => p.city === city && p.listingType === 'Buy');
    if (buys.length > 0) {
      const mn = Math.min(...buys.map((p) => p.price));
      const mx = Math.max(...buys.map((p) => p.price));
      return mn === mx ? `Buy ${inrShort(mn)}` : `Buy ${inrShort(mn)} – ${inrShort(mx)}`;
    }
    const rents = visibleProps.filter((p) => p.city === city && (p.listingType === 'Rent' || p.listingType === 'PG'));
    if (rents.length > 0) return `Rent from ${inrShort(Math.min(...rents.map((p) => p.price)))}/mo`;
    return null;
  };
  const catCount = (label: string): number => {
    switch (label) {
      case 'Flats & Apartments': return visibleProps.filter((p) => p.listingType === 'Buy').length;
      case 'PG & Co-living': return visibleProps.filter((p) => p.listingType === 'PG').length;
      case 'Plots & Land': return visibleProps.filter((p) => p.listingType === 'Plot').length;
      case 'Commercial': return visibleProps.filter((p) => p.listingType === 'Commercial').length;
      case 'Cars': return visibleProds.filter((m) => m.category === 'Vehicles').length;
      case 'Mobiles': case 'Electronics': return visibleProds.filter((m) => m.category === 'Electronics').length;
      case 'Furniture': return visibleProds.filter((m) => m.category === 'Furniture').length;
      case 'Hotels': return visibleStays.filter((s) => s.type === 'Hotel').length;
      case 'Homestays': return visibleStays.filter((s) => s.type === 'Homestay').length;
      case 'Resorts': return visibleStays.filter((s) => s.type === 'Resort').length;
      default: return 0;
    }
  };
  const cityListings = (city: string): number =>
    [...visibleProps].filter((x) => x.city === city).length;
  // Price insights (median asking ₹/sq.ft by city) — computed live from the
  // fetched catalogue: Buy homes with an area listed. A city appears once it
  // has at least 2 such homes, and the sample size is shown with the median,
  // so a 2-home median is never dressed up as a market rate. Verified live
  // 3 Dec 2026: 6 cities qualify (Mumbai 4, Chennai/Hyderabad/Jaipur/Pune/
  // Delhi 2 each). No locality has 2+ such homes, so there is deliberately
  // no locality-theme section — it would be invented.
  const priceInsights = useMemo(() => {
    const byCity = new Map<string, { rates: number[]; prices: number[] }>();
    for (const p of visibleProps) {
      if (p.listingType !== 'Buy' || !p.area || p.area <= 0 || !p.price || p.price <= 0) continue;
      const bucket = byCity.get(p.city) ?? { rates: [], prices: [] };
      bucket.rates.push(p.price / p.area);
      bucket.prices.push(p.price);
      byCity.set(p.city, bucket);
    }
    const median = (xs: number[]) => {
      const s = [...xs].sort((a, b) => a - b);
      const m = Math.floor(s.length / 2);
      return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
    };
    return [...byCity.entries()]
      .filter(([, b]) => b.rates.length >= 2)
      .map(([city, b]) => ({ city, n: b.rates.length, medianPerSqft: median(b.rates), medianPrice: median(b.prices) }))
      .sort((a, b) => b.n - a.n || b.medianPerSqft - a.medianPerSqft)
      .slice(0, 6);
  }, [visibleProps]);
  // Distinct cities with at least one live home — the 4th stats-band number.
  const citiesWithHomes = useMemo(() => new Set(visibleProps.map((p) => p.city)).size, [visibleProps]);
  // Featured rail: effective ids come from the PUBLIC /api/featured
  // endpoint (settings.featuredListingIds UNION live approved
  // promotions, server-capped at featured_limit). NOT from
  // siteSettings: GET /api/admin/settings is admin-gated, so anonymous
  // visitors got 401 there and the rail never rendered for them.
  // The client-side cap is belt-and-braces — the row can never render
  // more than the limit even when more ids are stored/approved.
  const featuredLimit = featured.limit;
  const featuredIds = capFeaturedIds(featured.ids, featuredLimit);
  const featuredItems: { key: string; node: React.ReactNode }[] = featuredIds.flatMap((id) => {
    const p = visibleProps.find((x) => x.id === id);
    if (p) return [{ key: id, node: <PropertyCard p={p} className="w-[272px] shrink-0 snap-start sm:w-[320px]" /> }];
    /* Hidden for now per Prince 3 Dec 2026 — featured ProductCard/StayCard
       branches removed while Marketplace and Stays are hidden. Restore the
       visibleProds / visibleStays lookups below to re-enable. */
    return [];
  });

  // Hero copy follows the active search tab. The "All homes" line carries
  // the live homes count (no invented scale): before the API answers there
  // is no count yet, so the generic copy (no number) renders instead and
  // SSR never claims "0 homes". The RERA tab quotes the live verified-
  // project count once /api/stats answers.
  const tabCopy = HERO_TAB_COPY[heroTab];
  const heroH1 = tabCopy.h1;
  const heroSub = heroTab === 'all' && apiProps !== null
    ? `${visibleProps.length} homes, PGs and plots across India — RERA-checked projects, direct owner contact, zero surprises.`
    : heroTab === 'rera' && liveStats
      ? `Search ${liveStats.verifiedProjects.toLocaleString('en-IN')} RERA-registered projects by name, RERA ID or promoter — free, no account needed.`
      : tabCopy.sub;
  // "Search everything" target: the RERA tab searches projects, everything
  // else searches homes by locality/city.
  const heroGlobalQ = heroTab === 'rera' ? reraQuery : (locality || city);
  // Remote-config section order/toggles: the root div is a flex column, so
  // each section gets an explicit `order` from home.section_order; a hidden
  // section is not rendered at all. Hero + marquee always stay on top.
  const showSection = (id: HomeSectionId) => appConfig.home.sections[id];
  const sectionOrder = (id: HomeSectionId) => 1 + appConfig.home.sectionOrder.indexOf(id);
  const accent = appConfig.theme.accent;

  const goSearch = () => {
    if (segment === 'properties') {
      // Budget bucket contract (shared with the properties list page):
      // the hero sends the exact string '50L–1 Cr' (en dash, no ₹, no spaces
      // around the dash). The list page must treat it as
      // 5,000,000 <= price < 10,000,000 — do NOT map it to 'Under 1 Cr',
      // which drops the lower bound and matches sub-₹50L homes.
      const budgetMap: Record<string, string> = { 'Under ₹50L': 'Under 50L', '₹50L – ₹1Cr': '50L–1 Cr', '₹1Cr – ₹2Cr': '1–2 Cr', 'Above ₹2Cr': 'Above 2 Cr' };
      const params = new URLSearchParams();
      // Only send what the visitor picked — an unfiltered search sends
      // no type/city/budget/bhk at all (A5).
      if (mode !== 'All') params.set('type', mode);
      if (city) params.set('city', city);
      if (locality) params.set('q', locality);
      if (budget !== 'Any budget') params.set('budget', budgetMap[budget] || '');
      if (bhk !== 'All') params.set('bhk', bhk);
      router.push(`/properties?${params.toString()}`);
    } else if (segment === 'marketplace') {
      const params = new URLSearchParams();
      if (mCat !== 'All') params.set('cat', mCat);
      if (mKeyword) params.set('q', mKeyword);
      if (mCity) params.set('city', mCity);
      if (mMax !== 'Any price') params.set('max', mMax.replace(/[^0-9]/g, ''));
      router.push(`/marketplace?${params.toString()}`);
    } else {
      const params = new URLSearchParams();
      if (dest) params.set('city', dest);
      if (checkIn) params.set('checkIn', checkIn);
      if (checkOut) params.set('checkOut', checkOut);
      if (guests) params.set('guests', String(guests));
      router.push(`/stays?${params.toString()}`);
    }
  };

  // Hero tab switch: the tab is the listing-type selector, so it also sets
  // the properties form's mode (the old type chip row is gone).
  const pickHeroTab = (t: HeroTab) => {
    setHeroTab(t);
    const tab = HERO_TABS.find((x) => x.id === t);
    if (tab) setMode(tab.mode);
  };

  const goReraSearch = () => {
    const params = new URLSearchParams();
    if (reraQuery.trim()) params.set('q', reraQuery.trim());
    if (reraState) params.set('state', reraState);
    router.push(`/verified-projects?${params.toString()}`);
  };

  const fieldLabel = 'mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim';
  const fieldInput = 'w-full rounded-xl border border-line bg-white px-3 py-3 text-[14.5px] font-medium text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25';

  return (
    // [&>*]:min-w-0 — ROOT CAUSE FIX for the phone/tablet sideways scroll:
    // this root is a flex column, and a flex item's min-width:auto is its
    // content's min-content width. A rail of 272px cards made its section
    // 1280px wide (max-w-7xl) on a 390px phone, so the whole document was
    // 1280px wide. Every direct child now gets min-width:0, and Rail.tsx
    // carries the same guard for other pages.
    <div className="flex min-w-0 flex-col [&>*]:min-w-0">
      {/* Remote-config bars (Admin → App Settings). Announcement uses the
          configured accent; maintenance is amber; force-update is navy. */}
      {appConfig.home.announcementBar.enabled && appConfig.home.announcementBar.text && (
        <div className="px-4 py-2.5 text-center text-[13.5px] font-bold text-white" style={{ background: accent, order: -3 }}>
          {appConfig.home.announcementBar.text}
        </div>
      )}
      {appConfig.maintenance.enabled && (
        <div className="bg-amber-500 px-4 py-2.5 text-center text-[13.5px] font-bold text-white" style={{ order: -3 }}>
          {appConfig.maintenance.message || 'Brikflo is under maintenance — some features may be slow.'}
        </div>
      )}
      {appConfig.app.forceUpdate.enabled && (
        <div className="bg-navy px-4 py-2.5 text-center text-[13.5px] font-bold text-white" style={{ order: -3 }}>
          Please update Brikflo to version {appConfig.app.forceUpdate.minVersion} or newer to continue.
          {appConfig.app.forceUpdate.updateUrl && (
            <a href={appConfig.app.forceUpdate.updateUrl} target="_blank" rel="noreferrer" className="ml-2 underline">Update now →</a>
          )}
        </div>
      )}
      {/* Maintenance banner set by the admin (settings.maintenanceBanner). */}
      {siteSettings?.maintenanceBanner && (
        <div className="bg-coral px-4 py-2.5 text-center text-[13.5px] font-bold text-white" style={{ order: -2 }}>
          {siteSettings.maintenanceBanner}
        </div>
      )}
      {/* HERO — full-bleed Mumbai dusk photo + black gradient (artifact spec) */}
      <section className="relative overflow-hidden bg-navy" style={{ order: -1 }}>
        <div className="absolute inset-0" style={{ transform: `translateY(${scrollY * 0.22}px) scale(1.18)`, transformOrigin: 'center top' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={HERO_IMG} alt="Mumbai skyline at dusk" width={2000} height={1125} fetchPriority="high" decoding="async" className="h-full w-full object-cover" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/45 to-black/85" />
        <div className="relative mx-auto max-w-7xl px-4 pb-8 pt-6 sm:pb-20 sm:pt-16">
          <p className="bf-rise hidden w-fit items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white backdrop-blur sm:flex" style={{ animationDelay: '0ms' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" /></svg>
            India&apos;s all-in-one home app
          </p>
          <h1 key={heroTab} className="bf-rise mt-4 max-w-2xl font-display text-[30px] font-extrabold leading-[1.08] text-white sm:text-5xl" style={{ animationDelay: '70ms' }}>{heroH1}</h1>
          <p key={`sub-${heroTab}`} className="bf-rise mt-3 max-w-xl text-[15px] text-white/75 sm:text-base" style={{ animationDelay: '140ms' }}>{heroSub}</p>

          {/* Tabbed hero search (Square Yards pattern): the tab is the type
              selector. Scrollable on phones — 6 tabs never squeeze below a
              44px tap target. */}
          <div className="bf-rise no-scrollbar mt-6 flex gap-1 overflow-x-auto rounded-2xl bg-black/30 p-1.5 backdrop-blur-md sm:mt-7 sm:w-fit" role="tablist" aria-label="Search" style={{ animationDelay: '210ms' }}>
            {HERO_TABS.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={heroTab === t.id} onClick={() => pickHeroTab(t.id)}
                className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-xl px-4 text-[13px] font-bold transition sm:text-sm ${heroTab === t.id ? 'bg-coral text-white shadow-[0_8px_20px_-6px_rgba(217,35,35,0.8)]' : 'text-white/65 hover:bg-white/10 hover:text-white'}`}>{t.label}</button>
            ))}
          </div>

          {/* Frosted-glass search card */}
          <div className="bf-glass bf-hero-card bf-rise mt-3 rounded-3xl p-4 sm:p-5" style={{ animationDelay: '280ms' }}>
            {/* key remounts the form on tab change, replaying the fade/rise */}
            <div key={heroTab} className="bf-page-in">
            {heroTab !== 'rera' && (
              <form onSubmit={(e) => { e.preventDefault(); goSearch(); }}>
                <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                  <div><label className={fieldLabel} htmlFor="hero-city">City</label>
                    <select id="hero-city" value={city} onChange={(e) => setCity(e.target.value)} className={fieldInput}><option value="">All cities</option>{CITIES.map((c) => <option key={c}>{c}</option>)}</select></div>
                  <div><label className={fieldLabel} htmlFor="hero-locality">Locality</label>
                    <input id="hero-locality" value={locality} onChange={(e) => setLocality(e.target.value)} placeholder="e.g. Powai, Whitefield, Kothrud" className={fieldInput} /></div>
                  <div><label className={fieldLabel} htmlFor="hero-budget">Budget</label>
                    <select id="hero-budget" value={budget} onChange={(e) => setBudget(e.target.value)} className={fieldInput}>
                      {['Any budget', 'Under ₹50L', '₹50L – ₹1Cr', '₹1Cr – ₹2Cr', 'Above ₹2Cr'].map((b) => <option key={b}>{b}</option>)}
                    </select></div>
                  <div className="flex items-end"><button type="submit" className="bf-btn-3d bf-press flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3 font-display text-[15px] font-bold text-white sm:w-auto">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
                    Search</button></div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-dim">BHK</span>
                  {(['All', '1', '2', '3', '4', '5+'] as const).map((b) => (
                    <button type="button" key={b} onClick={() => setBhk(b)} aria-pressed={bhk === b}
                      className={`min-h-[44px] rounded-full px-3.5 py-2.5 text-[13px] font-bold ${bhk === b ? 'bg-navy text-white' : 'bg-white text-dim hover:bg-surface2'}`}>{b === 'All' ? 'Any BHK' : `${b} BHK`}</button>
                  ))}
                </div>
              </form>
            )}
            {segment === 'marketplace' && (
              <form onSubmit={(e) => { e.preventDefault(); goSearch(); }}>
                <div className="grid gap-3 sm:grid-cols-[1fr_1.4fr_1fr_1fr_auto]">
                  <div><label className={fieldLabel} htmlFor="hero-cat">Category</label>
                    <select id="hero-cat" value={mCat} onChange={(e) => setMCat(e.target.value)} className={fieldInput}>
                      <option>All</option>{['Electronics', 'Furniture', 'Vehicles', 'Fashion', 'Sports', 'Appliances'].map((c) => <option key={c}>{c}</option>)}
                    </select></div>
                  <div><label className={fieldLabel} htmlFor="hero-kw">What are you looking for?</label>
                    <input id="hero-kw" value={mKeyword} onChange={(e) => setMKeyword(e.target.value)} placeholder="e.g. iPhone, sofa, Creta" className={fieldInput} /></div>
                  <div><label className={fieldLabel} htmlFor="hero-mcity">City</label>
                    <select id="hero-mcity" value={mCity} onChange={(e) => setMCity(e.target.value)} className={fieldInput}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select></div>
                  <div><label className={fieldLabel} htmlFor="hero-max">Max price</label>
                    <select id="hero-max" value={mMax} onChange={(e) => setMMax(e.target.value)} className={fieldInput}>
                      {['Any price', 'Under ₹5,000', 'Under ₹25,000', 'Under ₹1,00,000', 'Under ₹5,00,000'].map((b) => <option key={b}>{b}</option>)}
                    </select></div>
                  <div className="flex items-end"><button type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl bg-segmarket px-6 py-3 font-display text-[15px] font-bold text-white hover:bg-black sm:w-auto">Search</button></div>
                </div>
              </form>
            )}
            {segment === 'stays' && (
              <form onSubmit={(e) => { e.preventDefault(); goSearch(); }}>
                <div className="grid gap-3 sm:grid-cols-[1.2fr_1fr_1fr_auto_auto]">
                  <div><label className={fieldLabel} htmlFor="hero-dest">Destination</label>
                    <select id="hero-dest" value={dest} onChange={(e) => setDest(e.target.value)} className={fieldInput}>
                      {['North Goa', 'Manali', 'Udaipur', 'Madikeri', 'Mumbai', 'Alappuzha', 'Jaisalmer', 'Darjeeling'].map((c) => <option key={c}>{c}</option>)}
                    </select></div>
                  <div><label className={fieldLabel} htmlFor="hero-in">Check-in</label>
                    <input id="hero-in" type="date" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className={fieldInput} /></div>
                  <div><label className={fieldLabel} htmlFor="hero-out">Check-out</label>
                    <input id="hero-out" type="date" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} className={fieldInput} /></div>
                  <div><label className={fieldLabel}>Guests</label>
                    <div className="flex items-center gap-2">
                      <button type="button" aria-label="Fewer guests" onClick={() => setGuests(Math.max(1, guests - 1))} className="flex h-8 w-8 items-center justify-center rounded-full bg-surface2 text-lg font-bold text-text hover:bg-line">−</button>
                      <span className="w-6 text-center text-sm font-bold text-text">{guests}</span>
                      <button type="button" aria-label="More guests" onClick={() => setGuests(Math.min(8, guests + 1))} className="flex h-8 w-8 items-center justify-center rounded-full bg-surface2 text-lg font-bold text-text hover:bg-line">+</button>
                    </div></div>
                  <div className="flex items-end"><button type="submit" className="flex w-full items-center justify-center gap-2 rounded-xl bg-segstay px-6 py-3 font-display text-[15px] font-bold text-white hover:bg-[#7d1616] sm:w-auto">Search</button></div>
                </div>
              </form>
            )}
            {heroTab === 'rera' && (
              <form onSubmit={(e) => { e.preventDefault(); goReraSearch(); }}>
                <div className="grid gap-3 sm:grid-cols-[1.6fr_1fr_auto]">
                  <div><label className={fieldLabel} htmlFor="hero-rera-q">Project, RERA ID or promoter</label>
                    <input id="hero-rera-q" value={reraQuery} onChange={(e) => setReraQuery(e.target.value)} placeholder="e.g. Gaur Yamuna City, UPRERAPRJ574384" className={fieldInput} /></div>
                  <div><label className={fieldLabel} htmlFor="hero-rera-state">State</label>
                    <select id="hero-rera-state" value={reraState} onChange={(e) => setReraState(e.target.value)} className={fieldInput}>
                      <option value="">All states</option>
                      {(reraCounts?.byState ?? []).map((s) => <option key={s.state} value={s.state}>{RERA_STATE_NAMES[s.state] ?? s.state} ({s.count.toLocaleString('en-IN')})</option>)}
                    </select></div>
                  <div className="flex items-end"><button type="submit" className="bf-btn-3d bf-press flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3 font-display text-[15px] font-bold text-white sm:w-auto">
                    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
                    Search projects</button></div>
                </div>
                <p className="mt-3 text-[12.5px] text-dim">Every result is a real registration from the official state RERA portal — {liveStats ? `${liveStats.verifiedProjects.toLocaleString('en-IN')} projects` : 'tens of thousands of projects'} searchable, free.</p>
              </form>
            )}
            </div>
          </div>

          <div className="bf-rise mt-4 flex flex-wrap items-center gap-2" style={{ animationDelay: '350ms' }}>
            <span className="text-[12.5px] font-semibold text-white/70">Popular:</span>
            {['Mumbai', 'Bengaluru', 'Pune'].map((c) => (
              <Link key={c} href={`/properties?city=${c}`} className="flex min-h-[44px] items-center rounded-full bg-white/10 px-3 py-2 text-[12.5px] font-semibold text-white hover:bg-white/20">{c}</Link>
            ))}
            <Link href="/properties?city=North%20Goa" className="flex min-h-[44px] items-center rounded-full bg-white/10 px-3 py-2 text-[12.5px] font-semibold text-white hover:bg-white/20">North Goa</Link>
            <span className="ml-1 flex items-center gap-1.5 text-[12.5px] text-white/70">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" /><path d="m9 12 2 2 4-4" /></svg>
              {apiProps === null ? 'Live listings across India' : `${totalListings} live listings`}
            </span>
            <Link href={`/search?q=${encodeURIComponent(heroGlobalQ)}`} className="flex min-h-[44px] items-center rounded-full bg-white/10 px-3 py-2 text-[12.5px] font-semibold text-white hover:bg-white/20">Search everything →</Link>
          </div>
        </div>
      </section>

      {/* Trust marquee */}
      <div className="bf-marquee-mask overflow-hidden border-y border-line bg-white py-3">
        <div className="bf-marquee-track flex w-max items-center gap-8">
          {[...MARQUEE, ...MARQUEE].map((t, i) => (
            <span key={i} className="flex shrink-0 items-center gap-2 text-[13px] font-semibold text-dim">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#171717" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" /></svg>
              {t}
            </span>
          ))}
        </div>
      </div>

      {/* Intent cards — pick a goal first, then search (D1). */}
      <Reveal>
      <section className="mx-auto w-full min-w-0 max-w-7xl px-4 pt-8 sm:pt-12">
        <SectionHead kicker="Start here" title="What are you looking for?" sub="Pick a goal — we'll take you straight to the right place." />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {INTENTS.map((c, i) => (
            <Link key={c.label} href={c.href} className={`bf-card bf-lift bf-fade-up block rounded-2xl p-4${i === INTENTS.length - 1 ? ' max-sm:col-span-2' : ''}`} style={{ animationDelay: `${i * 50}ms` }}>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ background: `${c.color}1A`, color: c.color }}>
                <CatIcon name={c.icon} />
              </span>
              <p className="mt-3 text-[14.5px] font-bold text-text">{c.label}</p>
              <p className="text-xs text-faint">{c.label === 'Verified RERA projects' && liveStats ? `${liveStats.verifiedProjects.toLocaleString('en-IN')} verified projects` : c.sub}</p>
            </Link>
          ))}
        </div>
      </section>
      </Reveal>

      {/* Home banner — remote config (Admin → App Settings → Home banner).
          Shows only when enabled; CTA only when both label and link are set. */}
      {appConfig.home.heroBanner.enabled && (appConfig.home.heroBanner.title || appConfig.home.heroBanner.subtitle) && (
        <Reveal style={{ order: 0 }}>
        <section className="mx-auto w-full min-w-0 max-w-7xl px-4 pt-8 sm:pt-12">
          <div className="rounded-3xl px-6 py-6 text-white sm:px-8" style={{ background: `linear-gradient(120deg, ${accent}, #0a0a0a 130%)` }}>
            {appConfig.home.heroBanner.title && (
              <h2 className="font-display text-2xl font-extrabold sm:text-3xl">{appConfig.home.heroBanner.title}</h2>
            )}
            {appConfig.home.heroBanner.subtitle && (
              <p className="mt-2 max-w-2xl text-[15px] text-white/80">{appConfig.home.heroBanner.subtitle}</p>
            )}
            {appConfig.home.heroBanner.ctaLabel && appConfig.home.heroBanner.ctaHref && (
              <Link href={appConfig.home.heroBanner.ctaHref} className="mt-4 inline-block min-h-[44px] items-center rounded-xl bg-white px-5 py-2.5 text-sm font-bold" style={{ color: accent }}>
                {appConfig.home.heroBanner.ctaLabel} →
              </Link>
            )}
          </div>
        </section>
        </Reveal>
      )}

      {/* Featured listings — picked by the admin in Settings. */}
      {showSection('featured') && featuredItems.length > 0 && (
        <Reveal style={{ order: sectionOrder('featured') }}>
        <section className="mx-auto w-full min-w-0 max-w-7xl px-4 pt-8 sm:pt-12">
          <SectionHead kicker="Handpicked" title="Featured on Brikflo" sub="Listings the Brikflo team picked out for you." />
          <Rail label="Featured on Brikflo">
            {featuredItems.map((f) => (
              <div key={f.key} className="relative shrink-0 snap-start">
                <span className="absolute left-3 top-3 z-10 rounded-full bg-coral px-2.5 py-1 text-[11px] font-bold text-white shadow">★ Featured</span>
                {f.node}
              </div>
            ))}
          </Rail>
        </section>
        </Reveal>
      )}

      {/* Sponsored slot — one live house ad at most, in its own section
          clearly separated from the organic featured rail above and the
          homes rail below. Renders nothing when no live ad exists. */}
      <Reveal>
      <section className="mx-auto w-full min-w-0 max-w-7xl px-4 pt-8 sm:pt-12" aria-label="Sponsored">
        <AdSlot placement="homepage" />
      </section>
      </Reveal>

      {/* Featured homes rail */}
      {showSection('properties') && (
      <Reveal style={{ order: sectionOrder('properties') }}>
      <section className="mx-auto w-full min-w-0 max-w-7xl px-4 pt-8 sm:pt-12">
        <SectionHead kicker="Properties" title="Homes this week" sub="Fresh owner-listed and builder homes across India." actionLabel="View all properties" actionHref="/properties" />
        <Rail label="Featured homes">
          {visibleProps.slice(0, 8).map((p, i) => <PropertyCard key={p.id} p={p} index={i} className="w-[272px] shrink-0 snap-start sm:w-[320px]" />)}
        </Rail>
      </section>
      </Reveal>
      )}

      {/* Category grid — 4 property categories while Marketplace and Stays
          are hidden (see CATEGORIES above). */}
      {showSection('categories') && (
      <Reveal style={{ order: sectionOrder('categories') }}>
      <section className="mx-auto w-full min-w-0 max-w-7xl px-4 pt-8 sm:pt-14">
        <SectionHead kicker="Browse" title="Everything, under one roof" sub="Four launch categories across homes, PGs, plots and commercial." />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4">
          {CATEGORIES.map((c, i) => (
            <Link key={c.label} href={c.href} className="bf-card bf-lift bf-fade-up block rounded-2xl p-4" style={{ animationDelay: `${i * 50}ms` }}>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl" style={{ background: `${SEG_COLORS[c.seg]}1A`, color: SEG_COLORS[c.seg] }}>
                <CatIcon name={c.icon} />
              </span>
              <p className="mt-3 text-[14.5px] font-bold leading-snug text-text">{c.label}</p>
              <p className="text-xs text-faint">{catCount(c.label).toLocaleString('en-IN')} listings</p>
            </Link>
          ))}
        </div>
      </section>
      </Reveal>
      )}

      {/* Hidden for now per Prince 3 Dec 2026 — Marketplace rail removed.
          Re-enable by restoring the showSection('marketplace') section below. */}

      {/* How it works — collapsed on mobile */}
      {showSection('how_it_works') && (
      <Reveal style={{ order: sectionOrder('how_it_works') }}>
      <section className="mt-8 w-full min-w-0 bg-bgsoft py-8 sm:mt-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4">
          <SectionHead kicker="How it works" title="From search to keys in four steps" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { n: '1', t: 'Search & shortlist', d: 'Search across homes, then shortlist what fits your life and budget.', icon: 'search' },
              { n: '2', t: 'Verify & connect', d: 'RERA-checked projects and direct owner contact — chat directly, no middlemen.', icon: 'shield' },
              { n: '3', t: 'Book with confidence', d: 'Transparent pricing and demo checkout — no real payment is taken.', icon: 'card' },
              { n: '4', t: 'Move in & relax', d: 'Keys, handover and support — all in one place, long after you move in.', icon: 'key' },
            ].map((s) => (
              <div key={s.n} className="bf-card bf-lift relative rounded-2xl p-5">
                <span className="absolute right-4 top-3 font-display text-4xl font-extrabold text-line">{s.n}</span>
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy text-white">
                  {s.icon === 'search' && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>}
                  {s.icon === 'shield' && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" /><path d="m9 12 2 2 4-4" /></svg>}
                  {s.icon === 'card' && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /><path d="M6 15h4" /></svg>}
                  {s.icon === 'key' && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="7.5" cy="15.5" r="5.5" /><path d="m21 2-9.6 9.6" /><path d="m15.5 7.5 3 3L22 7l-3-3" /></svg>}
                </span>
                <h3 className="mt-4 text-base font-bold text-text">{s.t}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-dim">{s.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
      </Reveal>
      )}

      {/* Hidden for now per Prince 3 Dec 2026 — Stays rail removed.
          Re-enable by restoring the showSection('stays') section below. */}

      {/* Trending cities — collapsed on mobile */}
      {showSection('cities') && (
      <Reveal style={{ order: sectionOrder('cities') }}>
      <section className="mx-auto w-full min-w-0 max-w-7xl px-4 pt-8 sm:pt-14">
        <SectionHead kicker="Explore" title="Trending cities" sub="Where India is moving, buying and holidaying right now." />
        <Rail label="Trending cities">
          {CITIES_SHOWCASE.map((c) => {
            const range = cityPriceRange(c.name);
            return (
            <Link key={c.name} href={c.href} className="bf-tilt group relative block h-44 w-[210px] shrink-0 snap-start overflow-hidden rounded-2xl sm:h-52 sm:w-[240px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.img} alt={c.name} width={800} height={600} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
              <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
              <span className="absolute bottom-0 left-0 p-4 text-white">
                <span className="block font-display text-lg font-extrabold">{c.name}</span>
                <span className="block text-xs text-white/75">{c.state}</span>
                <span className="mt-0.5 block text-xs font-semibold">{cityListings(c.name).toLocaleString('en-IN')} listings</span>
                {range && <span className="mt-1.5 inline-block rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white">{range}</span>}
              </span>
            </Link>
            );
          })}
        </Rail>
      </section>
      </Reveal>
      )}

      {/* Price insights — median asking ₹/sq.ft by city, computed live from
          the fetched catalogue (see priceInsights). Only cities with 2+
          homes with area listed appear; the sample size is printed with the
          median. Omitted entirely while fewer than 2 cities qualify. */}
      {showSection('price_insights') && priceInsights.length >= 2 && (
      <Reveal style={{ order: sectionOrder('price_insights') }}>
      <section className="mx-auto w-full min-w-0 max-w-7xl px-4 pt-8 sm:pt-14">
        <SectionHead kicker="Price insights" title="What homes cost, city by city" sub="Median asking price per sq.ft — computed from live Brikflo listings, with the sample size shown." />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {priceInsights.map((c, i) => (
            <Link key={c.city} href={`/properties?city=${encodeURIComponent(c.city)}`} className="bf-card bf-lift bf-fade-up block rounded-2xl p-4 sm:p-5" style={{ animationDelay: `${i * 50}ms` }}>
              <p className="text-[13px] font-bold uppercase tracking-wider text-dim">{c.city}</p>
              <p className="mt-1.5 font-display text-[22px] font-extrabold leading-none text-coral sm:text-2xl">₹{Math.round(c.medianPerSqft).toLocaleString('en-IN')}<span className="text-[13px] font-bold text-dim"> / sq.ft</span></p>
              <p className="mt-2 text-[13px] text-dim">Median home {inrShort(c.medianPrice)}</p>
              <p className="mt-0.5 text-[12px] font-semibold text-faint">From {c.n} home{c.n === 1 ? '' : 's'} for sale with area listed</p>
            </Link>
          ))}
        </div>
        <p className="mt-3 text-[12px] text-faint">Medians from live Brikflo listings only — small samples are shown as-is, never smoothed into a market rate.</p>
      </section>
      </Reveal>
      )}

      {/* Recently verified RERA projects — freshest sync first, straight
          from /api/verified-projects. Text-only cards: RERA records carry
          no sale prices and no photos, so none are shown. */}
      {showSection('verified_projects') && recentRera !== null && recentRera.length > 0 && (
      <Reveal style={{ order: sectionOrder('verified_projects') }}>
      <section className="mx-auto w-full min-w-0 max-w-7xl px-4 pt-8 sm:pt-14">
        <SectionHead kicker="RERA-verified" title="Recently verified projects" sub="Fresh from the official state RERA records — project name, promoter and RERA number." actionLabel={liveStats ? `View all ${liveStats.verifiedProjects.toLocaleString('en-IN')} projects` : 'View all projects'} actionHref="/verified-projects" />
        <Rail label="Recently verified projects">
          {recentRera.map((p) => (
            <Link key={p.id} href={`/verified-projects/${encodeURIComponent(p.id)}`} className="bf-card bf-lift block w-[272px] shrink-0 snap-start rounded-2xl p-4 sm:w-[320px]">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-coral/10 text-coral">
                <CatIcon name="shield" />
              </span>
              <p className="mt-3 line-clamp-2 min-h-[2.6em] font-display text-[15.5px] font-bold leading-snug text-text">{p.projectName}</p>
              <p className="mt-1 truncate text-[12.5px] font-semibold text-dim">{p.reraId}</p>
              <p className="mt-0.5 truncate text-[12.5px] text-faint">{p.promoterName}</p>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-[12px] font-semibold text-dim">
                <span>{p.district}{p.district && p.state ? ' • ' : ''}{RERA_STATE_NAMES[p.state] ?? p.state}</span>
                <span className="rounded-full bg-surface2 px-2 py-0.5 text-[11px] font-bold text-dim">{p.status}</span>
              </p>
              {p.proposedCompletion && <p className="mt-1 text-[12px] text-faint">Proposed completion: {fmtShortDate(p.proposedCompletion)}</p>}
            </Link>
          ))}
        </Rail>
      </section>
      </Reveal>
      )}

      {/* Free home-buying tools — the six calculators on /tools, deep-linked
          via ?tab= (ToolsClient reads it on mount). */}
      {showSection('tools') && (
      <Reveal style={{ order: sectionOrder('tools') }}>
      <section className="mx-auto w-full min-w-0 max-w-7xl px-4 pt-8 sm:pt-14">
        <SectionHead kicker="Free tools" title="Do the sums before you decide" sub="Six calculators that run entirely in your browser — no account, no phone number." actionLabel="Open all tools" actionHref="/tools" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {[
            { t: 'EMI', d: 'Work out your monthly EMI before you talk to a bank.', href: '/tools?tab=EMI', icon: 'calc' },
            { t: 'Loan eligibility', d: 'How much loan can your income support?', href: '/tools?tab=Eligibility', icon: 'percent' },
            { t: 'Affordability', d: 'How much home can you actually buy?', href: '/tools?tab=Affordability', icon: 'home' },
            { t: 'Stamp duty', d: 'Stamp duty + registration, by state.', href: '/tools?tab=Stamp%20duty', icon: 'scale' },
            { t: 'Rent vs buy', d: 'Is renting or buying cheaper for you?', href: '/tools?tab=Rent%20vs%20buy', icon: 'chart' },
            { t: 'Prepayment', d: 'See what extra payments do to your loan.', href: '/tools?tab=Prepayment', icon: 'wallet' },
          ].map((tool, i) => (
            <Link key={tool.t} href={tool.href} className="bf-card bf-lift bf-fade-up block rounded-2xl p-4 sm:p-5" style={{ animationDelay: `${i * 50}ms` }}>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-coral/10 text-coral">
                <ToolIcon name={tool.icon} />
              </span>
              <p className="mt-3 text-[14.5px] font-bold text-text">{tool.t}</p>
              <p className="mt-0.5 text-[13px] leading-snug text-dim">{tool.d}</p>
              <p className="mt-2 text-[13px] font-bold text-coral">Open calculator →</p>
            </Link>
          ))}
        </div>
      </section>
      </Reveal>
      )}

      {/* Stats band */}
      {showSection('stats') && (
      <Reveal style={{ order: sectionOrder('stats') }}>
      <section className="relative mt-8 w-full min-w-0 overflow-hidden bg-navy py-8 sm:mt-14 sm:py-12">
        <span className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-coral/20 blur-3xl" />
        <span className="pointer-events-none absolute -bottom-24 -left-10 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
        <div className="relative mx-auto grid max-w-7xl grid-cols-2 gap-x-4 gap-y-6 px-4 text-center sm:grid-cols-4 sm:gap-6">
          {[
            // Live DB counts only (D5): approved listings, verified RERA
            // projects, the pincode directory and cities with homes. A stat
            // shows '…' until its source answers — never a 0.
            { v: apiProps === null ? null : totalListings, l: 'Live listings' },
            { v: liveStats?.verifiedProjects ?? null, l: 'Verified RERA projects' },
            { v: liveStats?.localities ?? null, l: 'Localities covered' },
            { v: apiProps === null ? null : citiesWithHomes, l: 'Cities with homes' },
          ].map((st) => (
            <div key={st.l}>
              <p className="font-display text-2xl font-extrabold text-white sm:text-4xl">{st.v === null ? '…' : <CountUp value={st.v} suffix="" />}</p>
              <p className="mt-1 text-[12px] text-white/65 sm:text-[13px]">{st.l}</p>
            </div>
          ))}
        </div>
        <p className="relative mx-auto mt-6 max-w-7xl px-4 text-center text-[12px] text-white/45">Live counts from Brikflo&apos;s own database — approved listings, verified RERA projects and the pincode directory.</p>
      </section>
      </Reveal>
      )}



      {/* Blog preview — collapsed on mobile */}
      {showSection('blog') && (
      <Reveal style={{ order: sectionOrder('blog') }}>
      <section className="mt-8 w-full min-w-0 bg-bgsoft py-8 sm:mt-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4">
          <SectionHead kicker="Blog" title="From the Brikflo blog" sub="Plain-English guides for buyers, sellers and travellers." actionLabel="View all posts" actionHref="/blog" />
          <div className="grid gap-4 md:grid-cols-3">
            {visibleBlog.slice(0, 3).map((b) => (
              <Link key={b.id} href={`/blog/${b.id}`} className="bf-card bf-lift group block overflow-hidden">
                <div className="h-44 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={(b as ApiBlogPost).img || BLOG_IMG[b.id] || BLOG_IMG.b1} alt={b.title} width={800} height={450} loading="lazy" decoding="async" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                </div>
                <div className="p-5">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-coral/10 px-2.5 py-1 text-[11.5px] font-bold text-coral">{b.tag}</span>
                    <span className="text-[11.5px] text-faint">{b.date} · {readMinutes((b as ApiBlogPost).body)} min read</span>
                  </div>
                  <h3 className="mt-3 font-display text-[16.5px] font-bold leading-snug text-text">{b.title}</h3>
                  <p className="mt-2 line-clamp-2 text-[13.5px] leading-relaxed text-dim">{b.excerpt}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
      </Reveal>
      )}

      {/* App CTA */}
      {showSection('app_cta') && (
      <Reveal style={{ order: sectionOrder('app_cta') }}>
      <section className="mx-auto max-w-7xl px-4 pt-8 sm:pt-14">
        <div className="relative overflow-hidden rounded-3xl bg-navy px-6 py-8 sm:px-10 sm:py-12">
          <span className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-coral/25 blur-3xl" />
          <span className="pointer-events-none absolute -bottom-24 -left-10 h-64 w-64 rounded-full bg-coral/15 blur-3xl" />
          <div className="relative grid items-center gap-8 lg:grid-cols-[1fr_auto]">
            <div>
              <p className="w-fit rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white">One place for homes</p>
              <h2 className="mt-4 max-w-xl font-display text-3xl font-extrabold text-white sm:text-4xl">Carry Brikflo in your pocket</h2>
              <p className="mt-2 max-w-lg text-[15px] text-white/70">Properties — verified, transparent, and all in one place. Create a free account to post, save and book.</p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/auth" className="bf-btn-3d rounded-xl px-6 py-3.5 text-[15px] font-bold text-white">Create an account</Link>
                <Link href="/auth" className="rounded-xl bg-white/10 px-6 py-3.5 text-[15px] font-bold text-white ring-1 ring-white/25 hover:bg-white/15">Sign in</Link>
              </div>
            </div>
            {/* 3D phone mockup */}
            <div className="bf-float mx-auto hidden w-[230px] sm:block" aria-hidden>
              <div className="bf-tilt rounded-[2.2rem] border border-white/25 bg-gradient-to-b from-[#1c1c1e] to-black p-2.5 shadow-[0_40px_80px_-24px_rgba(0,0,0,0.8)]">
                <div className="overflow-hidden rounded-[1.7rem] bg-white">
                  <div className="bg-coral px-4 pb-3 pt-2.5">
                    <div className="mx-auto h-1.5 w-16 rounded-full bg-black/25" />
                    <p className="mt-2 font-display text-[15px] font-extrabold text-white">Brikflo</p>
                    <p className="text-[10.5px] text-white/80">Find a home that fits your life</p>
                  </div>
                  <div className="space-y-2.5 p-3">
                    <div className="rounded-xl bg-surface2 px-3 py-2 text-[11px] font-semibold text-dim">Search homes…</div>
                    {[
                      // Live data only (was hardcoded deleted listings until 30 Nov 2026).
                      ...visibleProps.slice(0, 1).map((pp) => ({ img: pp.img, t: pp.title, p: pp.priceLabel })),
                      /* Hidden for now per Prince 3 Dec 2026 — stay preview
                         removed from the phone mockup while Stays is hidden. */
                    ].map((r) => (
                      <div key={r.t} className="flex items-center gap-2.5 rounded-xl border border-line p-2">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={r.img} alt={r.t} width={200} height={200} loading="lazy" decoding="async" className="h-11 w-11 rounded-lg object-cover" />
                        <span>
                          <span className="block text-[11.5px] font-bold text-text">{r.t}</span>
                          <span className="block text-[11px] font-semibold text-coral">{r.p}</span>
                        </span>
                      </div>
                    ))}
                    <div className="rounded-xl bg-navy px-3 py-2 text-center text-[11px] font-bold text-white">View {visibleProps.length} properties →</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      </Reveal>
      )}
    </div>
  );
}
