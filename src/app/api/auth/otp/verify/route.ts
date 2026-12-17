import { NextRequest, NextResponse } from 'next/server';
import {
  ANON_COOKIE,
  SESSION_COOKIE,
  errorResponse,
  isValidEmail,
  normalizeEmail,
  otpHash,
  sessionCookieOptions,
  withNoStore,
} from '@/lib/http';
import {
  createSession,
  createUser,
  getDb,
  getUserByEmail,
  migrateAnonymousVotes,
  toUser,
  type UserRow,
} from '@/lib/db';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  let body: { email?: string; code?: string };
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, 'BAD_JSON', '请求格式不正确');
  }
  const email = normalizeEmail(body.email);
  const code = String(body.code || '').trim();
  if (!isValidEmail(email)) return errorResponse(400, 'INVALID_EMAIL', '请填写正确的邮箱地址');
  if (!/^\d{6}$/.test(code)) return errorResponse(400, 'INVALID_CODE', '请输入 6 位数字验证码');

  const db = getDb();
  const now = Date.now();
  const otp = db
    .prepare(
      'SELECT id, code_hash, expires_at FROM otps WHERE email = ? AND purpose = ? AND used = 0 ORDER BY created_at DESC LIMIT 1',
    )
    .get(email, 'login') as unknown as { id: number; code_hash: string; expires_at: number } | undefined;
  if (!otp) return errorResponse(400, 'OTP_NOT_FOUND', '验证码不存在，请重新获取');
  if (Number(otp.expires_at) < now) return errorResponse(400, 'OTP_EXPIRED', '验证码已过期，请重新获取');
  if (otp.code_hash !== otpHash(email, code)) return errorResponse(400, 'OTP_MISMATCH', '验证码不正确');

  db.prepare('UPDATE otps SET used = 1 WHERE id = ?').run(otp.id);

  let user = getUserByEmail(email);
  let isNew = false;
  if (!user) {
    user = createUser(email);
    isNew = true;
  }
  const session = createSession(user.id);
  const anonVid = request.cookies.get(ANON_COOKIE)?.value;
  if (anonVid) migrateAnonymousVotes(`a:${anonVid}`, `u:${user.id}`);

  const response = NextResponse.json({
    ok: true,
    user: toUser(user as UserRow),
    isNew,
  });
  response.cookies.set(SESSION_COOKIE, session.token, sessionCookieOptions(request));
  return withNoStore(response);
}
