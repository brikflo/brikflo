# Brikflo Round 4 — Competitor Gap Audit (Wave 1: audit only)

- **Date:** 30 November 2026
- **Auditor scope:** Features only. No code edited, nothing deleted, no live writes submitted.
- **Competitors:** 99acres, Magicbricks, Housing.com
- **Method:** Public pages only — `browser.search` / `browser.open` on the competitors' public homepages, search-result descriptions, app-store listings and public tools/locality pages, plus a read of Brikflo's live site (https://brikflo-eight.vercel.app, incl. `/properties`) and its repo (`~/workspace/brikflo-app/`, `src/app`, `src/components`, `src/lib/schema.sql`, `src/lib/data.ts`).
- **Rules observed:** No competitor text, photos, listings, prices, reviews or design copied or reproduced. Feature names only, paraphrased in my own words. No scraped content anywhere in this file.

## Brikflo baseline — what it already has (so gaps below are real gaps)

Verified from repo + live site, 30 Nov 2026. Live catalogue: 36 properties.

- **Search / browse:** `/properties` with filters — keyword, city (dropdown), listing type (Buy / Rent / PG / Commercial / Plot), BHK (1–4, 5+), budget (4 coarse buckets only: Under 50L / Under 1 Cr / 1–2 Cr / Above 2 Cr), furnishing (3-way), posted-by (Owner / Agent / Builder), RERA-only checkbox; sort by most-viewed / price low→high / price high→low; grid/list toggle; server pagination; saved searches (localStorage only, re-runnable links on the same page). Global search at `/search` across properties / marketplace / stays / blog. Compare page (`/compare`, 2 properties). Wishlist (`/wishlist`, localStorage hearts, feeds Compare).
- **Listing detail** (`/properties/[id]`): one photo (single Unsplash image, fallback on error), title, locality + city, price label, ₹/sq.ft, BHK / baths / area / furnishing / posted-by chips, RERA badge (boolean only), description, amenities chips, a generic locality sentence, an OpenStreetMap embed centred on the *city* (not the property), per-listing reviews (seed count 0 — users add their own), 3 "similar listings" (same city or same BHK), contact/visit form (name + 10-digit Indian phone + visit date; "response usually within 2 hours"), rental summary box OR EMI calculator.
- **Tools:** EMI calculator component on Buy detail pages only — sliders for down payment %, rate, tenure; shows loan amount + monthly EMI, labelled "Indicative only". Compare page also shows a fixed-assumption EMI (20% down, 8.5%, 20y). Blog already covers, in prose only, home-loan rates, RERA, and stamp duty by state — no interactive tool for any of them.
- **Trust / admin:** RERA boolean + filter; "KYC-verified owners & sellers" and "zero-brokerage listings marked clearly" claims on homepage; admin approval workflow (new posts hidden until approved), server-side admin auth, reports table exists but only for marketplace products, enquiries saved to dashboard, notifications page, chat (local-only), offers, coupons, demo cart/checkout.
- **What Brikflo does NOT have anywhere** (confirmed by grep over `src/app`, `src/components`, `src/lib`): no posted date / listing age, no possession status, no floor / facing / property age, no maintenance charge, no real deposit field, no RERA registration number, no carpet vs built-up area distinction, no floor plan, no video, no photo gallery, no map-based search, no locality/society/project pages, no price-trend data, no alerts, no agent/builder profiles, no report-this-listing, no stamp-duty / eligibility / affordability / rent-vs-buy calculator, no PG-specific filters, no commercial sub-filters, no "near me" / landmark search, no autocomplete.

---

## 1. 99acres — gaps

### 1A. Search & filters
| # | Competitor feature (where it appears) | Brikflo today |
|---|---|---|
| 1A-1 | Landmark search — search by a landmark / around a named place, not just city + locality text (homepage/app feature list) | Keyword search matches title/locality/city only; no landmark concept, no "around this place" |
| 1A-2 | "Near me" / location-based search — properties near the user's current location, with distance shown (app feature list; also a dedicated near-me page pattern) | No geolocation, no distance, no near-me. Map is a static city-centre embed |
| 1A-3 | Advanced filters beyond Brikflo's 7: amenities, possession timeline/status, posted-since, bathrooms, area range, floor, facing, age of property, sale type, ownership type (search filter set, per app-store + API-field descriptions) | None of these exist as filters. Amenities are display-only chips; area is a single number with no range filter; budget is 4 fixed buckets, so e.g. ₹60L–₹90L cannot be expressed |
| 1A-4 | Similar-localities suggestion — when a locality has few matches, offers comparable localities (app feature list) | No fallback: zero results shows only "No properties match these filters. Try clearing a filter." |
| 1A-5 | Map-based search / list + map view (search results) | List/grid only. Detail page has an OSM embed; search results have no map at all |
| 1A-6 | Sort by newest / posted date, and by price per sq.ft (search sort options) | Sort is only most-viewed / price asc / price desc. No posted date is even stored, so "newest" is impossible without a schema change |
| 1A-7 | New-projects browsing as a distinct section (residential + commercial projects, with launch/possession info) | No projects concept. A builder-posted flat and a resale flat are indistinguishable except for the posted-by chip |
| 1A-8 | PG as a searchable segment with its own filters (boys/girls/co-living) | PG is a listing type only. No gender/food/occupancy filters; PG detail shows a hardcoded "1 month" deposit |

### 1B. Listing detail
| # | Competitor feature | Brikflo today |
|---|---|---|
| 1B-1 | Multi-photo gallery + video / virtual tour on listings (listing pages) | Exactly one photo per property. No gallery, no video, no tour. Post form accepts one photo file |
| 1B-2 | Floor plans on project/resale pages (with per-configuration pricing) | No floor-plan field, upload, or display anywhere |
| 1B-3 | Possession status + possession date, construction stage, property age (listing detail) | Not stored, not shown. Rental box hardcodes "Available: Immediately" for every rental; Buy pages show nothing about readiness |
| 1B-4 | Full price breakup on detail pages: deposit, brokerage, first-month total (rentals); price per sq.ft is shown by Brikflo but competitors add the breakup | Rental summary hardcodes deposit ("2 months rent" / "1 month" for PG) and says terms "are agreed directly with the owner". No real deposit, maintenance, or brokerage amount is stored per listing |
| 1B-5 | Nearby places with distances — schools, hospitals, metro, markets near the property (listing detail) | One generic sentence ("well connected by road and metro, with schools, hospitals and markets within 2 km") rendered identically in spirit for every listing, plus a city-centre map. No per-listing nearby data |
| 1B-6 | Posted date / "posted X days ago" and listing freshness (search cards + detail) | No `created_at` surfaced publicly; no freshness signal. `views` is the only popularity signal |
| 1B-7 | Owner/agent/builder contact with identity shown (name, type, response behaviour) + direct call/message | Contact form only: name + phone + date, routed as an enquiry. The lister is a bare word ("Owner"/"Agent"/"Builder") — no name, no profile, no history, no response-time record |

### 1C. Trust, locality & tools
| # | Competitor feature | Brikflo today |
|---|---|---|
| 1C-1 | Locality intelligence pages — positives/negatives, ratings and resident reviews of a society/locality (dedicated research section) | No locality pages at all. Reviews exist only per listing, seeded at 0. Locality knowledge lives only in blog prose |
| 1C-2 | Price trends — interactive graphs of transaction/asking prices by locality and city over time (research section) | Homepage marquee claims "Transparent price history", but no price-history field, table, or chart exists anywhere in the repo. The claim is currently unsupported — see Honesty notes |
| 1C-3 | Ratings & reviews of societies/localities by residents (distinct from per-listing reviews) | None. A society with 20 listings has no aggregate view |
| 1C-4 | Home-loan eligibility check + EMI calculator as a standalone tools hub (not only embedded on a Buy page) | EMI exists only on Buy detail pages. No eligibility, affordability, prepayment, or rent-vs-buy tool; no tools hub page |
| 1C-5 | Shortlist synced across devices + saved-search alerts for new matching listings (account features) | Wishlist + saved searches are localStorage-only (single device/browser, lost on clear). No alerts: a saved search never notifies anyone. Notifications page exists but has no listing-match trigger |
| 1C-6 | Online rent-agreement creation + rent receipts (services section) | No document tools at all. Blog mentions rent agreements only in passing |
| 1C-7 | Verified-listing programme with on-location photo/video verification (homepage benefits) | Verification is a boolean RERA flag + admin approval gate. No photo-verification status, no "verified on [date]" marker, no distinction between "approved by admin" and "verified on site" |

### 1D. 99acres features deliberately NOT recommended (paid / out of scope)
Paid promotion / relationship-manager services, home-loan application/lead-gen, pay-rent-by-credit-card, and any "exclusive" paid visibility. These conflict with Brikflo's free, no-paid-services rule.

---

## 2. Magicbricks — gaps

### 2A. Search & filters
| # | Competitor feature (where it appears) | Brikflo today |
|---|---|---|
| 2A-1 | Full filter set on search: budget, BHK, property type, area, furnishing, possession, availability, sale type, posted-since, posted-by, ownership, age, bathrooms, facing, floor, amenities, verified-only, RERA-only, offers (search form fields, per public API-field documentation of the site's own form) | Brikflo has 7 filters (see baseline). Missing as filters: area range, baths, possession, posted-since, age, facing, floor, amenities, verified-only, sale type, availability. API (`/api/properties`) accepts only q / city / type / budget — BHK/furnishing/RERA filtering is client-side only, so deeper filters would also need API work |
| 2A-2 | "Flats for sale near me" — geolocation search with distance from user and from landmarks (dedicated page) | No geolocation anywhere (see 1A-2) |
| 2A-3 | List / photo / map view switcher on search results (app description) | Grid/list only, no map view |
| 2A-4 | Commercial search with commercial-specific filters (cabins, pantry, parking, pre-leased status) | Commercial is one listing type; an office and a shop get the same BHK/area/furnishing form, and BHK is meaningless for them |
| 2A-5 | PG search as a distinct flow (dedicated PG search) | Same gap as 1A-8 |
| 2A-6 | Locality autocomplete / taxonomy — typed text resolves to a real locality (search box behaviour) | Free-text keyword only; city is a fixed dropdown, locality is free text with no suggestions. Typos and variant spellings silently return zero results |

### 2B. Listing & project detail
| # | Competitor feature | Brikflo today |
|---|---|---|
| 2B-1 | Project pages: developer, RERA numbers/certificates, unit-wise pricing per BHK, possession date, project rating summary, project reviews (project section) | No project entity. RERA is a boolean; there is nowhere to store a RERA number, developer name, or per-configuration prices |
| 2B-2 | Listing market estimate + EMI + full price breakup on the detail page (detail view) | EMI only, fixed-assumption on Compare. No estimate, no breakup, no total-cost view |
| 2B-3 | Lister track record on the detail page — the agent/owner/builder behind the listing (detail view) | Bare posted-by word (see 1B-7) |
| 2B-4 | Photos + lister info + amenities + nearby places on each search row (search results carry far more than Brikflo's card) | Cards show title, price, BHK, area, furnishing, posted-by, rating. No baths on cards in some views, no possession, no posted date, no photo count |

### 2C. Locality, trends & tools
| # | Competitor feature | Brikflo today |
|---|---|---|
| 2C-1 | Locality overview pages: map, property rates, projects, photos, reviews, 5-year quarterly price trends (₹/sq.ft, with quarter-on-quarter change), nearby localities with their own rates/ratings/review counts (locality pages) | No locality pages; no trend data of any vintage. This is the single biggest information gap vs all three competitors |
| 2C-2 | Rates & trends hub + quarterly market index reports (research section) | Blog only. No data hub, no index, no trend chart |
| 2C-3 | Calculator suite on one page: EMI, eligibility, prepayment, affordability, buy-vs-rent, property-value estimate, stamp duty / area conversion, tax benefits (calculators hub) | One EMI widget on Buy pages. Blog prose mentions stamp duty and eligibility; no calculator for either |
| 2C-4 | Locality reviews + locality ratings + compare-localities (app: "check locality reviews, locality ratings and compare various localities") | None (see 1C-1). Brikflo's Compare compares 2 properties, never 2 localities |
| 2C-5 | Property alerts — saved criteria emailed/inboxed when a match appears (app feature) | None (see 1C-5) |
| 2C-6 | Agent/dealer directory — search agents by city/locality and the properties they handle (app feature) | No agent directory; agents are anonymous chips |
| 2C-7 | Advice / guides hub: legal advice, buyer guides, market research, news (services section) | Blog exists (6 posts) and is the closest equivalent, but it is not organised as a buyer/renter guide hub and is not linked from search or detail pages |
| 2C-8 | Locality videos — short video overviews of localities (homepage research section) | No video anywhere on Brikflo (see 1B-1) |

### 2D. Magicbricks features deliberately NOT recommended
Home-loan deal listings with lender rates (lead-gen, goes stale, implies endorsement), paid agent promotion, and any "verified lead" paywall. Also note: Magicbricks masks contact details behind login/paywall — Brikflo should NOT copy that; its free contact form is a differentiator to keep.

---

## 3. Housing.com — gaps

### 3A. Search & filters
| # | Competitor feature (where it appears) | Brikflo today |
|---|---|---|
| 3A-1 | Map-based discovery as the primary search mode, with properties plotted and filterable on the map (homepage/search) | No map search (see 1A-5) |
| 3A-2 | Search by landmark / "flats near me" (search aids) | None (see 1A-1, 1A-2) |
| 3A-3 | Filters by price, amenities and other preferences plus sort, on both resale and new-project results (search) | Same filter gaps as 2A-1; also no separate new-project result type |
| 3A-4 | "Notify Me" for new properties in top localities (app feature) | No alerts (see 1C-5) |

### 3B. Listing & project detail
| # | Competitor feature | Brikflo today |
|---|---|---|
| 3B-1 | Project detail pages: configurations with price ranges, possession status, launch date, average ₹/sq.ft, floor plans, brochure download, virtual tour, photos (+count), amenities, specifications (floor/counter finishes etc.), nearby projects (project pages) | No project pages; no floor plans, brochures, tours, specs, or per-configuration pricing (see 1B-2, 2B-1) |
| 3B-2 | Virtual tour / "tour this project virtually" + vivid interior photos (detail pages) | One exterior-style photo only (see 1B-1) |
| 3B-3 | Builder/developer profiles: year established, project count, description, other projects by the same builder (homepage/project pages) | No builder profiles. "Builder" is a chip; repeat builders are invisible as an entity |
| 3B-4 | Shortlist with notifications on new reviews of shortlisted items (app feature) | Wishlist is silent localStorage. No review notifications |
| 3B-5 | Direct owner/broker contact from the detail page without middlemen (detail pages) | Enquiry form only, no direct contact path and no indication of who will respond |
| 3B-6 | Price-range display per project (e.g. "₹X – ₹Y", per-BHK ranges) instead of a single price | Each Brikflo listing has exactly one price; a project with 2/3/4 BHK options cannot be represented except as separate listings |

### 3C. Locality, trends & tools
| # | Competitor feature | Brikflo today |
|---|---|---|
| 3C-1 | Price-trend and city-insights hubs: rates and trends by location, city guides "before you invest", research reports (homepage tools row) | None (see 2C-1, 2C-2) |
| 3C-2 | Property valuation calculator + rent-value calculator (tools; described as estimating sale/rental value from property type, bedrooms, etc.) | No valuation tool. Brikflo shows asking price and ₹/sq.ft only, with no "is this fairly priced?" aid |
| 3C-3 | EMI + eligibility + affordability calculators as a named toolkit (buying guide) | EMI only, embedded only (see 1C-4) |
| 3C-4 | Home-loan application gateway with lender comparison (services) | NOT recommended — lead-gen/endorsement; Brikflo should stay a calculator-only, lender-neutral tool |
| 3C-5 | Locality reviews & ratings for safety/connectivity/facilities (renting/buying pages) | None (see 1C-1) |
| 3C-6 | News / research section tied to buying decisions (homepage) | Blog exists but is generic; no rates/news/research hub linked to localities |

### 3D. Housing.com features deliberately NOT recommended
Pay-to-contact / membership paywall for contact details (reported in app reviews; Brikflo's free contact is a strength), home-loan lead-gen, and paid "Edge" services. Housing.com's heavy builder-promotion cards are also not a model — Brikflo's admin-approved, non-promoted ordering should stay.

---

## 4. Cross-cutting gap summary (all three competitors vs Brikflo)

| Theme | Competitors (all three) | Brikflo | Severity |
|---|---|---|---|
| Deep filters (area, baths, amenities, possession, posted-since, facing, floor, age, verified-only) | Yes, on search | 7 basic filters only; API supports 4 | High |
| Map search / near-me / landmark | Yes | City-centre static map on detail only | High |
| Locality pages + price trends | Yes, all three | None; "price history" claimed but absent | High |
| Photo gallery / video / virtual tour / floor plan | Yes | 1 photo, no gallery/video/plan | High |
| Possession / readiness / age / floor / facing on detail | Yes | Not stored | High |
| Real price breakup (deposit, maintenance, brokerage) | Yes | Hardcoded deposit + "agreed directly" | High |
| Saved-search alerts / notify-me | Yes | localStorage saved searches, no alerts | High |
| Calculator suite (eligibility, affordability, stamp duty, rent-vs-buy, valuation) | Yes (esp. Magicbricks, Housing.com) | EMI only, Buy pages only | Medium–High |
| Agent/builder profiles + track record | Yes | Anonymous chip | Medium |
| New-projects section | Yes | None | Medium |
| Locality/society reviews & ratings | Yes | Per-listing reviews only, seeded 0 | Medium |
| PG-specific filters | Yes | Listing type only | Medium |
| Commercial-specific filters | Yes | Same form as residential | Medium |
| Posted date / freshness | Yes | Not surfaced | Medium |
| Report / safety on property listings | Yes (report/flag patterns) | Reports exist only for marketplace products | Medium |
| Buyer guides / legal help hub | Yes | Blog, unlinked from search/detail | Low–Medium |
| Compare (properties) | Yes (all three) | Already has — 2-way; extend, don't rebuild | — (done) |
| Shortlist/wishlist | Yes | Already has — local only; needs accounts/alerts to match | — (partial) |

## 5. Honesty notes (found while auditing — not competitor gaps, but Round 4 must not ship on top of them)

1. **"Transparent price history" is claimed but does not exist.** Homepage marquee (`src/app/page.tsx`) lists it among trust claims, and a seed notification (`src/lib/data.ts`, n1) describes a price drop — but there is no price-history field, table, API, or UI anywhere. Either build a real per-listing price-history log (price changes recorded on edit, shown with dates) or remove the claim. Do not fabricate trend data to fill the gap.
2. **Hardcoded rental facts.** Detail page hardcodes deposit ("2 months rent", "1 month" for PG) and "Available: Immediately" for every rental. These read as facts about a specific listing and are wrong whenever the real terms differ. Store deposit/maintenance/availability per listing (see ADD #3) and drop the hardcodes.
3. **Generic locality paragraph.** The same "well connected… within 2 km" sentence pattern is rendered for every listing, and the map is city-centre, not property location. Until per-locality content exists, label it clearly as a general city note — or remove it — rather than presenting it as knowledge about that listing's neighbourhood.
4. **Rating vs views confusion.** Detail page renders "★ {rating} from {views} views" — views are not reviews. Keep the two separate in any redesign.
5. **No "verified" definition.** Homepage claims KYC verification, but listings carry no verification status, date, or meaning. If ADD #12 (verification) is built, define exactly what was checked; until then the claim over-promises.

---

## 6. Prioritised ADD list for Round 4 (recommended)

Ordered by value to a buyer/renter/owner and fit with Brikflo (free, honest, no fake data, no scraping, no paid services). Each item has a one-line original-implementation note. Items 1–6 are the core; 7–12 are the next tier; 13–16 are smaller wins. Anything that would need invented market data is marked HONEST-DATA so it ships empty/honest rather than fabricated.

### P0 — search that actually narrows (biggest daily-use gap)
1. **Deep filters: area range, baths, amenities, possession status, posted-since, verified-only** — Add optional fields to the property schema + API query params and filter chips, all fed only by data the poster actually entered.
2. **Sort by newest + price per sq.ft, and surface posted date** — Store `created_at` publicly on listings, show "posted [date]" on cards/detail, add the two sorts.
3. **Real listing economics: deposit, monthly maintenance, brokerage, availability date as stored fields** — Extend the post form + schema with these optional fields; replace the hardcoded deposit/availability text with the stored values or "not specified".
4. **Possession / readiness + floor / facing / property age fields** — Add optional post-form fields (ready-to-move / under-construction + date, floor, facing, age band) and show them on detail; never infer them when blank.

### P1 — trust and place (the gap all three competitors monetise, Brikflo can do honestly)
5. **Locality pages built only from Brikflo's own listings + user reviews** — HONEST-DATA: a per-locality page showing live Brikflo listings there, median asking ₹/sq.ft computed from those live listings only, and resident reviews submitted on Brikflo; show "not enough listings yet" instead of inventing a trend line.
6. **Per-listing price history (makes the homepage claim true)** — Log every price edit with date in a new table and render the change list on the detail page; no history = no chart, just "no price changes recorded".
7. **Photo gallery (multiple photos per listing)** — Let posters upload up to N photos (stored as an image list), render a gallery with count on cards/detail; keep the single-photo fallback for old listings.
8. **Saved-search alerts via the existing notifications system** — When a newly approved listing matches a user's saved search (account-scoped once accounts exist; until then, in-app only), create a notification; never email/SMS without consent, never invent matches.
9. **Report-this-listing + verification status on property detail** — Reuse the existing marketplace reports table/pattern for properties, and add a visible status line stating what was checked (admin-approved date; RERA number when supplied) and what was not.

### P2 — decision tools (cheap to build, high buyer value, lender-neutral)
10. **Calculator hub: eligibility, affordability, stamp duty, rent-vs-buy, prepayment — all client-side, labelled indicative** — Build small standalone calculators reusing the existing EMI maths, with state stamp-duty rates entered as clearly-labelled user-editable assumptions, not scraped lender data.
11. **Total-cost view on Buy detail (price + stamp duty + registration estimate)** — Compute from the listing price + the same labelled assumptions as #10, shown as an estimate range, never as a quoted charge.
12. **Floor-plan upload + display** — Add an optional floor-plan image field to the post form and a section on detail; accept only the poster's own plan image, never a copied brochure.

### P3 — people and segments
13. **Lister profiles (owner/agent/builder pages from their own Brikflo listings)** — A public page per lister showing only their approved Brikflo listings, member-since, and response behaviour from real enquiries; no imported history, no ratings without Brikflo reviews.
14. **PG filters (occupancy type, food included, gender preference) + commercial filters (seats/cabins, pre-leased, parking)** — Add listing-type-specific optional fields and filters so PG/commercial stop sharing the residential form.
15. **Map search: plot live results on the existing OpenStreetMap embed** — Plot approved listings with city/locality coordinates already stored, filterable by the same filters; no geocoding of exact addresses, no user-location tracking without an explicit opt-in button.
16. **New-projects view (grouped by builder + RERA number, from Brikflo's own builder posts)** — HONEST-DATA: a filter/view grouping builder-posted, RERA-flagged listings by project name + RERA number supplied by the poster, with per-configuration rows only when the poster entered them.

### Smaller wins (bundle with the above, do not ship alone)
17. **Landmark / nearby-places field on listings** — Let posters list nearest metro/school/hospital with a distance they enter; display as poster-provided, not verified.
18. **Locality autocomplete from Brikflo's own localities** — Suggest localities already present in approved listings as the user types; no external gazetteer.
19. **Compare: 3-way + locality comparison** — Extend the existing 2-way compare to 3 properties and add a locality-vs-locality view using only Brikflo's own live-listing medians.
20. **Buyer/renter guide hub linking blog to search/detail** — Curate the existing blog posts into a guides index linked from the properties page and detail sidebar; write new guides only from Brikflo's own processes (post form, RERA check steps), not copied competitor advice.

## 7. Explicitly NOT recommended for Round 4

- Home-loan applications, lender-rate tables, or "best loan deal" lead-gen (endorsement + stale rates + paid-service territory).
- Pay-to-contact, contact masking behind login/paywall, paid promotion / boosted listings, relationship managers (all contradict free + transparent).
- Rent agreements / rent receipts as a paid service; a free plain-language checklist in the blog is fine, a legal-document generator is not (liability).
- Any price-trend chart, locality score, valuation estimate, or "market price" derived from competitor data, scraped listings, or invented transactions — Brikflo's only honest inputs are its own listings, its own reviews, and user-entered assumptions labelled as such.
- Virtual/3D tours generated from stock imagery, aerial/drone views, or AI renders of a property the poster did not photograph (misrepresentation).
- Importing agent/builder directories, project catalogues, or locality databases from competitors.

## 8. Sources checked (public only, 30 Nov 2026)

- Brikflo live: homepage, `/properties`; repo: `src/app/properties/page.tsx`, `src/app/properties/[id]/Detail.tsx`, `src/app/properties/post/page.tsx`, `src/components/EmiCalculator.tsx`, `src/components/ContactForm.tsx`, `src/app/compare/page.tsx`, `src/app/wishlist/page.tsx`, `src/lib/data.ts`, `src/lib/schema.sql`, `src/lib/saved.tsx`, `src/lib/store.ts`, `src/app/api/properties/route.ts`.
- 99acres: public homepage; app-store listing (feature list); public articles/knowledge-centre index (EMI calculator, rent receipt, rent agreement topics).
- Magicbricks: public homepage (locality videos, research insights, city snapshots, top-city locality links); public calculators hub page (EMI, eligibility, prepayment, buy-vs-rent, value estimate, affordability, tax benefits); public locality overview pages (rates, quarterly trends, nearby localities, reviews).
- Housing.com: public homepage (project cards with price ranges/configurations, builder profiles, price-trend / city-insights / research hubs); public buying guide (EMI, valuation, eligibility, affordability calculators; shortlist; virtual tour); app-store listing (shortlists, notify-me, valuation/rent calculators, near-me).
- Limitation: competitor search-result pages are heavily scripted, so filter lists were confirmed from their public app descriptions, tools hubs, locality pages, and public field documentation rather than from a single interactive search session. No logged-in, paywalled, or non-public area was accessed. Feature names are paraphrased; no competitor copy, images, or listing data was retained.
