import { NextRequest, NextResponse } from 'next/server';
import { errorResponse, userFromRequest, withNoStore } from '@/lib/http';
import { getInbox, markInboxRead } from '@/lib/db';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const user = userFromRequest(request);
  if (!user) return errorResponse(401, 'AUTH_REQUIRED', '请先登录');
  let body: { all?: boolean; ids?: number[] };
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, 'BAD_JSON', '请求格式不正确');
  }
  if (body.all) {
    markInboxRead(user.id, 'all');
  } else {
    const ids = Array.isArray(body.ids)
      ? body.ids.filter((id) => Number.isInteger(id) && Number(id) > 0).slice(0, 100)
      : [];
    if (ids.length) markInboxRead(user.id, ids);
  }
  return withNoStore(NextResponse.json({ ok: true, ...getInbox(user.id) }));
}
