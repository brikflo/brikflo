'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Route prefetching (Worker C). Next's <Link> already prefetches links in
 * the viewport, but the hero search forms navigate with router.push, so the
 * four main list routes would otherwise compile/fetch cold on first tap.
 * This warms them once, ~1.5s after load, only when the browser is idle —
 * never on first paint, and never on save-data connections.
 */
const ROUTES = ['/properties', '/marketplace', '/stays', '/search'];

export default function RoutePrefetch() {
  const router = useRouter();
  useEffect(() => {
    if (typeof navigator !== 'undefined') {
      const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
      if (conn?.saveData) return;
    }
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      ROUTES.forEach((r) => {
        try { router.prefetch(r); } catch { /* prefetch failure is non-fatal */ }
      });
    };
    const timer = window.setTimeout(() => {
      const ric = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback;
      if (typeof ric === 'function') ric(run, { timeout: 4000 });
      else run();
    }, 1500);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [router]);
  return null;
}
