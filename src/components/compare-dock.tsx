'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { GitCompare, X } from 'lucide-react';
import { useCompare } from '@/lib/compare';

interface CompareDockSeason {
  slug: string;
  seasonCode: string;
  name: string;
}

/**
 * 悬浮对比栏。内部使用 useSearchParams 的组件放在 Suspense 里，
 * 这样无论挂在 AppShell 的哪个位置，预渲染时都不会因缺少边界而失败。
 */
export function CompareDock({
  seasons,
  currentSeasonId,
}: {
  seasons: CompareDockSeason[];
  currentSeasonId: string;
}) {
  return (
    <Suspense fallback={null}>
      <CompareDockInner seasons={seasons} currentSeasonId={currentSeasonId} />
    </Suspense>
  );
}

function CompareDockInner({
  seasons,
  currentSeasonId,
}: {
  seasons: CompareDockSeason[];
  currentSeasonId: string;
}) {
  const pathname = usePathname() || '';
  const searchParams = useSearchParams();

  // 与 season-bar.tsx 一致：/lineups/<slug> 优先，其次 ?season=，最后回落到当前赛季。
  const segments = pathname.split('/').filter(Boolean);
  const pathSeason = segments[0] === 'lineups' && segments[1] ? segments[1] : null;
  const querySeason = searchParams.get('season');
  const selectedSlug =
    (pathSeason && seasons.some((season) => season.slug === pathSeason) && pathSeason) ||
    (querySeason && seasons.some((season) => season.slug === querySeason) && querySeason) ||
    currentSeasonId;
  const meta =
    seasons.find((season) => season.slug === selectedSlug) ||
    seasons.find((season) => season.slug === currentSeasonId) ||
    seasons[0];

  const { ids, clear } = useCompare(selectedSlug);

  if (!meta || ids.length === 0 || pathname === '/compare') return null;

  return (
    <div className="compare-dock" role="region" aria-label="阵容对比快捷栏" data-no-card-nav>
      <div className="compare-dock-info">
        <span className="compare-dock-icon" aria-hidden="true">
          <GitCompare size={16} />
        </span>
        <span className="compare-dock-text">
          已选 <b>{ids.length}</b> 套 · {meta.seasonCode}
        </span>
      </div>
      <div className="compare-dock-actions">
        <button
          type="button"
          className="icon-action compare-dock-clear"
          aria-label="清空对比"
          title="清空已选阵容"
          onClick={clear}
        >
          <X size={16} aria-hidden="true" />
        </button>
        <Link
          href={`/compare?season=${encodeURIComponent(selectedSlug)}`}
          className="btn btn-primary btn-sm compare-dock-go"
        >
          开始对比
        </Link>
      </div>
    </div>
  );
}
