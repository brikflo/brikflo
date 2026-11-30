// Admin → App Settings tab: remote config for the app, no release needed.
// Every key lives in the `app_config` table and is read by the live site on
// every load (see src/lib/appConfig.ts), so a save here reaches the web app
// and the Capacitor Android app (same live site via serverUrl) at once.
// Kept as its own component/tab, separate from the Ads tab and from the
// fixed-column Settings tab (platform fee / featured listings live there).
'use client';
import { useEffect, useState } from 'react';
import {
  DEFAULT_APP_CONFIG,
  HOME_SECTIONS,
  fetchAppConfig,
  flattenAppConfig,
  patchAppConfig,
  type AppConfig,
  type HomeSectionId,
} from '@/lib/appConfig';

const inputCls = 'w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-text outline-none focus:border-coral focus:ring-2 focus:ring-coral/25';
const labelCls = 'mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-dim';
const btn = 'rounded-lg border border-line px-3 py-1.5 text-xs font-bold text-text hover:border-coral hover:text-coral disabled:opacity-40';
const btnPrimary = 'bf-btn-3d rounded-xl px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50';

function Card({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="bf-card bf-lift mt-4 rounded-2xl p-4">
      <h2 className="font-semibold text-text">{title}</h2>
      {sub && <p className="mt-1 text-[13px] text-dim">{sub}</p>}
      <div className="mt-4 space-y-4">{children}</div>
    </div>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#D92323]" />
      <span>
        <span className="block text-sm font-bold text-text">{label}</span>
        {hint && <span className="block text-[13px] text-dim">{hint}</span>}
      </span>
    </label>
  );
}

export default function AppSettings() {
  const [cfg, setCfg] = useState<AppConfig | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [msg, setMsg] = useState('');
  const [msgErr, setMsgErr] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchAppConfig()
      .then((c) => { if (!cancelled) setCfg(JSON.parse(JSON.stringify(c)) as AppConfig); })
      .catch(() => { if (!cancelled) setLoadErr('Could not load the app config — the API is unreachable right now.'); });
    return () => { cancelled = true; };
  }, []);

  const set = (fn: (c: AppConfig) => void) => {
    setCfg((prev) => {
      if (!prev) return prev;
      const next = JSON.parse(JSON.stringify(prev)) as AppConfig;
      fn(next);
      return next;
    });
    setMsg('');
  };

  const save = async (next: AppConfig) => {
    setSaving(true);
    setMsg('');
    setMsgErr(false);
    try {
      const saved = await patchAppConfig(flattenAppConfig(next));
      setCfg(JSON.parse(JSON.stringify(saved)) as AppConfig);
      setMsg('App settings saved — live on the site and in the app now (no release needed).');
    } catch (err) {
      setMsgErr(true);
      setMsg(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const moveSection = (id: HomeSectionId, dir: -1 | 1) => {
    set((c) => {
      const order = [...c.home.sectionOrder];
      const i = order.indexOf(id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= order.length) return;
      [order[i], order[j]] = [order[j], order[i]];
      c.home.sectionOrder = order;
    });
  };

  if (loadErr) return <p className="mt-4 text-sm text-dim">{loadErr}</p>;
  if (!cfg) return <p className="mt-4 text-sm text-dim">Loading app settings…</p>;

  return (
    <>
      {msg && (
        <p className={`mt-4 rounded-xl p-3 text-[13px] font-semibold ${msgErr ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-800'}`}>{msg}</p>
      )}

      <Card title="Theme accent" sub="Brand colour used by the config-driven bars and buttons. Default #D92323. Tailwind's compiled bg-coral classes keep the built-in brand red — a full rebrand needs a rebuild, so this moves the accent where the site reads it live.">
        <div className="flex items-end gap-3">
          <div>
            <label className={labelCls} htmlFor="as-accent">Accent colour</label>
            <input id="as-accent" type="color" value={cfg.theme.accent} onChange={(e) => set((c) => { c.theme.accent = e.target.value; })} className="h-11 w-16 cursor-pointer rounded-xl border border-line bg-white p-1" />
          </div>
          <div className="flex-1">
            <label className={labelCls} htmlFor="as-accent-hex">Hex</label>
            <input id="as-accent-hex" value={cfg.theme.accent} onChange={(e) => set((c) => { c.theme.accent = e.target.value; })} className={inputCls} placeholder="#D92323" />
          </div>
        </div>
      </Card>

      <Card title="Announcement bar" sub="Thin bar at the very top of the homepage. Shows only when enabled and the text is not empty.">
        <Toggle label="Show announcement bar" checked={cfg.home.announcementBar.enabled} onChange={(v) => set((c) => { c.home.announcementBar.enabled = v; })} />
        <div>
          <label className={labelCls} htmlFor="as-ann">Announcement text (max 200 characters)</label>
          <input id="as-ann" value={cfg.home.announcementBar.text} onChange={(e) => set((c) => { c.home.announcementBar.text = e.target.value; })} className={inputCls} placeholder="e.g. Zero brokerage on all owner-listed homes this week" />
        </div>
      </Card>

      <Card title="Home banner" sub="Promotional banner on the homepage, under the hero. Shows only when enabled. Leave the CTA blank for a banner with no button.">
        <Toggle label="Show home banner" checked={cfg.home.heroBanner.enabled} onChange={(v) => set((c) => { c.home.heroBanner.enabled = v; })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="as-hero-title">Banner title</label>
            <input id="as-hero-title" value={cfg.home.heroBanner.title} onChange={(e) => set((c) => { c.home.heroBanner.title = e.target.value; })} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="as-hero-sub">Banner subtitle</label>
            <input id="as-hero-sub" value={cfg.home.heroBanner.subtitle} onChange={(e) => set((c) => { c.home.heroBanner.subtitle = e.target.value; })} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="as-hero-cta">Button label</label>
            <input id="as-hero-cta" value={cfg.home.heroBanner.ctaLabel} onChange={(e) => set((c) => { c.home.heroBanner.ctaLabel = e.target.value; })} className={inputCls} placeholder="e.g. Explore stays" />
          </div>
          <div>
            <label className={labelCls} htmlFor="as-hero-href">Button link (/path or https://…)</label>
            <input id="as-hero-href" value={cfg.home.heroBanner.ctaHref} onChange={(e) => set((c) => { c.home.heroBanner.ctaHref = e.target.value; })} className={inputCls} placeholder="/stays" />
          </div>
        </div>
      </Card>

      <Card title="Homepage sections" sub="Turn sections on/off and reorder them — the homepage follows this order on the next load, in the app too. The hero and trust marquee always stay at the top.">
        <ul className="space-y-2">
          {cfg.home.sectionOrder.map((id, i) => {
            const label = HOME_SECTIONS.find((s) => s.id === id)?.label ?? id;
            return (
              <li key={id} className="flex items-center justify-between gap-2 rounded-xl bg-bgsoft px-3 py-2">
                <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-text">
                  <input type="checkbox" checked={cfg.home.sections[id]} onChange={(e) => set((c) => { c.home.sections[id] = e.target.checked; })} className="h-4 w-4 accent-[#D92323]" />
                  {label}
                </label>
                <span className="flex gap-1">
                  <button type="button" className={btn} disabled={i === 0} onClick={() => moveSection(id, -1)} aria-label={`Move ${label} up`}>↑</button>
                  <button type="button" className={btn} disabled={i === cfg.home.sectionOrder.length - 1} onClick={() => moveSection(id, 1)} aria-label={`Move ${label} down`}>↓</button>
                </span>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card title="Maintenance mode" sub="When on, a notice bar with your message shows at the top of every homepage load. The rest of the site stays reachable — this is a notice, not a lockout.">
        <Toggle label="Maintenance mode on" checked={cfg.maintenance.enabled} onChange={(v) => set((c) => { c.maintenance.enabled = v; })} />
        <div>
          <label className={labelCls} htmlFor="as-maint">Maintenance message (max 300 characters)</label>
          <input id="as-maint" value={cfg.maintenance.message} onChange={(e) => set((c) => { c.maintenance.message = e.target.value; })} className={inputCls} placeholder="e.g. Scheduled maintenance tonight 2–3 AM — bookings may be slow" />
        </div>
      </Card>

      <Card title="Force update" sub="When on, the homepage shows an update notice asking for at least the minimum version. The store link is optional — without it the notice is text-only (the app is not on the Play Store yet).">
        <Toggle label="Force update on" checked={cfg.app.forceUpdate.enabled} onChange={(v) => set((c) => { c.app.forceUpdate.enabled = v; })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="as-minv">Minimum version (e.g. 1.0.0)</label>
            <input id="as-minv" value={cfg.app.forceUpdate.minVersion} onChange={(e) => set((c) => { c.app.forceUpdate.minVersion = e.target.value; })} className={inputCls} />
          </div>
          <div>
            <label className={labelCls} htmlFor="as-updurl">Update URL (Play Store link, optional)</label>
            <input id="as-updurl" value={cfg.app.forceUpdate.updateUrl} onChange={(e) => set((c) => { c.app.forceUpdate.updateUrl = e.target.value; })} className={inputCls} placeholder="https://play.google.com/store/apps/details?id=com.brikflo.app" />
          </div>
        </div>
      </Card>

      <Card title="Contact & support links" sub="Shown in the site footer once filled in. Leave blank to hide. Nothing here is pre-filled — no support address or phone number is invented.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className={labelCls} htmlFor="as-email">Support email</label>
            <input id="as-email" type="email" value={cfg.support.email} onChange={(e) => set((c) => { c.support.email = e.target.value; })} className={inputCls} placeholder="support@brikflo.com" />
          </div>
          <div>
            <label className={labelCls} htmlFor="as-phone">Support phone</label>
            <input id="as-phone" value={cfg.support.phone} onChange={(e) => set((c) => { c.support.phone = e.target.value; })} className={inputCls} placeholder="+91 …" />
          </div>
          <div>
            <label className={labelCls} htmlFor="as-wa">WhatsApp URL</label>
            <input id="as-wa" value={cfg.support.whatsappUrl} onChange={(e) => set((c) => { c.support.whatsappUrl = e.target.value; })} className={inputCls} placeholder="https://wa.me/91…" />
          </div>
          <div>
            <label className={labelCls} htmlFor="as-help">Help page link</label>
            <input id="as-help" value={cfg.support.helpUrl} onChange={(e) => set((c) => { c.support.helpUrl = e.target.value; })} className={inputCls} placeholder="/help" />
          </div>
        </div>
      </Card>

      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" className={btnPrimary} disabled={saving} onClick={() => save(cfg)}>
          {saving ? 'Saving…' : 'Save app settings'}
        </button>
        <button
          type="button"
          className={btn}
          disabled={saving}
          onClick={() => {
            const d = JSON.parse(JSON.stringify(DEFAULT_APP_CONFIG)) as AppConfig;
            setCfg(d);
            save(d);
          }}
        >
          Reset to defaults
        </button>
      </div>
      <p className="mt-3 text-[13px] leading-relaxed text-dim">
        Saved to the database and applied on the next page load — the app reads the same live site, so there is nothing to publish or release.
      </p>
    </>
  );
}
