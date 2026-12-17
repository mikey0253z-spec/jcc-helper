import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { errorResponse, isValidEmail, makeOtp, normalizeEmail, otpHash, withNoStore } from '@/lib/http';
import { sendOtpMail } from '@/lib/mail';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  let body: { email?: string; purpose?: string };
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, 'BAD_JSON', '请求格式不正确');
  }
  const email = normalizeEmail(body.email);
  const purpose = body.purpose === 'delete' ? 'delete' : 'login';
  if (!isValidEmail(email)) return errorResponse(400, 'INVALID_EMAIL', '请填写正确的邮箱地址');

  const db = getDb();
  const now = Date.now();
  const recent = db
    .prepare('SELECT created_at FROM otps WHERE email = ? AND purpose = ? AND created_at > ? ORDER BY created_at DESC LIMIT 1')
    .get(email, purpose, now - 60_000) as unknown as { created_at: number } | undefined;
  if (recent) {
    const retryAfter = Math.max(1, Math.ceil((60_000 - (now - Number(recent.created_at))) / 1000));
    return errorResponse(429, 'OTP_RATE_LIMIT', `操作太频繁，请 ${retryAfter} 秒后再试`);
  }
  const hourly = db
    .prepare('SELECT COUNT(*) AS count FROM otps WHERE email = ? AND created_at > ?')
    .get(email, now - 60 * 60 * 1000) as unknown as { count: number };
  if (Number(hourly.count) >= 10) {
    return errorResponse(429, 'OTP_HOURLY_LIMIT', '本小时验证码发送次数已达上限，请稍后再试');
  }

  const code = makeOtp();
  db.prepare('INSERT INTO otps (email, code_hash, purpose, expires_at, created_at) VALUES (?, ?, ?, ?, ?)').run(
    email,
    otpHash(email, code),
    purpose,
    now + 10 * 60 * 1000,
    now,
  );

  let sent = false;
  let mailError: string | null = null;
  try {
    sent = await sendOtpMail(email, code);
  } catch (error) {
    mailError = error instanceof Error ? error.message : '邮件发送失败';
  }
  if (mailError) return errorResponse(502, 'MAIL_FAILED', '验证码邮件发送失败，请稍后重试');

  const response = NextResponse.json({
    ok: true,
    accepted: true,
    retryAfterSeconds: 60,
    mailConfigured: sent,
    ...(sent ? {} : { devCode: code }),
  });
  return withNoStore(response);
}
