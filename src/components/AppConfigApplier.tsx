// Layout-level remote config: fetches /api/app-config once per page load
// and applies the theme accent (CSS vars) site-wide, so an admin change
// reaches the web app — and the Capacitor app, which loads this same live
// site via serverUrl — with no new release. Renders nothing.
'use client';
import { useEffect } from 'react';
import { applyAccent, fetchAppConfig } from '@/lib/appConfig';

export default function AppConfigApplier() {
  useEffect(() => {
    let cancelled = false;
    fetchAppConfig().then((cfg) => {
      if (!cancelled) applyAccent(cfg.theme.accent);
    });
    return () => { cancelled = true; };
  }, []);
  return null;
}
