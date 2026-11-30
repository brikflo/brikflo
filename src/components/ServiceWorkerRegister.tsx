'use client';

import { useEffect } from 'react';

/**
 * Registers the Brikflo service worker (/sw.js) once the page has loaded.
 * Only runs when service workers are supported and the app is served over
 * a secure context (production / localhost) — registration is skipped
 * silently otherwise.
 */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator)) return;
    if (!window.isSecureContext) return;

    const register = () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Registration failure is non-fatal — the site works without it.
      });
    };

    if (document.readyState === 'complete') {
      register();
    } else {
      window.addEventListener('load', register, { once: true });
      return () => window.removeEventListener('load', register);
    }
  }, []);

  return null;
}
