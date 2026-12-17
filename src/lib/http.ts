import crypto from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import { getUserFromSessionToken, type UserRow } from './db';

export const SESSION_COOKIE = 'yice_session';
export const ANON_COOKIE = 'yice_vid';

export function normalizeEmail(value: unknown): string {
  return String(value || '').trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email) && email.length <= 254;
}

export function otpHash(email: string, code: string): string {
  const pepper = process.env.OTP_PEPPER || 'yice-local-otp-pepper';
  return crypto.createHash('sha256').update(`${pepper}:${email}:${code}`).digest('hex');
}

export function makeOtp(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  if (!stored) return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  try {
    const expected = Buffer.from(parts[2], 'hex');
    const actual = crypto.scryptSync(password, parts[1], expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function userFromRequest(request: NextRequest): UserRow | null {
  return getUserFromSessionToken(request.cookies.get(SESSION_COOKIE)?.value);
}

export function isSecureRequest(request: NextRequest): boolean {
  return (
    request.nextUrl.protocol === 'https:' ||
    request.headers.get('x-forwarded-proto') === 'https'
  );
}

export function sessionCookieOptions(request: NextRequest) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: isSecureRequest(request),
    path: '/',
    maxAge: 30 * 24 * 60 * 60,
  };
}

export function errorResponse(status: number, code: string, message: string) {
  return Response.json(
    { ok: false, error: { code, message } },
    { status, headers: { 'cache-control': 'no-store' } },
  );
}

export function withNoStore(response: NextResponse): NextResponse {
  response.headers.set('cache-control', 'no-store');
  return response;
}

export function voterKeyFromUser(user: UserRow | null): string | null {
  return user ? `u:${user.id}` : null;
}
