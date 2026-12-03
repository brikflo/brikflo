// GET /api/bookings — list (?status=confirmed|cancelled, ?limit=&offset=).
//   Guest email/phone are stripped unless the admin header is present.
// POST /api/bookings — create a stay booking (demo checkout: no payment is
//   processed; the booking is just recorded). The total is computed
//   SERVER-SIDE from the stay's room price x nights, minus a validated
//   coupon %, plus 12% tax and the platform fee % from settings — any
//   client-supplied `total`/`price` is ignored. A client-supplied `code`
//   (BF-ST- + 4–6 alphanumerics) is STORED and a repeat POST with the same
//   code returns the existing booking (200) instead of minting a second
//   one. When no code is supplied the server mints one (BF-ST-XXXXXX);
//   the stays checkout uses the server-returned code.
import { getSql, isDbConfigured, logAudit, mapBooking, newId, stripBookingPII, today } from '@/lib/db';
import { fail, firstError, isAdmin, ok, optStr, paged, parseBody, parsePage, rateLimit, randomCode, reqInt, reqStr, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

// What the stay checkout page actually sends (src/app/stays/checkout/page.tsx):
// 'UPI' | 'Card' | 'Net Banking' | 'Pay at Hotel'. 'NetBanking' is accepted
// as an alias and normalised to 'Net Banking'; 'Cash' is also accepted.
const METHODS = ['UPI', 'Card', 'Net Banking', 'Pay at Hotel', 'Cash'] as const;

function normaliseMethod(raw: string | null): string | null {
  if (!raw) return null;
  if (raw === 'NetBanking') return 'Net Banking';
  return (METHODS as readonly string[]).includes(raw) ? raw : null;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
function isValidDate(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const status = sp.get('status');
    if (status && !['confirmed', 'cancelled'].includes(status)) return fail('Unknown booking status', 400);
    const { limit, offset } = parsePage(sp);
    const admin = isAdmin(req);
    const sql = getSql();
    const [totalRows] = await sql`
      SELECT count(*)::int AS total FROM bookings
      WHERE (${status}::text IS NULL OR status = ${status})`;
    const rows = await sql`
      SELECT * FROM bookings
      WHERE (${status}::text IS NULL OR status = ${status})
      ORDER BY created_at DESC
      LIMIT ${limit} OFFSET ${offset}`;
    const items = rows.map(mapBooking).map((b) => (admin ? b : stripBookingPII(b)));
    return ok(paged(items, Number(totalRows.total ?? 0), limit, offset));
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const limited = rateLimit(req);
    if (limited) return limited;
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const stayId = reqStr(body, 'stayId', 100);
    const room = reqStr(body, 'room', 200);
    const nightsRaw = reqInt(body, 'nights');
    const guests = reqInt(body, 'guests');
    const guestName = reqStr(body, 'guestName', 200);
    const guestEmail = reqStr(body, 'guestEmail', 200);
    const guestPhone = reqStr(body, 'guestPhone', 50);
    const methodRaw = reqStr(body, 'method', 50);
    const checkIn = optStr(body, 'checkIn', 20);
    const checkOut = optStr(body, 'checkOut', 20);
    // Client booking code, when supplied: BF-ST- + 4–6 alphanumerics
    // (legacy 4-digit checkout codes and the 6-char server-minted form).
    const clientCodeRaw = optStr(body, 'code', 20);
    const clientCode = clientCodeRaw ? clientCodeRaw.toUpperCase() : null;
    const err = firstError([
      !stayId ? 'stayId is required' : null,
      !room ? 'room is required' : null,
      nightsRaw === null || nightsRaw < 1 || nightsRaw > 30 ? 'nights must be an integer 1–30' : null,
      guests === null || guests < 1 || guests > 8 ? 'guests must be an integer 1–8' : null,
      !guestName ? 'guestName is required' : null,
      !guestEmail || !/^\S+@\S+\.\S+$/.test(guestEmail) ? 'a valid guestEmail is required' : null,
      !guestPhone ? 'guestPhone is required' : null,
      methodRaw !== null && normaliseMethod(methodRaw) === null
        ? 'method must be UPI, Card, Net Banking, Pay at Hotel or Cash' : null,
      // Dates are required (QA Round 1 P1-5): a booking with no dates
      // used to confirm for a default 3 nights. The checkout page now
      // collects them, and the server enforces it too.
      !checkIn ? 'checkIn is required — pick your check-in date' : null,
      !checkOut ? 'checkOut is required — pick your check-out date' : null,
      checkIn !== null && !isValidDate(checkIn) ? 'checkIn must be YYYY-MM-DD' : null,
      checkOut !== null && !isValidDate(checkOut) ? 'checkOut must be YYYY-MM-DD' : null,
      checkIn !== null && checkOut !== null && checkOut <= checkIn ? 'checkOut must be after checkIn' : null,
      checkIn !== null && checkIn < today() ? 'checkIn must not be in the past' : null,
      clientCode !== null && !/^BF-ST-[A-Z0-9]{4,6}$/.test(clientCode) ? 'code must look like BF-ST-XXXXXX' : null,
    ]);
    if (err) return fail(err, 400);
    const method = normaliseMethod(methodRaw) ?? 'UPI';
    const sql = getSql();

    // Duplicate client code: return the existing booking, don't mint another.
    if (clientCode) {
      const dup = await sql`SELECT * FROM bookings WHERE code = ${clientCode}`;
      if (dup.length > 0) {
        const item = mapBooking(dup[0]);
        return ok({ item: isAdmin(req) ? item : stripBookingPII(item) }, 200);
      }
    }

    // Stay + room must exist; the room price is the pricing source of truth.
    const stayRows = await sql`SELECT * FROM stays WHERE id = ${stayId}`;
    if (stayRows.length === 0) return fail('Stay not found', 404);
    const stayRow = stayRows[0];
    const roomRows = await sql`SELECT * FROM rooms WHERE stay_id = ${stayId} AND name = ${room}`;
    if (roomRows.length === 0) return fail('Room not found on this stay', 400);
    const roomPrice = Number(roomRows[0].price);
    // Nights come from the dates when both are given (client nights ignored);
    // otherwise from the validated integer nights field.
    let nights = nightsRaw as number;
    if (checkIn && checkOut) {
      nights = Math.round(
        (new Date(`${checkOut}T00:00:00Z`).getTime() - new Date(`${checkIn}T00:00:00Z`).getTime()) / 86400000,
      );
      if (nights < 1 || nights > 30) return fail('nights must be 1–30', 400);
    }

    // Coupon: only a code that exists and is active counts, and its % drives
    // the discount. An unknown/inactive code is ignored (no discount, and
    // the code is not stored), matching the previous behaviour.
    const couponRaw = optStr(body, 'couponCode', 50);
    let couponCode: string | null = null;
    let couponPct = 0;
    if (couponRaw) {
      const couponRows = await sql`SELECT code, percent_off FROM coupons
        WHERE code = ${couponRaw.trim().toUpperCase()} AND active = true`;
      if (couponRows.length > 0) {
        couponCode = String(couponRows[0].code);
        couponPct = Number(couponRows[0].percent_off ?? 0);
      }
    }
    // Server-side total, mirroring the checkout page's breakdown:
    // subtotal - coupon discount + 12% tax + platform fee % (settings).
    const feeRows = await sql`SELECT platform_fee_percent FROM settings WHERE id = 'default'`;
    const feePct = feeRows.length > 0 ? Number(feeRows[0].platform_fee_percent ?? 0) : 0;
    const subtotal = roomPrice * nights;
    const discount = Math.round((subtotal * couponPct) / 100);
    const taxes = Math.round(((subtotal - discount) * 12) / 100);
    const platformFee = feePct > 0 ? Math.round(((subtotal - discount) * feePct) / 100) : 0;
    const total = subtotal - discount + taxes + platformFee;

    const gstin = optStr(body, 'gstin', 15);
    // A valid client-supplied code is stored as-is; otherwise the server
    // mints a fresh BF-ST-XXXXXX code (6 random alphanumerics).
    let code = clientCode ?? randomCode('BF-ST-');
    let inserted: Record<string, unknown>[] | null = null;
    for (let attempt = 0; attempt < 3 && !inserted; attempt++) {
      try {
        inserted = await sql`INSERT INTO bookings
          (id, code, stay_id, stay_name, city, room, nights, guests, total, method,
           guest_name, guest_email, guest_phone, gstin, check_in, check_out, status, booking_date,
           coupon_code)
          VALUES (${newId('bk')}, ${code}, ${stayId}, ${String(stayRow.name)}, ${String(stayRow.city)}, ${room},
            ${nights}, ${guests}, ${total}, ${method}, ${guestName}, ${guestEmail},
            ${guestPhone}, ${gstin}, ${checkIn}, ${checkOut}, 'confirmed', ${today()}, ${couponCode})
          RETURNING *`;
      } catch (e) {
        // Unique-code collision: for a server-minted code (vanishingly
        // unlikely with 6 random chars) retry with a fresh code. For a
        // client-supplied code the other booking won the race — return it
        // (200) instead of minting a second booking under a new code.
        if (clientCode) {
          const raced = await sql`SELECT * FROM bookings WHERE code = ${clientCode}`;
          if (raced.length > 0) {
            const item = mapBooking(raced[0]);
            return ok({ item: isAdmin(req) ? item : stripBookingPII(item) }, 200);
          }
          throw e;
        }
        if (attempt < 2) {
          code = randomCode('BF-ST-');
          continue;
        }
        throw e;
      }
    }
    if (!inserted) return fail('Could not create booking', 500);
    const item = mapBooking(inserted[0]);
    await logAudit('booking.created', 'booking', item.id, `${item.stay} · ${item.code} · ${item.total}`, 'public');
    return ok({ item }, 201);
  } catch (err) {
    return serverError(err);
  }
}
