import { NextRequest, NextResponse } from 'next/server';
import {
  ANON_COOKIE,
  SESSION_COOKIE,
  errorResponse,
  isValidEmail,
  normalizeEmail,
  sessionCookieOptions,
  verifyPassword,
  withNoStore,
} from '@/lib/http';
import {
  createSession,
  getUserByEmail,
  migrateAnonymousVotes,
  toUser,
} from '@/lib/db';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  let body: { email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, 'BAD_JSON', '请求格式不正确');
  }
  const email = normalizeEmail(body.email);
  const password = String(body.password || '');
  if (!isValidEmail(email) || !password) {
    return errorResponse(400, 'INVALID_INPUT', '请填写邮箱和密码');
  }
  const user = getUserByEmail(email);
  if (!user || !user.password_hash || !verifyPassword(password, user.password_hash)) {
    return errorResponse(401, 'PASSWORD_LOGIN_FAILED', '邮箱或密码不正确；没设过密码请先用验证码登录');
  }
  const session = createSession(user.id);
  const anonVid = request.cookies.get(ANON_COOKIE)?.value;
  if (anonVid) migrateAnonymousVotes(`a:${anonVid}`, `u:${user.id}`);
  const response = NextResponse.json({ ok: true, user: toUser(user), isNew: false });
  response.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(request));
  return withNoStore(response);
}
