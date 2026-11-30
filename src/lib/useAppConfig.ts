// React hook for remote app config. Lives in its own module (not
// src/lib/appConfig.ts) because the API route imports that module and a
// server module cannot import React hooks.
'use client';
import { useEffect, useState } from 'react';
import { applyAccent, DEFAULT_APP_CONFIG, fetchAppConfig, type AppConfig } from './appConfig';

/** Resolved config + accent applied as soon as it loads. */
export function useAppConfig(): AppConfig {
  const [cfg, setCfg] = useState<AppConfig>(DEFAULT_APP_CONFIG);
  useEffect(() => {
    let cancelled = false;
    fetchAppConfig().then((c) => {
      if (cancelled) return;
      setCfg(c);
      applyAccent(c.theme.accent);
    });
    return () => { cancelled = true; };
  }, []);
  return cfg;
}
