// GET /api/contact — list contact messages, newest first (admin header required).
// POST /api/contact — store a contact-form message { name, email, message }.
import { getSql, isDbConfigured, logAudit, mapContactMessage, newId } from '@/lib/db';
import { fail, firstError, ok, paged, parseBody, parsePage, rateLimit, reqStr, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
    const { limit, offset } = parsePage(new URL(req.url).searchParams);
    const sql = getSql();
    const [totalRows] = await sql`SELECT count(*)::int AS total FROM contact_messages`;
    const rows = await sql`
      SELECT * FROM contact_messages
      ORDER BY created_at DESC
      LIMIT ${limit} OFFSET ${offset}`;
    return ok(paged(rows.map(mapContactMessage), Number(totalRows.total ?? 0), limit, offset));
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
    const name = reqStr(body, 'name', 200);
    const email = reqStr(body, 'email', 200);
    const message = reqStr(body, 'message', 5000);
    const err = firstError([
      !name ? 'name is required' : null,
      !email || !/^\S+@\S+\.\S+$/.test(email) ? 'a valid email is required' : null,
      !message ? 'message is required' : null,
    ]);
    if (err) return fail(err, 400);
    const sql = getSql();
    const id = newId('cm');
    const rows = await sql`INSERT INTO contact_messages (id, name, email, message)
      VALUES (${id}, ${name}, ${email}, ${message}) RETURNING *`;
    const item = mapContactMessage(rows[0]);
    await logAudit('contact.created', 'contact', id, `${item.name} · ${item.email}`, 'public');
    return ok({ item }, 201);
  } catch (err) {
    return serverError(err);
  }
}
