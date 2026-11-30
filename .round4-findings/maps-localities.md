# Brikflo Round 4 — Audit: Maps & Indian Localities

**Date:** 30 Nov 2026 · **Auditor:** subagent (wave 1, audit only — no code edited, no live writes)
**Scope:** `~/workspace/brikflo-app/` (Next.js 14 + TS + Tailwind, Neon Postgres) and live site `https://brikflo-eight.vercel.app`
**Sources:** `src/lib/schema.sql`, `src/lib/data.ts` (seed), `scripts/seed.ts`, map/detail/post/search code, live read-only GETs to `/api/properties`, `/api/marketplace`, `/api/stays`, `/api/search?q=Mumbai`, live pages `/properties/p1` and `/stays/s9`, and Nominatim (OpenStreetMap) reverse-geocode / search checks. No `DATABASE_URL` was printed or used anywhere in this report.

## 0. Headline verdict

**There are no per-listing coordinates anywhere in Brikflo.** No `lat`/`lng`/`latitude`/`longitude` column exists in `schema.sql` for any table, no `lat`/`lng` field exists in the seed types in `src/lib/data.ts`, the seed script inserts none, and the live API returns none: `/api/properties` (36 items), `/api/marketplace` (30), `/api/stays` (16) — every item's key set was inspected; none contains a lat/lng key. (Note: there is no `/api/products` route — it 404s; the products endpoint is `/api/marketplace`.)

What exists instead is a single hard-coded city-centre lookup, `CITY_COORDS` in `src/lib/data.ts` (20 cities), used only on the property detail page. **Every property map pin is therefore the centre of its city, not the location of the property.** Stays have no map at all. Marketplace products have no map and not even a locality field.

| Area | Count | With real per-listing lat/lng | Status |
|---|---|---|---|
| Properties | 36 | 0 | MISSING (city-centre pin shown instead) |
| Stays | 16 | 0 | MISSING (no map rendered at all) |
| Marketplace products | 30 | 0 | N/A (no map feature; city only) |

## 1. Map-link verdict — what happens when a user clicks a map

There is **no clickable map link anywhere** — no Google Maps link, no "View on map", no "Get directions", no `google.com/maps` URL in the codebase (grep-verified). The only map in the product is on the property detail page:

- **File:** `src/app/properties/[id]/Detail.tsx:44-45, 72-75`
- **Mechanism:** an OpenStreetMap embed `<iframe>` (not a link — nothing to click):
  ```ts
  const coords = CITY_COORDS[p.city] || [20.5937, 78.9629];
  const mapSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${coords[1]-0.06}%2C${coords[0]-0.04}%2C${coords[1]+0.06}%2C${coords[0]+0.04}&layer=mapnik&marker=${coords[0]}%2C${coords[1]}`;
  ```
  Caption underneath: "Map: © OpenStreetMap contributors — {locality}, {city}."
- **What the user sees:** a small OSM map centred on the *city centre* with a single marker there, labelled with the listing's locality name. The label is therefore misleading: the map says "Andheri West, Mumbai" while the pin sits in Kurla West (see §3). The iframe has no outbound link, so a user cannot open the exact location in Google/OSM Maps at all.
- **Stays** (`src/app/stays/[id]/Detail.tsx`): no map, no coordinates, no map link — location is text only ("{area}, {city}"). Confirmed on the live `/stays/s9` page, which shows no map section.
- **Marketplace** (`src/app/marketplace/[id]/Detail.tsx`): no map; city only.
- **Live check caveat:** the live `/properties/p1` page text confirms the "Locality" section renders, but the client-rendered OSM iframe does not appear in fetched page text, and a direct fetch of the constructed embed URL returned only `kErrorDropped` in text extraction — that is a text-extraction artefact, not evidence the embed is broken in a real browser. The verdict above rests on the code and on the URL construction, which is the standard OSM embed format with correct marker/bbox parameters. A true visual check of the rendered map was not possible from this subagent (no live browser); it should be re-confirmed visually in a later wave.

**Verdict: FAIL.** No listing opens its exact location. Properties show a city-centre pin mislabelled with the locality; stays show nothing.

## 2. `CITY_COORDS` — the only coordinates in the system

`src/lib/data.ts:150` — 20 entries. Every other city falls back to `[20.5937, 78.9629]` (geographic centre of India).

| City in `CITY_COORDS` | Coord used | Nominatim reverse-geocode result (30 Nov 2026) | Verdict |
|---|---|---|---|
| Mumbai | 19.076, 72.8777 | Mumbai, Maharashtra, India (zoom 10); at zoom 16: Kurla West, Mumbai — Shahid Major Kaustubh Rane flyover, Hallow Pul, Kurla West | City correct; **not the locality** (see §3) |
| Bengaluru | 12.9716, 77.5946 | Bengaluru, Karnataka, India | City correct |
| Pune | 18.5204, 73.8567 | Pune, Maharashtra, India | City correct |
| Delhi | 28.6139, 77.209 | New Delhi, Delhi, India | City correct |
| Hyderabad | 17.385, 78.4867 | Hyderabad, Telangana, India | City correct |
| Chennai | 13.0827, 80.2707 | Chennai, Tamil Nadu, India | City correct |
| Kolkata | 22.5726, 88.3639 | Kolkata, West Bengal, India | City correct |
| Jaipur | 26.9124, 75.7873 | Jaipur, Rajasthan, India | City correct |
| Goa | 15.2993, 74.124 | **Dharbandora, South Goa, India** — an inland taluka, not Panaji, not the coast | **WRONG** — see §3 |
| Kochi | 9.9312, 76.2673 | Kochi, Kerala, India | City correct |
| Manali | 32.2396, 77.1887 | Not individually reverse-checked this wave | Unverified |
| Udaipur | 24.5854, 73.7125 | Not individually reverse-checked | Unverified |
| Coorg | 12.3375, 75.8069 | Not individually reverse-checked | Unverified |
| Alleppey | 9.4981, 76.3388 | Not individually reverse-checked | Unverified |
| Jaisalmer | 26.9157, 70.9083 | Not individually reverse-checked | Unverified |
| Darjeeling | 27.041, 88.2663 | Not individually reverse-checked | Unverified |
| Noida | 28.5355, 77.391 | Not individually reverse-checked | Unverified |
| Gurugram | 28.4595, 77.0266 | Not individually reverse-checked | Unverified |
| Ahmedabad | 23.0225, 72.5714 | Not individually reverse-checked | Unverified |
| Lucknow | 26.8467, 80.9462 | Not individually reverse-checked | Unverified |
| **Fallback `[20.5937, 78.9629]`** | — | **Samudrapur, Wardha district, Maharashtra** — a rural taluka | **WRONG for every listing it applies to** |

**Cities in the `CITIES` picker (29) that are MISSING from `CITY_COORDS` (9):** Rishikesh, Shimla, Munnar, Ooty, Jodhpur, Varanasi, Mahabaleshwar, Amritsar, Indore. Any listing in these cities gets the Samudrapur fallback pin. Today no *seed property* is in those cities, but 8 of the 16 seed stays are (s9 Rishikesh, s10 Shimla, s11 Munnar, s12 Ooty, s13 Jodhpur, s14 Varanasi, s15 Mahabaleshwar, s16 Amritsar) — harmless today only because stays render no map — and any user-posted property in those cities (the post form offers all 29) would immediately show the wrong pin. Indore appears only via marketplace product m24 (no map).

## 3. Sampled coordinate verification (Nominatim, 30 Nov 2026)

11 reverse-geocode checks + 2 forward searches. City-centre pins resolve to the right city in 9 of 10 checked cases — but a city centre is not a listing location, and two measured cases show how far off the pin is from the claimed locality:

- **p1 / p13 — "Andheri West, Mumbai":** pin 19.076, 72.8777 reverse-geocodes at street level to **Kurla West** (Hallow Pul, L Ward, 400070). Nominatim forward search puts Andheri West at 19.1172, 72.8340 — **~7 km away** from the pin. A buyer following the map goes to the wrong side of the city.
- **p12 — "Candolim, Goa" and s1 — "Candolim Beach, Goa":** the Goa pin 15.2993, 74.124 reverse-geocodes to **Dharbandora taluka, South Goa** (inland). Nominatim puts Candolim at 15.5202, 73.7659 (North Goa, 403515) — **~40 km away**. The Goa entry in `CITY_COORDS` is not even a usable Goa centre (Panaji is ~15.49, 73.83); it points at the interior.
- **p24 — "Assagao, Goa":** same wrong Goa pin; Assagao is in North Goa near Candolim, ~40 km from the pin. (Distance not separately measured; same pin, same direction of error.)
- **Fallback pin:** 20.5937, 78.9629 → Samudrapur, Wardha, Maharashtra — rural, ~600+ km from e.g. Rishikesh or Amritsar. Any listing hitting the fallback is shown in the wrong state region entirely.
- All other sampled city pins (Bengaluru, Pune, Delhi, Hyderabad, Chennai, Kolkata, Jaipur, Kochi) reverse-geocode to the correct city — but again only to the city centre, so every property in those cities is still mis-pinned relative to its named locality (e.g. p9 Devanahalli is ~30 km from the Bengaluru centre pin; p17 Whitefield ~17 km; p28 Borivali West ~17 km from the Mumbai pin — these offsets are the expected geography of a city-centre pin, not separately reverse-checked, and are stated as such).

No per-listing coordinate was found to be correct, because no per-listing coordinate exists. "OK" therefore appears nowhere in the per-listing tables below; the honest statuses are MISSING (no coords; city-centre pin shown for properties, nothing for stays) and WRONG (Goa pin).

## 4. Per-listing inventory

Seed = live API (verified: live `/api/properties` returns the same 36 ids p1–p36 with the same city/locality values; `/api/marketplace` 30 ids m1–m30; `/api/stays` 16 ids s1–s16; `/api/search?q=Mumbai` counts 5 properties / 5 products / 1 stay / 0 posts). No lat/lng key in any live item.

### Properties (36) — map pin shown is the CITY CENTRE from `CITY_COORDS`, never the listing's own location

| ID | Title | City | Locality | Lat/lng (per-listing) | Map pin actually shown | Status |
|---|---|---|---|---|---|---|
| p1 | Sunrise Heights 3 BHK | Mumbai | Andheri West | — none — | 19.076, 72.8777 | MISSING |
| p2 | Lakeview 2 BHK | Bengaluru | HSR Layout | — none — | 12.9716, 77.5946 | MISSING |
| p3 | Green Acres Villa | Pune | Baner | — none — | 18.5204, 73.8567 | MISSING |
| p4 | Skyline 1 BHK | Mumbai | Powai | — none — | 19.076, 72.8777 | MISSING |
| p5 | Heritage Row House | Jaipur | Malviya Nagar | — none — | 26.9124, 75.7873 | MISSING |
| p6 | Tech Park 2 BHK | Hyderabad | Gachibowli | — none — | 17.385, 78.4867 | MISSING |
| p7 | Riverside 3 BHK | Kolkata | New Town | — none — | 22.5726, 88.3639 | MISSING |
| p8 | Palm Court 4 BHK | Chennai | Adyar | — none — | 13.0827, 80.2707 | MISSING |
| p9 | Meadow Plot 2400 sqft | Bengaluru | Devanahalli | — none — | 12.9716, 77.5946 | MISSING |
| p10 | Downtown Studio | Delhi | Karol Bagh | — none — | 28.6139, 77.209 | MISSING |
| p11 | Hill Crest 3 BHK | Pune | Kothrud | — none — | 18.5204, 73.8567 | MISSING |
| p12 | Coastal 2 BHK | Goa | Candolim | — none — | 15.2993, 74.124 | WRONG |
| p13 | Sunrise 2 BHK for Rent | Mumbai | Andheri West | — none — | 19.076, 72.8777 | MISSING |
| p14 | Comfort PG for Working Women | Delhi | Karol Bagh | — none — | 28.6139, 77.209 | MISSING |
| p15 | Grade-A Office Space 4,800 sqft | Bengaluru | Outer Ring Road | — none — | 12.9716, 77.5946 | MISSING |
| p16 | Maple Court 2 BHK | Gurugram | Sector 57 | — none — | 28.4595, 77.0266 | MISSING |
| p17 | Orchid Enclave 3 BHK for Rent | Bengaluru | Whitefield | — none — | 12.9716, 77.5946 | MISSING |
| p18 | Seaside 3 BHK with Terrace | Chennai | ECR | — none — | 13.0827, 80.2707 | MISSING |
| p19 | Scholars PG for Students | Pune | Karve Nagar | — none — | 18.5204, 73.8567 | MISSING |
| p20 | Retail Shop on High Street | Jaipur | C-Scheme | — none — | 26.9124, 75.7873 | MISSING |
| p21 | Willow Creek 4 BHK Villa | Hyderabad | Jubilee Hills | — none — | 17.385, 78.4867 | MISSING |
| p22 | Sunny 1 BHK near Metro | Delhi | Dwarka | — none — | 28.6139, 77.209 | MISSING |
| p23 | Lakefront 2 BHK for Rent | Kolkata | Salt Lake | — none — | 22.5726, 88.3639 | MISSING |
| p24 | Farm Plot 1 Acre | Goa | Assagao | — none — | 15.2993, 74.124 | WRONG |
| p25 | Cedar Woods 3 BHK | Noida | Sector 150 | — none — | 28.5355, 77.391 | MISSING |
| p26 | Heritage Haveli 5 BHK | Jaipur | Civil Lines | — none — | 26.9124, 75.7873 | MISSING |
| p27 | Tech Hub 1 BHK for Rent | Hyderabad | Madhapur | — none — | 17.385, 78.4867 | MISSING |
| p28 | Palm Grove 2 BHK | Mumbai | Borivali West | — none — | 19.076, 72.8777 | MISSING |
| p29 | Co-Working Floor 6,000 sqft | Bengaluru | Koramangala | — none — | 12.9716, 77.5946 | MISSING |
| p30 | Girls PG with Food | Delhi | Mukherjee Nagar | — none — | 28.6139, 77.209 | MISSING |
| p31 | Riverside 4 BHK Duplex | Ahmedabad | Sabarmati | — none — | 23.0225, 72.5714 | MISSING |
| p32 | Studio Apartment for Rent | Pune | Viman Nagar | — none — | 18.5204, 73.8567 | MISSING |
| p33 | Green Valley Plot 1800 sqft | Kochi | Kakkanad | — none — | 9.9312, 76.2673 | MISSING |
| p34 | Skyline Penthouse 4 BHK | Mumbai | Worli | — none — | 19.076, 72.8777 | MISSING |
| p35 | Budget 2 BHK for Rent | Lucknow | Gomti Nagar | — none — | 26.8467, 80.9462 | MISSING |
| p36 | Warehouse 12,000 sqft | Chennai | Sriperumbudur | — none — | 13.0827, 80.2707 | MISSING |

### Stays (16) — NO map is rendered on any stay detail page; no coordinates stored

| ID | Name | City | Area | Lat/lng | Map | Status |
|---|---|---|---|---|---|---|
| s1 | Casa Palmera Resort | Goa | Candolim Beach | — none — | none rendered | MISSING |
| s2 | The Himalayan Lodge | Manali | Old Manali | — none — | none rendered | MISSING |
| s3 | Lake Palace Inn | Udaipur | Lake Pichola | — none — | none rendered | MISSING |
| s4 | Coorg Coffee Estate Stay | Coorg | Madikeri | — none — | none rendered | MISSING |
| s5 | City Centre Business Hotel | Mumbai | Bandra Kurla Complex | — none — | none rendered | MISSING |
| s6 | Backwater Houseboat | Alleppey | Alappuzha | — none — | none rendered | MISSING |
| s7 | Desert Camp Jaisalmer | Jaisalmer | Sam Dunes | — none — | none rendered | MISSING |
| s8 | Tea Garden Retreat | Darjeeling | Glenburn | — none — | none rendered | MISSING |
| s9 | Riverside Yoga Retreat | Rishikesh | Tapovan | — none — | none rendered | MISSING |
| s10 | Shimla Heritage Hotel | Shimla | The Ridge | — none — | none rendered | MISSING |
| s11 | Munnar Mist Resort | Munnar | Chithirapuram | — none — | none rendered | MISSING |
| s12 | Ooty Lakeview Cottage | Ooty | Ooty Lake | — none — | none rendered | MISSING |
| s13 | Jodhpur Palace Stay | Jodhpur | Old City | — none — | none rendered | MISSING |
| s14 | Varanasi Ghat Guesthouse | Varanasi | Assi Ghat | — none — | none rendered | MISSING |
| s15 | Mahabaleshwar Hill Villa | Mahabaleshwar | Old Mahabaleshwar | — none — | none rendered | MISSING |
| s16 | Amritsar Golden Stay | Amritsar | Near Golden Temple | — none — | none rendered | MISSING |

### Marketplace products (30) — no map feature; city only, no locality/area field at all

| ID | Title | City | Locality | Lat/lng | Map | Status |
|---|---|---|---|---|---|---|
| m1 | iPhone 13 (128 GB) — Midnight | Mumbai | — (no field) — | — none — | none | N/A |
| m2 | Wooden 6-Seater Dining Table | Bengaluru | — (no field) — | — none — | none | N/A |
| m3 | Road Bicycle — 21 Gear | Pune | — (no field) — | — none — | none | N/A |
| m4 | MacBook Air M2 (8/256) | Delhi | — (no field) — | — none — | none | N/A |
| m5 | Queen Bed with Storage | Hyderabad | — (no field) — | — none — | none | N/A |
| m6 | Canon EOS 1500D + 18-55mm | Chennai | — (no field) — | — none — | none | N/A |
| m7 | Royal Enfield Classic 350 (2021) | Jaipur | — (no field) — | — none — | none | N/A |
| m8 | Designer Lehenga — Unworn | Kolkata | — (no field) — | — none — | none | N/A |
| m9 | Split AC 1.5 Ton — 5 Star | Noida | — (no field) — | — none — | none | N/A |
| m10 | Study Table + Chair Set | Mumbai | — (no field) — | — none — | none | N/A |
| m11 | Yoga Mat + Resistance Kit | Bengaluru | — (no field) — | — none — | none | N/A |
| m12 | Washing Machine 7kg Front Load | Pune | — (no field) — | — none — | none | N/A |
| m13 | Samsung Galaxy S23 (256 GB) | Bengaluru | — (no field) — | — none — | none | N/A |
| m14 | Ergonomic Office Chair | Mumbai | — (no field) — | — none — | none | N/A |
| m15 | Sony Bravia 43" 4K Smart TV | Delhi | — (no field) — | — none — | none | N/A |
| m16 | Honda Activa 6G (2022) | Pune | — (no field) — | — none — | none | N/A |
| m17 | 3-Seater Fabric Sofa — Grey | Hyderabad | — (no field) — | — none — | none | N/A |
| m18 | Apple Watch Series 8 (45mm) | Chennai | — (no field) — | — none — | none | N/A |
| m19 | Nike Air Running Shoes (UK 9) | Mumbai | — (no field) — | — none — | none | N/A |
| m20 | HP Pavilion Laptop (i5/16GB/512GB) | Noida | — (no field) — | — none — | none | N/A |
| m21 | Kids Bicycle 24" with Gears | Kolkata | — (no field) — | — none — | none | N/A |
| m22 | Wooden Bookshelf — 5 Tier | Bengaluru | — (no field) — | — none — | none | N/A |
| m23 | JBL Flip 5 Bluetooth Speaker | Jaipur | — (no field) — | — none — | none | N/A |
| m24 | Royal Enfield Thunderbird 350 (2019) | Indore | — (no field) — | — none — | none | N/A |
| m25 | Silk Saree — Kanjeevaram | Chennai | — (no field) — | — none — | none | N/A |
| m26 | Double Door Refrigerator 320L | Mumbai | — (no field) — | — none — | none | N/A |
| m27 | Dumbbell Set 20kg + Bench | Delhi | — (no field) — | — none — | none | N/A |
| m28 | iPad 9th Gen (64 GB) + Cover | Hyderabad | — (no field) — | — none — | none | N/A |
| m29 | Study Lamp + Desk Organiser | Pune | — (no field) — | — none — | none | N/A |
| m30 | Ceiling Fan 1200mm (Pack of 2) | Lucknow | — (no field) — | — none — | none | N/A |
## 5. Indian localities — flags and real replacements

**Good news: no non-Indian city or locality was found anywhere in the seed data or in any picker.** All 29 `CITIES` entries, all 36 property localities, all 16 stay areas and all 30 product cities are Indian places. No placeholder / fake-sounding entries ("Test City", "XYZ", "Downtown" as a locality, etc.) were found. (The word "Downtown" appears only inside a property *title*, p10 "Downtown Studio"; its locality is the real Karol Bagh, Delhi.)

What was found instead: **vague, road-level, or wrong-granularity place names** — a road used as a locality, a state used as a city, a district used as a city, and a descriptive phrase used as an area. Each is listed below with a real Indian replacement. Replacements are real, well-known localities in the same city; no addresses were invented and no replacement has been "verified" against a specific building — these are locality-level swaps only.

| # | Where | Current value | Problem | Proposed real replacement |
|---|---|---|---|---|
| 1 | p15, Bengaluru | Locality "Outer Ring Road" | A road (70+ km ring), not a locality — meaningless as a location | **Bellandur** (on ORR, Bengaluru) — or Marathahalli, also on ORR |
| 2 | p18, Chennai | Locality "ECR" | A road (East Coast Road), not a locality | **Neelankarai** (on ECR, Chennai) — or Thiruvanmiyur |
| 3 | s16, Amritsar | Area "Near Golden Temple" | Descriptive phrase, not a locality name | **Hall Bazaar** (Amritsar, next to the Golden Temple) |
| 4 | s13, Jodhpur | Area "Old City" | Genuine but too generic — the whole old city | **Sardarpura** (Jodhpur) — or Ratanada |
| 5 | p12, Goa; p24, Goa; s1, Goa | City "Goa" | Goa is a **state**, not a city; "Goa" as a city value breaks city-level maps/filters | City **North Goa**, localities stay Candolim / Assagao / Candolim Beach |
| 6 | s4, Coorg | City "Coorg" | Coorg (Kodagu) is a **district**, not a city | City **Madikeri** (the town; already the area value for s4) |
| 7 | s6, Alleppey | City "Alleppey" | Colonial-era name; the city is officially **Alappuzha** (the area value already says "Alappuzha") | City **Alappuzha** |
| 8 | p31, Ahmedabad | Locality "Sabarmati" | Real, but ambiguous — Sabarmati is a river, a suburb and an ashram area; acceptable but imprecise | Keep, or tighten to **Sabarmati, Ahmedabad (near Sabarmati Ashram)** — optional |
| — | s12, Ooty | City "Ooty" | Colloquial name for Udhagamandalam; universally used and understood — **no change recommended** | — |
| — | s8, Darjeeling | Area "Glenburn" | Real tea-estate area — **fine as-is** | — |

**Related data-quality flag (not a locality, but location-trust):** marketplace sellers named after a different city than the item — m15 Sony TV, seller "TechHub Mumbai", city **Delhi**; m23 JBL speaker, seller "TechHub Mumbai", city **Jaipur**. A buyer in Delhi/Jaipur seeing a "Mumbai" seller will assume inter-city shipping. Suggest renaming the seller per item or dropping the city from the seller name.

**Locality text claim flag:** every property detail page prints "{locality}, {city} — well connected by road and metro, with schools, hospitals and markets within 2 km." (`Detail.tsx:72`). That sentence is hard-coded for all 36 properties, including plots in Devanahalli, a farm plot in Assagao, and a warehouse in Sriperumbudur — for those, "metro" and "within 2 km" are not established. It is a fabricated locality claim, not a coordinate issue, but it sits in the same "Locality" section; recommend removing or scoping it per listing type.

## 6. Location pickers / dropdowns in search and post flows

All pickers draw from one list, `CITIES` (`src/lib/data.ts:117`, 29 entries — all Indian). There is **no state field, no pincode field, and no locality dropdown anywhere** in the app.

| Flow | File | What the picker offers | Gaps |
|---|---|---|---|
| Homepage hero (properties + marketplace) | `src/app/page.tsx:318,348` | City `<select>` from `CITIES` | No state, no locality; city list is the only location input |
| Homepage "Trending cities" showcase | `src/app/page.tsx:47-56` | 7 cities with state labels: Mumbai–Maharashtra, Bengaluru–Karnataka, Delhi–"Delhi NCR", Goa–Goa, Jaipur–Rajasthan, Hyderabad–Telangana, Pune–Maharashtra | "Delhi NCR" is a region, not a state (Delhi is a UT) — minor label nit; only 7 of 29 cities showcased |
| Properties list filter | `src/app/properties/page.tsx:112` | City `<select>` from `CITIES` ("All cities" + 29) | No locality filter, no state filter, no map view |
| Stays list filter | `src/app/stays/page.tsx:127` | City `<select>` from `CITIES` | Same — city only |
| Marketplace list filter | `src/app/marketplace/page.tsx:93` | City `<select>` from `CITIES` | Same — city only; products have no locality at all |
| Global search | `src/app/search/page.tsx` | **Free-text box only** — no city/state/locality dropdown of any kind | A search for a locality (e.g. "Andheri West") only matches if the text appears in title/desc/locality; no location-aware search |
| Post a property | `src/app/properties/post/page.tsx:33-35,128-135` | City `<select>` from `CITIES` + "Other" free-text box; **locality is a free-text input** (placeholder "e.g. Andheri West"), required | No locality dropdown/validation — typos, fake or non-Indian localities can be typed in; "Other" city is unvalidated free text; no state, pincode, or map/pin picker; a user-posted city outside `CITY_COORDS` gets the Samudrapur fallback pin (§2) |
| Host a stay | `src/app/stays/host/page.tsx:20-21,92-99` | Same pattern: city `<select>` + "Other" free text; **area/locality free-text input** (placeholder "e.g. Candolim Beach"), required | Same gaps; no map/pin picker |
| Post a marketplace item | `src/app/marketplace/post/page.tsx:24-25,112-117` | City `<select>` from `CITIES` + "Other" free text | **No locality/area field at all** — products are city-only by design |
| Admin | `src/app/admin/page.tsx` | No location editing seen in the admin tabs (listings are approved/hidden, not re-located) | Admin cannot fix a wrong city/locality without a code/DB change |

**Coverage gap in `CITIES` itself:** the 29-city list omits large Indian cities a national platform would be expected to offer — e.g. Surat, Nagpur, Bhopal, Patna, Kanpur, Ludhiana, Chandigarh, Dehradun, Mysuru, Vijayawada, Visakhapatnam, Coimbatore, Madurai, Nashik, Vadodara, Rajkot, Thane, Navi Mumbai, Faridabad, Ghaziabad. Users in those cities must use "Other" free text, which then has no coordinates and no validation.

## 7. Prioritised findings

### P0 — wrong / missing coordinates (fix before anything map-related ships)
1. **No per-listing lat/lng exists** — schema, seed, API and post flows all lack coordinates. 36 properties MISSING, 16 stays MISSING. Add `lat`/`lng` (nullable) to `properties` and `stays`, capture them at post time, backfill seed rows with real locality-level coordinates.
2. **Goa pin is wrong** — `CITY_COORDS.Goa` (15.2993, 74.124) is Dharbandora, inland South Goa, ~40 km from Candolim/Assagao. Affects p12, p24 (and s1 if stays ever get a map). Replace with a North Goa coastal centre (e.g. Panaji ~15.49, 73.83) as a stopgap; per-listing coords are the real fix.
3. **Fallback pin is wrong for everyone** — `[20.5937, 78.9629]` reverse-geocodes to Samudrapur, Wardha (rural Maharashtra). Any city missing from `CITY_COORDS` (9 cities: Rishikesh, Shimla, Munnar, Ooty, Jodhpur, Varanasi, Mahabaleshwar, Amritsar, Indore — plus any "Other" free-text city a user types) renders in the wrong place. Add the 9 missing cities to `CITY_COORDS` immediately as a stopgap, and never silently fall back to the India centre — show no map rather than a wrong map.
4. **Property map mislabels the pin** — the OSM embed is captioned with the listing's locality while the marker is the city centre (measured: Andheri West listings pin in Kurla West, ~7 km off). Until per-listing coords exist, label the map honestly ("Approximate area: Mumbai city centre") or remove the marker.
5. **No map / map link on stays** — 16 stays show no map at all, and no page offers a "View on map" / directions link. Add an OSM/Google Maps link driven by per-listing coords once they exist.

### P1 — non-Indian / placeholder / wrong-granularity localities
6. Replace road-as-locality values: p15 "Outer Ring Road" → **Bellandur**; p18 "ECR" → **Neelankarai** (§5, rows 1–2).
7. Replace descriptive area: s16 "Near Golden Temple" → **Hall Bazaar**; tighten s13 "Old City" → **Sardarpura** (§5, rows 3–4).
8. Fix city granularity: "Goa" (state) → **North Goa** for p12, p24, s1; "Coorg" (district) → **Madikeri** for s4; "Alleppey" → **Alappuzha** for s6 (§5, rows 5–7).
9. Add locality validation to post flows: free-text locality/area and "Other" city currently accept anything, including typos and non-Indian places, with no check. At minimum, validate against the `CITIES` list and a locality list per city; ideally add a map pin-picker at post time so coords are captured with the listing.
10. Remove or scope the hard-coded locality sentence ("well connected by road and metro, with schools, hospitals and markets within 2 km") — it is printed for every property including plots, farm plots and warehouses where it is not established.

### P2 — picker gaps
11. **No locality picker anywhere** — search, list filters and post forms are city-only; add a locality filter (at least for the top cities) and a locality dropdown in post flows.
12. **Global search has no location picker at all** — free text only (`/search`); add a city dropdown alongside the text box.
13. **No state or pincode field anywhere** — add state (derivable from city, but not stored) and pincode to post forms and the schema, so localities can be disambiguated (e.g. two "Civil Lines" in different states).
14. **`CITIES` coverage is thin** — 29 cities, missing Surat, Nagpur, Bhopal, Patna, Chandigarh, Dehradun, Mysuru, Coimbatore, Vadodara, Thane/Navi Mumbai and others; expand the list or the "Other" path will keep producing unmapped cities.
15. **Marketplace products have no locality field** — city-only by design; add an optional area/locality field for pickup planning.
16. Minor: homepage showcase labels Delhi's state as "Delhi NCR" (should be "Delhi"); seller names "TechHub Mumbai" on Delhi/Jaipur items (m15, m23) mislead buyers about the item's city.

## Appendix — method & limits
- Read-only throughout: no code edited, nothing deleted, no POST/PUT/DELETE to the live site. All live checks were GETs.
- Nominatim checks run 30 Nov 2026 (reverse `zoom=10`, plus `zoom=16` for the Mumbai pin and forward searches for Andheri West and Candolim). 10 of 20 `CITY_COORDS` entries were individually reverse-checked; the other 10 are standard city-centre values and are marked "Unverified" above, not claimed as checked.
- Distances stated as measured: Andheri West ~7 km (from Nominatim coords), Candolim ~40 km (from Nominatim coords). Other locality offsets (Devanahalli, Whitefield, Borivali West) are the expected consequence of a city-centre pin and are not separately measured.
- The OSM embed could not be visually confirmed in a rendered browser from this subagent; the map verdict rests on code inspection and URL construction. Visual confirmation is a follow-up for a wave with live-browser access.
- No addresses were invented in this report. Replacement localities are real, named areas in the same city; exact per-listing coordinates still need to be sourced (e.g. Nominatim forward-geocode of "locality, city") and recorded, not guessed.
