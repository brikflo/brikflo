'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSaved } from '@/lib/saved';

export default function MobileBar() {
  const pathname = usePathname();
  const { count } = useSaved();
  const item = (href: string, label: string, icon: React.ReactNode, active: boolean) => (
    <Link href={href} className={`flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold ${active ? 'text-coral' : 'text-dim'}`}>
      {icon}
      <span className="relative">{label}{label === 'Saved' && count > 0 && <span className="absolute -right-4 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-coral px-1 text-[9px] font-bold text-white">{count}</span>}</span>
    </Link>
  );
  const home = (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" /></svg>
  );
  const heart = (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" /></svg>
  );
  const plus = (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M5 12h14M12 5v14" /></svg>
  );
  const user = (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
  );
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-4 border-t border-line bg-white shadow-[0_-12px_28px_-12px_rgba(0,0,0,0.35)] md:hidden" aria-label="Mobile bottom">
      {item('/', 'Home', home, pathname === '/')}
      {item('/wishlist', 'Saved', heart, pathname === '/wishlist')}
      {item('/marketplace/post', 'Post FREE', plus, pathname === '/marketplace/post')}
      {item('/dashboard/user', 'Account', user, pathname?.startsWith('/dashboard') || pathname === '/auth')}
    </nav>
  );
}
