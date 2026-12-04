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
      // If a worker was already controlling this page and a NEW worker
      // takes over (e.g. the v3 fix for the stale precached homepage),
      // reload once so the fresh page actually renders — otherwise the
      // stale page stays on screen until the user manually reloads.
      // Guarded by `hadController`: on a first install there is no prior
      // controller, so no reload — and after the reload the new worker is
      // already the controller, so this can never loop.
      const hadController = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (hadController) window.location.reload();
      });
      navigator.serviceWorker
        .register('/sw.js')
        .then((registration) => {
          // When a new worker (e.g. brikflo-v3) is waiting, tell it to take
          // over immediately instead of waiting for all tabs to close.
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
