import { NextRequest, NextResponse } from 'next/server';
import { errorResponse, hashPassword, userFromRequest, withNoStore } from '@/lib/http';
import { setPasswordHash } from '@/lib/db';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const user = userFromRequest(request);
  if (!user) return errorResponse(401, 'AUTH_REQUIRED', '请先登录');
  let body: { password?: string };
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, 'BAD_JSON', '请求格式不正确');
  }
  const password = String(body.password || '');
  if (password.length < 8 || password.length > 128) {
    return errorResponse(400, 'INVALID_PASSWORD', '密码长度需为 8–128 位');
  }
  setPasswordHash(user.id, hashPassword(password));
  return withNoStore(NextResponse.json({ ok: true }));
}
