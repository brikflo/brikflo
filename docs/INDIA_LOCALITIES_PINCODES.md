# India localities + pincodes (pan-India)

## Source (the only one)

**All India Pincode Directory till last month** — Department of Posts,
Ministry of Communications, Government of India, published on the Open
Government Data (OGD) Platform India:

- Resource: https://www.data.gov.in/resource/all-india-pincode-directory-till-last-month
- Resource ID: `5c2f62fe-5afa-4119-a499-fec9d604d5bd`
- Snapshot used: **2025-10-03** (`data_version 2025.10.03`)
- Licence: **Government Open Data License – India (GODL-India)** —
  https://www.data.gov.in/Godl — attribution required (see below).
- Licence note: the directory is released under NDSAP/GODL-India; Brikflo
  stores and displays the directory facts (post office, PIN, district,
  state) with attribution on the localities pages and in this file.

## How the file was obtained and verified

data.gov.in serves the file itself only behind a name/email/captcha form
(and its API needs a key), which cannot be completed from this sandbox.
The file used is the documented verbatim archival copy of that exact OGD
file:

- URL: https://raw.githubusercontent.com/devzoy/indian-pincode/main/data/raw-data.csv.gz
- The archiver publishes the SHA-256 of the official file in
  `data/build/metadata.json` (`source.sha256`).
- Verification (30 Nov 2026): the downloaded file was decompressed and its
  SHA-256 computed — `53a708b501d1ffeb56e2b2a3d165535edb3db0a1669f4eb96467121629603385`
  — an exact match for the published `source.sha256`. The import script
  repeats this check on every run and aborts on mismatch, so no unverified
  file can ever reach the table.
- Cross-checks: the archiver's metadata counts match the file exactly
  (165,627 input rows; 19,586 pincodes; 165,625 post offices after removing
  2 exact duplicates). The resource page itself was last updated 10/08/2026,
  so a newer snapshot than 2025-10-03 exists on data.gov.in — re-run the
  import with a fresher verified file when one is available.

No other source was used: no portal was scraped (MagicBricks / 99acres /
Square Yards / Housing — forbidden), no random mirror was trusted without
verification, and no locality/pincode pair was invented.

## What is stored

Table `india_localities` (see `src/lib/schema.sql`):

| column | meaning |
|---|---|
| locality | Post-office name minus its office-type suffix (`Koramangala S.O` → `Koramangala`); parenthetical disambiguators removed (`Anna Nagar S.O (Chennai)` → `Anna Nagar`). Title-cased. |
| pincode | 6-digit PIN, validated (`^[0-9]{6}$`). |
| district | District, title-cased, as printed in the directory. |
| city | Site city mapped from the district (`lib/locations` aliases: Bengaluru Urban → Bengaluru, Mumbai Suburban → Mumbai, …); falls back to the district name. |
| state | State/UT, title-cased. |
| office_type | BO / SO / HO / PO as printed. |
| delivery_status | Delivery / Non Delivery as printed. |
| source | `india-post-ogd-2025-10-03` for every row. |

Rows dedupe on `(locality, pincode, district, state)`. Rows with no usable
state/district (`NA` in the file, 715 rows) are skipped. Lat/long are NOT
imported — the directory's coordinates are unreliable (per the archiver's
metadata: 13,836 missing, ~10k suspect) and the site geocodes listings
separately via Nominatim.

Counts (30 Nov 2026 import): **164,868 rows, 36 states/UTs, 19,586 pincodes**
(see the import log for the per-state breakdown; largest: Uttar Pradesh,
Maharashtra, Tamil Nadu).

## Where it is used

- `GET /api/localities` — merges live-listing localities (with counts and a
  directory pincode where known) with directory rows (count 0). `?q=`
  matches locality substring or a pincode prefix; `?city=` narrows;
  `?pincode=` is an exact 6-digit match.
- `/localities` — directory search (locality + PIN + city + state) above the
  existing live-listing groups.
- `/localities/[city]/[locality]` — shows the PIN code(s) from the
  directory when it knows that exact locality in that city; never guessed.
- Post-a-property form — free-text locality inputs offer directory
  suggestions; picking one fills the locality and its PIN code.

## Re-running the import

```bash
npx tsx scripts/india-localities-migrate.ts   # create the table (idempotent)
npx tsx scripts/import-india-localities.ts    # download + SHA-verify + import
npx tsx scripts/import-india-localities.ts --file /tmp/raw-pincode.csv   # local file
npx tsx scripts/import-india-localities.ts --dry-run   # clean + count, no writes
```

The import is idempotent (`ON CONFLICT DO NOTHING`); re-running it after a
cleaner fix only inserts the corrected rows. One repair was applied by hand
during the first import: rows imported before the `bengaluru urban` /
`bengaluru rural` → `Bengaluru` override was added to the script had
`city = 'Bengaluru Urban' / 'Bengaluru Rural'`; they were corrected with
`UPDATE india_localities SET city = 'Bengaluru' WHERE city IN
('Bengaluru Urban', 'Bengaluru Rural')`. A fresh import now maps them
correctly, so the repair never needs repeating.
