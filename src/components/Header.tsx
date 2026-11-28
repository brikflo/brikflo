'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useSaved } from '@/lib/saved';
import { store, type AuthState } from '@/lib/store';

const NAV = [
  { href: '/properties', label: 'Properties' },
  { href: '/marketplace', label: 'Marketplace' },
  { href: '/stays', label: 'Stays' },
  { href: '/blog', label: 'Blog' },
  { href: '/help', label: 'Help' },
];

export default function Header() {
  const pathname = usePathname();
  const { count } = useSaved();
  const [open, setOpen] = useState(false);
  const [auth, setAuth] = useState<AuthState | null>(null);
  useEffect(() => { setAuth(store.getAuth()); }, [pathname]);
  const dash = auth ? (auth.role === 'Admin' ? 'admin' : auth.role === 'Seller / Owner' || auth.role === 'Agent / Broker' ? 'seller' : auth.role === 'Hotel Host' ? 'host' : auth.role === 'Builder' ? 'builder' : 'user') : 'user';
  return (
    <header className="sticky top-0 z-50 border-b border-gray-100 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="flex items-center gap-2" aria-label="Brikflo home">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand text-lg font-bold text-white">B</span>
          <span className="text-xl font-bold tracking-tight">Brik<span className="text-brand">flo</span></span>
        </Link>
        <nav className="hidden items-center gap-6 md:flex" aria-label="Primary">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={`text-sm font-medium hover:text-brand ${pathname?.startsWith(n.href) ? 'text-brand' : 'text-gray-700'}`}>{n.label}</Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/wishlist" className="relative rounded-full border border-gray-200 px-3 py-1.5 text-sm font-medium hover:border-brand hover:text-brand" aria-label="Saved items">
            ♥ Saved {count > 0 && <span className="ml-1 rounded-full bg-brand px-1.5 py-0.5 text-xs text-white">{count}</span>}
          </Link>
          <Link href="/marketplace/post" className="hidden rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 sm:block">Post FREE Ad</Link>
          {auth ? (
            <Link href={`/dashboard/${dash}`} className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark">My Dashboard</Link>
          ) : (
            <Link href="/auth" className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark">Sign In</Link>
          )}
          <button className="rounded-lg border border-gray-200 px-3 py-2 text-sm md:hidden" onClick={() => setOpen(!open)} aria-label="Menu">☰</button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-gray-100 px-4 py-3 md:hidden" aria-label="Mobile">
          <div className="flex flex-col gap-3">
            {NAV.map((n) => (<Link key={n.href} href={n.href} onClick={() => setOpen(false)} className="text-sm font-medium text-gray-700">{n.label}</Link>))}
            <Link href="/marketplace/post" onClick={() => setOpen(false)} className="text-sm font-semibold text-brand">Post FREE Ad</Link>
            <Link href="/dashboard/user" onClick={() => setOpen(false)} className="text-sm font-medium text-gray-700">My Dashboard</Link>
          </div>
        </nav>
      )}
    </header>
  );
}
