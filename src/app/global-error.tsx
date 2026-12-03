'use client';
import Link from 'next/link';

/** Root error boundary — shown when even the layout fails. Must be fully
 *  self-contained (no shared components that could throw). */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', margin: 0, background: '#fff', color: '#171717' }}>
        <main style={{ maxWidth: 640, margin: '0 auto', padding: '64px 16px', textAlign: 'center' }}>
          <h1 style={{ fontSize: 28, fontWeight: 800 }}>Something went wrong</h1>
          <p style={{ marginTop: 12, color: '#525252', lineHeight: 1.6 }}>
            Brikflo hit a problem while loading. Please try again — if it keeps happening, come back in a few minutes.
          </p>
          {error?.digest ? <p style={{ marginTop: 8, fontSize: 12, color: '#a3a3a3' }}>Error ref: {error.digest}</p> : null}
          <div style={{ marginTop: 24, display: 'flex', gap: 12, justifyContent: 'center' }}>
            <button
              onClick={reset}
              style={{ background: '#D92323', color: '#fff', border: 0, borderRadius: 12, padding: '12px 24px', fontSize: 15, fontWeight: 700, cursor: 'pointer' }}
            >
              Try again
            </button>
            <Link href="/" style={{ border: '1px solid #e5e5e5', borderRadius: 12, padding: '12px 24px', fontSize: 15, fontWeight: 700, color: '#171717', textDecoration: 'none' }}>
              Back to home
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
