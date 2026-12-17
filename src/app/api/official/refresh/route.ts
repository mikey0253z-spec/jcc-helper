import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { isAdminEmail, isValidInternalSyncToken } from '@/lib/admin';
import { getSeasonsIndex } from '@/lib/data';
import { errorResponse, userFromRequest } from '@/lib/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

let running = false;
let lastFinishedAt = 0;

interface SyncReport {
  failed?: number;
  finishedAt?: string;
}

export async function POST(request: NextRequest) {
  if (!isValidInternalSyncToken(request)) {
    const user = userFromRequest(request);
    if (!user) return errorResponse(401, 'AUTH_REQUIRED', '请先登录管理员账号');
    if (!isAdminEmail(user.email)) {
      return errorResponse(403, 'ADMIN_REQUIRED', '当前账号没有刷新官方数据的权限');
    }
  }

  if (running) {
    return NextResponse.json(
      { ok: false, error: { message: '官方数据正在同步，请稍后再试' } },
      { status: 409 },
    );
  }
  if (Date.now() - lastFinishedAt < 20_000) {
    return NextResponse.json(
      { ok: false, error: { message: '刚刚同步过，请稍后再试' } },
      { status: 429 },
    );
  }

  running = true;
  try {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED ||= '0';
    const scriptUrl = pathToFileURL(path.join(process.cwd(), 'scripts', 'sync-official.mjs')).href;
    const nativeImport = new Function('specifier', 'return import(specifier)') as (
      specifier: string,
    ) => Promise<{ main?: () => Promise<number | void> }>;
    const syncModule = await nativeImport(scriptUrl);
    if (typeof syncModule.main !== 'function') throw new Error('sync module unavailable');
    const failed = await syncModule.main();
    if (failed) {
      return NextResponse.json(
        { ok: false, error: { message: '部分官方数据同步失败，请稍后再试' } },
        { status: 502 },
      );
    }

    const report = JSON.parse(
      await fs.readFile(path.join(process.cwd(), 'public', 'data', 'sync-report.json'), 'utf8'),
    ) as SyncReport;

    revalidatePath('/', 'layout');
    lastFinishedAt = Date.now();
    const index = await getSeasonsIndex();
    const current = index.seasons.find((season) => season.slug === index.currentSeasonId) || index.seasons[0];
    return NextResponse.json({
      ok: true,
      seasonCode: current?.seasonCode,
      version: current?.version,
      fetchedAt: current?.fetchedAt,
      finishedAt: report.finishedAt,
    });
  } catch (error) {
    const raw = error instanceof Error ? error.message : '';
    console.error('[official-refresh]', raw);
    return NextResponse.json(
      { ok: false, error: { message: '官方数据刷新失败，请稍后再试' } },
      { status: 500 },
    );
  } finally {
    running = false;
  }
}
