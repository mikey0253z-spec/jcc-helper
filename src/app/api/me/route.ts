import { NextRequest, NextResponse } from 'next/server';
import { isAdminEmail } from '@/lib/admin';
import { errorResponse, sessionCookieOptions, withNoStore } from '@/lib/http';
import { getDb, getInbox, getUserById, getUserSyncMaps, toUser } from '@/lib/db';
import { userFromRequest } from '@/lib/http';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const user = userFromRequest(request);
  if (!user) return errorResponse(401, 'AUTH_REQUIRED', '请先登录');
  const inbox = getInbox(user.id);
  const response = NextResponse.json({
    ok: true,
    user: toUser(user),
    isAdmin: isAdminEmail(user.email),
    hasPassword: Boolean(user.password_hash),
    maps: getUserSyncMaps(user.id),
    unreadCount: inbox.unreadCount,
  });
  return withNoStore(response);
}

export async function PATCH(request: NextRequest) {
  const user = userFromRequest(request);
  if (!user) return errorResponse(401, 'AUTH_REQUIRED', '请先登录');
  let body: { nickname?: string | null };
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, 'BAD_JSON', '请求格式不正确');
  }
  const raw = String(body.nickname ?? '').trim();
  if (raw && !/^[\u4e00-\u9fa5A-Za-z0-9_]{2,12}$/.test(raw)) {
    return errorResponse(400, 'INVALID_NICKNAME', '昵称需为 2–12 位中英文、数字或下划线');
  }
  getDb().prepare('UPDATE users SET nickname = ? WHERE id = ?').run(raw || null, user.id);
  const updated = getUserById(user.id);
  return NextResponse.json({ ok: true, user: updated ? toUser(updated) : toUser(user) });
}
