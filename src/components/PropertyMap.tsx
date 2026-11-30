// Map view for /properties — plots filtered listings on OpenStreetMap
// tiles via Leaflet. Only listings WITH lat/lng are plotted; listings
// without coordinates are listed, not plotted (the caller states the
// counts). Coordinates are locality-level, not exact addresses — the
// popup says so. Leaflet is loaded dynamically so the map code never
// runs during server rendering.
'use client';
import { useEffect, useRef } from 'react';
import 'leaflet/dist/leaflet.css';

export type MapItem = {
  id: string; title: string; priceLabel: string; locality: string; city: string;
  lat?: number | null; lng?: number | null;
};

export default function PropertyMap({ items }: { items: MapItem[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const plotted = items.filter((p) => p.lat != null && p.lng != null);
  const unplotted = items.length - plotted.length;

  useEffect(() => {
    let map: { remove: () => void } | null = null;
    let cancelled = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (cancelled || !ref.current) return;
      const pts = plotted.map((p) => [p.lat as number, p.lng as number] as [number, number]);
      const centre: [number, number] = pts.length > 0 ? pts[0] : [20.5937, 78.9629];
      const m = L.map(ref.current).setView(centre, pts.length > 1 ? 5 : 11);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 18,
      }).addTo(m);
      const pin = L.divIcon({
        className: '',
        html: '<span style="display:block;width:18px;height:18px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#D92323;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)"></span>',
        iconSize: [18, 18],
        iconAnchor: [9, 18],
      });
      for (const p of plotted) {
        L.marker([p.lat as number, p.lng as number], { icon: pin })
          .addTo(m)
          .bindPopup(`<strong>${p.title.replace(/</g, '&lt;')}</strong><br>${p.priceLabel} · ${p.locality}, ${p.city}<br><a href="/properties/${p.id}">View listing →</a>`);
      }
      if (pts.length > 1) m.fitBounds(L.latLngBounds(pts).pad(0.15));
      map = m;
    })();
    return () => { cancelled = true; if (map) map.remove(); };
    // Rebuild when the plotted set changes (new filter results).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(plotted.map((p) => p.id))]);

  return (
    <div>
      <div ref={ref} className="h-[420px] w-full overflow-hidden rounded-2xl border border-line sm:h-[520px]" aria-label="Map of matching properties" />
      <p className="mt-2 text-xs text-faint">
        {plotted.length} of {items.length} matching {items.length === 1 ? 'listing is' : 'listings are'} plotted.
        {unplotted > 0 ? ` ${unplotted} ${unplotted === 1 ? 'listing has' : 'listings have'} no coordinates and ${unplotted === 1 ? 'is' : 'are'} listed below, not plotted.` : ''}
        {' '}Markers show the listing&apos;s locality, not its exact address.
      </p>
    </div>
  );
}
