// Remote app config (Android Phase 2): the single source of truth for
// behaviour the admin can change with NO new app release. The Capacitor app
// loads the live site via serverUrl, so the web app fetches /api/app-config
// on every load and applies it — home banners, section order/toggles, theme
// accent, maintenance mode, force-update and support links.
//
// Storage: one row per flat dot-key in the `app_config` table (value JSONB).
// This module owns the defaults, the key allowlist, the stored→resolved
// merge and the client fetch. The API route reuses the same validators so
// the server never stores a value the client cannot apply.
//
// Honesty rules: every default is either empty/off or a real product fact.
// No registration numbers, addresses or contact details are invented here —
// support.email / support.phone / support.whatsapp_url default to empty and
// only appear on the site once the admin fills them in.
import { adminHeaders } from './api';

export type HomeSectionId =
  | 'featured'
  | 'properties'
  | 'categories'
  | 'marketplace'
  | 'how_it_works'
  | 'stays'
  | 'cities'
  | 'price_insights'
  | 'verified_projects'
  | 'tools'
  | 'stats'
  | 'testimonials'
  | 'blog'
  | 'app_cta';

export const HOME_SECTIONS: { id: HomeSectionId; label: string }[] = [
  { id: 'featured', label: 'Featured on Brikflo (admin picks)' },
  { id: 'properties', label: 'Featured homes this week' },
  { id: 'categories', label: 'Everything, under one roof' },
  { id: 'marketplace', label: 'Fresh finds near you' },
  { id: 'how_it_works', label: 'From search to keys in four steps' },
  { id: 'stays', label: 'Stays travellers keep rebooking' },
  { id: 'cities', label: 'Trending cities' },
  { id: 'price_insights', label: 'Price insights by city' },
  { id: 'verified_projects', label: 'Recently verified RERA projects' },
  { id: 'tools', label: 'Free home-buying tools' },
  { id: 'stats', label: 'Live stats band' },
  { id: 'testimonials', label: 'What India says about Brikflo' },
  { id: 'blog', label: 'From the Brikflo blog' },
  { id: 'app_cta', label: 'Carry Brikflo in your pocket' },
];

export const DEFAULT_SECTION_ORDER: HomeSectionId[] = HOME_SECTIONS.map((s) => s.id);

export type AppConfig = {
  theme: { accent: string };
  home: {
    announcementBar: { enabled: boolean; text: string };
    heroBanner: { enabled: boolean; title: string; subtitle: string; ctaLabel: string; ctaHref: string };
    sections: Record<HomeSectionId, boolean>;
    sectionOrder: HomeSectionId[];
  };
  maintenance: { enabled: boolean; message: string };
  app: { forceUpdate: { enabled: boolean; minVersion: string; updateUrl: string } };
  support: { email: string; phone: string; whatsappUrl: string; helpUrl: string };
};

export const DEFAULT_APP_CONFIG: AppConfig = {
  theme: { accent: '#D92323' },
  home: {
    announcementBar: { enabled: false, text: '' },
    heroBanner: { enabled: false, title: '', subtitle: '', ctaLabel: '', ctaHref: '' },
    sections: {
      featured: true,
      properties: true,
      categories: true,
      marketplace: true,
      how_it_works: true,
      stays: true,
      cities: true,
      price_insights: true,
      verified_projects: true,
      tools: true,
      stats: true,
      testimonials: true,
      blog: true,
      app_cta: true,
    },
    sectionOrder: [...DEFAULT_SECTION_ORDER],
  },
  maintenance: { enabled: false, message: '' },
  app: { forceUpdate: { enabled: false, minVersion: '1.0.0', updateUrl: '' } },
  support: { email: '', phone: '', whatsappUrl: '', helpUrl: '/help' },
};

/** Flat DB keys, in the same order the admin UI groups them. */
export const APP_CONFIG_KEYS = [
  'theme.accent',
  'home.announcement_bar.enabled',
  'home.announcement_bar.text',
  'home.hero_banner.enabled',
  'home.hero_banner.title',
  'home.hero_banner.subtitle',
  'home.hero_banner.cta_label',
  'home.hero_banner.cta_href',
  'home.sections',
  'home.section_order',
  'maintenance.enabled',
  'maintenance.message',
  'app.force_update.enabled',
  'app.force_update.min_version',
  'app.force_update.update_url',
  'support.email',
  'support.phone',
  'support.whatsapp_url',
  'support.help_url',
] as const;

export type AppConfigKey = (typeof APP_CONFIG_KEYS)[number];

export function isAppConfigKey(key: string): key is AppConfigKey {
  return (APP_CONFIG_KEYS as readonly string[]).includes(key);
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const isSectionId = (v: unknown): v is HomeSectionId =>
  HOME_SECTIONS.some((s) => s.id === v);

const EMAIL_RE = /^\S+@\S+\.\S+$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const SEMVER_RE = /^\d+\.\d+\.\d+$/;
const PHONE_RE = /^[+0-9 ()-]{7,30}$/;

function asText(v: unknown, maxLen: number, fallback: string): string {
  if (!isStr(v)) return fallback;
  const t = v.trim();
  if (t.length > maxLen) return fallback;
  return t;
}

/**
 * Validate one stored/submitted value for a key. Returns an error message
 * or null when the value is fine. Used by the API route (server) and shared
 * here so the client and server agree on what is storable.
 */
export function validateAppConfigValue(key: AppConfigKey, value: unknown): string | null {
  switch (key) {
    case 'theme.accent':
      return isStr(value) && HEX_RE.test(value.trim())
        ? null : 'theme.accent must be a #RRGGBB hex colour';
    case 'home.announcement_bar.enabled':
    case 'home.hero_banner.enabled':
    case 'maintenance.enabled':
    case 'app.force_update.enabled':
      return isBool(value) ? null : `${key} must be a boolean`;
    case 'home.announcement_bar.text':
      return isStr(value) && value.length <= 200 ? null : `${key} must be a string of at most 200 characters`;
    case 'home.hero_banner.title':
      return isStr(value) && value.length <= 120 ? null : `${key} must be a string of at most 120 characters`;
    case 'home.hero_banner.subtitle':
      return isStr(value) && value.length <= 200 ? null : `${key} must be a string of at most 200 characters`;
    case 'home.hero_banner.cta_label':
      return isStr(value) && value.length <= 40 ? null : `${key} must be a string of at most 40 characters`;
    case 'home.hero_banner.cta_href':
    case 'support.help_url':
      return isStr(value) && value.length <= 500 &&
        (value.trim() === '' || value.trim().startsWith('/') || /^https?:\/\//.test(value.trim()))
        ? null : `${key} must be empty, a /path or an http(s) URL`;
    case 'home.sections': {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return 'home.sections must be an object of section toggles';
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (!isSectionId(k)) return `home.sections has an unknown section: ${k}`;
        if (!isBool(v)) return `home.sections.${k} must be a boolean`;
      }
      return null;
    }
    case 'home.section_order': {
      if (!Array.isArray(value)) return 'home.section_order must be an array of section ids';
      const seen = new Set<string>();
      for (const id of value) {
        if (!isSectionId(id)) return `home.section_order has an unknown section: ${String(id)}`;
        if (seen.has(id)) return `home.section_order repeats section: ${id}`;
        seen.add(id);
      }
      return null;
    }
    case 'maintenance.message':
      return isStr(value) && value.length <= 300 ? null : `${key} must be a string of at most 300 characters`;
    case 'app.force_update.min_version':
      return isStr(value) && SEMVER_RE.test(value.trim())
        ? null : 'app.force_update.min_version must be a version like 1.0.0';
    case 'app.force_update.update_url':
    case 'support.whatsapp_url':
      return isStr(value) && value.length <= 500 &&
        (value.trim() === '' || /^https?:\/\//.test(value.trim()))
        ? null : `${key} must be empty or an http(s) URL`;
    case 'support.email':
      return isStr(value) && value.length <= 200 && (value.trim() === '' || EMAIL_RE.test(value.trim()))
        ? null : 'support.email must be empty or a valid email address';
    case 'support.phone':
      return isStr(value) && value.length <= 30 && (value.trim() === '' || PHONE_RE.test(value.trim()))
        ? null : 'support.phone must be empty or a phone number';
    default:
      return `Unknown config key: ${key}`;
  }
}

// ---------------------------------------------------------------- resolve
// Merge a (possibly partial) NESTED config object over the defaults.
// Anything missing, mistyped or out of range falls back to its default —
// a bad value can never break the site, it just reads as "not configured".
// This is the single merge: resolveAppConfig (flat DB rows) reshapes its
// rows into nested form and calls this, and the client uses this directly
// on the API's resolved response — resolving twice used to collapse every
// stored value back to its default (the API returns nested, not flat).

const asObj = (v: unknown): Record<string, unknown> | null =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

export function mergeNestedAppConfig(partial: unknown): AppConfig {
  const d = DEFAULT_APP_CONFIG;
  const cfg: AppConfig = JSON.parse(JSON.stringify(d)) as AppConfig;
  const p = asObj(partial);
  if (!p) return cfg;

  const theme = asObj(p.theme);
  if (theme) {
    const accent = theme.accent;
    if (isStr(accent) && HEX_RE.test(accent.trim())) cfg.theme.accent = accent.trim();
  }

  const home = asObj(p.home);
  if (home) {
    const ann = asObj(home.announcementBar);
    if (ann) {
      if (isBool(ann.enabled)) cfg.home.announcementBar.enabled = ann.enabled;
      cfg.home.announcementBar.text = asText(ann.text, 200, d.home.announcementBar.text);
    }
    const hero = asObj(home.heroBanner);
    if (hero) {
      if (isBool(hero.enabled)) cfg.home.heroBanner.enabled = hero.enabled;
      cfg.home.heroBanner.title = asText(hero.title, 120, d.home.heroBanner.title);
      cfg.home.heroBanner.subtitle = asText(hero.subtitle, 200, d.home.heroBanner.subtitle);
      cfg.home.heroBanner.ctaLabel = asText(hero.ctaLabel, 40, d.home.heroBanner.ctaLabel);
      cfg.home.heroBanner.ctaHref = asText(hero.ctaHref, 500, d.home.heroBanner.ctaHref);
    }
    const sections = home.sections;
    if (sections && typeof sections === 'object' && !Array.isArray(sections)) {
      for (const [k, v] of Object.entries(sections as Record<string, unknown>)) {
        if (isSectionId(k) && isBool(v)) cfg.home.sections[k] = v;
      }
    }
    const order = home.sectionOrder;
    if (Array.isArray(order)) {
      const clean = order.filter(isSectionId).filter((id, i, a) => a.indexOf(id) === i);
      // A stored order that drops a section must not hide it — slot the
      // missing sections into their DEFAULT positions (relative to the
      // stored neighbours), so a newly added section lands where it
      // belongs instead of piling up at the end of the page.
      for (const id of DEFAULT_SECTION_ORDER) {
        if (clean.includes(id)) continue;
        const defIdx = DEFAULT_SECTION_ORDER.indexOf(id);
        const insertAt = clean.findIndex((c) => DEFAULT_SECTION_ORDER.indexOf(c) > defIdx);
        if (insertAt === -1) clean.push(id);
        else clean.splice(insertAt, 0, id);
      }
      cfg.home.sectionOrder = clean;
    }
  }

  const maint = asObj(p.maintenance);
  if (maint) {
    if (isBool(maint.enabled)) cfg.maintenance.enabled = maint.enabled;
    cfg.maintenance.message = asText(maint.message, 300, d.maintenance.message);
  }

  const app = asObj(p.app);
  const fu = app ? asObj(app.forceUpdate) : null;
  if (fu) {
    if (isBool(fu.enabled)) cfg.app.forceUpdate.enabled = fu.enabled;
    const minV = fu.minVersion;
    if (isStr(minV) && SEMVER_RE.test(minV.trim())) cfg.app.forceUpdate.minVersion = minV.trim();
    cfg.app.forceUpdate.updateUrl = asText(fu.updateUrl, 500, d.app.forceUpdate.updateUrl);
  }

  const support = asObj(p.support);
  if (support) {
    cfg.support.email = asText(support.email, 200, d.support.email);
    if (cfg.support.email && !EMAIL_RE.test(cfg.support.email)) cfg.support.email = '';
    cfg.support.phone = asText(support.phone, 30, d.support.phone);
    cfg.support.whatsappUrl = asText(support.whatsappUrl, 500, d.support.whatsappUrl);
    cfg.support.helpUrl = asText(support.helpUrl, 200, d.support.helpUrl) || '/help';
  }

  return cfg;
}

/** Merge flat DB rows (key → JSONB value) over the defaults. */
export function resolveAppConfig(stored: Record<string, unknown>): AppConfig {
  return mergeNestedAppConfig({
    theme: { accent: stored['theme.accent'] },
    home: {
      announcementBar: {
        enabled: stored['home.announcement_bar.enabled'],
        text: stored['home.announcement_bar.text'],
      },
      heroBanner: {
        enabled: stored['home.hero_banner.enabled'],
        title: stored['home.hero_banner.title'],
        subtitle: stored['home.hero_banner.subtitle'],
        ctaLabel: stored['home.hero_banner.cta_label'],
        ctaHref: stored['home.hero_banner.cta_href'],
      },
      sections: stored['home.sections'],
      sectionOrder: stored['home.section_order'],
    },
    maintenance: {
      enabled: stored['maintenance.enabled'],
      message: stored['maintenance.message'],
    },
    app: {
      forceUpdate: {
        enabled: stored['app.force_update.enabled'],
        minVersion: stored['app.force_update.min_version'],
        updateUrl: stored['app.force_update.update_url'],
      },
    },
    support: {
      email: stored['support.email'],
      phone: stored['support.phone'],
      whatsappUrl: stored['support.whatsapp_url'],
      helpUrl: stored['support.help_url'],
    },
  });
}

/** Flatten a resolved config back to flat DB keys (for the admin save). */
export function flattenAppConfig(cfg: AppConfig): Record<string, unknown> {
  return {
    'theme.accent': cfg.theme.accent,
    'home.announcement_bar.enabled': cfg.home.announcementBar.enabled,
    'home.announcement_bar.text': cfg.home.announcementBar.text,
    'home.hero_banner.enabled': cfg.home.heroBanner.enabled,
    'home.hero_banner.title': cfg.home.heroBanner.title,
    'home.hero_banner.subtitle': cfg.home.heroBanner.subtitle,
    'home.hero_banner.cta_label': cfg.home.heroBanner.ctaLabel,
    'home.hero_banner.cta_href': cfg.home.heroBanner.ctaHref,
    'home.sections': cfg.home.sections,
    'home.section_order': cfg.home.sectionOrder,
    'maintenance.enabled': cfg.maintenance.enabled,
    'maintenance.message': cfg.maintenance.message,
    'app.force_update.enabled': cfg.app.forceUpdate.enabled,
    'app.force_update.min_version': cfg.app.forceUpdate.minVersion,
    'app.force_update.update_url': cfg.app.forceUpdate.updateUrl,
    'support.email': cfg.support.email,
    'support.phone': cfg.support.phone,
    'support.whatsapp_url': cfg.support.whatsappUrl,
    'support.help_url': cfg.support.helpUrl,
  };
}

// ---------------------------------------------------------------- client
// One shared in-flight fetch per page load: layout (accent), home and the
// footer all read the same config without three separate requests.

let _cached: Promise<AppConfig> | null = null;

function darken(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.round(((n >> 16) & 255) * f));
  const g = Math.max(0, Math.round(((n >> 8) & 255) * f));
  const b = Math.max(0, Math.round((n & 255) * f));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

/**
 * Apply the configured accent to the page. Tailwind's `bg-coral` classes
 * are compiled to the fixed brand red at build time, so this only moves
 * the CSS variables (`--coral`, `--coral-dark`) that globals.css and
 * inline styles read — config-driven bars and buttons pick it up
 * immediately; a full rebrand of every compiled class needs a rebuild.
 */
export function applyAccent(accent: string): void {
  if (typeof document === 'undefined') return;
  if (!HEX_RE.test(accent)) accent = DEFAULT_APP_CONFIG.theme.accent;
  document.documentElement.style.setProperty('--coral', accent.toLowerCase());
  document.documentElement.style.setProperty('--coral-dark', darken(accent, 0.72));
}

/** Fetch the public config (no admin header — this is what the app reads). */
export function fetchAppConfig(): Promise<AppConfig> {
  if (!_cached) {
    _cached = (async () => {
      try {
        const res = await fetch('/api/app-config', { cache: 'no-store' });
        if (!res.ok) return DEFAULT_APP_CONFIG;
        const data = (await res.json()) as unknown;
        // The API returns the resolved NESTED config object directly —
        // merge it over the defaults (do NOT run it through the flat-row
        // resolver, which would collapse every value back to default).
        if (!data || typeof data !== 'object') return DEFAULT_APP_CONFIG;
        return mergeNestedAppConfig(data);
      } catch {
        return DEFAULT_APP_CONFIG;
      }
    })();
  }
  return _cached;
}

/** Drop the cached fetch (used after an admin save so the next read is live). */
export function invalidateAppConfigCache(): void {
  _cached = null;
}

// ---------------------------------------------------------------- admin API

/** Admin write: upsert any subset of keys (admin passcode header required). */
export async function patchAppConfig(values: Record<string, unknown>): Promise<AppConfig> {
  const res = await fetch('/api/app-config', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...adminHeaders() },
    body: JSON.stringify({ values }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string; config?: Record<string, unknown> };
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  invalidateAppConfigCache();
  return mergeNestedAppConfig(data.config ?? {});
}
