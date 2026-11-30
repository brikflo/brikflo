// "Use my current location": browser geolocation + free Nominatim
// reverse-geocoding (OpenStreetMap, no key, no paid service).
// Geolocation needs a secure context — Vercel serves HTTPS, so this works
// on live. Every failure path is graceful: the caller falls back to the
// manual State → City → Locality pickers and the user is told what happened.
import { matchCityName, matchLocalityName, matchStateName, stateForCity } from './locations';

export type DetectedLocation = {
  /** City matched to our list, if the detected place is one of them. */
  city?: string;
  /** Raw detected place name when it is not a city in our list. */
  cityName?: string;
  /** Locality matched to the city's list, if any. */
  locality?: string;
  /** Raw detected suburb / neighbourhood name when it is not in the list. */
  localityName?: string;
  /** State matched to our list, if any. */
  state?: string;
  /** 6-digit PIN when the response carries one. */
  pincode?: string;
  /** Device coordinates (passed through so a post can pin the exact spot). */
  lat?: number;
  lng?: number;
};

/** One-shot device position. Rejects with a plain-English message. */
export function getCurrentPosition(timeoutMs = 10000): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Geolocation is not supported by this browser — please pick your location manually.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, (err) => {
      if (err.code === err.PERMISSION_DENIED) {
        reject(new Error('Location permission was denied — please pick your state, city and locality manually.'));
      } else if (err.code === err.TIMEOUT) {
        reject(new Error('Locating timed out — please try again or pick your location manually.'));
      } else {
        reject(new Error('Could not get your location — please pick it manually.'));
      }
    }, { timeout: timeoutMs, maximumAge: 60000 });
  });
}

type NominatimAddress = {
  city?: string; town?: string; village?: string; municipality?: string;
  county?: string; state_district?: string; state?: string;
  suburb?: string; neighbourhood?: string; quarter?: string; residential?: string;
  postcode?: string;
};

/** Reverse-geocode a lat/lon via Nominatim and match the result to our lists. */
export async function reverseGeocode(lat: number, lon: number): Promise<DetectedLocation> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&zoom=18&addressdetails=1`;
  let res: Response;
  try {
    res = await fetch(url, { headers: { Accept: 'application/json' } });
  } catch {
    throw new Error('Could not reach the location lookup — please pick your state, city and locality manually.');
  }
  if (!res.ok) throw new Error('Could not look up that location — please pick your state, city and locality manually.');
  const data = (await res.json()) as { address?: NominatimAddress };
  const addr = data.address ?? {};

  const cityCandidates = [addr.city, addr.town, addr.village, addr.municipality, addr.county, addr.state_district];
  let city: string | undefined;
  for (const c of cityCandidates) {
    const m = matchCityName(c);
    if (m) { city = m; break; }
  }
  const cityName = city ? undefined : cityCandidates.find((c) => typeof c === 'string' && c.trim())?.trim();
  const state = matchStateName(addr.state) ?? (city ? stateForCity(city) : undefined);

  const locCandidates = [addr.suburb, addr.neighbourhood, addr.quarter, addr.residential];
  let locality: string | undefined;
  if (city) {
    for (const l of locCandidates) {
      const m = matchLocalityName(city, l);
      if (m) { locality = m; break; }
    }
  }
  const localityName = locality ? undefined : locCandidates.find((l) => typeof l === 'string' && l.trim())?.trim();

  const postcode = typeof addr.postcode === 'string' ? addr.postcode.trim() : '';
  const pincode = /^\d{6}$/.test(postcode) ? postcode : undefined;
  return { city, cityName, locality, localityName, state, pincode, lat, lng: lon };
}
