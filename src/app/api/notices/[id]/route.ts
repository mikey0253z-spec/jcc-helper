import { NextResponse } from 'next/server';
import { getNotices } from '@/lib/data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const data = await getNotices();
  const notice = data.items.find((item) => item.id === id);
  if (!notice) {
    return NextResponse.json(
      { ok: false, error: { message: '公告不存在或已下线' } },
      { status: 404 },
    );
  }
  return NextResponse.json({
    ok: true,
    id: notice.id,
    html: notice.html,
    timeText: notice.timeText,
    sourceUrl: notice.sourceUrl,
  });
}
