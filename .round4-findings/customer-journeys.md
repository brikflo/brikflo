# Brikflo Round 4 — Customer Journeys Audit (wave 1: audit only)

**Date:** 30 Nov 2026, ~08:15–08:35 IST
**Auditor:** subagent (tester), Round 4 wave 1
**Repo:** `~/workspace/brikflo-app/` (Next.js 14 + TypeScript + Tailwind, Neon Postgres)
**Local:** `http://localhost:3000` (`npm run dev`; a dev server was already running on :3000 from an earlier round — my second start failed `EADDRINUSE`, the existing server was used; it serves the current checkout)
**Live (read-only):** https://brikflo-eight.vercel.app
**Scope:** every customer journey end-to-end as a customer. No code edited, nothing deleted except my own test rows, no writes on live.
**Method note:** this subagent has no live-browser control, so UI behaviour was verified by (a) exercising every write flow against the local API with curl (same Neon DB the UI calls), (b) reading the page/component source that wires each button to its handler, and (c) fetching every page's rendered HTML locally and live. Where a claim rests on code reading rather than a clicked button, it is marked **code-verified**. Server totals were re-checked by hand.

## Baseline & cleanup (verified)

Baseline before testing (local API + admin stats): **36 properties / 30 products / 16 stays / 6 blog posts, 0 orders, 0 bookings, 0 contact messages, 0 offers, 0 enquiries, 0 reviews, 0 reports, 32 rooms**.
After testing, all my test rows were deleted (API DELETEs, plus SQL for orders/contact which have no DELETE route) and counts re-verified: **36 / 30 / 16 / 6, orders 0, bookings 0, contact 0, offers 0, enquiries 0, reviews 0, reports 0, rooms 32**. No test data of mine remains. (Audit-log rows from my actions remain — append-only admin records, not counted in seed counts.)
Note: during my run a parallel Round 4 agent was testing the same shared DB (a coupon `R4TEST20`, a notification "R4 Test Broadcast", and a booking `BF-ST-DEVBN7` appeared and were later removed by them). Final counts above are pristine.

## Journey results (short pass/fail)

| Journey | Verdict |
|---|---|
| Homepage load + all 76 internal links | **PASS** — every homepage href returns 200 locally |
| Browse / filter properties (city, listingType) | **PASS** — API filters verified (Mumbai 5, Rent 6) |
| Property detail (Buy: EMI calc; Rent/PG: rental summary) | **PASS with findings** — EMI formula independently re-checked (₹1,97,864/mo for p1, 80% loan @8.5%/20y, correct); map + review-count + enquiry-link issues below |
| Schedule a visit / apply for a property | **PASS via API, P1 in UI** — POST `/api/enquiries` 201, future date honoured (2026-12-05 stored); but the UI form never sends `itemId` (P1-5) |
| Rent flow (rent listing detail) | **PASS** — rental summary, deposit "2 months rent", "Available Immediately" |
| Sell: Post a Property | **PASS happy path, P1** — POST 201, status `pending`, hidden from public lists until approved; server rejection is silently swallowed (P1-3) |
| Marketplace browse / filters | **PASS** — category filter verified (Electronics 9) |
| Marketplace buy: cart → checkout → order | **PASS** — order `BF-OR-GHSZJ8` placed; server totals re-checked by hand: ₹32,999 − 10% BRIK10 (₹3,300) + 12% tax (₹3,564) = **₹33,263** ✓; invalid email → 400, unknown product → 404 |
| Marketplace sell: Post an Ad | **PASS happy path, P1** — POST 201, `pending`, hidden until approved; same silent-failure issue (P1-3) |
| Make an offer / counter / accept | **PASS via API + code** — offer 201 (`Sent`); accept/counter/decline buttons wired in product detail and seller dashboard; bad amount → 400 |
| Report an ad | **PASS** — report 201, status `open` |
| Stays browse / book | **PASS happy path, P1** — booking `BF-ST-NSH3KV` confirmed; server total re-checked: 2×₹6,499 −10% +12% tax = **₹13,102** ✓; bad room → 400, past check-in → 400; **nights/date mismatch (P1-2)** |
| Host a stay | **PASS happy path, P1** — POST 201 with room created atomically, `pending`; **fake ★5 leak (P1-4)** + silent failure (P1-3) |
| Messaging a host/seller (chat) | **PASS (demo, local-only)** — threads, new-thread-per-seller, messages persist on device; see P2-10 |
| Notifications (header bell + page) | **PASS** — bell dot, unread count from API, Mark-all-read works on-device; see P2-12 |
| Demo sign-in (phone OTP 123456 / email / Google) | **PASS** — OTP flow works client-side; role picker routes to the right dashboard |
| Wishlist (save ♡) / Compare | **PASS** — heart toggle on cards; Compare runs off saved properties; see P2-9 |
| Dashboards (user / seller / host / builder / admin) | **PASS render** — KPIs computed from real rows; host Avg-rating issue (P1-4) |
| Search (`/search?q=`) | **PASS** — API returns grouped counts (e.g. `goa`: 2 properties, 1 stay, 1 post); <2 chars → 400 with prompt state in UI |
| Reviews (leave + list) | **PASS via API** — reviews 201 on stay, property and product; listed back via API; see P1-6 |
| Contact page | **PASS** — message 201 |
| Blog / Help / About / Privacy / Terms | **PASS** — all render 200, FAQ content present |
| Live site (read-only) | **PASS** — all 32 pages 200; unknown ids correctly 404 (see note on local dev 500s) |
| Coupon BRIK10 | **PASS** — `GET /api/coupons?code=BRIK10` → valid 10%; applied in both checkouts |

## Detailed findings log

### P0-1 — Unauthenticated DELETE: anyone can delete any listing, enquiry or offer
- **Page/URL:** `DELETE /api/properties/{id}`, `/api/marketplace/{id}`, `/api/stays/{id}`, `/api/enquiries/{id}`, `/api/offers/{id}` (local; same code serves live)
- **What I did:** deleted my own test rows with plain curl and **no auth header** — all returned 200 (e.g. `DELETE /api/properties/up-051f6a…`, `DELETE /api/enquiries/en-c4c18c…`, `DELETE /api/offers/of-7a963f…`).
- **What happened:** rows deleted, no credential asked. By contrast `DELETE /api/bookings/{id}`, `/api/reviews/{id}`, `/api/reports/{id}`, `/api/notifications/{id}` all correctly require the admin header (401 without it).
- **What should happen:** DELETEs must require the admin header (or a verified owner session). As it stands, a script enumerating ids could wipe the whole catalogue, all enquiries and all offers. The comment in `src/app/api/properties/[id]/route.ts` says "owner-remove flow — still open by design", but there is no ownership check of any kind — any anonymous caller can delete any listing.
- **Severity:** P0 — data-destruction hole, trivially exploitable on live.

### P1-2 — Stays checkout: editing Nights is silently overridden by the dates, so the confirmation lies
- **Page/URL:** `/stays/checkout?stay=s1&room=Deluxe+Garden+Room&checkIn=2026-12-10&checkOut=2026-12-12` (local; same code on live)
- **What I did:** posted a booking with `nights: 5` but `checkIn 2026-12-10 / checkOut 2026-12-12` (2 nights).
- **What happened:** server stored **nights 2, total ₹14,558** (2×₹6,499 + 12% tax). But the checkout page's price breakdown and its "Pay ₹X & confirm" button are computed from the editable Nights field, so a customer who changes Nights to 5 sees a 5-night total (**₹36,394**), and the confirmation screen then says "confirmed for **5 nights**" and "Total paid (demo): **₹36,394**" — while the booking in the DB is 2 nights / ₹14,558.
- **What should happen:** one source of truth — either disable the Nights input when dates are present (nights derived from dates), or drop the dates when Nights is edited, and the confirmation must show the server-returned nights/total, not the client-computed ones.
- **Severity:** P1 — the customer is told a different booking than the one recorded. Trigger: arriving with dates (stored trip) and then touching the Nights box.

### P1-3 — Post Property / Post Ad / Host-a-Stay: a server rejection fails silently
- **Page/URL:** `/properties/post`, `/marketplace/post`, `/stays/host` (local; same code on live)
- **What I did:** read the submit handlers. All three do `await publishProperty(p)` / `await publishProduct(l)` / `await publishStay(s)` with **no try/catch**, then `setDone(true)`.
- **What happened (code-verified):** `publish*` in `src/lib/api.ts` throws `ApiError` on any HTTP error (and its own comment says "the caller must surface it, never report success"). A 4xx/5xx — e.g. rate-limit 429 after repeated posts, or a 500 — becomes an unhandled rejection: no success screen, no error message, the form just sits there. Only a network failure is handled (offline local save).
- **What should happen:** catch the error and show it in the form's error area (the pages already have error state for client-side validation), never leave the user guessing.
- **Severity:** P1 — silent failure on the three money-adjacent "sell" flows.

### P1-4 — A user-posted stay shows a fabricated ★5 (0 reviews) once approved — and inflates host "Avg rating"
- **Page/URL:** `/stays` (public list) and `/dashboard/host` (local; same code on live)
- **What I did:** posted a stay via API (then approved it via admin bulk to check the approved path). API row stores `rating: 0, reviews: 0`. But `src/app/stays/host/page.tsx` builds the local mirror with **`rating: 5`**, and the list pages merge with `mergeLocalApproved`, which **prefers the local copy** over the API row for the same id.
- **What happened (code-verified + API-verified):** the approved stay's API row is rating 0, yet in the poster's browser the public Stays list renders the local copy — `StayCard` shows "★ 5 (0)" with five red stars — and the host dashboard KPI computes "Avg rating" from the local copies, so a host with one brand-new unreviewed stay sees **Avg rating 5.0**. This directly contradicts the codebase's own rule ("No fake rating: user-posted listings stay unrated until reviewed" / "every figure is computed from real rows").
- **What should happen:** the local stay mirror must carry `rating: 0` (like properties/products, which have no rating in the local copy and correctly show "New"), or the merge must prefer the API row's rating.
- **Severity:** P1 — a fake 5-star rating shown to customers. Note: this only manifests in the poster's own browser (localStorage merge), so it was verified by tracing the merge + card rendering, not by a browser click.

### P1-5 — Property visit enquiries are not linked to the property
- **Page/URL:** `/properties/p1` → "Schedule a visit" form (local; same code on live)
- **What I did:** read `src/components/ContactForm.tsx` and `submitEnquiry` in `src/lib/api.ts`. The form posts `{ kind: 'visit', item: <title>, name, phone, date }` — **no `itemId`**. The API accepts `itemId` and validates it (my direct API test with `itemId: p1` returned 201 and stored the link).
- **What happened:** every visit request from a property page lands in the DB with only a title string ("Sunrise Heights 3 BHK"). Admin/dashboard cannot link it to the listing, cannot navigate to it, and two listings sharing a title are indistinguishable.
- **What should happen:** pass the property id through `ContactForm` and send `itemId`.
- **Severity:** P1 — the core "apply for a property" flow loses the link between enquiry and listing.

### P1-6 — Stay detail says "842 reviews" but lists 3
- **Page/URL:** `/stays/s1` (local; same on live)
- **What I did:** checked the rendered detail page and the reviews API. Header shows "★ 4.7 · **842 reviews**" (seed aggregate `s.reviews`). The Reviews section lists only the reviews that exist: 2 hardcoded seed quotes (Priya S., Rahul M.) + real API reviews (my test review made 3).
- **What happened:** a customer sees an "842 reviews" headline above a list of 3 reviews, and an average computed from those 3. Same shape on properties (seed `rating`/`views` aggregates vs the real review list). The `seedCount` prop is already deliberately ignored — but the headline count still comes from seed data.
- **What should happen:** either show the real review count in the header, or label the seed figure honestly (e.g. don't present a seed aggregate as the count of listed reviews).
- **Severity:** P1 — misleading social proof on the highest-traffic detail pages.

### P1-7 — Marketplace checkout blames "the orders service" for any 404
- **Page/URL:** `/marketplace/checkout` (local; same code on live)
- **What I did:** read the `placeOrder` error handling. Any `res.status === 404` is mapped to "Ordering is not available yet — the orders service is still being set up."
- **What happened (code-verified):** the orders API returns 404 with "Product not found: {id}" when a cart item was removed mid-checkout — a real, customer-fixable situation — and the UI tells the customer the whole ordering service isn't set up.
- **What should happen:** surface the server's error message for a missing product ("…is no longer listed") and reserve the "service not set up" text for an actual service failure.
- **Severity:** P1 — wrong diagnosis shown to the customer at the exact moment they lose a purchase.

### P1-8 — Property map marks the city centre, not the property; stays have no map at all
- **Page/URL:** `/properties/p1` (local + live, observed)
- **What I did:** opened the property detail map. It is an OpenStreetMap embed with `marker=19.076,72.8777` — **Mumbai city centre** — for "Sunrise Heights, Andheri West" (Andheri West is ~5 km away, ≈19.136, 72.833). The code confirms why: `CITY_COORDS[p.city]` — city-level coordinates only, no per-property location. The caption still reads "Map: © OpenStreetMap contributors — Andheri West, Mumbai", and the locality paragraph claims "schools, hospitals and markets within 2 km" for **every** property (identical boilerplate).
- **What happened:** the map looks like the exact location but isn't; a customer judging distance/neighbourhood from it is misled. Stays (`/stays/s1`) show no map at all.
- **What should happen:** either geocode the locality (or drop the marker to the locality), or label the map honestly as "city centre — exact location shared on enquiry". Deep map verification is another agent's job; this is the observed behaviour.
- **Severity:** P1 — location is the core of a property decision; the map misrepresents it.

## P2 (nits / degraded, not broken)

### P2-9 — Compare page has no navigation entry
- **Page/URL:** `/compare` (local + live, 200). Reachable only via the "Compare saved properties →" link at the bottom of `/wishlist`. No header, mobile-menu, footer or card link points to it, and there is no "add to compare" button anywhere — comparison is driven purely by saved properties + two dropdowns. A customer who hasn't saved two properties will never find it. Add a nav/footer link or a compare action on property cards.

### P2-10 — Chat seed threads contain canned "seller" replies
- **Page/URL:** `/chat` (local; same on live). Threads `c1–c3` ship with pre-written "them" messages ("Yes, bill and box both available.", "Visit possible this Saturday at 11 AM.", "Early check-in is confirmed."). They read as real replies from real sellers. Only a small "Demo chat — messages are saved on this device." line at the bottom discloses the demo. Either label the seed threads as examples or start them empty.

### P2-11 — Order confirmation promises an email that never comes
- **Page/URL:** `/marketplace/checkout` confirmation (local; same code on live). "Delivery details will be shared on {buyerEmail}." No email is ever sent (demo checkout, no mailer). Reword to "Your order code is … — keep it for your records" (the booking confirmation's "added to your dashboard" line is accurate and fine).

### P2-12 — Notification read state is device-local only
- **Page/URL:** `/notifications` + header bell (local; same code on live). "Mark all as read" writes ids to localStorage only; there is no API mark-read endpoint (`PATCH /api/notifications/[id]` is admin-only title/body edit). On a second device everything shows unread again, and the bell dot returns. Acceptable for a demo, but read state doesn't follow the user.

### P2-13 — Booking codes are client-generated with only 4 random digits
- **Page/URL:** `/stays/checkout` (local; same code on live). `code = 'BF-ST-' + random 1000–9999` — 9,000 possibilities — and the server dedupes by code, returning the **existing** booking (200) on collision. A collision would silently hand customer B customer A's booking. The server should mint the code (it already mints order codes server-side).

### P2-14 — Offer list React keys can collide
- **Page/URL:** `/marketplace/m1` (code-verified). Offers render with `key={o.productId + o.date}` — two offers on the same product on the same day share a key. Cosmetic; use the offer id.

### P2-15 — Host dashboard "Recent activity" can call a pending stay "Live" when offline
- **Page/URL:** `/dashboard/host` (code-verified). The activity row checks only `stayStatus(s.id).available === false` → "Paused", else "Your stay — Live", without checking `status === 'pending'`. The "My stays" section below correctly shows "Pending review". The pending case only reaches the row when the API is unreachable (local fallback), but the two sections then contradict each other.

## Not findings (checked, fine)

- **`/dashboard/buyer` → 404:** by design. Valid roles are `user / seller / host / builder / admin`; nothing links to `/buyer`.
- **Local dev first-hit 500s on `/properties/nope123` and `/stays/nope123`:** dev-server first-compile artifact only. Re-requests and fresh ids return 404 locally, and **live returns 404 correctly** for all unknown ids. Not a product bug.
- **Coupon `GET /api/coupons/BRIK10` → 405:** by design — validation is `GET /api/coupons?code=BRIK10` (200, `{valid:true, percentOff:10}`), which both checkouts use. The `[code]` route is PATCH-only (admin).
- **Auth "Send OTP" accepts any phone text and prints the demo code:** demo-only by design (code 123456 shown on screen).
- **Chat, demo sign-in, demo checkouts are local/demo-only:** clearly labelled in the UI ("Demo checkout — no payment is processed", "Demo sign-in — no real account is created").
- **Seed review quotes on stay detail (Priya S. / Rahul M.):** see P1-6 for the count mismatch; the quotes themselves are presented as part of the demo catalogue, same as seed listings.
- **`/search` vs `/search?q=mumbai` return byte-identical HTML on live:** expected — results are fetched client-side from `/api/search`; SSR shell is identical. Local dev showed a small diff from dev-mode payload noise.

## Live read-only check (no writes)

All 32 pages checked on https://brikflo-eight.vercel.app return **200** (`/`, `/properties`, `/properties/p1`, `/properties/post`, `/marketplace`, `/marketplace/m1`, `/marketplace/post`, `/marketplace/checkout`, `/stays`, `/stays/s1`, `/stays/host`, `/stays/checkout`, `/search`, `/search?q=mumbai`, `/blog`, `/blog/b1`, `/chat`, `/notifications`, `/wishlist`, `/compare`, `/dashboard/user|seller|host|builder|admin`, `/auth`, `/help`, `/about`, `/contact`, `/privacy`, `/terms`, `/admin`). Unknown ids (`/properties/nope123`, `/stays/nope123`, `/marketplace/nope123`, `/blog/nope123`) correctly return **404**. Live HTML sizes match local within ~1% (same build). Live `/api/properties` serves seed data; `/api/admin/stats` without header correctly returns 401. No submit was clicked on live.

## Prioritised list

**P0 (broken)**
1. Unauthenticated DELETE on `/api/properties|marketplace|stays|enquiries|offers/{id}` — anyone can delete any listing, enquiry or offer. (P0-1)

**P1 (confusing / degraded / misleading)**
2. Stays checkout nights-vs-dates mismatch: confirmation shows the edited nights/total while the server books the date-derived nights/total. (P1-2)
3. Post Property / Post Ad / Host-a-Stay: server rejection fails silently, no error shown. (P1-3)
4. User-posted stay shows fabricated ★5 (0 reviews) in the public list and "Avg rating 5.0" on the host dashboard. (P1-4)
5. Property visit enquiries carry no `itemId` — not linked to the property. (P1-5)
6. Stay detail headline "842 reviews" vs 3 reviews actually listed. (P1-6)
7. Marketplace checkout maps any 404 to "orders service is still being set up". (P1-7)
8. Property map marks the city centre, not the property (Andheri West listing pinned to Mumbai centre); stays have no map. (P1-8)

**P2 (nit)**
9. `/compare` has no nav entry — only reachable from `/wishlist`. (P2-9)
10. Chat seed threads contain canned "seller" replies that read as real. (P2-10)
11. Order confirmation promises delivery details by email; no email is sent. (P2-11)
12. Notification read state is device-local only. (P2-12)
13. Booking codes client-generated, 4 random digits, server dedupes by code (collision hands over another booking). (P2-13)
14. Offer list React keys collide for same product + same day. (P2-14)
15. Host dashboard activity row can call a pending stay "Live" when the API is unreachable. (P2-15)
