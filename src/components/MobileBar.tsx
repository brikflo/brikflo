'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSaved } from '@/lib/saved';

/**
 * Animated bottom nav (Worker C). The active tab gets a sliding red pill
 * (one absolutely-positioned indicator translated on transform only — no
 * layout shift, no reflow) plus a popping icon; the Saved badge pops when
 * the count changes. Same 4 tabs, same colours, same icons as before.
 */
const TABS = [
  { href: '/', label: 'Home' },
  { href: '/wishlist', label: 'Saved' },
  /* Hidden for now per Prince 3 Dec 2026 — was /marketplace/post; points at
     property posting while Marketplace is hidden. */
  { href: '/properties/post', label: 'Post FREE' },
  { href: '/dashboard/user', label: 'Account' },
] as const;

function HomeIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" /></svg>
  );
}
function HeartIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" /></svg>
  );
}
function PlusIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M5 12h14M12 5v14" /></svg>
  );
}
function UserIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
  );
}
const ICONS = [HomeIcon, HeartIcon, PlusIcon, UserIcon];

export default function MobileBar() {
  const pathname = usePathname();
  const { count } = useSaved();
  const activeIndex =
    pathname === '/' ? 0
    : pathname === '/wishlist' ? 1
    : pathname === '/properties/post' ? 2
    : pathname?.startsWith('/dashboard') || pathname === '/auth' ? 3
    : -1;
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-line bg-white shadow-[0_-12px_28px_-12px_rgba(0,0,0,0.35)] md:hidden" aria-label="Mobile bottom">
      <div className="relative grid grid-cols-4">
        {/* Sliding active pill: 25% wide, translated by tab index. */}
        <span
          aria-hidden
          className="bf-nav-pill absolute left-0 top-0 h-full w-1/4"
          style={{
            transform: `translateX(${Math.max(activeIndex, 0) * 100}%)`,
            opacity: activeIndex >= 0 ? 1 : 0,
          }}
        >
          <span className="absolute inset-x-3 top-1.5 bottom-1.5 rounded-2xl bg-coral/10" />
        </span>
        {TABS.map((tab, i) => {
          const Icon = ICONS[i];
          const active = i === activeIndex;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={`bf-nav-item relative flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold ${active ? 'text-coral' : 'text-dim'}`}
            >
              <span className={`transition-transform duration-300 ${active ? 'scale-110' : 'scale-100'}`} style={{ transformOrigin: 'center bottom' }}>
                <Icon />
              </span>
              <span className="relative">
                {tab.label}
                {tab.label === 'Saved' && count > 0 && (
                  <span key={count} className="bf-pop absolute -right-4 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-coral px-1 text-[9px] font-bold text-white">{count}</span>
                )}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
