import { NextRequest, NextResponse } from 'next/server';
import { errorResponse, sessionCookieOptions, userFromRequest, withNoStore } from '@/lib/http';
import { applySyncMaps } from '@/lib/db';
import type { SyncMap } from '@/lib/types';

export const runtime = 'nodejs';

const KEY_RE = /^(fav:[a-z0-9-]+|plan:[a-z0-9-]+)$/;
const ITEM_RE = /^[A-Za-z0-9_.:-]{1,100}$/;

export async function POST(request: NextRequest) {
  const user = userFromRequest(request);
  if (!user) return errorResponse(401, 'AUTH_REQUIRED', '请先登录');
  let body: { maps?: SyncMap };
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, 'BAD_JSON', '请求格式不正确');
  }
  const incoming = body.maps || {};
  const clean: SyncMap = {};
  let total = 0;
  for (const [key, entries] of Object.entries(incoming)) {
    if (!KEY_RE.test(key) || !entries || typeof entries !== 'object') continue;
    for (const [itemId, value] of Object.entries(entries)) {
      if (!ITEM_RE.test(itemId) || !value || typeof value !== 'object') continue;
      if (typeof value.on !== 'boolean' || typeof value.ts !== 'number' || !Number.isFinite(value.ts)) continue;
      total += 1;
      if (total > 1500) return errorResponse(400, 'TOO_MANY_ITEMS', '同步数据过大，请刷新后重试');
      const ts = Math.max(0, Math.min(Math.round(value.ts), Date.now() + 5 * 60 * 1000));
      (clean[key] ||= {})[itemId] = { on: value.on, ts };
    }
  }
  const maps = applySyncMaps(user.id, clean);
  const response = NextResponse.json({ ok: true, maps, serverTime: Date.now() });
  return withNoStore(response);
}
