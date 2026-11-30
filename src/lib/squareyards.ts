// Square Yards → Brikflo property mapper (feature/squareyards-import).
//
// Maps ONE pre-fetched Square Yards listing JSON object to a Brikflo
// `properties` row. This module NEVER fetches anything: it only transforms
// objects handed to it by the admin import endpoint
// (src/app/api/admin/import/squareyards/route.ts), which itself accepts only
// pre-fetched JSON and makes no external calls.
//
// Conservative mapping rules (never invent data):
//   - Unknown, missing or unparseable fields become null / the schema
//     default — never a guessed price, photo, contact or rating.
//   - A listing is SKIPPED (not stored) when any field the row cannot live
//     without is missing or invalid: no Square Yards id, no Square Yards
//     URL, no title, no city, no valid price in INR, or an unknown
//     listing_type. The caller counts it as skipped with the reason.
//   - Every stored row records its provenance: source='squareyards',
//     source_url (the Square Yards page — also the dedupe key) and
//     source_listing_id. Rows are inserted as status='pending': an admin
//     must approve them before they appear publicly, exactly like a user
//     post. Nothing here marks a listing RERA-registered — the payload
//     carries no such flag, and an agent's RERA number is not proof.
//   - Agent contact details are never stored: these payloads carry no phone
//     numbers, and no agent PII is written to the database.
//   - area is stored in sq ft. sq.m is converted (x10.7639) and sq.yd
//     (x9); an unrecognised area_unit stores area 0 rather than a wrong
//     number. price_label is always computed server-side with the shared
//     rule (computePriceLabel), the same as user posts — a supplied
//     price_display is ignored.
//
// Known Square Yards listing fields (public API docs): id, url, title,
// listing_type ('sale' | 'rent'), project_name, price (number, rupees),
// price_display, currency, unit_type, bedrooms, bathrooms, area,
// area_unit, property_type, facing, floor, parking, city, locality,
// locality_id, latitude, longitude, image, images[], highlights[],
// agent { name, agency, rera_number }. The detail payload may also carry
// a description; it is passed through when present, never generated.
import { computePriceLabel } from './http';

/** The Square Yards listing object, as delivered by a licensed feed. */
export interface SquareYardsListing {
  id?: unknown;
  url?: unknown;
  title?: unknown;
  listing_type?: unknown;
  project_name?: unknown;
  price?: unknown;
  price_display?: unknown;
  currency?: unknown;
  unit_type?: unknown;
  bedrooms?: unknown;
  bathrooms?: unknown;
  area?: unknown;
  area_unit?: unknown;
  property_type?: unknown;
  facing?: unknown;
  floor?: unknown;
  parking?: unknown;
  city?: unknown;
  locality?: unknown;
  locality_id?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  image?: unknown;
  images?: unknown;
  highlights?: unknown;
  agent?: unknown;
  description?: unknown;
}

/** One Brikflo `properties` row, ready for INSERT (see the endpoint). */
export interface SquareYardsPropertyRow {
  id: string;
  title: string;
  city: string;
  locality: string;
  state: string | null;
  pincode: string | null;
  price: number;
  priceLabel: string;
  bhk: number;
  baths: number;
  area: number;
  type: string;
  furnishing: string;
  postedBy: string;
  rera: boolean;
  img: string;
  images: string[];
  floorPlan: string;
  amenities: string[];
  description: string;
  rating: number;
  views: number;
  listingType: string;
  lat: number | null;
  lng: number | null;
  status: 'pending';
  source: 'squareyards';
  sourceUrl: string;
  sourceListingId: string;
  floorNo: number | null;
  facing: string | null;
}

export type MapResult =
  | { ok: true; row: SquareYardsPropertyRow }
  | { ok: false; reason: string };

const MAX_TITLE_LEN = 500;
const MAX_IMAGES = 6; // Gallery rule: at most 6 photos per listing.
const MAX_HIGHLIGHTS = 20;

// The post form's property-type allow-list (src/app/api/properties/route.ts).
const PROPERTY_TYPES = ['Apartment', 'Villa', 'House', 'Row House', 'Plot', 'PG', 'Commercial', 'Shop', 'Office'];
const FACINGS = ['East', 'West', 'North', 'South', 'North-East', 'North-West', 'South-East', 'South-West'];

function asStr(v: unknown): string | null {
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
}

function asNum(v: unknown): number | null {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

function asInt(v: unknown): number | null {
  const n = asNum(v);
  return n === null ? null : Math.floor(n);
}

function isHttpUrl(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  try {
    const u = new URL(v);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/** The Square Yards page URL — the dedupe key. Must be a real squareyards.com page. */
function asSourceUrl(v: unknown): string | null {
  if (!isHttpUrl(v)) return null;
  try {
    const host = new URL(v).hostname.toLowerCase();
    return host === 'squareyards.com' || host.endsWith('.squareyards.com') ? v : null;
  } catch {
    return null;
  }
}

function mapArea(area: unknown, areaUnit: unknown): number {
  const n = asNum(area);
  if (n === null || n <= 0) return 0;
  const unit = asStr(areaUnit)?.toLowerCase().replace(/[^a-z.]/g, '') ?? '';
  if (unit === '' || unit === 'sq.ft' || unit === 'sqft' || unit === 'sqfeet') return Math.round(n);
  if (unit === 'sq.m' || unit === 'sqm' || unit === 'sqmeter' || unit === 'sqmeters') return Math.round(n * 10.7639);
  if (unit === 'sq.yd' || unit === 'sqyd' || unit === 'sqyard' || unit === 'sqyards') return Math.round(n * 9);
  return 0; // Unrecognised unit: store 0 rather than a wrong number.
}

function mapPropertyType(v: unknown): string {
  const t = asStr(v)?.toLowerCase() ?? '';
  if (t === '') return 'Apartment'; // Schema default; payload carried no type.
  const exact = PROPERTY_TYPES.find((p) => p.toLowerCase() === t);
  if (exact) return exact;
  if (t.includes('independent house') || t.includes('builder floor') || t.includes('floor')) return 'House';
  if (t.includes('residential plot') || t === 'plot') return 'Plot';
  if (t.includes('commercial') || t.includes('office') || t.includes('shop')) return 'Commercial';
  if (t.includes('villa')) return 'Villa';
  if (t.includes('pg') || t.includes('paying guest')) return 'PG';
  return 'Apartment'; // Schema default for an unrecognised type.
}

function mapFloor(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 200) return Math.floor(v);
  const s = asStr(v)?.toLowerCase() ?? '';
  if (s === '') return null;
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    return n >= 0 && n <= 200 ? n : null;
  }
  if (s.startsWith('ground')) return 0;
  return null;
}

function mapFacing(v: unknown): string | null {
  const f = asStr(v);
  if (!f) return null;
  return FACINGS.find((x) => x.toLowerCase() === f.toLowerCase()) ?? null;
}

function mapImages(image: unknown, images: unknown): { img: string; list: string[] } {
  const out: string[] = [];
  const push = (v: unknown) => {
    if (isHttpUrl(v) && !out.includes(v)) out.push(v);
  };
  if (Array.isArray(images)) for (const v of images) push(v);
  push(image);
  const list = out.slice(0, MAX_IMAGES);
  return { img: list[0] ?? '', list };
}

function mapHighlights(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const h of v) {
    const s = asStr(h);
    if (s && !out.includes(s)) out.push(s);
    if (out.length >= MAX_HIGHLIGHTS) break;
  }
  return out;
}

/**
 * Map one Square Yards listing to a Brikflo property row.
 * Returns { ok: false, reason } when the listing cannot be stored honestly.
 */
export function mapSquareYardsListing(raw: unknown): MapResult {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, reason: 'listing is not an object' };
  }
  const l = raw as SquareYardsListing;

  const listingId = l.id === undefined || l.id === null ? null : String(l.id).trim();
  if (!listingId) return { ok: false, reason: 'missing Square Yards listing id' };
  const sourceUrl = asSourceUrl(l.url);
  if (!sourceUrl) return { ok: false, reason: 'missing or invalid Square Yards URL' };

  const title = asStr(l.title);
  if (!title) return { ok: false, reason: 'missing title' };
  if (title.length > MAX_TITLE_LEN) return { ok: false, reason: 'title too long' };

  const city = asStr(l.city);
  if (!city) return { ok: false, reason: 'missing city' };

  const priceNum = asNum(l.price);
  if (priceNum === null || priceNum <= 0) return { ok: false, reason: 'missing or invalid price' };
  const currency = asStr(l.currency);
  if (currency !== null && currency.toUpperCase() !== 'INR') {
    return { ok: false, reason: `unsupported currency ${currency}` };
  }
  const price = Math.round(priceNum);

  const listingTypeRaw = asStr(l.listing_type)?.toLowerCase() ?? '';
  let listingType: string;
  if (listingTypeRaw === 'sale') listingType = 'Buy';
  else if (listingTypeRaw === 'rent') listingType = 'Rent';
  else return { ok: false, reason: `unknown listing_type ${listingTypeRaw || '(missing)'}` };

  const bhkRaw = asInt(l.bedrooms);
  const bathsRaw = asInt(l.bathrooms);
  const { img, list: images } = mapImages(l.image, l.images);
  const latRaw = asNum(l.latitude);
  const lngRaw = asNum(l.longitude);

  const row: SquareYardsPropertyRow = {
    id: `sq-${listingId}`,
    title,
    city,
    locality: asStr(l.locality) ?? '',
    state: null,
    pincode: null,
    price,
    priceLabel: computePriceLabel(price, listingType),
    bhk: bhkRaw !== null && bhkRaw >= 0 ? bhkRaw : 0,
    baths: bathsRaw !== null && bathsRaw >= 0 ? bathsRaw : 0,
    area: mapArea(l.area, l.area_unit),
    type: mapPropertyType(l.property_type),
    furnishing: 'Unfurnished', // Schema default; the payload carries no furnishing field.
    postedBy: 'Square Yards',
    rera: false, // Never claimed: the payload carries no RERA-registration flag.
    img,
    images,
    floorPlan: '',
    amenities: mapHighlights(l.highlights),
    description: asStr(l.description) ?? '',
    rating: 0, // Never invented: unrated until real reviews arrive.
    views: 0,
    listingType,
    lat: latRaw !== null && latRaw >= -90 && latRaw <= 90 ? latRaw : null,
    lng: lngRaw !== null && lngRaw >= -180 && lngRaw <= 180 ? lngRaw : null,
    status: 'pending', // Admin must approve before it appears publicly.
    source: 'squareyards',
    sourceUrl,
    sourceListingId: listingId,
    floorNo: mapFloor(l.floor),
    facing: mapFacing(l.facing),
  };
  return { ok: true, row };
}
