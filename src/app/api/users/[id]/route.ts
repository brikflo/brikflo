// PATCH /api/users/[id] — block / unblock a user:
//   { "status": "blocked" } | { "status": "active" } | { "blocked": true|false }
import { getSql, isDbConfigured, logAudit, mapUser } from '@/lib/db';
import { fail, ok, optBool, parseBody, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const blocked = optBool(body, 'blocked');
    let status = typeof body.status === 'string' ? body.status : null;
    if (status === null && blocked !== undefined) status = blocked ? 'blocked' : 'active';
    if (!status || !['active', 'blocked'].includes(status)) {
      return fail('status must be active or blocked', 400);
    }
    const sql = getSql();
    const updated = await sql`UPDATE users SET status = ${status}
      WHERE id = ${params.id} RETURNING *`;
    if (updated.length === 0) return fail('User not found', 404);
    const item = mapUser(updated[0]);
    await logAudit(`user.${status}`, 'user', params.id, item.name);
    return ok({ item });
  } catch (err) {
    return serverError(err);
  }
}
