// GET /api/enquiries — list (?kind=visit|contact). Phone numbers are
// stripped unless the admin header is present — or the caller asserts
// ownership of the listing the enquiry is on (?ownerOf=<item ids>).
// Ownership here is client-asserted (the dashboard sends the ids of
// listings posted from that browser — this app has no server-side owner
// identity; the admin header remains the only verified gate). A phone
// is unmasked only for enquiries whose itemId is in the asserted set;
// every other row stays stripped, and rows without an itemId never
// unmask, since they cannot be attributed to a listing.
// POST /api/enquiries — file a visit/contact enquiry. itemId (when given)
// must exist in some listing table; phone must look like a phone number.
import { getSql, isDbConfigured, logAudit, mapEnquiry, newId, stripEnquiryPII, today } from '@/lib/db';
import { fail, firstError, isAdmin, ok, optStr, paged, parseBody, parsePage, rateLimit, reqStr, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

function phoneLooksValid(phone: string): boolean {
  const digits = phone.replace(/[^\d]/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const kind = sp.get('kind');
    if (kind && !['visit', 'contact'].includes(kind)) return fail('Unknown enquiry kind', 400);
    const { limit, offset } = parsePage(sp);
    const admin = isAdmin(req);
    const ownerOf = new Set(
      (sp.get('ownerOf') || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 200),
    );
    const sql = getSql();
    const [totalRows] = await sql`
      SELECT count(*)::int AS total FROM enquiries
      WHERE (${kind}::text IS NULL OR kind = ${kind})`;
    const rows = await sql`
      SELECT * FROM enquiries
      WHERE (${kind}::text IS NULL OR kind = ${kind})
      ORDER BY created_at DESC
      LIMIT ${limit} OFFSET ${offset}`;
    const items = rows.map(mapEnquiry).map((e) => (admin || (e.itemId != null && ownerOf.has(e.itemId)) ? e : stripEnquiryPII(e)));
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
    const kind = reqStr(body, 'kind', 20) || 'visit';
    const item = reqStr(body, 'item', 300);
    const name = reqStr(body, 'name', 200);
    const phone = reqStr(body, 'phone', 50);
    const err = firstError([
      !['visit', 'contact'].includes(kind) ? 'kind must be visit or contact' : null,
      !item ? 'item is required' : null,
      !name ? 'name is required' : null,
      !phone ? 'phone is required' : null,
      phone !== null && !phoneLooksValid(phone) ? 'phone must be a valid phone number' : null,
    ]);
    if (err) return fail(err, 400);
    const itemId = optStr(body, 'itemId', 100);
    // The requested visit date the form sends (ContactForm "Visit date").
    // It used to be dropped and replaced with today, so a visit booked for
    // a future date was recorded (and shown in the dashboard) as today.
    // Honour a valid YYYY-MM-DD date; fall back to today otherwise.
    const rawDate = optStr(body, 'date', 10);
    const visitDate = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) && !Number.isNaN(Date.parse(rawDate))
      ? rawDate
      : today();
    const sql = getSql();
    // itemId must point at a real listing (property, product or stay).
    if (itemId) {
      const found = await sql`SELECT id FROM properties WHERE id = ${itemId}
        UNION ALL SELECT id FROM products WHERE id = ${itemId}
        UNION ALL SELECT id FROM stays WHERE id = ${itemId} LIMIT 1`;
      if (found.length === 0) return fail('Enquired item not found', 404);
    }
    const id = newId('en');
    const rows = await sql`INSERT INTO enquiries (id, kind, item, item_id, name, phone, enquiry_date)
      VALUES (${id}, ${kind}, ${item}, ${itemId}, ${name}, ${phone}, ${visitDate})
      RETURNING *`;
    const enquiry = mapEnquiry(rows[0]);
    await logAudit('enquiry.created', 'enquiry', id, `${enquiry.kind} · ${enquiry.item}`, 'public');
    return ok({ item: enquiry }, 201);
  } catch (err) {
    return serverError(err);
  }
}
