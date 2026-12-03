'use client';
import Link from 'next/link';

/** Route error boundary — branded recovery instead of Next's generic page.
 *  `reset` retries the render; the home link is the escape hatch. */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-16 text-center">
      <p className="font-display text-3xl font-extrabold text-text">Something went wrong</p>
      <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-dim">
        This page hit a problem while loading. Your listings and searches are safe — try loading it again.
      </p>
      {error?.digest ? <p className="mt-2 text-xs text-faint">Error ref: {error.digest}</p> : null}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button onClick={reset} className="rounded-xl bg-[#D92323] px-6 py-3 text-[15px] font-bold text-white hover:bg-[#b91e1e]">
          Try again
        </button>
        <Link href="/" className="rounded-xl border border-line bg-white px-6 py-3 text-[15px] font-bold text-text hover:border-[#D92323]">
          Back to home
        </Link>
      </div>
    </div>
  );
}
