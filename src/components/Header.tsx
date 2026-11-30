'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useSaved } from '@/lib/saved';
import { store, type AuthState } from '@/lib/store';
import { getNotifications } from '@/lib/api';
import { NOTIFICATIONS } from '@/lib/data';

const SEGMENTS = [
  { key: 'properties', label: 'Properties', href: '/properties', color: '#D92323' },
  { key: 'marketplace', label: 'Marketplace', href: '/marketplace', color: '#141414' },
  { key: 'stays', label: 'Stays', href: '/stays', color: '#9B1C1C' },
] as const;

function BuildingIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4" y="2" width="16" height="20" rx="2" /><path d="M9 22v-4h6v4" /><path d="M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01" />
    </svg>
  );
}
function HeartIcon({ filled }: { filled?: boolean }) {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill={filled ? '#D92323' : 'none'} stroke={filled ? '#D92323' : 'currentColor'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
    </svg>
  );
}
function BellIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
    </svg>
  );
}
function MessageIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" />
    </svg>
  );
}
function DashboardIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" /><rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" />
    </svg>
  );
}

function CartIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" /><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
    </svg>
  );
}

export default function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const { count } = useSaved();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const query = q.trim();
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(query)}`);
  };
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [unread, setUnread] = useState(0);
  const [cartCount, setCartCount] = useState(0);
  useEffect(() => {
    const sync = () => setCartCount(store.getCartCount());
    sync();
    window.addEventListener('brikflo:cart', sync);
    return () => window.removeEventListener('brikflo:cart', sync);
  }, []);
  useEffect(() => {
    setAuth(store.getAuth());
    const read = store.getReadNotifications();
    // API notifications are the source of truth (admin broadcasts land
    // here); seed data is the offline fallback.
    getNotifications().then((items) => {
      setUnread(items.filter((n) => n.unread && !read.includes(n.id)).length);
    }).catch(() => {
      setUnread(NOTIFICATIONS.filter((n) => n.unread && !read.includes(n.id)).length);
    });
  }, [pathname]);
  const dash = auth ? (auth.role === 'Admin' ? 'admin' : auth.role === 'Seller / Owner' || auth.role === 'Agent / Broker' ? 'seller' : auth.role === 'Hotel Host' ? 'host' : auth.role === 'Builder' ? 'builder' : 'user') : 'user';
  const activeSeg = pathname?.startsWith('/marketplace') ? 'marketplace' : pathname?.startsWith('/stays') ? 'stays' : pathname?.startsWith('/properties') ? 'properties' : null;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white shadow-[0_12px_32px_-16px_rgba(0,0,0,0.35)]">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4">
        <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="Brikflo home">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-coral text-white"><BuildingIcon /></span>
          <span className="font-display text-xl font-extrabold tracking-tight text-text">Brikflo</span>
        </Link>

        {/* Centred segment pill nav (artifact spec) — lg and up only; at 768–920px the row would overflow */}
        <nav className="mx-auto hidden items-center rounded-full border border-line bg-surface2 p-1 lg:flex" aria-label="Segments">
          {SEGMENTS.map((s) => {
            const active = activeSeg === s.key;
            return (
              <Link key={s.key} href={s.href} aria-current={active ? 'page' : undefined}
                className="rounded-full px-4 py-2 text-[13.5px] font-bold transition"
                style={active ? { background: s.color, color: '#fff' } : { color: '#595963' }}>
                {s.label}
              </Link>
            );
          })}
        </nav>

        {/* Global cross-section search → /search?q= (min 2 chars; the
            search page itself shows the prompt state for shorter queries). */}
        <form role="search" onSubmit={submitSearch} className="hidden min-w-0 md:flex md:w-36 lg:w-52">
          <label htmlFor="header-search" className="sr-only">Search homes, finds, stays and guides</label>
          <input id="header-search" type="search" value={q} onChange={(e) => setQ(e.target.value)}
            placeholder="Search homes, finds, stays…"
            className="w-full rounded-full border border-line bg-surface2 px-3.5 py-2 text-[13px] font-medium text-text outline-none placeholder:text-faint focus:border-coral focus:bg-white focus:ring-2 focus:ring-coral/25" />
        </form>

        <div className="ml-auto flex shrink-0 items-center gap-1 md:ml-0">
          <Link href="/wishlist" className="relative flex h-10 w-10 items-center justify-center rounded-full text-text hover:bg-surface2" aria-label="Saved items">
            <HeartIcon filled={count > 0} />
            {count > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-coral px-1 text-[10px] font-bold text-white">{count}</span>}
          </Link>
          <Link href="/marketplace/checkout" className="relative flex h-10 w-10 items-center justify-center rounded-full text-text hover:bg-surface2" aria-label="Marketplace cart">
            <CartIcon />
            {cartCount > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-coral px-1 text-[10px] font-bold text-white">{cartCount}</span>}
          </Link>
          <Link href="/notifications" className="relative hidden h-10 w-10 items-center justify-center rounded-full text-text hover:bg-surface2 sm:flex" aria-label="Notifications">
            <BellIcon />
            {unread > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-coral" />}
          </Link>
          <Link href="/chat" className="hidden h-10 w-10 items-center justify-center rounded-full text-text hover:bg-surface2 sm:flex" aria-label="Messages">
            <MessageIcon />
          </Link>
          <Link href={`/dashboard/${dash}`} className="hidden h-10 w-10 items-center justify-center rounded-full text-text hover:bg-surface2 sm:flex" aria-label="Dashboard">
            <DashboardIcon />
          </Link>
          <Link href="/marketplace/post" className="ml-1 hidden rounded-full bg-navy px-4 py-2.5 text-[13.5px] font-bold text-white hover:bg-black sm:block">+ Post FREE</Link>
          {auth ? (
            <Link href={`/dashboard/${dash}`} className="ml-1 hidden rounded-full bg-coral px-4 py-2.5 text-[13.5px] font-bold text-white hover:bg-coral-dark sm:block">My Dashboard</Link>
          ) : (
            <Link href="/auth" className="ml-1 hidden rounded-full bg-coral px-4 py-2.5 text-[13.5px] font-bold text-white hover:bg-coral-dark sm:block">Login / Sign up</Link>
          )}
          <button className="flex h-10 w-10 items-center justify-center rounded-full text-text hover:bg-surface2 lg:hidden" onClick={() => setOpen(!open)} aria-label="Menu">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          </button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-line bg-white px-4 py-3 lg:hidden" aria-label="Mobile">
          <form role="search" onSubmit={submitSearch} className="mb-2">
            <label htmlFor="header-search-mobile" className="sr-only">Search homes, finds, stays and guides</label>
            <input id="header-search-mobile" type="search" value={q} onChange={(e) => setQ(e.target.value)}
              placeholder="Search homes, finds, stays…"
              className="w-full rounded-full border border-line bg-surface2 px-3.5 py-2.5 text-sm font-medium text-text outline-none placeholder:text-faint focus:border-coral focus:bg-white focus:ring-2 focus:ring-coral/25" />
          </form>
          <div className="flex flex-col gap-1">
            {SEGMENTS.map((s) => (
              <Link key={s.key} href={s.href} onClick={() => setOpen(false)} className="rounded-xl px-3 py-2.5 text-sm font-bold text-dim hover:bg-surface2">{s.label}</Link>
            ))}
            <Link href="/chat" onClick={() => setOpen(false)} className="rounded-xl px-3 py-2.5 text-sm font-bold text-dim hover:bg-surface2">Chat</Link>
            <Link href="/notifications" onClick={() => setOpen(false)} className="rounded-xl px-3 py-2.5 text-sm font-bold text-dim hover:bg-surface2">Notifications{unread > 0 ? ` (${unread} unread)` : ''}</Link>
            <Link href="/wishlist" onClick={() => setOpen(false)} className="rounded-xl px-3 py-2.5 text-sm font-bold text-dim hover:bg-surface2">Wishlist{count > 0 ? ` (${count} saved)` : ''}</Link>
            <Link href="/blog" onClick={() => setOpen(false)} className="rounded-xl px-3 py-2.5 text-sm font-bold text-dim hover:bg-surface2">Blog</Link>
            <Link href="/help" onClick={() => setOpen(false)} className="rounded-xl px-3 py-2.5 text-sm font-bold text-dim hover:bg-surface2">Help</Link>
            <div className="mt-2 flex gap-2">
              <Link href="/marketplace/post" onClick={() => setOpen(false)} className="flex-1 rounded-full bg-navy px-4 py-2.5 text-center text-sm font-bold text-white">+ Post FREE</Link>
              <Link href={auth ? `/dashboard/${dash}` : '/auth'} onClick={() => setOpen(false)} className="flex-1 rounded-full bg-coral px-4 py-2.5 text-center text-sm font-bold text-white">{auth ? 'My Dashboard' : 'Login / Sign up'}</Link>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
