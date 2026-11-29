// GET /api/enquiries — list (?kind=visit|contact).
// POST /api/enquiries — file a visit/contact enquiry.
import { getSql, isDbConfigured, mapEnquiry, newId, today } from '@/lib/db';
import { fail, firstError, ok, optStr, parseBody, parseLimit, reqStr, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const sp = new URL(req.url).searchParams;
    const kind = sp.get('kind');
    if (kind && !['visit', 'contact'].includes(kind)) return fail('Unknown enquiry kind', 400);
    const sql = getSql();
    const rows = await sql`
      SELECT * FROM enquiries
      WHERE (${kind}::text IS NULL OR kind = ${kind})
      ORDER BY created_at DESC
      LIMIT ${parseLimit(sp)}`;
    return ok({ items: rows.map(mapEnquiry), count: rows.length });
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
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
    ]);
    if (err) return fail(err, 400);
    const itemId = optStr(body, 'itemId', 100);
    const sql = getSql();
    const rows = await sql`INSERT INTO enquiries (id, kind, item, item_id, name, phone, enquiry_date)
      VALUES (${newId('en')}, ${kind}, ${item}, ${itemId}, ${name}, ${phone}, ${today()})
      RETURNING *`;
    return ok({ item: mapEnquiry(rows[0]) }, 201);
  } catch (err) {
    return serverError(err);
  }
}
