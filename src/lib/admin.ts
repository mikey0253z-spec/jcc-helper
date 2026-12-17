import 'server-only';
import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';

function parseAdminEmails(): string[] {
  return String(process.env.ADMIN_EMAILS || '')
    .split(/[\s,;]+/)
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return parseAdminEmails().includes(email.trim().toLowerCase());
}

export function isValidInternalSyncToken(request: NextRequest): boolean {
  const expected = String(process.env.SYNC_INTERNAL_TOKEN || '').trim();
  if (!expected) return false;
  const provided = String(request.headers.get('x-chanyiju-internal-token') || '').trim();
  if (!provided) return false;
  const expectedBuffer = Buffer.from(expected);
  const providedBuffer = Buffer.from(provided);
  return (
    expectedBuffer.length === providedBuffer.length &&
    crypto.timingSafeEqual(expectedBuffer, providedBuffer)
  );
}
