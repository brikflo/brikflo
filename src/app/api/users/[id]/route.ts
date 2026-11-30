// PATCH /api/users/[id] — block / unblock a user (admin header required):
//   { "status": "blocked" } | { "status": "active" } | { "blocked": true|false }
import { getSql, isDbConfigured, logAudit, mapUser } from '@/lib/db';
import { fail, methodNotAllowed, ok, optBool, parseBody, requireAdmin, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const auth = requireAdmin(req);
    if (auth) return auth;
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

export async function GET() {
  return methodNotAllowed(['PATCH']);
}

export async function POST() {
  return methodNotAllowed(['PATCH']);
}

export async function DELETE() {
  return methodNotAllowed(['PATCH']);
}

export async function PUT() {
  return methodNotAllowed(['PATCH']);
}
