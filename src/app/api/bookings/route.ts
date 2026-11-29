// GET /api/bookings — list (?status=confirmed|cancelled).
// POST /api/bookings — create a stay booking (demo checkout: no payment is
// processed; the booking is just recorded).
import { getSql, isDbConfigured, mapBooking, newId, today } from '@/lib/db';
import { fail, firstError, ok, optStr, parseBody, parseLimit, reqNum, reqStr, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

function makeCode(): string {
  return 'BF-ST-' + Math.floor(1000 + Math.random() * 9000);
}

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const status = sp.get('status');
    if (status && !['confirmed', 'cancelled'].includes(status)) return fail('Unknown booking status', 400);
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM bookings
      WHERE (${status}::text IS NULL OR status = ${status})
      ORDER BY created_at DESC
      LIMIT ${parseLimit(sp)}`;
    return ok({ items: rows.map(mapBooking), count: rows.length });
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const stay = reqStr(body, 'stay', 200);
    const city = reqStr(body, 'city', 100) || '';
    const room = reqStr(body, 'room', 200) || '';
    const nights = reqNum(body, 'nights');
    const guests = reqNum(body, 'guests');
    const total = reqNum(body, 'total');
    const guestName = reqStr(body, 'guestName', 200);
    const guestEmail = reqStr(body, 'guestEmail', 200);
    const guestPhone = reqStr(body, 'guestPhone', 50);
    const err = firstError([
      !stay ? 'stay is required' : null,
      nights === null || nights < 1 || nights > 30 ? 'nights must be 1–30' : null,
      guests === null || guests < 1 || guests > 8 ? 'guests must be 1–8' : null,
      total === null || total < 0 ? 'total must be 0 or more' : null,
      !guestName ? 'guestName is required' : null,
      !guestEmail || !/^\S+@\S+\.\S+$/.test(guestEmail) ? 'a valid guestEmail is required' : null,
      !guestPhone ? 'guestPhone is required' : null,
    ]);
    if (err) return fail(err, 400);
    const method = reqStr(body, 'method', 50) || 'UPI';
    const stayId = optStr(body, 'stayId', 100);
    const checkIn = optStr(body, 'checkIn', 20);
    const checkOut = optStr(body, 'checkOut', 20);
    const sql = getSql();
    // Coupon: only store it when the code exists and is active, so usage
    // counts (bookings.coupon_code) never count an invalid code.
    const couponRaw = optStr(body, 'couponCode', 50);
    let couponCode: string | null = null;
    if (couponRaw) {
      const couponRows = await sql`SELECT code FROM coupons
        WHERE code = ${couponRaw.trim().toUpperCase()} AND active = true`;
      if (couponRows.length > 0) couponCode = String(couponRows[0].code);
    }
    if (stayId) {
      const exists = await sql`SELECT id FROM stays WHERE id = ${stayId}`;
      if (exists.length === 0) return fail('Stay not found', 404);
    }
    // Booking code: use the client's code when given, else generate one.
    // Retry on the (rare) unique-code collision.
    let code = optStr(body, 'code', 20) || makeCode();
    let inserted: Record<string, unknown>[] | null = null;
    for (let attempt = 0; attempt < 3 && !inserted; attempt++) {
      try {
        inserted = await sql`INSERT INTO bookings
          (id, code, stay_id, stay_name, city, room, nights, guests, total, method,
           guest_name, guest_email, guest_phone, check_in, check_out, status, booking_date,
           coupon_code)
          VALUES (${newId('bk')}, ${code}, ${stayId}, ${stay}, ${city}, ${room},
            ${nights}, ${guests}, ${total}, ${method}, ${guestName}, ${guestEmail},
            ${guestPhone}, ${checkIn}, ${checkOut}, 'confirmed', ${today()}, ${couponCode})
          RETURNING *`;
      } catch (e) {
        if (attempt < 2) code = makeCode();
        else throw e;
      }
    }
    if (!inserted) return fail('Could not create booking', 500);
    return ok({ item: mapBooking(inserted[0]) }, 201);
  } catch (err) {
    return serverError(err);
  }
}
