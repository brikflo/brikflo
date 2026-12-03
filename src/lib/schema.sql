-- Brikflo — Neon Postgres schema (Phase 1, 30 Nov 2026)
-- Idempotent: every statement is safe to run more than once.
-- Ids are TEXT so the seed ids (p1, m1, s1, b1, ...) keep working in
-- frontend links. Arrays (amenities, blog body) are JSONB.
-- Listing status: pending | approved | rejected | hidden.
--   Seed rows are 'approved'. New user posts are 'pending' and stay
--   invisible publicly until an admin approves them: every public
--   list/detail endpoint serves status='approved' only. Admin-only views
--   (?status=all, /api/admin/*, status PATCHes) require the
--   x-admin-passcode header, checked server-side against ADMIN_PASSCODE
--   (see src/lib/http.ts requireAdmin). Guest PII (booking email/phone,
--   enquiry phone) is stripped from public responses the same way.
--   Server-side pricing: booking totals and order totals are computed by
--   the API from DB prices (client-supplied totals are ignored).

CREATE TABLE IF NOT EXISTS properties (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  city TEXT NOT NULL,
  locality TEXT NOT NULL DEFAULT '',
  state TEXT,
  pincode TEXT,
  price BIGINT NOT NULL CHECK (price > 0),
  price_label TEXT NOT NULL DEFAULT '',
  bhk INTEGER NOT NULL DEFAULT 0 CHECK (bhk >= 0),
  baths INTEGER NOT NULL DEFAULT 0 CHECK (baths >= 0),
  area INTEGER NOT NULL DEFAULT 0 CHECK (area >= 0),
  type TEXT NOT NULL DEFAULT 'Apartment',
  furnishing TEXT NOT NULL DEFAULT 'Unfurnished',
  posted_by TEXT NOT NULL DEFAULT 'Owner',
  rera BOOLEAN NOT NULL DEFAULT FALSE,
  img TEXT NOT NULL DEFAULT '',
  images TEXT[] NOT NULL DEFAULT '{}',
  floor_plan TEXT NOT NULL DEFAULT '',
  amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
  description TEXT NOT NULL DEFAULT '',
  rating NUMERIC(3,1) NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
  views INTEGER NOT NULL DEFAULT 0 CHECK (views >= 0),
  listing_type TEXT NOT NULL DEFAULT 'Buy',
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending','approved','rejected','hidden')),
  source TEXT NOT NULL DEFAULT 'seed' CHECK (source IN ('seed','user')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_properties_city ON properties (city);
CREATE INDEX IF NOT EXISTS idx_properties_listing_type ON properties (listing_type);
CREATE INDEX IF NOT EXISTS idx_properties_status ON properties (status);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  price BIGINT NOT NULL CHECK (price > 0),
  mrp BIGINT NOT NULL CHECK (mrp >= 0),
  condition TEXT NOT NULL DEFAULT 'Used — Like New',
  city TEXT NOT NULL,
  seller TEXT NOT NULL DEFAULT 'You',
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  img TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  rating NUMERIC(3,1) NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
  locality TEXT,
  state TEXT,
  pincode TEXT,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending','approved','rejected','hidden')),
  source TEXT NOT NULL DEFAULT 'seed' CHECK (source IN ('seed','user')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_products_category ON products (category);
CREATE INDEX IF NOT EXISTS idx_products_city ON products (city);
CREATE INDEX IF NOT EXISTS idx_products_status ON products (status);

CREATE TABLE IF NOT EXISTS stays (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  area TEXT NOT NULL DEFAULT '',
  state TEXT,
  pincode TEXT,
  price BIGINT NOT NULL CHECK (price > 0),
  rating NUMERIC(3,1) NOT NULL DEFAULT 0 CHECK (rating >= 0 AND rating <= 5),
  reviews INTEGER NOT NULL DEFAULT 0 CHECK (reviews >= 0),
  type TEXT NOT NULL DEFAULT 'Homestay',
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  img TEXT NOT NULL DEFAULT '',
  images TEXT[] NOT NULL DEFAULT '{}',
  description TEXT NOT NULL DEFAULT '',
  amenities JSONB NOT NULL DEFAULT '[]'::jsonb,
  available BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending','approved','rejected','hidden')),
  source TEXT NOT NULL DEFAULT 'seed' CHECK (source IN ('seed','user')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_stays_city ON stays (city);
CREATE INDEX IF NOT EXISTS idx_stays_type ON stays (type);
CREATE INDEX IF NOT EXISTS idx_stays_status ON stays (status);

CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  stay_id TEXT NOT NULL REFERENCES stays (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price BIGINT NOT NULL CHECK (price > 0),
  sleeps INTEGER NOT NULL DEFAULT 2 CHECK (sleeps >= 1)
);
CREATE INDEX IF NOT EXISTS idx_rooms_stay_id ON rooms (stay_id);

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  stay_id TEXT REFERENCES stays (id) ON DELETE SET NULL,
  stay_name TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT '',
  room TEXT NOT NULL DEFAULT '',
  nights INTEGER NOT NULL CHECK (nights >= 1 AND nights <= 30),
  guests INTEGER NOT NULL CHECK (guests >= 1 AND guests <= 8),
  total BIGINT NOT NULL CHECK (total >= 0),
  method TEXT NOT NULL DEFAULT 'UPI',
  guest_name TEXT NOT NULL DEFAULT '',
  guest_email TEXT NOT NULL DEFAULT '',
  guest_phone TEXT NOT NULL DEFAULT '',
  check_in DATE,
  check_out DATE,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','cancelled')),
  booking_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bookings_stay_id ON bookings (stay_id);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings (status);

CREATE TABLE IF NOT EXISTS offers (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  title TEXT NOT NULL,
  amount BIGINT NOT NULL CHECK (amount > 0),
  seller TEXT NOT NULL DEFAULT '',
  buyer_name TEXT,
  status TEXT NOT NULL DEFAULT 'Sent' CHECK (status IN ('Sent','Accepted','Declined','Countered')),
  counter_amount BIGINT CHECK (counter_amount IS NULL OR counter_amount > 0),
  offer_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_offers_product_id ON offers (product_id);
CREATE INDEX IF NOT EXISTS idx_offers_status ON offers (status);

CREATE TABLE IF NOT EXISTS enquiries (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('visit','contact')),
  item TEXT NOT NULL,
  item_id TEXT,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  enquiry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_enquiries_item ON enquiries (item);

CREATE TABLE IF NOT EXISTS reviews (
  id TEXT PRIMARY KEY,
  item_id TEXT NOT NULL,
  item_type TEXT NOT NULL CHECK (item_type IN ('stay','property','product','locality')),
  name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  text_content TEXT NOT NULL,
  hidden BOOLEAN NOT NULL DEFAULT false,
  review_date DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_reviews_item ON reviews (item_id, item_type);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL,
  item_type TEXT NOT NULL DEFAULT 'product' CHECK (item_type IN ('product','property','stay')),
  title TEXT NOT NULL,
  reason TEXT NOT NULL,
  report_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','dismissed','actioned')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_reports_product_id ON reports (product_id);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports (status);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT,
  role TEXT NOT NULL DEFAULT 'Buyer / Tenant',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_users_status ON users (status);

CREATE TABLE IF NOT EXISTS coupons (
  code TEXT PRIMARY KEY,
  percent_off INTEGER NOT NULL CHECK (percent_off > 0 AND percent_off <= 100),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS settings (
  id TEXT PRIMARY KEY,
  site_name TEXT NOT NULL DEFAULT 'Brikflo',
  support_email TEXT,
  maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
  allow_new_listings BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL DEFAULT 'admin',
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL DEFAULT '',
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_audit_log_created ON audit_log (created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  time_label TEXT NOT NULL DEFAULT '',
  unread BOOLEAN NOT NULL DEFAULT TRUE,
  user_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications (unread);

CREATE TABLE IF NOT EXISTS blog_posts (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  post_date TEXT NOT NULL DEFAULT '',
  tag TEXT NOT NULL DEFAULT '',
  excerpt TEXT NOT NULL DEFAULT '',
  body JSONB NOT NULL DEFAULT '[]'::jsonb,
  img TEXT,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('pending','approved','rejected','hidden')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_blog_posts_status ON blog_posts (status);

-- Phase 2 (30 Nov 2026): approval workflow + admin features.
-- Public list/detail endpoints only show status='approved' now, so pending
-- user posts stay invisible until an admin approves them.
-- bookings.coupon_code records which coupon a booking used (usage counts).
-- settings gains platform fee %, featured listing ids, maintenance banner.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS coupon_code TEXT;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS gstin TEXT;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS platform_fee_percent INTEGER NOT NULL DEFAULT 0 CHECK (platform_fee_percent >= 0 AND platform_fee_percent <= 30);
ALTER TABLE settings ADD COLUMN IF NOT EXISTS featured_listing_ids JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE settings ADD COLUMN IF NOT EXISTS maintenance_banner TEXT;
CREATE INDEX IF NOT EXISTS idx_bookings_coupon_code ON bookings (coupon_code);

-- Round 4 wave 2 (30 Nov 2026): optional listing attributes, all nullable —
-- posters enter them; seed rows keep them NULL (shown as "Not specified").
ALTER TABLE properties ADD COLUMN IF NOT EXISTS deposit INTEGER;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS maintenance_monthly INTEGER;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS brokerage TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS availability TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS possession_status TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS possession_date DATE;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS floor_no INTEGER;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS facing TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS age_years INTEGER;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS pg_occupancy TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS pg_food BOOLEAN;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS pg_gender TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS commercial_seats INTEGER;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS commercial_preleased BOOLEAN;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS commercial_parking TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS landmarks TEXT;
CREATE INDEX IF NOT EXISTS idx_properties_created ON properties (created_at DESC);

-- Contact form messages (POST /api/contact, public; GET /api/contact admin-only).
CREATE TABLE IF NOT EXISTS contact_messages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_contact_messages_created ON contact_messages (created_at DESC);

-- Marketplace orders (POST /api/orders, public; GET /api/orders admin-only).
-- Totals are computed server-side from approved product prices; the client
-- only sends product ids + quantities. items is a JSONB snapshot
-- [{productId, title, qty, price}] so the order survives later edits.
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  buyer_name TEXT NOT NULL DEFAULT '',
  buyer_email TEXT NOT NULL DEFAULT '',
  buyer_phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal BIGINT NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount BIGINT NOT NULL DEFAULT 0 CHECK (discount >= 0),
  tax BIGINT NOT NULL DEFAULT 0 CHECK (tax >= 0),
  platform_fee BIGINT NOT NULL DEFAULT 0 CHECK (platform_fee >= 0),
  total BIGINT NOT NULL DEFAULT 0 CHECK (total >= 0),
  coupon_code TEXT,
  status TEXT NOT NULL DEFAULT 'placed' CHECK (status IN ('placed','cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_orders_code ON orders (code);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders (created_at DESC);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method TEXT;

-- Round 4 (30 Nov 2026): per-listing coordinates. Nullable: listings
-- posted before coordinates were captured have none, and the detail pages
-- must say so honestly instead of pinning a wrong place.
ALTER TABLE properties ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION;
ALTER TABLE stays ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION;
ALTER TABLE stays ADD COLUMN IF NOT EXISTS lng DOUBLE PRECISION;
-- Optional pickup locality for marketplace products (new posts only;
-- seed products have none — never invented).
ALTER TABLE products ADD COLUMN IF NOT EXISTS locality TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS state TEXT;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS pincode TEXT;
ALTER TABLE stays ADD COLUMN IF NOT EXISTS state TEXT;
ALTER TABLE stays ADD COLUMN IF NOT EXISTS pincode TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS state TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS pincode TEXT;

-- Round 4 wave 2 (30 Nov 2026): server-side notification reads + review hiding.
-- notification_reads records, per device, which broadcast notifications
-- have been read, so read state follows the device instead of living only
-- in localStorage. device_id is generated client-side and stored in
-- localStorage (brikflo-device-id); it is not a user account id.
CREATE TABLE IF NOT EXISTS notification_reads (
  device_id TEXT NOT NULL,
  notification_id TEXT NOT NULL,
  read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (device_id, notification_id)
);
CREATE INDEX IF NOT EXISTS idx_notification_reads_device ON notification_reads (device_id);
-- Reviews: hidden pulls a review from public lists without deleting it
-- (admin Hide/Show in the Reviews tab; PATCH /api/reviews/[id]).
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS hidden BOOLEAN NOT NULL DEFAULT false;

-- Compare prices (30 Nov 2026): partner prices per stay, host/admin-entered.
-- 'Brikflo Direct' is NEVER stored — it is derived from stays.price via
-- buildDirectSource() in src/lib/priceSources.ts. Partner rows only here.
-- No prices are ever invented, scraped or fetched live: a row exists only
-- when a host/admin entered it, with a checked date. price NULL means
-- "no stored price — show a Check price search link instead".
CREATE TABLE IF NOT EXISTS stay_price_sources (
  id TEXT PRIMARY KEY,
  stay_id TEXT NOT NULL REFERENCES stays (id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('Brikflo Direct', 'Booking.com', 'MakeMyTrip', 'OYO', 'Airbnb', 'Brevistay', 'Agoda', 'Goibibo', 'Cleartrip', 'Yatra', 'Expedia', 'Trivago', 'Host direct')),
  price BIGINT CHECK (price IS NULL OR price > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  booking_url TEXT,
  checked_at TIMESTAMPTZ,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (stay_id, source)
);
CREATE INDEX IF NOT EXISTS idx_stay_price_sources_stay_id ON stay_price_sources (stay_id);

-- BEGIN verified_projects
-- Verified RERA projects (feature/real-property-data, 30 Nov 2026).
-- Genuine RERA records imported by Worker 1 (metro-first). Id is
-- '<STATE>-<rera_id>' (e.g. 'MH-P51900012345'). RERA records carry NO
-- sale prices and NO photos — this section must never show a price or a
-- project photo (neutral placeholder only). The table is read-only for
-- the public API: no POST/PATCH/DELETE routes exist for it.
CREATE TABLE IF NOT EXISTS verified_projects (
  id TEXT PRIMARY KEY,
  state TEXT NOT NULL,
  district TEXT NOT NULL DEFAULT '',
  taluka TEXT NOT NULL DEFAULT '',
  locality TEXT NOT NULL DEFAULT '',
  pincode TEXT,
  rera_id TEXT NOT NULL,
  project_name TEXT NOT NULL,
  promoter_name TEXT NOT NULL DEFAULT '',
  project_type TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT '',
  registration_date DATE,
  proposed_completion DATE,
  total_units INTEGER,
  source TEXT NOT NULL DEFAULT '',
  source_url TEXT,
  last_synced_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_vp_state ON verified_projects (state);
CREATE INDEX IF NOT EXISTS idx_vp_state_district ON verified_projects (state, district);
CREATE INDEX IF NOT EXISTS idx_vp_district ON verified_projects (district);
CREATE INDEX IF NOT EXISTS idx_vp_locality ON verified_projects (locality);
CREATE INDEX IF NOT EXISTS idx_vp_pincode ON verified_projects (pincode);
CREATE INDEX IF NOT EXISTS idx_vp_status ON verified_projects (status);
CREATE INDEX IF NOT EXISTS idx_vp_project_name ON verified_projects (project_name);
CREATE INDEX IF NOT EXISTS idx_vp_rera_id ON verified_projects (rera_id);
-- END verified_projects

-- Sync bookkeeping per source (one row per source file/portal).
CREATE TABLE IF NOT EXISTS rera_sync_state (
  source TEXT PRIMARY KEY,
  last_sync_at TIMESTAMPTZ,
  records_total INT NOT NULL DEFAULT 0,
  credit_used INT NOT NULL DEFAULT 0,
  credit_limit INT NOT NULL DEFAULT 0,
  notes TEXT
);
-- Advertisements (30 Nov 2026, feature/advertisements — Worker A).
-- House ads only at seed time: Brikflo's own features. Never fake
-- third-party advertisers or brands. Public GET /api/ads returns only
-- rows that are live right now (status='active' AND start_at <= now()
-- AND end_at >= now()); the stored status alone is never trusted —
-- routes compute isLive server-side. price is the agreed ad price
-- (NUMERIC, >= 0); no real payments are taken.
CREATE TABLE IF NOT EXISTS advertisements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('hotel','product','banner')),
  target_type TEXT CHECK (target_type IS NULL OR target_type IN ('property','stay','product','none')),
  target_id TEXT,
  image_url TEXT,
  link_url TEXT,
  placement TEXT NOT NULL CHECK (placement IN ('homepage','marketplace','stays','properties')),
  start_at TIMESTAMPTZ,
  end_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','expired')),
  created_by TEXT,
  price NUMERIC NOT NULL DEFAULT 0 CHECK (price >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_advertisements_placement_live
  ON advertisements (placement, status, start_at, end_at);

-- Promotion requests (30 Nov 2026, feature/advertisements — Worker A).
-- An owner asks for a listing to be featured. No real auth on the
-- platform, so owner_id is a plain owner label string (nullable).
-- No payment (demo/free for now). Admin approve sets featured_until =
-- now() + duration_days; the listing joins the effective featured set
-- (getFeaturedListingIds in src/lib/db.ts) only while approved AND
-- featured_until is in the future, and only up to featured_limit.
CREATE TABLE IF NOT EXISTS promotion_requests (
  id TEXT PRIMARY KEY,
  listing_type TEXT NOT NULL CHECK (listing_type IN ('property','stay','product')),
  listing_id TEXT NOT NULL,
  owner_id TEXT,
  duration_days INTEGER NOT NULL CHECK (duration_days IN (7, 14, 30)),
  note TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  featured_until TIMESTAMPTZ,
  reviewed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_promotion_requests_status_listing
  ON promotion_requests (status, listing_id);

-- Featured cap (30 Nov 2026, feature/advertisements — Worker A).
-- featured_limit is the hard cap on the effective featured set
-- (settings.featuredListingIds UNION live approved promotions).
-- Allowed 3–5, default 5; PATCH /api/admin/settings rejects values
-- outside 3–5 with a 400 (never silently clamped).
ALTER TABLE settings ADD COLUMN IF NOT EXISTS featured_limit INTEGER NOT NULL DEFAULT 5 CHECK (featured_limit >= 3 AND featured_limit <= 5);

-- Rentomojo affiliate link template (Phase 1, 3 Dec 2026). Stored here so
-- the admin can save it from the Rentomojo tab; NULL = no affiliate ID
-- yet (Prince has not joined the program). Read by mapSettings and the
-- PATCH /api/admin/settings endpoint. The live outbound link still
-- prefers the RENTOMOJO_AFFILIATE_URL_TEMPLATE env var — see
-- getRentomojoUrl in src/lib/rentomojo.ts.
ALTER TABLE settings ADD COLUMN IF NOT EXISTS rentomojo_affiliate_template TEXT;
-- Remote app config (Android Phase 2, 30 Nov 2026): one row per key, so the
-- admin dashboard can change app behaviour with NO new app release. The
-- Capacitor app loads the live site via serverUrl, so the web app reads the
-- same /api/app-config on every load and applies it (see src/lib/appConfig.ts).
-- Keys are flat dot-names (theme.accent, home.hero_banner.title, ...);
-- value is always JSONB so booleans, strings, objects and arrays all fit.
-- GET /api/app-config merges stored rows over the defaults in code — a GET
-- never writes, and a key with no row simply resolves to its default.
CREATE TABLE IF NOT EXISTS app_config (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Push notifications (Android Phase 2, 30 Nov 2026): FCM device tokens.
-- Registered by the Capacitor app on launch (POST /api/push-tokens);
-- the admin push composer (POST /api/admin/push/send) dispatches via FCM.
-- token is the FCM registration token (unique per app install); platform
-- is 'android' | 'ios' | 'web'. last_seen refreshes on every re-register
-- so stale tokens can be pruned. No user account is attached to a token.
CREATE TABLE IF NOT EXISTS push_tokens (
  token TEXT PRIMARY KEY,
  platform TEXT NOT NULL DEFAULT 'android' CHECK (platform IN ('android', 'ios', 'web')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_push_tokens_platform ON push_tokens (platform);
CREATE INDEX IF NOT EXISTS idx_push_tokens_last_seen ON push_tokens (last_seen DESC);
-- Pan-India localities + pincodes (feature/india-localities-pincodes, 30 Nov 2026):
-- the official All India Pincode Directory (Department of Posts, via
-- data.gov.in, GODL-India), snapshot 2025-10-03. One row per post office
-- (locality + pincode + district + state). Powers /api/localities and the
-- /localities index so location search works pan-India with 0 listings.
-- No prices, no photos, no listings data — just the postal directory.
-- `city` is the site city mapped from the district (see
-- scripts/import-india-localities.ts); it falls back to the district name.
CREATE TABLE IF NOT EXISTS india_localities (
  id SERIAL PRIMARY KEY,
  locality TEXT NOT NULL,
  pincode CHAR(6) NOT NULL CHECK (pincode ~ '^[0-9]{6}$'),
  district TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  office_type TEXT NOT NULL DEFAULT '',
  delivery_status TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'india-post-ogd-2025-10-03',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (locality, pincode, district, state)
);
CREATE INDEX IF NOT EXISTS idx_india_localities_locality ON india_localities (locality);
CREATE INDEX IF NOT EXISTS idx_india_localities_pincode ON india_localities (pincode);
CREATE INDEX IF NOT EXISTS idx_india_localities_city ON india_localities (city);
CREATE INDEX IF NOT EXISTS idx_india_localities_state ON india_localities (state);
