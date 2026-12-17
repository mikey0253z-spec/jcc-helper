'use client';

import { Suspense } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import clsx from 'clsx';
import type { SeasonMeta } from '@/lib/types';
import { formatTimeText, gameVersionText } from '@/lib/display';
import { SeasonSwitcher, SeasonSwitcherFallback } from './season-switcher';

/** 顶部横向赛季信息栏：赛季切换、游戏版本、资料库同步时间（三种版本含义分开显示） */
export function SeasonBar({
  seasons,
  currentSeasonId,
  isHome,
}: {
  seasons: SeasonMeta[];
  currentSeasonId: string;
  isHome: boolean;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const segments = pathname.split('/').filter(Boolean);
  const pathSeason = segments[0] === 'lineups' && segments[1] ? segments[1] : null;
  const querySeason = searchParams.get('season');
  const selected =
    (pathSeason && seasons.some((season) => season.slug === pathSeason) && pathSeason) ||
    (querySeason && seasons.some((season) => season.slug === querySeason) && querySeason) ||
    currentSeasonId;
  const meta = seasons.find((season) => season.slug === selected) || seasons[0];
  const syncDate = meta?.fetchedAt ? formatTimeText(meta.fetchedAt).slice(5) : '';
  const libraryUpdated = meta?.lineupTime ? formatTimeText(meta.lineupTime) : '';
  const gameDataUpdated = meta?.chessTime ? formatTimeText(meta.chessTime) : '';
  const detailTitle = [
    gameVersionText(meta?.version),
    libraryUpdated ? `官方阵容资料更新：${libraryUpdated}` : '',
    gameDataUpdated ? `官方棋子/装备数据更新：${gameDataUpdated}` : '',
    meta?.fetchedAt ? `本机资料库同步：${formatTimeText(meta.fetchedAt)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section className={clsx('season-bar', isHome && 'is-home-bar')} aria-label="当前赛季信息">
      <div className="season-bar-left">
        <Suspense fallback={<SeasonSwitcherFallback />}>
          <SeasonSwitcher seasons={seasons} currentSeasonId={currentSeasonId} />
        </Suspense>
        {meta?.version ? (
          <span className="season-bar-version" title={detailTitle}>
            {gameVersionText(meta.version)}
          </span>
        ) : null}
      </div>
      <div className="season-bar-right" title={detailTitle}>
        <i className="season-bar-dot" aria-hidden="true" />
        <span className="season-bar-source">腾讯官方资料库</span>
        {syncDate ? (
          <>
            <span className="season-bar-sep" aria-hidden="true">·</span>
            <span>同步于 {syncDate}</span>
          </>
        ) : null}
      </div>
    </section>
  );
}
