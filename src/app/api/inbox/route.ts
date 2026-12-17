import { NextRequest, NextResponse } from 'next/server';
import { errorResponse, userFromRequest, withNoStore } from '@/lib/http';
import { getInbox } from '@/lib/db';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const user = userFromRequest(request);
  if (!user) return errorResponse(401, 'AUTH_REQUIRED', '请先登录');
  const inbox = getInbox(user.id);
  return withNoStore(NextResponse.json({ ok: true, ...inbox }));
}
