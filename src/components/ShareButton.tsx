'use client';
import { useEffect, useState } from 'react';

// The live site origin, used only for the server-rendered fallback link.
// On the client the real page URL (window.location.href) always replaces it,
// so the shared link is the canonical URL of the listing being viewed.
const LIVE_ORIGIN = 'https://brikflo-eight.vercel.app';

export default function ShareButton({ title, path }: { title: string; path: string }) {
  const [url, setUrl] = useState(LIVE_ORIGIN + path);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setUrl(window.location.href); }, []);
  const shareText = `${title} — on Brikflo`;
  const waHref = `https://wa.me/?text=${encodeURIComponent(`${title} ${url}`)}`;

  const share = async () => {
    setError('');
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, text: shareText, url });
        return;
      } catch (e) {
        // User dismissed the sheet — nothing to do. Any other failure
        // falls through to copy-link so sharing still works.
        if (e instanceof DOMException && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy automatically — long-press the address bar link to copy it.');
    }
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={share}
        aria-label={`Share ${title}`}
        className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-semibold hover:border-coral hover:text-coral"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <path d="M8.6 10.6l6.8-4.2" />
          <path d="M8.6 13.4l6.8 4.2" />
        </svg>
        {copied ? '✓ Link copied' : 'Share'}
      </button>
      <a
        href={waHref}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Share ${title} on WhatsApp`}
        className="inline-flex items-center gap-2 rounded-xl border border-line px-4 py-2.5 text-sm font-semibold hover:border-coral hover:text-coral"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2-5.4A8.5 8.5 0 1 1 21 11.5z" />
        </svg>
        WhatsApp
      </a>
      {error && <span role="alert" className="text-sm text-red-700">{error}</span>}
    </span>
  );
}
