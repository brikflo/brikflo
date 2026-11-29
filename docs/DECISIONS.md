# Brikflo — decisions log

Routine decisions, newest first. (Phase 1 backend: 30 Nov 2026.)

## 2026-11-30 — Phase 1 backend (Neon Postgres + REST API + frontend migration)

- **Database: Neon Postgres, resource `brikflo-db` (Free plan), already provisioned — not recreated.** Tables in `src/lib/schema.sql`, seeded by `scripts/seed.ts` (`npm run seed`, via `tsx`). Seed verified: 36 properties, 30 products, 16 stays, 32 rooms, 6 blog posts, 1 coupon (BRIK10, 10%), 1 settings row, 4 notifications, 5 users.
- **Text ids, not UUIDs.** Seed ids (`p1`, `m1`, `s1`, `b1`) are kept so every frontend link keeps working. New rows get prefixed ids (`up-…`, `u-…`, `us-…`, `bk-…`, `of-…`, `rv-…`, `rp-…`, `en-…`, `al-…`, `n-…`).
- **Connection string: prefer `DATABASE_URL_UNPOOLED`.** The pooled `DATABASE_URL` hangs from this sandbox (verified 30 Nov 2026: first query stalls past 90s, while the unpooled URL answers in ~1s and a bare HTTPS GET to the pooler host answers 400 immediately). Vercel injects both vars, so the preference is safe in production too. `src/lib/db.ts` falls back through `POSTGRES_URL_NON_POOLING` → `DATABASE_URL` → `POSTGRES_URL`.
- **`.env.local` values are double-quoted** — the seed script and any env loader must strip surrounding quotes before use, or the Neon driver rejects the URL.
- **Listing status `pending` stays publicly visible in Phase 1.** New user posts are stored as `pending` (so the admin phase can build an approval queue), but list endpoints only exclude `hidden`/`rejected` — otherwise posting would silently disappear from the site and break the existing "your listing is live" UX. Admin phase to gate visibility on approval if Prince wants it.
- **Stays have both `status` (moderation) and `available` (host pause).** Host pause/resume toggles `available` only; admin hide sets `status='hidden'`. Host price change also updates the first room's price (matches the old dashboard behaviour that rooms follow the first room).
- **Users seeded from the demo lead names (`LEADS` in `data.ts`).** They are demo names, not real accounts — they give the admin Users tab real rows to block/unblock. No auth endpoints in Phase 1; the auth page stays demo/local.
- **Chat stays local-only.** No chat API in Phase 1; threads live in localStorage only (noted in `store.ts`). Saved/wishlist items also stay local.
- **localStorage is now the OFFLINE FALLBACK only.** Reads try `/api/*` first and fall back to seed data + store when the API is unreachable; writes try the API first, mirror into the store, and land store-only when offline (`{ offline: true }`).
- **No admin auth beyond the existing `admin123` passcode gate.** Real admin auth is an admin-phase decision; the passcode still only guards the panel in the browser.
- **Photos stay data URLs (≤1 MB)** stored as text in the DB — no storage service added.
- **Seed is idempotent** (`ON CONFLICT DO NOTHING`, re-runnable). The Neon HTTP driver takes one statement per call, so the seed splits `schema.sql` on `;` + newline.
- **Booking revenue in admin stats** = sum of `total` over confirmed bookings; accepted-offer value = sum of `amount` over accepted offers. No payment is processed (demo checkout).
- **Audit log** records admin actions (hide/show/delete/cancel/block/settings/coupon) via a best-effort `logAudit()` that never fails the request it records. The admin Overview shows the latest entries.
