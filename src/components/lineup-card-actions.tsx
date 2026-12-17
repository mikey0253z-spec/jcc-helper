'use client';

import { Flag, Star } from 'lucide-react';
import { useUserData } from './providers';
import { CompareButton } from './compare-button';

export function LineupCardActions({
  seasonSlug,
  lineupId,
  title,
  showPlan = true,
  showCompare = false,
}: {
  seasonSlug: string;
  lineupId: string;
  title: string;
  showPlan?: boolean;
  showCompare?: boolean;
}) {
  const { isFav, isPlanned, toggleFav, togglePlan } = useUserData();
  const fav = isFav(seasonSlug, lineupId);
  const planned = isPlanned(seasonSlug, lineupId);
  return (
    <div className="lineup-card-actions" data-no-card-nav onPointerDown={(event) => event.stopPropagation()}>
      {showPlan ? (
        <button
          type="button"
          className={`plan-mini ${planned ? 'is-on' : ''}`}
          aria-label={planned ? `取消本局预定 ${title}` : `预定 ${title}（标记本局要走的阵容）`}
          aria-pressed={planned}
          title={
            planned
              ? '取消本局预定（不影响收藏）'
              : '预定：标记本局要走的阵容，智能推荐可只在预定里看；与收藏无关'
          }
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            togglePlan(seasonSlug, lineupId, '预定阵容');
          }}
        >
          <Flag size={13} strokeWidth={2.2} fill={planned ? 'currentColor' : 'none'} />
          <span>{planned ? '已预定' : '预定'}</span>
        </button>
      ) : null}
      <button
        type="button"
        className={`icon-action ${fav ? 'is-on is-fav' : ''}`}
        aria-label={fav ? `取消收藏 ${title}` : `收藏 ${title}`}
        aria-pressed={fav}
        title={fav ? '取消收藏（不影响本局预定）' : '收藏：保存到「我的收藏」，与预定无关'}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          toggleFav(seasonSlug, lineupId, '收藏');
        }}
      >
        <Star size={18} strokeWidth={2} fill={fav ? 'currentColor' : 'none'} />
      </button>
      {showCompare ? (
        <CompareButton seasonSlug={seasonSlug} lineupId={lineupId} title={title} variant="icon" />
      ) : null}
    </div>
  );
}
