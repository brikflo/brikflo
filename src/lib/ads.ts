// Advertisement input validation (feature/advertisements — Worker A).
// Shared by POST /api/ads and PATCH /api/ads/[id] so both endpoints
// enforce the same allowlists. `partial` = PATCH mode: absent fields
// are left alone; present-but-invalid fields are 400s.
import { AD_PLACEMENTS, AD_TARGET_TYPES, AD_TYPES, type AdPlacement, type AdType } from './db';
import { optStr, reqNum, reqStr } from './http';

export interface AdInput {
  title?: string;
  type?: AdType;
  targetType?: 'property' | 'stay' | 'product' | 'none' | null;
  targetId?: string | null;
  imageUrl?: string | null;
  linkUrl?: string | null;
  placement?: AdPlacement;
  startAt?: string | null;
  endAt?: string | null;
  status?: 'active' | 'paused' | 'expired';
  createdBy?: string | null;
  price?: number;
}

function parseDate(v: unknown): string | null | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string') return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function validateAdInput(
  body: Record<string, unknown>,
  opts: { partial: boolean },
): { error: string | null; value: AdInput } {
  const title = opts.partial
    ? (body.title === undefined ? undefined : reqStr(body, 'title', 200))
    : reqStr(body, 'title', 200);
  const typeRaw = body.type === undefined ? undefined : (typeof body.type === 'string' ? body.type : null);
  const placementRaw = body.placement === undefined ? undefined : (typeof body.placement === 'string' ? body.placement : null);
  const targetTypeRaw = body.target_type === undefined && body.targetType === undefined
    ? undefined
    : (typeof (body.target_type ?? body.targetType) === 'string' ? String(body.target_type ?? body.targetType) : null);
  const statusRaw = body.status === undefined ? undefined : (typeof body.status === 'string' ? body.status : null);
  const startAt = body.start_at === undefined && body.startAt === undefined && body.startDate === undefined
    ? undefined
    : parseDate(body.start_at ?? body.startAt ?? body.startDate);
  const endAt = body.end_at === undefined && body.endAt === undefined && body.endDate === undefined
    ? undefined
    : parseDate(body.end_at ?? body.endAt ?? body.endDate);
  const price = body.price === undefined || body.price === null ? undefined : reqNum(body, 'price');

  if (!opts.partial && !title) return { error: 'title is required', value: {} };
  if (opts.partial && body.title !== undefined && !title) {
    return { error: 'title must be a non-empty string of at most 200 characters', value: {} };
  }
  if (typeRaw !== undefined && (typeRaw === null || !AD_TYPES.includes(typeRaw as AdType))) {
    return { error: 'type must be hotel, product or banner', value: {} };
  }
  if (placementRaw !== undefined && (placementRaw === null || !AD_PLACEMENTS.includes(placementRaw as AdPlacement))) {
    return { error: 'placement must be homepage, marketplace, stays or properties', value: {} };
  }
  if (targetTypeRaw !== undefined && targetTypeRaw !== null
    && !(AD_TARGET_TYPES as readonly string[]).includes(targetTypeRaw)) {
    return { error: 'target_type must be property, stay, product or none', value: {} };
  }
  if (statusRaw !== undefined && (statusRaw === null || !['active', 'paused', 'expired'].includes(statusRaw))) {
    return { error: 'status must be active, paused or expired', value: {} };
  }
  if (startAt === null) return { error: 'start_at must be a valid date', value: {} };
  if (endAt === null) return { error: 'end_at must be a valid date', value: {} };
  if (startAt && endAt && new Date(endAt).getTime() <= new Date(startAt).getTime()) {
    return { error: 'end_at must be after start_at', value: {} };
  }
  if (price !== undefined && (price === null || price < 0)) {
    return { error: 'price must be a number >= 0', value: {} };
  }

  return {
    error: null,
    value: {
      ...(title !== undefined ? { title } : {}),
      ...(typeRaw !== undefined && typeRaw !== null ? { type: typeRaw as AdType } : {}),
      ...(targetTypeRaw !== undefined ? { targetType: targetTypeRaw as AdInput['targetType'] } : {}),
      ...(body.target_id !== undefined || body.targetId !== undefined
        ? { targetId: optStr(body, 'target_id', 200) ?? optStr(body, 'targetId', 200) } : {}),
      ...(body.image_url !== undefined || body.imageUrl !== undefined
        ? { imageUrl: optStr(body, 'image_url', 2000) ?? optStr(body, 'imageUrl', 2000) } : {}),
      ...(body.link_url !== undefined || body.linkUrl !== undefined
        ? { linkUrl: optStr(body, 'link_url', 2000) ?? optStr(body, 'linkUrl', 2000) } : {}),
      ...(placementRaw !== undefined && placementRaw !== null ? { placement: placementRaw as AdPlacement } : {}),
      ...(startAt !== undefined ? { startAt: startAt ?? null } : {}),
      ...(endAt !== undefined ? { endAt: endAt ?? null } : {}),
      ...(statusRaw !== undefined && statusRaw !== null
        ? { status: statusRaw as 'active' | 'paused' | 'expired' } : {}),
      ...(body.created_by !== undefined || body.createdBy !== undefined || body.advertiser !== undefined
        ? { createdBy: optStr(body, 'created_by', 200) ?? optStr(body, 'createdBy', 200) ?? optStr(body, 'advertiser', 200) } : {}),
      ...(price !== undefined && price !== null ? { price } : {}),
    },
  };
}
