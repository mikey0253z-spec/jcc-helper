import { NextRequest, NextResponse } from 'next/server';
import { errorResponse, userFromRequest } from '@/lib/http';
import { getDb } from '@/lib/db';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  let body: { text?: string; contact?: string; route?: string };
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, 'BAD_JSON', '请求格式不正确');
  }
  const text = String(body.text || '').trim();
  const contact = String(body.contact || '').trim();
  const route = String(body.route || '').trim();
  if (text.length < 2 || text.length > 2000) return errorResponse(400, 'INVALID_TEXT', '反馈内容需为 2–2000 字');
  if (contact.length > 120) return errorResponse(400, 'INVALID_CONTACT', '联系方式过长');
  const user = userFromRequest(request);
  getDb()
    .prepare('INSERT INTO feedback (user_id, text, contact, route, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(user?.id || null, text, contact || null, route.slice(0, 200) || null, Date.now());
  return NextResponse.json({ ok: true }, { status: 201 });
}
