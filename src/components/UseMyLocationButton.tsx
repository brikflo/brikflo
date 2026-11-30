'use client';
import { useState } from 'react';
import { getCurrentPosition, reverseGeocode, type DetectedLocation } from '@/lib/geolocate';

/**
 * "Use my current location" button, shared by the search page and all three
 * post forms. On success it hands the matched city / locality / state /
 * pincode to `onDetected` (the caller fills its own fields — and the user
 * still checks them before submitting). On denial / error / timeout it shows
 * a clear message and leaves the manual pickers in place — never blocking.
 */
export default function UseMyLocationButton({ onDetected, label = 'Use my current location' }: {
  onDetected: (d: DetectedLocation) => void;
  label?: string;
}) {
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const locate = async () => {
    setBusy(true);
    setStatus('Getting your location…');
    try {
      const pos = await getCurrentPosition();
      setStatus('Looking up your city…');
      const d = await reverseGeocode(pos.coords.latitude, pos.coords.longitude);
      onDetected(d);
      const place = [d.locality || d.localityName, d.city || d.cityName].filter(Boolean).join(', ');
      setStatus(place
        ? `Filled from your location: ${place} — please check it before continuing.`
        : 'We got your coordinates but could not match a city — please pick your location manually.');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Could not get your location — please pick it manually.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="inline-flex flex-col items-start">
      <button
        type="button"
        onClick={locate}
        disabled={busy}
        className="rounded-full border border-line bg-white px-4 py-2 text-[13px] font-bold text-text hover:border-coral disabled:opacity-50"
      >
        📍 {busy ? 'Locating…' : label}
      </button>
      {status && <span className="mt-1 text-xs text-dim" role="status">{status}</span>}
    </span>
  );
}
