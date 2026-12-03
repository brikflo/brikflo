'use client';
import { useRef } from 'react';
import Link from 'next/link';

export function SectionHead({ kicker, title, sub, actionLabel, actionHref }: { kicker: string; title: string; sub?: string; actionLabel?: string; actionHref?: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-7">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-coral">{kicker}</p>
        <h2 className="mt-1 font-display text-2xl font-extrabold text-text sm:text-3xl">{title}</h2>
        {sub && <p className="mt-1 max-w-xl text-sm text-dim">{sub}</p>}
      </div>
      {actionLabel && actionHref && (
        <Link href={actionHref} className="text-sm font-bold text-coral hover:underline">{actionLabel} →</Link>
      )}
    </div>
  );
}

export function Rail({ children, label }: { children: React.ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: number) => ref.current?.scrollBy({ left: dir * 340, behavior: 'smooth' });
  return (
    // min-w-0: a horizontal rail inside a flex column must never set its
    // parent's min-content width — without this, a rail of 272px cards
    // stretches its section to max-w-7xl (1280px) on phones and the whole
    // page scrolls sideways.
    <div className="min-w-0">
      <div className="mb-3 hidden justify-end gap-2 sm:flex" aria-label={`${label} navigation`}>
        <button onClick={() => scroll(-1)} aria-label={`Scroll ${label} left`} className="bf-card flex h-11 w-11 items-center justify-center text-text hover:shadow-lift">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <button onClick={() => scroll(1)} aria-label={`Scroll ${label} right`} className="bf-card flex h-11 w-11 items-center justify-center text-text hover:shadow-lift">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m9 18 6-6-6-6" /></svg>
        </button>
      </div>
      <div ref={ref} className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        {children}
      </div>
    </div>
  );
}
