// POST /api/admin/bulk — bulk listing actions for the admin panel.
//   { kind: 'property' | 'product' | 'stay',
//     ids: string[] (max 100),
//     action: 'hide' | 'show' | 'approve' | 'reject' | 'delete' }
// Each item is audited individually (best-effort, via logAudit).
import { getSql, isDbConfigured, logAudit } from '@/lib/db';
import { fail, ok, parseBody, serverError } from '@/lib/http';

export const dynamic = 'force-dynamic';

const TABLES: Record<string, { table: string; label: string }> = {
  property: { table: 'properties', label: 'property' },
  product: { table: 'products', label: 'product' },
  stay: { table: 'stays', label: 'stay' },
};

const ACTIONS = ['hide', 'show', 'approve', 'reject', 'delete'] as const;

export async function POST(req: Request) {
  try {
    if (!isDbConfigured()) return fail('Database is not configured', 500);
    const body = await parseBody(req);
    if (!body) return fail('Invalid JSON body', 400);
    const kind = typeof body.kind === 'string' ? body.kind : '';
    const action = typeof body.action === 'string' ? body.action : '';
    const ids = Array.isArray(body.ids) ? body.ids.map(String).filter(Boolean).slice(0, 100) : [];
    if (!TABLES[kind]) return fail('kind must be property, product or stay', 400);
    if (!(ACTIONS as readonly string[]).includes(action)) {
      return fail('action must be hide, show, approve, reject or delete', 400);
    }
    if (ids.length === 0) return fail('ids must be a non-empty array', 400);
    const { table, label } = TABLES[kind];
    const sql = getSql();
    const status =
      action === 'hide' ? 'hidden'
      : action === 'show' ? 'approved'
      : action === 'approve' ? 'approved'
      : action === 'reject' ? 'rejected' : null;
    let affected = 0;
    if (action === 'delete') {
      const rows = await sql.query(
        `DELETE FROM ${table} WHERE id = ANY($1::text[]) RETURNING id`,
        [ids],
      );
      affected = rows.length;
      for (const r of rows) {
        await logAudit(`${label}.deleted`, label, String(r.id));
      }
    } else {
      const rows = await sql.query(
        `UPDATE ${table} SET status = $1, updated_at = now()
         WHERE id = ANY($2::text[]) RETURNING id`,
        [status, ids],
      );
      affected = rows.length;
      for (const r of rows) {
        await logAudit(`${label}.${status}`, label, String(r.id));
      }
    }
    return ok({ ok: true, kind, action, requested: ids.length, affected });
  } catch (err) {
    return serverError(err);
  }
}
