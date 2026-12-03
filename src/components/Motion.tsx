'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Motion primitives for Brikflo (Worker C — speed + animated design).
 *
 * Every animation here is transform/opacity only (GPU-composited, no layout
 * thrash) and honours prefers-reduced-motion via the globals.css media
 * query. Nothing here adds JS weight to first paint: Reveal uses a single
 * IntersectionObserver per instance, PageTransition is a keyed div, and
 * PullToRefresh is passive touch math + one transform style.
 */

/** Fade-and-rise entrance once the element scrolls into view. */
export function Reveal({ children, className = '', delay = 0, style }: {
  children: ReactNode;
  className?: string;
  delay?: number;
  /** Optional inline style — used by the homepage to carry the remote-config
   *  flex `order` onto the wrapper, since the wrapper (not the section
   *  inside it) is the flex item. */
  style?: React.CSSProperties;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') { setInView(true); return; }
    const io = new IntersectionObserver(
      (entries) => { if (entries[0].isIntersecting) { setInView(true); io.disconnect(); } },
      { threshold: 0.08, rootMargin: '0px 0px -8px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      className={`bf-reveal ${inView ? 'bf-reveal-in' : ''} ${className}`}
      style={{ transitionDelay: `${delay}ms`, ...style }}
    >
      {children}
    </div>
  );
}

/**
 * Page transition: replays a short fade + rise (opacity/translateY) whenever
 * the pathname changes. The key remounts only the page subtree — the header,
 * footer and bottom nav live outside it and never re-animate.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="bf-page-in">
      {children}
    </div>
  );
}

const PTR_THRESHOLD = 72;

/**
 * Pull-to-refresh feel for list pages. Touch-only: while the page is scrolled
 * to the top, dragging down translates the content (transform only) and
 * reveals a spinner pill; releasing past the threshold runs `onRefresh`
 * (the page re-fetches its API list) and snaps back. No-ops on desktop —
 * mouse users never see it — and never calls preventDefault, so native
 * overscroll still works.
 */
export function PullToRefresh({ children, onRefresh, label = 'Pull to refresh' }: {
  children: ReactNode;
  onRefresh: () => Promise<unknown> | unknown;
  label?: string;
}) {
  const startY = useRef(0);
  const pulling = useRef(false);
  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const onTouchStart = (e: React.TouchEvent) => {
    if (refreshing) return;
    if (typeof window !== 'undefined' && window.scrollY > 0) return;
    pulling.current = true;
    startY.current = e.touches[0].clientY;
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (!pulling.current || refreshing) return;
    if (typeof window !== 'undefined' && window.scrollY > 0) { pulling.current = false; setPull(0); return; }
    const dy = e.touches[0].clientY - startY.current;
    // Resistance curve: the further you pull, the less it moves.
    setPull(dy > 0 ? Math.round(Math.min(dy * 0.45, 110)) : 0);
  };
  const endPull = async () => {
    if (!pulling.current) return;
    pulling.current = false;
    if (pull >= PTR_THRESHOLD && !refreshing) {
      setRefreshing(true);
      setPull(48);
      try { await onRefresh(); } catch { /* refresh failure is non-fatal */ }
      setRefreshing(false);
    }
    setPull(0);
  };

  const offset = refreshing ? 48 : pull;
  return (
    <div
      className="bf-ptr"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={endPull}
      onTouchCancel={endPull}
    >
      <div
        aria-hidden
        className="bf-ptr-indicator"
        style={{ opacity: offset > 8 ? Math.min(1, offset / PTR_THRESHOLD) : 0 }}
      >
        <span className={`bf-ptr-spinner ${refreshing ? 'animate-spin' : ''}`} />
        <span>{refreshing ? 'Refreshing…' : pull >= PTR_THRESHOLD ? 'Release to refresh' : label}</span>
      </div>
      <div
        className="bf-ptr-content"
        style={{
          transform: `translateY(${offset}px)`,
          transition: pulling.current ? 'none' : 'transform 0.32s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {children}
      </div>
    </div>
  );
}
