import { NextRequest, NextResponse } from 'next/server';
import { ANON_COOKIE, withNoStore } from '@/lib/http';
import { getVoteSummary } from '@/lib/db';
import { userFromRequest } from '@/lib/http';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const ids = String(request.nextUrl.searchParams.get('ids') || '')
    .split(',')
    .map((id) => id.trim())
    .filter((id) => /^[A-Za-z0-9_-]{1,80}$/.test(id))
    .slice(0, 120);
  const user = userFromRequest(request);
  const anon = request.cookies.get(ANON_COOKIE)?.value;
  const voterKey = user ? `u:${user.id}` : anon ? `a:${anon}` : null;
  const items: Record<string, ReturnType<typeof getVoteSummary>> = {};
  for (const id of ids) items[id] = getVoteSummary(id, voterKey);
  const response = NextResponse.json({ ok: true, items });
  return withNoStore(response);
}
