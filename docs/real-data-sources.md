# Real data sources for Brikflo

How Brikflo gets REAL property data without scraping portals and without
paying. Written 30 Nov 2026 by Worker 3 (external APIs). All prices,
coverage figures and signup steps were read from the providers' own pages
on 30 Nov 2026 — see the source links under each entry.

## The rule

- **Allowed:** public government data (state RERA registers) and data the
  user posts himself. RERA data is public record.
- **Not allowed:** copying listings, photos or descriptions from
  MagicBricks / 99acres / Housing.com or any other portal — even through a
  third-party API that serves those listings. That is why Scrappa (below)
  is NOT a listing-import source for Brikflo, whatever its free tier offers.
- **Never invent** prices, photos, ratings or availability. A verified
  project shows exactly what the register publishes — nothing more.

## Budget (whole feature)

| Source | Free allowance | Cost after free |
| --- | --- | --- |
| IndiaPropertyRegister RERA API | ₹50 credit ≈ **125 calls** | ₹0.40/call, top-ups ₹500/₹5,000/₹50,000 + 18% GST — **do not top up without Prince's word** |
| Scrappa MagicBricks API | 500 credits/month | $0.20–$0.30 per 1,000 requests — **do not buy** |
| data.gov.in | — (no usable dataset found) | — |
| State RERA portals (Worker 1) | Free lists where they exist | — |

**The 125-call maths matters:** one list page = 50 projects, so the whole
free credit covers at most **6,250 projects — ~3.7% of the 1,69,202**
the RERA API holds. Full-state sync is only realistic for the smallest
states. Maharashtra alone would need 1,010 calls. See "How the credit is
spent" below.

---

## 1. IndiaPropertyRegister — RERA Verification API ✅ IN USE

- **Docs:** https://indiapropertyregister.com/api/rera-verification-api
- **OpenAPI spec:** https://indiapropertyregister.com/api/v1/openapi.json
- **Signup:** https://indiapropertyregister.com/signup
- **Cost:** ₹0.40 per successful call (HTTP 200 — including a 200 with an
  empty list). Errors, 404 not-found lookups and refused calls are free.
  New accounts get ₹50 free credit (~125 calls), **no card required**.
  HTTP 402 = wallet empty. Top-ups are ₹500 / ₹5,000 / ₹50,000 + 18% GST;
  there is no subscription.
- **Auth:** `Authorization: Bearer <key>` (or `X-API-Key` header). Key from
  env var `INDIA_PROPERTY_REGISTER_KEY` — never hardcoded, never logged.
- **Licence:** own business use (commercial included) and showing
  individual records to users are allowed; resale, redistribution,
  competing databases and AI training need written permission. So Brikflo
  may store RERA records and show them next to a listing, but must not
  republish the register wholesale.

### Coverage — 1,69,202 projects across 23 states/UTs (provider page, 30 Nov 2026)

| State | Projects | Full-sync cost (50/page) |
| --- | --- | --- |
| Maharashtra | 50,488 | 1,010 calls — never |
| Tamil Nadu | 37,117 | 743 — never |
| Gujarat | 17,634 | 353 — never |
| Telangana | 11,431 | 229 — never |
| Karnataka | 9,021 | 181 — never |
| Andhra Pradesh | 7,182 | 144 — never |
| West Bengal | 6,224 | 125 — never (whole budget) |
| Madhya Pradesh | 5,478 | 110 — never |
| Rajasthan | 5,403 | 109 — never |
| Uttar Pradesh | 3,864 | 78 — no |
| Chhattisgarh | 2,222 | 45 |
| Haryana | 2,191 | 44 |
| Punjab | 2,107 | 43 |
| Bihar | 2,029 | 41 |
| Kerala | 1,686 | 34 |
| Odisha | 1,603 | 33 |
| Assam | 1,317 | 27 |
| Jharkhand | 1,180 | 24 |
| Uttarakhand | 698 | 14 ✅ |
| Himachal Pradesh | 284 | 6 ✅ |
| Goa | 35 | 1 ✅ |
| Jammu & Kashmir | 6 | 1 ✅ |
| Meghalaya | 2 | 1 ✅ |

**Delhi is NOT covered** by this API (nor is Andaman & Nicobar, Arunachal
Pradesh, Chandigarh, Dadra & Nagar Haveli, Daman & Diu, Ladakh,
Lakshadweep, Manipur, Mizoram, Nagaland, Puducherry, Sikkim, Tripura).
Delhi verification needs another route — Worker 1's gap list decides.

### Endpoints used

| Endpoint | Returns |
| --- | --- |
| `GET /api/v1/rera/projects?state={lgd}&page={n}` | 50 projects/page, newest first; `page, page_size, has_more`. Also accepts `district={lgd}` and `pincode={6-digit}` filters — the pincode filter is the cheap metro shortcut (1 call = newest 50 in that pincode). |
| `GET /api/v1/rera/project?state={lgd}&reg_no={reg_no}` | One project: reg no, name, promoter, status, dates, address, survey numbers, `unit_inventory[]` (kind, type, units, booked, min/max area), builder court cases, `read_on`, source `url`. |
| `GET /api/v1/states` | All states with LGD codes and counts. NOT marked free — treat as billable (1 call, used once to verify the built-in LGD table). |
| `GET /api/v1/account` | Wallet balance, price per call, calls remaining. Marked **(free)** in the spec — the sync reconciles its local counter against it. |
| `GET /api/v1/account/usage` | Recent calls with what each was billed. Also marked (free). |

List row fields: `reg_no, name, promoter, status, registered_on,
completion_date, locality, district, state, units`. No prices, no photos,
no contact details — RERA filings do not carry them, and none are invented.

### How the credit is spent

The credit is used **only for states/metros with no free RERA list**
(Worker 1 is hunting the free state lists; gaps will be states whose
portals offer no free list). Recommended order, smallest first:

1. Goa (1 call) + Meghalaya (1) + Jammu & Kashmir (1) + Himachal Pradesh
   (6) + Uttarakhand (14) = **23 calls for 1,023 projects**.
2. Then Jharkhand (24) + Assam (27) = 51 more calls, 2,497 projects —
   running total 74 calls.
3. Then Odisha (33) = 107 calls total, 5,123 projects. **Stop here.**
4. Keep ~18 calls in reserve for single-project verifications
   (`--verify-reg`) on big-state listings.

For big-state metros (Mumbai, Pune, Bengaluru, Chennai, Ahmedabad…):
never page the state — verify individual RERA numbers (1 call each) or
fetch one pincode page (1 call per 50 newest in that pincode).

### Status in this build — 30 Nov 2026

- **No account exists yet. No key. Zero credit spent.** Signup needs a
  browser form (email → verify → dashboard → API key); there is no
  programmatic signup endpoint in the docs, so no signup was attempted
  and no credentials were invented.
- **Signup steps for Prince (free, no card):**
  1. Open https://indiapropertyregister.com/signup, sign up with an email.
  2. Verify the email if asked.
  3. Dashboard shows the API key and the ₹50 free credit.
  4. Put the key in `.env.local` as `INDIA_PROPERTY_REGISTER_KEY=<key>`
     (never in chat, never committed) — or hand it to Muse to store.
  5. Run `npx tsx scripts/rera-sync.ts --verify-codes` (1 call — checks
     the built-in LGD table against the provider), then
     `npx tsx scripts/rera-sync.ts --states "Goa"` to spend the first
     real call.
- **Code:** `src/lib/reraApi.ts` (client, LGD table, `CreditBudget` hard
  stop at 125 calls) and `scripts/rera-sync.ts` (paged sync with resume,
  `ON CONFLICT (state_lgd, reg_no)` upsert into `verified_projects`,
  ledger in `rera_sync_state`). Only Maharashtra's LGD code (27) is
  confirmed against the provider's own docs; the other codes are standard
  LGD codes and are verified against `GET /states` on first run.
- **Caveat:** the provider's counts move (Maharashtra showed 50,418 in
  the task brief vs 50,488 on the live page today; West Bengal 6,197 vs
  6,224; UP 3,862 vs 3,864) — registrations land daily, so treat counts
  as approximate.

---

## 2. Scrappa — MagicBricks API ⚠️ NOT VIABLE as a listing source

- **Docs:** https://scrappa.co/apis/magicbricks-api
- **Auth docs:** https://www.scrappa.co/docs/authentication
- **Cost:** **500 free credits/month, no card.** After that 1 credit per
  successful request ≈ **$0.20–$0.30 per 1,000 requests** (credit packs
  from $10). Failed requests are never charged.
- **Auth:** `X-API-KEY` header. Key is shown **once** on creation — copy
  it from the reveal screen before confirming it is saved.
- **What it returns (structured JSON):** property search (buy/rent, up to
  150/page) with numeric rupee price, carpet/covered area, BHK, baths,
  floor, furnishing, possession, property type, locality, city, image
  gallery; listing detail adds coordinates, transaction type and the
  public web URL; project search/detail adds unit pricing per BHK,
  developer, RERA link, possession date and ratings; price trends at city,
  locality and project level (₹/sq.ft). **Contact and phone fields are
  never returned** (the contact reveal is the platform paywall boundary).
- **Affiliation:** Scrappa states it is **not affiliated with or endorsed
  by MagicBricks** — it serves structured JSON from public MagicBricks
  listings through a Scrappa key.

### Test verdict — NOT TESTED (blocked on signup, by design)

No live test was run: obtaining a key needs a browser signup (create a
free account at scrappa.co → verify email → Dashboard → API Keys →
create key), and there is no programmatic signup endpoint. No account
was created, no credentials invented, no credits spent. The response
shape above is from the provider's docs only, not a live call.

### Viability verdict — NOT viable for Brikflo listings

1. **It serves scraped portal listings.** Importing those listings
   (titles, photos, prices, descriptions) into Brikflo would be copying
   MagicBricks listings — exactly what the project honesty rules forbid.
   The API wrapper does not change that.
2. **No contact fields** — listings imported this way could never be
   contacted or transacted through Brikflo anyway.
3. **Third-party scraper, no affiliation** — the data's continued
   availability and its terms depend on MagicBricks tolerating Scrappa.
4. **Cost after free tier is tiny ($0.20/1k) but irrelevant** — the
   blocker is provenance, not price.

**Later-phase possibility (needs Prince's explicit call):** the aggregate
**price-trends endpoints only** (city/locality ₹/sq.ft series) as a market
indicator — aggregates, not listings. Even that should be weighed against
the free, official alternatives (RERA data + Worker 1's state lists)
before any signup.

**Signup steps if Prince ever wants it:** sign up free at scrappa.co →
verify email → Dashboard → API Keys → create a key → copy it from the
one-time reveal screen → store as `SCRAPPA_API_KEY` in `.env.local`.
Then a small sample (a handful of requests: `/api/magicbricks/v1/cities`
then one `/api/magicbricks/v1/search`) can verify the shape before any
further use. **Do not bulk-import from it. Do not buy credits.**

---

## 3. data.gov.in — no usable RERA dataset ❌

- **Checked:** public catalog search for RERA / real-estate project
  datasets (30 Nov 2026). A direct fetch of the data.gov.in search page
  failed at the network level, so this verdict rests on catalog search
  results.
- **Verdict:** no data.gov.in dataset of RERA-registered projects (or any
  live property-listing feed) surfaced. What exists nearby:
  - **data.opencity.in** (OpenCity CKAN, not data.gov.in) lists a
    "Karnataka RERA Projects" CSV — one state, static file, worth a look
    only if Karnataka's free list is missing.
  - **Indiastat** publishes state-wise *counts* of RERA-registered
    projects/agents/cases (aggregates as of Mar 2025) — statistics, not
    project records; paid source.
  - Third-party aggregators (reale.in — 8 states, weekly reads; 
    rerainspector.com — 24 states search, free to search) re-read the
    same state portals Worker 1 is already hunting; they add no free
    bulk source and are not official.
- **Conclusion:** data.gov.in is a dead end for this feature. The free
  path stays: state RERA portals (Worker 1) + IndiaPropertyRegister
  free credit for the gaps.

---

## 4. State RERA portals (free lists) — Worker 1

Worker 1 owns the hunt for free, downloadable project lists on the state
RERA portals themselves. Where a free list exists, it beats the paid API
(no credit spent). The IndiaPropertyRegister credit is reserved strictly
for the states/metros where no free list exists. Cross-reference the gap
list with the coverage table in §1 before spending a single call.

---

## 5. More state RERA lists — Haryana + Gujarat (2 Dec 2026) ✅ IN USE

Two more states' RERA registers imported 2 Dec 2026 via
`scripts/rera-import.ts` (branch `feature/more-rera-states`, merged to
main). Total `verified_projects` went 51,735 → **52,516**.

### 5a. Haryana — HRERA Gurugram registered-projects list (748 rows)

- **Source:** Haryana Real Estate Regulatory Authority (HRERA), Gurugram
  bench — the authority's own public "Registered Projects" list.
- **URL:** https://haryanarera.gov.in/admincontrol/registered_projects/2
  (no login, no CAPTCHA; full table on one page).
- **Licence:** public government record — the register is published by
  the authority for public consultation. No licence text is stated on
  the page; rows are stored as published, with `source='hrera-grg'` and
  the list URL in `source_url` for provenance.
- **Rows:** **748** (serial 1–748, all district Gurugram). 598
  `Registered`, 150 `Lapsed` (marked "Lapsed Project" on the register).
  Fields taken: registration certificate number (→ `rera_id`, `DATED`
  clause parsed to `registration_date`, 733 of 748 have one), project
  name, builder (→ promoter), location (→ locality), district.
  `Registration Up-to` (certificate validity) is **not** stored as a
  completion date — it is not one.
- **Import:** `npx tsx scripts/rera-import.ts --file
  data/hrera-gurugram-2026-12-02.csv --source hrera-grg --state HR
  --source-url https://haryanarera.gov.in/admincontrol/registered_projects/2`
  — dry-run 748 usable / 0 skipped; inserted 748/748.
- **Note:** this is the Gurugram bench only. The Panchkula bench (rest
  of Haryana) is a separate list on the same portal and was not
  imported — its list URL was not confirmed in this pass.

### 5b. Gujarat — GujRERA Dholera project register, open-data mirror (33 rows)

- **Source:** GujRERA project register for Dholera, republished as open
  data by dholera-realestate.com (compiled from GujRERA records).
- **URL:** https://dholera-realestate.com/data/
  (CSV: `/data/dholera-project-register-2026-08.csv`, compiled 4 Aug 2026)
- **Licence:** **CC BY 4.0**, attribution: Bhavik Sarkhedi,
  ORCID 0009-0005-8094-0688. Attribution recorded here; the per-row
  GujRERA project page is linked in the source file's evidence columns.
- **Rows:** **33** (all district Ahmedabad, taluka Dhandhuka, Dholera
  area). Fields taken: RERA registration number (→ `rera_id`),
  project name, promoter, district, taluka, village (→ locality),
  GujRERA approval date (→ `registration_date`), declared completion
  date, declared units. Status set to `Registered` (all rows are on the
  register; the source file carries no per-row status).
- **Import:** `npx tsx scripts/rera-import.ts --file
  data/gujrera-dholera-2026-08.csv --source gujrera-dholera --state GJ
  --source-url https://dholera-realestate.com/data/` — dry-run 33 usable
  / 0 skipped; inserted 33/33.
- **Note:** this is Dholera only (33 of Gujarat's ~17,600 registered
  projects). GujRERA's own portal is search-only with no bulk download;
  a full-Gujarat free list does not exist — the IndiaPropertyRegister
  credit (§1) remains the route for wider Gujarat coverage, if Prince
  ever approves it.

### States checked 2 Dec 2026 with NO free bulk list (search-only portals)

Karnataka (rera.karnataka.gov.in, ~9,100 projects), Tamil Nadu (TNRERA),
Telangana, Rajasthan, Madhya Pradesh, Odisha (1,637 registered),
Chhattisgarh (2,248). data.opencity.in's "Karnataka RERA Projects" CSV
is Cloudflare-blocked for direct fetch and no verbatim resource URL
could be obtained. Paid/third-party options excluded: ReraData
(reradata.com), Trijya (paid exports), rerainspector.com (aggregator,
search-only). **No data was taken from any of these.**

### Data-quality fix applied with this import

`scripts/rera-import.ts` inserts `status ?? ''`, so rows imported
without a status column land as empty string. The 33 Gujarat rows and
the 962 earlier Uttar Pradesh rows (`uprera-gbn`) were updated to
`status='Registered'` in the DB (they are on the registered-projects
lists). Haryana rows already carried `Registered`/`Lapsed` from the
register.

---

## Files in this build

| File | What it is |
| --- | --- |
| `src/lib/reraApi.ts` | RERA API client, LGD/coverage table, `CreditBudget` (125-call hard stop), response types. No DB access, no hardcoded key. |
| `scripts/rera-sync.ts` | CLI sync: paged state lists → `verified_projects` (upsert on `(state_lgd, reg_no)`), single-project `--verify-reg`, pincode scoping, resume from `rera_sync_state`, `--dry-run` plan mode. Run with `npx tsx`. |
| `docs/real-data-sources.md` | This file. |

### Tables

- `verified_projects` — one row per RERA project, PK `(state_lgd,
  reg_no)`, plus `raw JSONB` holding the full API row for provenance.
- `rera_sync_state` — credit ledger (`id='credit'`: `calls_used`,
  `calls_limit=125`) and per-state progress (`id='state:{lgd}'`:
  `last_page`, `projects_synced`, `done`). Created with
  `CREATE TABLE IF NOT EXISTS` in the sync script (Worker 1 may create
  it first — the script adds any missing columns rather than failing).

### Checks run 30 Nov 2026 (Worker 3)

- Read the IndiaPropertyRegister RERA API page + full OpenAPI spec
  (endpoints, pricing, licence, free `/account`).
- Read the Scrappa MagicBricks API page + signup/auth docs.
- Catalog search for data.gov.in RERA datasets (no usable dataset).
- `npx tsc --noEmit` — clean (see report).
- `npx tsx scripts/rera-sync.ts --dry-run --states "Goa,Meghalaya,Jammu & Kashmir,Himachal Pradesh,Uttarakhand"` — plan only, 0 calls, 0 spend.
- No live API calls were made (no keys exist), no credit spent anywhere.
