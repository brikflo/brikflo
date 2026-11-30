# Brikflo Round 4 — Wave 1: Builder / Agent-side audit

- **Date:** 30 Nov 2026, ~13:44–14:05 IST (server log times 08:16–08:24 UTC)
- **Scope:** builder/agent side end-to-end — post flows, manage listings, offers, bookings, messages, admin (all 18 tabs), dashboards, auth. Local write flows + live read-only checks.
- **Repo:** `~/workspace/brikflo-app` (Next.js 14, Neon Postgres). Local dev server on `http://localhost:3000`. Live: `https://brikflo-eight.vercel.app`.
- **Rules followed:** no code edited, nothing deleted from the repo, no POST/PUT/DELETE on the live site. All writes were local only.
- **Method note (important):** there is no live-browser access in this subagent session, so UI flows were verified by (a) exercising the exact API calls the UI makes, with the exact payload shapes the UI sends (`src/lib/api.ts`, post-form pages, dashboard, admin page source), and (b) HTTP 200 checks of every page. Buttons were traced to their handlers in source; I did not click them in a browser. Live checks were text fetches only (see "Live read-only" below).

## Environment caveats

1. **A dev server was already running on :3000** (PID 8123, started 08:14 today, before this task). My own `npm run dev` failed with EADDRINUSE; I used the already-running server, which compiles current code from disk. No code changed during the run, so results are valid for the current checkout.
2. **Another tester was using the same shared Neon DB concurrently.** During my run, foreign "R4 Test" rows kept appearing (property `up-051f6a2c…` "R4 Test 2BHK Rent", product `u-d1774780…` "R4 Test Wooden Chair", stay `us-6ec7b960…` "R4 Test Homestay", booking `BF-ST-NSH3KV` Casa Palmera ₹13,102, offer `of-7a963fb7…` on iPhone 13, 2 enquiries, 1 report, order `BF-OR-GHSZJ8`, contact `cm-02e4734a…`). I did **not** touch any of them. Baseline counts therefore cannot be restored exactly by me alone — see "Cleanup" below.
3. **Live `/admin` could not be fetched as text** — the fetch returned HTTP 403 (Vercel bot protection on the text crawler). That is a limitation of the check, **not** evidence the live admin page is broken; it needs a real browser check. Live post pages and dashboards were fetchable (below).

## Baseline (local, before my tests)

`GET /api/admin/stats` (admin header): properties 36 (36 live, 0 pending), products 30, stays 16, blog 6, bookings 0, offers 0, enquiries 0, reports 0 open, users 5, booking revenue ₹0, platform fee 0%.

## What I tested, step by step

### 1. Post a property — `POST /api/properties` (UI: `/properties/post`) — PASS
- Posted "R4 Test 2BHK Pune", Pune/Wakad, ₹75,00,000, 2 BHK, Apartment, Buy, RERA, Owner → 201, `status: pending`, `priceLabel: ₹75 L` (server-computed; my first expectation of "₹75.00 L" was wrong — the format is `₹75 L`).
- Pending property is **not** public: `GET /api/properties/<id>` → 404; visible to admin with `?status=all` → 200.
- Admin approve → 200, then public 200 and found in public search.
- Owner price edit (no admin header) ₹75L → ₹80L → 200, label recomputed to `₹80 L`.
- Admin hide → 200, public 404 again; admin re-approve → 200.
- Validation: price 0 → 400; bad `listingType` ("Castle") → 400; unknown `?budget=` → 400; `?status=all` without header → 401; wrong passcode → 401; stats without header → 401.
- Post form itself (`/properties/post`) renders 200 locally and live; client-side validation (title/locality/city/price/area) and server-error display are wired in source.

### 2. Post a marketplace product — `POST /api/marketplace` (UI: `/marketplace/post`) — PASS (with a tester-side correction)
- First attempt with `condition: "Like New"` → 400 `condition is invalid`. That was **my** payload error: the allow-list is `New`, `Used — Like New`, `Used — Good` (em dash), and the post form's select sends exactly those values. Retest with `Used — Like New` → 201 pending.
- Offer on the **pending** product → 400 `Product is not available for offers`. Admin approve → 200.
- Owner price edit (no header) 4500 → 4200 → 200; MRP edit 6000 → 5500 → 200. Status change without header → 401.
- Product DELETE removes the product; orphan offers/reports/reviews/enquiries are deleted in the same handler (source-verified; exercised via the offer cleanup below).

### 3. Offers — make / accept / decline / counter — PASS
On the approved test product (`u-14007209…`, "R4b Test Wooden Chair"):
- Offer ₹3,800 → 201 `Sent`. Counter without a counter price → 400. `Sent → Countered` (₹4,000) → 200, counter kept. Buyer accepts counter with `amount: 4000` → 200 `Accepted`, amount updated to 4000, counter still stored.
- `Accepted → Declined` → 400 `Cannot move an offer from Accepted to Declined` (terminal state enforced).
- Second offer `Sent → Accepted` → 200. Third offer `Sent → Declined` → 200. `GET /api/offers?productId=` lists all 3. Offer on missing product → 404.
- All 3 offers deleted via `DELETE /api/offers/:id` (no header needed) → 200.

### 4. Post a stay — `POST /api/stays` (UI: `/stays/host`) — PASS
- Posted "R4 Test Homestay" with 2 rooms (Deluxe 2500 / Family 4000) → 201 pending, 2 rooms returned, atomic insert.
- Admin approve → 200. Host toggle `available: false` → 200; back to `true` → 200.
- Stay with a `null` room entry → 400 (not 500).
- **Stay price edit propagates to ALL rooms (verified):** a second stay with rooms priced 2000/3500, PATCH price → 3000, both rooms became 3000 and stay price 3000. The dashboard's "rooms follow the stay price" notice is accurate.

### 5. Bookings — create / duplicate-code / cancel — PASS except P0 #1
- Booking on the test stay: Deluxe Room × 2 nights, coupon BRIK10 → 201. Server-side total verified by hand: 5000 − 500 (10%) + 540 (12% tax) + 0 (fee 0%) = **₹5,040** ✓. Coupon stored as `BRIK10`. Client-supplied `total` is ignored (server recomputes).
- Unknown room → 400; `checkOut <= checkIn` → 400; bad payment method ("Bitcoin") → 400.
- Cancel by booking code, no admin header → 200 `cancelled`. Cancelling an already-cancelled booking → 200 (idempotent). Cancelled booking appears in `?status=cancelled`.
- Admin `DELETE /api/bookings/:id` → 200 (used for cleanup).
- **P0 #1 — duplicate client code creates a second booking (see Findings).**

### 6. Marketplace order / checkout — `POST /api/orders` — PASS (totals), see P1 #3 for cancel
- Order for 2 × iPhone 13 (seed product m1, ₹32,999) with BRIK10 → 201, response key is `order` (not `item`). Server totals verified: subtotal 65,998 − 6,600 + 7,128 tax = **₹66,526** ✓. Code `BF-OR-DF72HR` ✓. Order unknown product → 400 `Product not found: nope`.
- Admin `GET /api/orders` lists it; without header → 401.
- **No cancel/delete endpoint for orders (P1 #3).**

### 7. Enquiries, reviews, reports, contact — PASS
- Enquiry (visit, property) → 201; `DELETE /api/enquiries/:id` (no header) → 200.
- Review with the correct fields (`name` + `text`, per `src/lib/store.ts` Review type) on seed property p1 → 201, listed on the item; admin `DELETE /api/reviews/:id` → 200. (My first attempt sent `author`/`body` and got 400 `name is required` — my payload error; the UI's `Reviews.tsx` sends the right shape.)
- Report (productId + title) on seed product m1 → 201 `open`; admin PATCH → `dismissed` → 200, then `actioned` → 200; admin DELETE → 200.
- Contact form POST → 201; admin GET lists it. No delete endpoint (read-only by design, stated in the UI).

### 8. Coupons — PASS (create / validate / edit / disable)
- `BRIK10` validates → 10%. Admin create `R4TEST20` 20% → 201; validates → 20%. Admin deactivate → 200; validates → invalid. (Admin edit of %/description is in the Coupons tab UI; PATCH endpoint verified for `active` — the same endpoint serves the edit form.)
- **No DELETE endpoint for coupons (P1 #5).** Deactivated test coupon removed by direct SQL (see Cleanup).

### 9. Notifications — PASS (broadcast / edit); read state is local-only (P1 #7)
- Admin broadcast → 201, appears in `GET /api/notifications`. Admin PATCH title → 200. PATCH `unread` → 400 `nothing to update (title or body)` — there is **no server mark-read field**; PATCH only edits title/body and requires the admin header.
- The `/notifications` page "Mark all as read" only writes `brikflo-read-notifs` in **localStorage** (plus in-memory state). It never touches the server, so read state does not sync across devices/browsers.

### 10. Settings + featured listings — PASS
- Admin PATCH `platformFeePercent` 0 → 3 → 200 and persisted; restored to 0 → 200. Out-of-range fees rejected: 31 → 400, −1 → 400 (`must be an integer 0–30`).
- Featured listings: PATCH `featuredListingIds: ["p1"]` → 200, persisted on GET, removed again → 200 `[]`.

### 11. Admin search, bulk actions, audit, users — PASS
- `GET /api/admin/search?q=R4 Test` (admin) → 200, finds the test property.
- Bulk hide property → 200 `affected: 1`; bulk approve → 200.
- Audit log lists the test actions (approve/hide/price/offer/booking…).
- Users: GET → 5 users; block `u-lead-1` (Aarav Mehta) → 200 `blocked`; unblock → 200 `active`.

### 12. Blog — PASS via API; no create UI, no delete endpoint (P1 #4, P1 #5)
- `POST /api/blog` (admin header) → 201, created **approved** (status `approved` straight away, unlike listings which start `pending`). Public GET → 200. Admin PATCH status → 200.
- `DELETE /api/blog/:id` → **405** (route has GET + PATCH only). Test post removed by direct SQL.

### 13. Auth (demo OTP) — PASS (source + page render)
- `/auth` renders 200. Phone OTP flow: "Send OTP" then verify; demo code `123456` is shown in the label and accepted; wrong code shows "Wrong code — please try again." Demo-only labelling is present. (Not clicked in a browser; verified from source + render.)

### 14. Chat — PASS with known limit (local-only, by design)
- `/chat` renders 200. Threads keyed by seller; `?seller=` opens the matching thread or creates one (source-verified, incl. the fix for never falling back to another seller's thread). Messages persist in localStorage only — **no chat backend exists** (stated in `src/lib/api.ts`). A message sent on one device never reaches the other party. Known/by-design, not a new bug, but it is the builder-side messaging story: chat is a local demo.

### 15. Page renders (local, HTTP status + no error markers)
All 200: `/`, `/properties`, `/properties/post`, `/properties/p1`, `/marketplace`, `/marketplace/post`, `/marketplace/m1`, `/stays`, `/stays/host`, `/stays/s1`, `/admin`, `/dashboard/user`, `/dashboard/seller`, `/dashboard/host`, `/dashboard/builder`, `/dashboard/admin`, `/chat`, `/auth`, `/search`, `/blog`, `/contact`, `/notifications`, `/wishlist`, `/compare`, `/help`, `/about`, `/privacy`, `/terms`.
- `/dashboard/owner` and `/dashboard/buyer` → **404** (unknown roles; the page calls `notFound()` for roles outside user/seller/host/builder/admin). **No link anywhere in the app points to them** (all dashboard links use user/seller/host/builder/admin), so this is an invalid-URL 404, not a dead link. Noted as P2 for completeness.

## Admin tabs — all 18 verified

Tab source is `src/app/admin/page.tsx` (`TABS` array, line 21); each tab's actions below were verified by API test, source trace, or both. The `/admin` page is a client component behind the passcode gate, so tab rendering itself was verified from source, not by clicking in a browser.

| # | Tab | Verdict |
|---|-----|---------|
| 1 | Overview | PASS — real KPIs, live-listings chart, booking revenue / accepted-offer value / top city / top category / conversion from `stats`, latest activity, pending-review shortcut, platform health, quick actions. |
| 2 | Analytics | PASS — revenue, accepted-offer value, confirmed bookings, conversion; 14-day bookings/revenue charts from real rows; top cities/categories/stay-cities. Honest empty state when the API is unreachable. |
| 3 | Approvals | PASS — pending properties/products/stays with Preview (`?status=all&preview=1`), Approve, Reject (confirm dialog). Approve/reject exercised via API. |
| 4 | Properties | PASS — table + CSV export + bulk Hide/Show/Approve/Reject/Delete (bulk hide/approve exercised). Row Hide/Show/Delete via `patchListingStatus`/`deleteListing` (API-verified). |
| 5 | Marketplace | PASS — same table/bulk/CSV pattern as Properties; price+MRP owner-edit verified via API. |
| 6 | Stays | PASS — same pattern; approve/hide/price/available verified via API. |
| 7 | Bookings | PASS — table + CSV export (includes guest email/phone, coupon, status); Cancel button calls `cancelBooking` (API-verified, incl. idempotent re-cancel). |
| 8 | Orders | **PARTIAL — P1 #3.** Table + CSV export work and the test order appeared. But there is **no action column at all**: no cancel, no delete, no status change — and no `PATCH`/`DELETE /api/orders/:id` endpoint exists. The "Cancelled" badge can never be reached. |
| 9 | Offers & Enquiries | PASS — offers table (Remove → `DELETE /api/offers/:id`, verified) and enquiries table (Remove → `DELETE /api/enquiries/:id`, verified). Note: this tab only *removes* offers; Accept/Decline/Counter live on the seller dashboard (verified there via API). |
| 10 | Reports | PASS — Dismiss report / Hide listing / Remove listing buttons, all wired to `patchReport` + `patchListingStatus`/`deleteListing` (API-verified: dismiss → actioned). |
| 11 | Reviews | PASS — all-reviews table, Delete → `DELETE /api/reviews/:id` (verified). UI honestly states there is no hide option (no hide endpoint for reviews). |
| 12 | Messages | PASS (read-only) — contact messages table; UI states "Read-only — there is no delete endpoint for messages." No action exists. By design, but see P2 #8. |
| 13 | Blog | **PARTIAL — P1 #4, P1 #5.** Hide/Show works (PATCH status, verified). But there is **no "New post" form anywhere** (no UI calls `POST /api/blog`), and **no delete** (405). Admin can only hide/show the 6 seed posts. |
| 14 | Users | PASS — Block/Unblock verified via API; CSV export present. When the API is unreachable the tab falls back to a demo LEADS table (labelled "Demo data" in the UI). |
| 15 | Coupons | PASS (create/edit/enable/disable) — create form + edit %/description + Disable/Enable all wired to `POST /api/coupons` / `PATCH /api/coupons/:code` (create/deactivate verified). **No delete** (405, P1 #5). Usage counts come from DB bookings. |
| 16 | Notifications | PASS — broadcast form (verified) + recent-notices list. No delete button in the UI (endpoint exists, admin-gated; verified DELETE works). |
| 17 | Settings | PASS — platform fee (0–30 enforced, verified), maintenance banner, featured listings add/remove (verified, incl. persistence). |
| 18 | Audit | PASS — filterable table of real audit rows (my test actions appear); read-only, no actions needed. |

## Dashboards — per role
- **Seller (`/dashboard/seller`)** — price edit (verified), offer Accept/Decline/Counter (verified via API), withdraw offer, delete enquiry, remove listing. **BUT "Pause ad" and "Resume (re-review)" are broken for sellers — P0 #2.**
- **Host (`/dashboard/host`)** — stay price edit (verified, rooms follow), Pause/Resume bookings via `available` toggle (verified), Remove stay (verified), cancel booking (verified).
- **Builder (`/dashboard/builder`)** — **"My properties" is a read-only list (P1 #6):** no price edit, no pause, no remove for properties. A property owner cannot manage their own listing from the dashboard at all.
- **User (`/dashboard/user`)** — bookings with Cancel (verified via API), offers with Withdraw, enquiries with Delete (all wired; cancel/withdraw/delete verified via API).
- **Admin (`/dashboard/admin`)** — counts by segment + link to `/admin`; no actions (by design — moderation lives in `/admin`).

## Live read-only checks (text fetch, no writes)
- `/` — renders: hero, featured homes, marketplace, stays, blog, footer. Stats band reads `0, Live listings, 0, Cities…` in the static snapshot — that is the count-up animation starting at 0 (known, not a bug).
- `/properties/post` — renders full form (title, listing type, property type, city, locality, BHK, baths, area, furnishing, price, listed-by, RERA, amenities, description, photo ≤1 MB).
- `/stays/host` — renders full form (name, city, area, stay type, price/night, room name, sleeps, amenities, description, photo ≤1 MB).
- `/marketplace/post` — renders only "Choose a category" in the text fetch; the rest of the form is client-rendered behind the category picker, so the live form could not be confirmed by text fetch (local render is 200 and the form source is fine).
- `/dashboard/seller` — renders shell + role switcher + "Loading dashboard…" (client-side data load; text fetch cannot confirm the loaded state).
- `/admin` — **not verifiable by text fetch**: HTTP 403 from Vercel bot protection on the crawler. Needs a real browser check; do not treat the 403 as an app bug.

## Findings

### P0 (broken)
1. **Duplicate stay booking: same client code books twice.** `POST /api/bookings` is documented (route comment) as "A duplicate client `code` returns the existing booking (200) instead of minting a second one" — but it never does. The handler looks up `WHERE code = <client code>`, then inserts with a **fresh server-generated code** (`randomCode('BF-ST-')`, 6 chars) and never stores the client code. The stays checkout page (`src/app/stays/checkout/page.tsx:66`) generates a client code (`'BF-ST-' + 4 digits`) and sends it, so the lookup can never match a stored row.
   - Repro (local): same body twice, `code: "BF-ST-R42T99"`, stay s1 Casa Palmera Resort, Deluxe Garden Room, 1 night, 2026-12-10→11 → first 201 `BF-ST-R5U862`, second **201 `BF-ST-EME2GE`** (expected 200 with the same code). Both confirmed; a third unrelated booking (`BF-ST-NSH3KV`, the concurrent tester's) was also on the stay, so the dedupe list showed 3 confirmed bookings for what should have been 1. Same failure in run 1 with code `R4TEST01` (bookings `BF-ST-QJQS4X` then `BF-ST-DEVBN7`).
   - Impact: double-click / retry / double-submit on stay checkout creates two confirmed bookings (and, once real payments exist, two charges). Fix: store the client-supplied code when present (and validate its shape), or dedupe on (stayId, room, checkIn, guestEmail) — and make the checkout reuse the returned server code on retry.
2. **Seller dashboard "Pause ad" / "Resume (re-review)" always fail for sellers.** `src/app/dashboard/[role]/page.tsx:551,553` calls `patchListingStatus('product', id, 'hidden'|'pending')`, which sends `{status}` in the body. `PATCH /api/marketplace/:id` requires the `x-admin-passcode` header for **any** status change, and `adminHeaders()` is empty for a normal signed-in seller (passcode only exists in sessionStorage after an admin sign-in on `/admin`). Verified: `PATCH /api/marketplace/<id> {"status":"hidden"}` without header → **401 `admin required`**. The seller sees two buttons that promise an action they cannot perform; the click surfaces "Failed: admin required". Fix: either add an owner-scoped pause/resume (seller may hide/resubmit *their own* ad, e.g. via an `available`-style flag like stays have) or remove the buttons and route sellers to ask an admin. Note the host dashboard does this correctly (Pause/Resume via the open `available` flag).

### P1 (confusing / degraded)
3. **Marketplace orders can never be cancelled.** There is no `PATCH`/`DELETE /api/orders/:id` route at all (`DELETE /api/orders/whatever` → 404; `src/app/api/orders/` has only `route.ts`), and the admin Orders tab has no action column. The tab renders a "Cancelled" badge for `status === 'cancelled'`, but nothing in the system can ever set that status. An admin who needs to cancel/refund an order has no path except direct SQL. (Audit notes already record "Orders have no DELETE/PATCH endpoint (by design)" — but the UI still displays an unreachable Cancelled state, and the Orders tab is the only admin tab with zero actions.)
4. **No way to create a blog post from the UI.** `POST /api/blog` exists and works (admin header → 201), but nothing in `src/app` or `src/components` calls it, and the admin Blog tab has no create form — only Hide/Show on the 6 seed posts. Admin cannot publish a post without curl/SQL.
5. **No DELETE for blog posts or coupons — create-only admin.** `DELETE /api/blog/:id` → 405 (route has GET + PATCH only); `DELETE /api/coupons/R4TEST20` → 405 `Method not allowed. Allowed: PATCH`. Admin can create a coupon or post but never remove it — only deactivate (coupons) or hide (blog). My test blog post and coupon could only be removed by direct SQL. (Contact messages are also delete-less, but that is disclosed in the UI as read-only by design — see P2 #8.)
6. **Builder dashboard "My properties" has no manage actions.** Unlike seller (price/pause/remove) and host (price/pause/remove), the builder's property list is badges only. A property owner cannot edit price, pause, or remove their own listing; every change needs an admin. (The underlying endpoints exist — property price edit works without a header, DELETE is open — only the UI is missing.)
7. **Notification read state is localStorage-only; there is no server mark-read.** `PATCH /api/notifications/:id` only edits title/body and requires admin. The `/notifications` "Mark all as read" writes `brikflo-read-notifs` locally, so the header bell dot re-lights on another device or after storage is cleared, and "unread" never clears server-side.

### P2 (nits)
8. **Contact messages: read-only with no delete.** Disclosed in the UI ("Read-only — there is no delete endpoint for messages") and recorded as by design; still leaves spam/test messages permanently in the Messages tab (my test message needed SQL to remove).
9. **`/dashboard/owner` and `/dashboard/buyer` → 404.** Valid roles are user/seller/host/builder/admin only; no in-app link points to owner/buyer, so this is only reachable by typing the URL. Consider redirecting unknown roles to `/dashboard/user` instead of a bare 404.
10. **Stale comment in `src/lib/api.ts` (`patchProduct`).** It still says "`/api/marketplace/[id]` PATCH currently accepts status only — a price-only PATCH returns 400 until the server accepts price" — that was fixed in Round 3; price/mrp owner-edit works (verified). Comment should be updated so the next reader does not "fix" it back.
11. **Users tab falls back to demo LEADS when the API is unreachable.** The fallback table is labelled "Demo data" in the UI, so it is disclosed — but an admin on a flaky connection could mistake demo names for real users. Low risk while the API is up.
12. **Live verification gaps (not app bugs).** Live `/admin` (403 to the text crawler), the client-rendered parts of `/marketplace/post` (category-gated form) and `/dashboard/*` ("Loading dashboard…" in the static fetch) still need a real browser check.
13. **Reviews tab: delete-only moderation.** Stated honestly in the UI ("There is no hide option (no hide endpoint exists for reviews)"). A hide option would let admins temporarily pull an abusive review without deleting it.

## What passed (short)
- Post property / product / stay → pending → admin approve → public, hide → 404, re-approve; owner price edits (property, product+MRP, stay with rooms following); stay available toggle.
- Offers full state machine incl. counter-kept-on-accept and terminal-state rejection; offers blocked on pending products; review/report/enquiry create + admin moderate/delete.
- Booking server-side totals + coupon + tax, validation errors (room, dates, method), cancel + idempotent re-cancel.
- Order server-side totals from DB prices + coupon + tax; order code `BF-OR-` prefix.
- Coupons create/validate/deactivate; notifications broadcast/edit; settings fee bounds (0–30) + featured add/remove with persistence; admin search; bulk hide/approve; audit log; user block/unblock.
- All 18 admin tabs load (source-verified) with working actions except the gaps in P0/P1 above; all 27 local pages render 200 with no error markers; live home + both post pages render.

## Cleanup (local DB)
- **My test rows — all removed.** Run 1: property `up-c2553a20…`, stay `us-63602aad…`, booking `bk-f35d823e…` (BF-ST-QJQS4X) and its duplicate `bk-50b9e064…` (BF-ST-DEVBN7), via API DELETE. Run 2: product `u-14007209…`, offers `of-2a259f35…`/`of-98ad3c65…`/`of-e7893ca6…`, bookings `bk-668497ba…` (BF-ST-R5U862) + `bk-68dcb5a9…` (BF-ST-EME2GE), review `rv-38e16f6e…`, report `rp-22c415d3…`, notification `n-ef6d3de5…`, via API DELETE. Run 3: stay `us-aff2b42d…` via API DELETE. Order `or-d75b12e5…` (BF-OR-DF72HR), blog `b-8d66c885…`, coupon `R4TEST20`, contact `cm-3b205243…` have **no DELETE endpoint** (finding P1 #5 / P2 #8), so they were removed by direct SQL against Neon (verified gone: orders/blog/coupons/contact contain only seed rows + the other tester's rows).
- **Remaining non-seed rows are the concurrent tester's, not mine — left untouched:** property `up-051f6a2c…`, product `u-d1774780…`, stay `us-6ec7b960…` (now live), booking(s) incl. `BF-ST-NSH3KV` (₹13,102, revenue grew to ₹27,660 by end of run), offer `of-7a963fb7…`, 2 enquiries, report `rp-7e2ccc7a…`, order `or-3e74601c…` (BF-OR-GHSZJ8), contact `cm-02e4734a…`. Final local counts at end of run: properties 37 (36 seed + 1 theirs), products 31, stays 17, blog 6, bookings 2, offers 1, enquiries 2, reports 1 open — all deltas vs. the 36/30/16/6 baseline belong to the other tester.
- No repo files were modified (`git status` clean apart from this findings directory). The temporary SQL scripts lived in `/tmp` (and one briefly copied into the repo, then deleted).

## Prioritised list
- **P0:** (1) duplicate booking on repeated client code — dead idempotency in `POST /api/bookings`; (2) seller dashboard Pause ad / Resume buttons always 401 for sellers.
- **P1:** (3) orders can never be cancelled (no endpoint, no admin action, unreachable Cancelled state); (4) no blog-create UI; (5) no DELETE for blog posts / coupons; (6) builder dashboard My properties is read-only; (7) notification read state is localStorage-only, no server mark-read.
- **P2:** (8) contact messages undeletable; (9) `/dashboard/owner` & `/dashboard/buyer` 404 on typed URLs; (10) stale `patchProduct` comment in `src/lib/api.ts`; (11) Users tab demo-LEADS fallback when API is down; (12) live `/admin`, `/marketplace/post` form, and dashboard loaded states still need a real-browser check; (13) reviews have delete-only moderation, no hide.
