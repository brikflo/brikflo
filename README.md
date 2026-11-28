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

- **Home** — segment tabs (Properties / Marketplace / Stays), live search, stats, categories
- **Properties** — filters (BHK, budget, furnishing, RERA, owner/agent/builder), sort, save, detail with gallery, EMI calculator, locality, similar listings, schedule-visit / get-phone
- **Marketplace** — category filters, product detail, verified seller, chat, make-an-offer, report ad, 4-step Post an Ad wizard with price suggestion
- **Stays** — results/filters, stay detail with rooms, reviews, house rules, checkout with coupon `BRIK10` (10% off) and booking confirmation code
- **Auth** — phone OTP demo (code `123456`), email+password demo, Google demo, 6 roles, KYC upload, profile-completion bar, forgot-password
- **Dashboards** — `/dashboard/user`, `/dashboard/seller`, `/dashboard/host`, `/dashboard/builder`, `/dashboard/admin` (KPIs, charts, tables, leads pipeline, KYC/ticket actions)
- **Shared** — wishlist (localStorage), compare, notifications, chat inbox, help/FAQ, blog, about, contact, terms, privacy, custom 404
- **Theme** — Red `#D92323`, white background, black `#0A0A0A` highlights. Responsive, mobile-first, semantic HTML with labels/aria.

## Demo data

Everything is mock data in `src/lib/data.ts` (12 properties, 12 products, 8 stays). No real money moves; checkout and payments are demonstrations.
