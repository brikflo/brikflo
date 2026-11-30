'use client';

import { useEffect, useState } from 'react';

const DISMISSED_KEY = 'brikflo-install-dismissed';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Shows a small, dismissible "Install Brikflo" banner once the browser fires
 * beforeinstallprompt. Never prompts on its own — it only surfaces the
 * browser's deferred prompt when the user taps Install. Dismissal is
 * remembered in localStorage; once installed the banner never returns.
 */
export default function InstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    let cancelled = false;
    try {
      if (window.localStorage.getItem(DISMISSED_KEY) === '1') return;
    } catch {
      // localStorage unavailable — still allow the banner to show.
    }
    setDismissed(false);

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      if (!cancelled) setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      if (!cancelled) {
        setDeferredPrompt(null);
        setDismissed(true);
      }
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      cancelled = true;
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  if (dismissed || !deferredPrompt) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(DISMISSED_KEY, '1');
    } catch {
      // Ignore storage errors — the banner just hides for this session.
    }
    setDismissed(true);
    setDeferredPrompt(null);
  };

  const install = async () => {
    const promptEvent = deferredPrompt;
    setDeferredPrompt(null);
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') setDismissed(true);
    } catch {
      // Prompt failed — leave the banner hidden for now.
    }
  };

  return (
    <div
      role="dialog"
      aria-label="Install Brikflo app"
      className="fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-line bg-white p-3 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.45)] md:bottom-6"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-coral text-xl font-extrabold text-white" aria-hidden>
        B
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-bold text-ink">Install the Brikflo app</p>
        <p className="text-xs leading-snug text-dim">Properties, marketplace &amp; stays — right on your home screen.</p>
      </div>
      <button
        type="button"
        onClick={install}
        className="shrink-0 rounded-full bg-coral px-4 py-2 text-sm font-bold text-white"
      >
        Install
      </button>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss install prompt"
        className="shrink-0 rounded-full px-2 py-2 text-lg font-bold leading-none text-dim"
      >
        &times;
      </button>
    </div>
  );
}
