'use client';

import Link from 'next/link';
import clsx from 'clsx';
import { ArrowRight, Check, Flag, Star } from 'lucide-react';
import type { Lineup } from '@/lib/types';
import type {
  RecInput,
  RecReasonKind,
  RecSeason,
  RecommendationAnalysis,
} from '@/lib/recommend';
import { useUserData } from './providers';
import { GameImage } from './game-image';
import { TierBadge } from './tier-badge';
import { CompareButton } from './compare-button';

const COMPONENT_LABEL = {
  hero: '英雄',
  item: '装备',
  augment: '海克斯',
} as const;

const REASON_LABEL: Record<RecReasonKind, string> = {
  hero: '英雄',
  item: '装备',
  augment: '海克斯',
  meta: '评级',
  plan: '预定',
  stage: '阶段',
  rival: '同行',
};

/** 与主C同名的英雄 id 字符串比较（官方数据里一个名字只对应一个英雄）。 */
function mainCarryId(lineup: Lineup): string {
  return lineup.carries[0] || lineup.board[0]?.hero || '';
}

/** 主C核心装备：该英雄 unit.items 优先，补 carryMain / carryBackup，去重。 */
function carryCoreItemIds(lineup: Lineup, season: RecSeason): string[] {
  const carryId = mainCarryId(lineup);
  const unit = lineup.board.find((item) => item.hero === carryId);
  return [...new Set([...(unit?.items || []), ...lineup.carryMain, ...lineup.carryBackup])].filter(
    (id) => Boolean(season.items[id]),
  );
}

/** 还缺的关键英雄：优先主C，其次其他核心/带装英雄，再按费用与现有缺口排序，最多 5 个。 */
function keyMissingHeroIds(
  analysis: RecommendationAnalysis,
  season: RecSeason,
): string[] {
  const missing = new Set(analysis.gaps.heroIds);
  if (!missing.size) return [];
  const board = analysis.lineup.board;
  const carry = mainCarryId(analysis.lineup);
  const itemCount = new Map(board.map((unit) => [unit.hero, unit.items.length]));
  const priority = (id: string) => {
    if (id === carry) return 3;
    if (analysis.lineup.carries.includes(id)) return 2;
    return (itemCount.get(id) || 0) > 0 ? 1 : 0;
  };
  return [...missing]
    .sort(
      (a, b) =>
        priority(b) - priority(a) ||
        (season.heroes[b]?.cost || 0) - (season.heroes[a]?.cost || 0),
    )
    .slice(0, 3 + 2);
}

/** 缺少的关键散件：由 partial/need 行的 lack 汇总去重并计数。 */
function missingComponentCounts(analysis: RecommendationAnalysis): { id: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const row of [...analysis.items.partial, ...analysis.items.need]) {
    for (const id of row.lack) counts.set(id, (counts.get(id) || 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, count]) => count > 0)
    .map(([id, count]) => ({ id, count }));
}

export function LineupResultCard({
  season,
  analysis,
  rank,
  input,
  hasHand,
  isBest,
  isSelected,
  onSelect,
  onViewBattle,
}: {
  season: RecSeason & { slug: string };
  analysis: RecommendationAnalysis;
  rank: number;
  input: RecInput;
  hasHand: boolean;
  isBest: boolean;
  isSelected: boolean;
  onSelect: (id: string) => void;
  onViewBattle: (id: string) => void;
}) {
  const { isPlanned, togglePlan, isFav, toggleFav } = useUserData();
  const slug = season.slug;
  const lineup = analysis.lineup;
  const carryId = mainCarryId(lineup);
  const carry = carryId ? season.heroes[carryId] : null;
  const coreItemIds = carryCoreItemIds(lineup, season);
  const keyMissing = keyMissingHeroIds(analysis, season);
  const lackComponents = missingComponentCounts(analysis);
  const hasItemsInput = Object.values(input.items).some((count) => count > 0);
  const planned = isPlanned(slug, lineup.id);
  const fav = isFav(slug, lineup.id);
  const scorePct = hasHand && analysis.score != null ? Math.round(analysis.score * 100) : null;
  const inLocalPlan = input.plannedLineupIds.includes(lineup.id);
  const competition = analysis.competition;
  const tier = String(lineup.quality || 'C').toUpperCase();

  return (
    <article
      className={clsx('r2-card panel', isBest && 'is-best', isSelected && 'is-selected')}
      aria-label={`${lineup.name || lineup.title} 推荐卡片`}
    >
      <header className="r2-card-head">
        <div className="r2-card-title-row">
          <span className="r2-card-rank" title={`当前推荐第 ${rank} 位`}>
            #{rank}
          </span>
          <div className="r2-card-title">
            <Link
              href={`/lineups/${slug}/${lineup.id}`}
              className="r2-lineup-name"
              title={lineup.title}
            >
              {lineup.title}
            </Link>
            <div className="r2-card-tags">
              <TierBadge tier={lineup.quality} />
              {lineup.tagName ? <span className="r2-tag">{lineup.tagName}</span> : null}
              {isBest ? <span className="r2-pill is-best">当前首选</span> : null}
              {isSelected && !isBest ? <span className="r2-pill">当前查看</span> : null}
              {inLocalPlan ? <span className="r2-pill is-plan">本局预定</span> : null}
              {competition.lineupContested ? <span className="r2-pill is-rival">同行标记</span> : null}
              {competition.contestedHeroIds.length ? (
                <span
                  className="r2-pill is-rival"
                  title={`命中被争抢英雄：${competition.contestedHeroIds
                    .map((id) => season.heroes[id]?.name || '')
                    .filter(Boolean)
                    .join('、')}`}
                >
                  争抢英雄 ×{competition.contestedHeroIds.length}
                </span>
              ) : null}
            </div>
          </div>
          <div
            className={clsx('r2-card-score', scorePct == null && 'is-official')}
            aria-label={scorePct != null ? `匹配度 ${scorePct}%` : `官方评级 ${tier}`}
          >
            {scorePct != null ? (
              <>
                <b>
                  {scorePct}
                  <em>%</em>
                </b>
                <span>匹配度</span>
              </>
            ) : (
              <>
                <b>{tier}</b>
                <span>官方评级</span>
              </>
            )}
          </div>
        </div>

        {scorePct != null ? (
          <div className="r2-card-subline">
            <div className="r2-breakdown" aria-label="评分拆解">
              {(['hero', 'item', 'augment'] as const).map((key) => {
                const value = analysis.components[key];
                if (value == null) return null;
                return (
                  <span key={key} title={`${COMPONENT_LABEL[key]}契合 ${Math.round(value * 100)}%`}>
                    <i>{COMPONENT_LABEL[key]}</i>
                    <b>{Math.round(value * 100)}</b>
                  </span>
                );
              })}
            </div>
            {competition.penalty > 0 ? (
              <span
                className="r2-penalty"
                title={`同行折扣：已从匹配分中扣除 ${Math.round(competition.penalty * 100)} 分（满分 100）`}
              >
                已应用竞争折扣 -{Math.round(competition.penalty * 100)} 分
              </span>
            ) : null}
          </div>
        ) : (
          <p className="r2-official-note">
            尚未进行个性化匹配，按官方评级排序
            {competition.penalty > 0
              ? `；已应用同行竞争折扣 -${Math.round(competition.penalty * 100)} 分`
              : ''}
          </p>
        )}
      </header>

      <div className="r2-card-body">
        <section className="r2-card-sec">
          <h4>主 C 与核心装备</h4>
          <div className="r2-carry-row">
            {carry ? (
              <span className="r2-carry-hero" title={carry.name}>
                <GameImage src={carry.pic} alt={carry.name} fallback={carry.name} />
                <b>{carry.name}</b>
              </span>
            ) : (
              <span className="r2-none">暂无主C信息</span>
            )}
            <div className="r2-carry-items">
              {coreItemIds.length ? (
                coreItemIds.map((id) => {
                  const item = season.items[id];
                  return (
                    <span className="r2-equip-chip" key={id} title={item.name}>
                      <GameImage src={item.pic} alt={item.name} fallback={item.name} />
                      <b>{item.name}</b>
                    </span>
                  );
                })
              ) : (
                <span className="r2-none">官方阵容未配置核心装备</span>
              )}
            </div>
          </div>
        </section>

        <section className="r2-card-sec">
          <h4>
            英雄组成
            <small>
              已有 {analysis.heroStats.owned}/{analysis.heroStats.total}
            </small>
          </h4>
          <div className="r2-board-row">
            {lineup.board.map((unit) => {
              const hero = season.heroes[unit.hero];
              if (!hero) return null;
              const owned = input.heroes.includes(unit.hero);
              const isKey = !owned && keyMissing.includes(unit.hero);
              return (
                <span
                  key={unit.hero}
                  className={clsx(
                    'r2-board-hero',
                    owned && 'is-owned',
                    !owned && 'is-missing',
                    isKey && 'is-key-missing',
                  )}
                  title={`${hero.name}${owned ? ' · 已有' : isKey ? ' · 缺少的关键英雄' : ' · 未拥有'}`}
                >
                  <span className="r2-board-avatar">
                    <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} />
                    <span className={clsx('r2-board-mark', owned ? 'is-owned' : 'is-missing')}>
                      {owned ? <Check size={10} /> : '缺'}
                    </span>
                  </span>
                  <b title={hero.name}>{hero.name}</b>
                </span>
              );
            })}
          </div>
        </section>

        <div className="r2-card-grid">
          <section className="r2-card-sec">
            <h4>还缺的关键英雄</h4>
            <div className="r2-gap-chips">
              {keyMissing.length ? (
                keyMissing.map((id) => {
                  const hero = season.heroes[id];
                  if (!hero) return null;
                  return (
                    <span className="r2-gap-chip is-missing" key={id} title={`${hero.name} · 缺少`}>
                      <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} />
                      <b>{hero.name}</b>
                      <em>缺</em>
                    </span>
                  );
                })
              ) : (
                <span className="r2-ok">
                  <Check size={13} /> 成型英雄已齐
                </span>
              )}
            </div>
          </section>

          <section className="r2-card-sec">
            <h4>缺少的关键散件</h4>
            <div className="r2-gap-chips">
              {lackComponents.length ? (
                lackComponents.map(({ id, count }) => {
                  const item = season.items[id];
                  if (!item) return null;
                  return (
                    <span
                      className="r2-gap-chip is-missing"
                      key={id}
                      title={`${item.name} · 需要 ${count} 件`}
                    >
                      <GameImage src={item.pic} alt={item.name} fallback={item.name} />
                      <b>{item.name}</b>
                      <em>{count > 1 ? `缺 ×${count}` : '缺'}</em>
                    </span>
                  );
                })
              ) : (
                <span className={clsx('r2-ok', !hasItemsInput && 'is-muted')}>
                  {hasItemsInput ? (
                    <>
                      <Check size={13} /> 暂无关键散件缺口
                    </>
                  ) : (
                    '还没选装备；选中后显示关键散件缺口'
                  )}
                </span>
              )}
            </div>
          </section>
        </div>

        <section className="r2-card-sec">
          <h4>装备匹配</h4>
          {!hasItemsInput ? (
            <p className="r2-sec-note">还没选装备；选择散件或成装后，这里会区分已有成装、可合成装备与缺口。</p>
          ) : (
            <div className="r2-equip-groups">
              <div className="r2-equip-group">
                <span className="r2-equip-label is-ready">已有成装</span>
                <div className="r2-equip-items">
                  {analysis.items.ready.length ? (
                    analysis.items.ready.map((row) => {
                      const item = season.items[row.itemId];
                      const hero = season.heroes[row.heroId];
                      if (!item) return null;
                      return (
                        <span className="r2-equip-chip is-ready" key={`ready-${row.itemId}-${row.heroId}`}>
                          <GameImage src={item.pic} alt={item.name} fallback={item.name} />
                          <b>{item.name}</b>
                          {hero ? <em>给 {hero.name}</em> : null}
                        </span>
                      );
                    })
                  ) : (
                    <span className="r2-none">暂无现成成装</span>
                  )}
                </div>
              </div>
              <div className="r2-equip-group">
                <span className="r2-equip-label is-craft">可合成</span>
                <div className="r2-equip-items">
                  {analysis.items.craft.length ? (
                    analysis.items.craft.map((row) => {
                      const item = season.items[row.itemId];
                      const hero = season.heroes[row.heroId];
                      if (!item) return null;
                      const recipe = item.from
                        .map((id) => season.items[id]?.name || '')
                        .filter(Boolean)
                        .join(' + ');
                      return (
                        <span
                          className="r2-equip-chip is-craft"
                          key={`craft-${row.itemId}-${row.heroId}`}
                          title={recipe ? `${item.name} = ${recipe}${hero ? ` · 给 ${hero.name}` : ''}` : item.name}
                        >
                          <GameImage src={item.pic} alt={item.name} fallback={item.name} />
                          <b>{item.name}</b>
                          {hero ? <em>给 {hero.name}</em> : null}
                        </span>
                      );
                    })
                  ) : (
                    <span className="r2-none">暂无可直接合成的成装</span>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>

        <section className="r2-card-sec">
          <h4>推荐原因</h4>
          <div className="r2-reasons">
            {analysis.reasons.length ? (
              analysis.reasons.map((reason, index) => (
                <span className={clsx('r2-reason', `is-${reason.kind}`)} key={`${reason.kind}-${index}`}>
                  <em>{REASON_LABEL[reason.kind] || '依据'}</em>
                  {reason.text}
                </span>
              ))
            ) : (
              <span className="r2-reason is-meta">
                <em>评级</em>官方评级 {tier} 级 · 当前信息暂无更多命中依据
              </span>
            )}
          </div>
        </section>
      </div>

      <footer className="r2-card-actions">
        <Link href={`/lineups/${slug}/${lineup.id}`} className="btn btn-sm btn-primary r2-detail-link">
          查看详情 <ArrowRight size={14} />
        </Link>
        <button
          type="button"
          className={clsx('btn btn-sm r2-plan-btn', planned && 'is-on')}
          onClick={() => togglePlan(slug, lineup.id, '预定阵容')}
          aria-pressed={planned}
          title={
            planned
              ? '取消本局预定；只影响「往预定靠」的范围，收藏不受影响'
              : '预定本局阵容：影响推荐范围「往预定靠」；与「收藏」不同，收藏会长期保存'
          }
        >
          <Flag size={13} fill={planned ? 'currentColor' : 'none'} /> {planned ? '已预定' : '预定本局'}
        </button>
        <CompareButton
          seasonSlug={slug}
          lineupId={lineup.id}
          title={lineup.title}
          variant="button"
          className="btn btn-sm r2-compare-btn"
        />
        <button
          type="button"
          className={clsx('btn btn-sm r2-fav-btn', fav && 'is-on')}
          onClick={() => toggleFav(slug, lineup.id, '收藏')}
          aria-pressed={fav}
          title={fav ? '取消收藏（收藏长期保存，与预定本局不同）' : '收藏阵容（长期保存，与预定本局不同）'}
        >
          <Star size={13} fill={fav ? 'currentColor' : 'none'} /> {fav ? '已收藏' : '收藏'}
        </button>
        <button
          type="button"
          className={clsx('btn btn-sm r2-select-btn', isSelected && 'is-on')}
          onClick={() => onSelect(lineup.id)}
          aria-pressed={isSelected}
          title="选中这套阵容，在作战卡中查看它"
        >
          {isSelected ? '已设为当前' : '设为当前'}
        </button>
        <button
          type="button"
          className="btn btn-sm r2-battle-link"
          onClick={() => onViewBattle(lineup.id)}
          title="选中并查看这套阵容的完整作战卡"
        >
          查看作战卡
        </button>
      </footer>
    </article>
  );
}
