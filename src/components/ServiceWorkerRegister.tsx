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
      navigator.serviceWorker
        .register('/sw.js')
        .then((registration) => {
          // When a new worker (e.g. brikflo-v2) is waiting, tell it to take
          // over immediately instead of waiting for all tabs to close — the
          // app-shell precache then applies on the next navigation.
          const waiting = registration.waiting;
          if (waiting) waiting.postMessage({ type: 'SKIP_WAITING' });
          registration.addEventListener('updatefound', () => {
            const worker = registration.installing;
            if (!worker) return;
            worker.addEventListener('statechange', () => {
              if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                worker.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          });
        })
        .catch(() => {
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
