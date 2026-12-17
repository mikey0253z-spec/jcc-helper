import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  ANON_COOKIE,
  errorResponse,
  sessionCookieOptions,
  userFromRequest,
  withNoStore,
} from '@/lib/http';
import { getDb, getVoteSummary } from '@/lib/db';

export const runtime = 'nodejs';

const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;

function resolveVoter(request: NextRequest): { voterKey: string; anonToSet?: string } {
  const user = userFromRequest(request);
  if (user) return { voterKey: `u:${user.id}` };
  const existing = request.cookies.get(ANON_COOKIE)?.value;
  if (existing) return { voterKey: `a:${existing}` };
  const fresh = crypto.randomUUID();
  return { voterKey: `a:${fresh}`, anonToSet: fresh };
}

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const { voterKey } = resolveVoter(request);
  if (!ID_RE.test(id)) return errorResponse(400, 'INVALID_ID', '阵容码标识不正确');
  const response = NextResponse.json({ ok: true, ...getVoteSummary(id, voterKey) });
  return withNoStore(response);
}

export async function PUT(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!ID_RE.test(id)) return errorResponse(400, 'INVALID_ID', '阵容码标识不正确');
  let body: { value?: number | null };
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, 'BAD_JSON', '请求格式不正确');
  }
  const value = body.value;
  if (value !== null && !(Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 5)) {
    return errorResponse(400, 'INVALID_VOTE', '投票值需为 1–5，或 null 取消投票');
  }
  const { voterKey, anonToSet } = resolveVoter(request);
  const db = getDb();
  const now = Date.now();
  if (value === null) {
    db.prepare('DELETE FROM votes WHERE code_id = ? AND voter_key = ?').run(id, voterKey);
  } else {
    const recent = db
      .prepare('SELECT updated_at FROM votes WHERE code_id = ? AND voter_key = ?')
      .get(id, voterKey) as unknown as { updated_at: number } | undefined;
    if (recent && now - Number(recent.updated_at) < 800) {
      return errorResponse(429, 'VOTE_RATE_LIMIT', '投票太快了，请稍后再试');
    }
    db.prepare(
      `INSERT INTO votes (code_id, voter_key, value, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (code_id, voter_key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    ).run(id, voterKey, Number(value), now);
  }
  const response = NextResponse.json({ ok: true, ...getVoteSummary(id, voterKey) });
  if (anonToSet) {
    response.cookies.set(ANON_COOKIE, anonToSet, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 365 * 24 * 60 * 60,
      secure: request.nextUrl.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https',
    });
  }
  return withNoStore(response);
}
