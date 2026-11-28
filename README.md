# Brikflo — Super-app (Properties · Marketplace · Stays)

Premium India-focused super-app. **Free to host, free to run:** Next.js + TypeScript + Tailwind, realistic mock data only, no backend, no database, no paid services. Saved items use the browser's localStorage.

## Run locally

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build check
npm start          # serve the production build
```

## Deploy for ₹0 — Vercel Hobby (free tier)

1. Push this folder to a **new GitHub repository** (public or private — both work on Hobby).
2. Go to [vercel.com](https://vercel.com) → **Add New → Project** → import that repo.
3. Accept the defaults (Framework: Next.js, Build Command: `next build`, Output: default). No environment variables are needed.
4. Click **Deploy**. You get a free `*.vercel.app` URL.
5. **Custom domain (optional, still free on Vercel):** in the Vercel project → Settings → Domains → add your domain, then add the DNS records Vercel shows at your registrar (an `A` record or a `CNAME`). The domain itself is the only thing that can ever cost money — the hosting stays free.

> Nothing here needs Render, a database, or any paid add-on. Do not add one unless a real backend is built later.

## What's inside

- **Home** — segment tabs (Properties / Marketplace / Stays), live search, stats, categories; Search jumps to the listing page with your query and city applied
- **Properties** — listing-type filter (Buy / Rent / PG / Plot / Commercial), filters (BHK, budget, furnishing, RERA, owner/agent/builder), sort, grid/list view, save-search, save, detail with gallery, EMI calculator (buy listings) or rent/PG summary, OpenStreetMap locality map, similar listings, schedule-visit / get-phone (saved to your dashboard enquiries)
- **Marketplace** — category filters, product detail, verified seller, chat, make-an-offer (saved to your dashboard), report ad, 4-step Post an Ad wizard with price suggestion — published ads appear in the marketplace and in the seller dashboard, stored on your device
- **Stays** — results/filters, stay detail with rooms, reviews, house rules, checkout with validated guest details, coupon `BRIK10` (10% off) and booking confirmation code — bookings are saved and shown in the user dashboard
- **Auth** — phone OTP demo (code `123456`), email+password demo, Google demo, 6 roles, KYC upload, profile-completion bar, forgot-password; sign-in persists on the device and the header shows My Dashboard
- **Dashboards** — `/dashboard/user`, `/dashboard/seller`, `/dashboard/host`, `/dashboard/builder`, `/dashboard/admin` (KPIs, charts, tables, leads pipeline, KYC/ticket actions; user/seller KPIs and activity read your real saved items, bookings, offers, enquiries and ads)
- **Shared** — wishlist (localStorage), compare (compares your saved properties, EMI computed live), notifications (mark all read), chat inbox (messages saved on device), help/FAQ, blog with full article pages, about, contact, terms, privacy, custom 404
- **Theme** — Red `#D92323`, white background, black `#0A0A0A` highlights. Responsive, mobile-first, semantic HTML with labels/aria.

## Demo data

Everything is mock data in `src/lib/data.ts` (15 properties, 12 products, 8 stays). No real money moves; checkout and payments are demonstrations. Your own ads, bookings, offers, enquiries, chat messages and sign-in are kept in the browser's localStorage (`src/lib/store.ts`).
