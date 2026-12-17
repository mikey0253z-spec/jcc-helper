'use client';

import clsx from 'clsx';
import type { RecSeason, RecommendationAnalysis } from '@/lib/recommend';
import { GameImage } from './game-image';
import { TierBadge } from './tier-badge';

/**
 * Top3 之后的其余候选列表；点击某一行会选中该阵容并在作战卡区域查看。
 * 无手牌时不展示任何匹配百分比/分数，结论统一为「按官方评级」。
 */
export function CandidateList({
  season,
  items,
  totalCount,
  offset,
  selectedId,
  best,
  hasHand,
  planMode,
  showAll,
  onToggleShowAll,
  onSelect,
}: {
  season: RecSeason;
  items: RecommendationAnalysis[];
  totalCount: number;
  offset: number;
  selectedId: string | null | undefined;
  best: RecommendationAnalysis | undefined;
  hasHand: boolean;
  planMode: boolean;
  showAll: boolean;
  onToggleShowAll: () => void;
  onSelect: (id: string) => void;
}) {
  if (!items.length) return null;
  return (
    <section className="r2-candidates panel" aria-label="其余候选阵容">
      <div className="r2-candidates-head">
        <h3>{planMode ? '其余预定阵容' : '其他候选'}</h3>
        {!planMode && totalCount > 6 ? (
          <button
            type="button"
            className="text-link r2-showall"
            onClick={onToggleShowAll}
            aria-expanded={showAll}
          >
            {showAll ? '收起' : `展开全部 ${totalCount} 套`}
          </button>
        ) : null}
      </div>
      <div className="r2-candidate-list">
        {items.map((analysis, index) => {
          const lineup = analysis.lineup;
          const carryId = lineup.carries[0] || lineup.board[0]?.hero;
          const carry = carryId ? season.heroes[carryId] : null;
          const active = selectedId === lineup.id;
          const isBest = best?.lineup.id === lineup.id;
          const missCount = analysis.heroStats.total - analysis.heroStats.owned;
          const usableItems = analysis.items.ready.length + analysis.items.craft.length;
          const showScore = hasHand && analysis.score != null;
          let verdict = '按官方评级';
          if (showScore) {
            if (isBest) verdict = '当前最匹配';
            else {
              const gap = (best?.score ?? analysis.score ?? 0) - (analysis.score ?? 0);
              verdict =
                gap < 0.06
                  ? '差不多，都能走'
                  : gap > 0.18
                    ? `差 ${missCount} 张，不建议转`
                    : `差 ${missCount} 张，先留着`;
            }
          }
          const tier = String(lineup.quality || 'C').toUpperCase();
          return (
            <button
              type="button"
              key={lineup.id}
              className={clsx('r2-candidate', active && 'is-on')}
              onClick={() => onSelect(lineup.id)}
              aria-pressed={active}
              title={lineup.title}
            >
              <span className="r2-candidate-rank">{String(offset + index + 1).padStart(2, '0')}</span>
              <span className="r2-candidate-avatar">
                <GameImage src={carry?.pic} alt={carry?.name || ''} fallback={carry?.name || '?'} />
              </span>
              <span className="r2-candidate-main">
                <b title={lineup.title}>{lineup.name || lineup.title}</b>
                <em>
                  <TierBadge tier={lineup.quality} label={false} />
                  {lineup.tagName || '官方攻略'} · {lineup.author?.name || '官方阵容'}
                </em>
                <span className="r2-candidate-meta">
                  已有 {analysis.heroStats.owned}/{analysis.heroStats.total}
                  {usableItems ? ` · 可用装备 ${usableItems}` : ''}
                  {analysis.competition.penalty > 0
                    ? ` · 竞争折扣 -${Math.round(analysis.competition.penalty * 100)}`
                    : ''}
                </span>
                <span className={clsx('r2-candidate-verdict', showScore && isBest && 'is-best')}>
                  {verdict}
                </span>
              </span>
              {showScore ? (
                <span className="r2-candidate-score">
                  <b>{Math.round((analysis.score ?? 0) * 100)}</b>
                  <i>
                    <em style={{ width: `${Math.max(3, Math.round((analysis.score ?? 0) * 100))}%` }} />
                  </i>
                </span>
              ) : (
                <span className="r2-candidate-score is-official" aria-label={`官方评级 ${tier}`}>
                  {tier}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
