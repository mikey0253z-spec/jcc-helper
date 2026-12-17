'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { Check, ChevronDown, Plus, Users, X } from 'lucide-react';
import {
  COMPETITION_PENALTY_HERO,
  COMPETITION_PENALTY_HERO_CAP,
  COMPETITION_PENALTY_PLAN,
  competitionPressure,
  MAX_CONTESTED_HEROES,
  MAX_CONTESTED_LINEUPS,
  suggestTransitionLineups,
  type CompetitionChange,
  type RecInput,
  type RecSeason,
  type RecommendationAnalysis,
} from '@/lib/recommend';
import { textMatches } from '@/lib/lineup-search';
import { GameImage } from './game-image';
import { TierBadge } from './tier-badge';
import { useToast } from './providers';
import { useDebouncedValue } from './recommend-pickers';

/**
 * 进阶模式的「同行判断」输入区（可折叠，默认收起）。
 * 所有标记均由玩家手动选择；不读取客户端、不自动获取。
 */
export function CompetitionInput({
  season,
  input,
  onPatch,
}: {
  season: RecSeason;
  input: RecInput;
  onPatch: (partial: Partial<RecInput>) => void;
}) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [lineupQuery, setLineupQuery] = useState('');
  const [heroQuery, setHeroQuery] = useState('');
  const debouncedLineupQuery = useDebouncedValue(lineupQuery, 140);
  const debouncedHeroQuery = useDebouncedValue(heroQuery, 140);
  const markedLineups = Array.isArray(input.contestedLineupIds) ? input.contestedLineupIds : [];
  const markedHeroes = Array.isArray(input.contestedHeroIds) ? input.contestedHeroIds : [];

  const lineupCandidates = useMemo(() => {
    const q = debouncedLineupQuery.trim();
    return season.lineups.filter(
      (lineup) =>
        !q ||
        textMatches(lineup.title, q) ||
        textMatches(lineup.name, q) ||
        textMatches(lineup.tagName, q) ||
        lineup.board.some((unit) => textMatches(season.heroes[unit.hero]?.name || '', q)),
    );
  }, [debouncedLineupQuery, season]);

  const heroCandidates = useMemo(() => {
    const q = debouncedHeroQuery.trim();
    return season.pool
      .map((id) => season.heroes[id])
      .filter(Boolean)
      .filter(
        (hero) =>
          !q ||
          textMatches(hero.name, q) ||
          hero.traits.some((traitId) => textMatches(season.traits[traitId]?.name || '', q)),
      )
      .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'zh'));
  }, [debouncedHeroQuery, season]);

  function toggleLineup(id: string) {
    if (markedLineups.includes(id)) {
      onPatch({ contestedLineupIds: markedLineups.filter((item) => item !== id) });
      return;
    }
    if (markedLineups.length >= MAX_CONTESTED_LINEUPS) {
      toast(`最多标记 ${MAX_CONTESTED_LINEUPS} 套同行阵容，先移除一套再添加`, 'error');
      return;
    }
    onPatch({ contestedLineupIds: [...markedLineups, id] });
  }

  function toggleHero(id: string) {
    if (markedHeroes.includes(id)) {
      onPatch({ contestedHeroIds: markedHeroes.filter((item) => item !== id) });
      return;
    }
    if (markedHeroes.length >= MAX_CONTESTED_HEROES) {
      toast(`最多标记 ${MAX_CONTESTED_HEROES} 个被争抢英雄，先移除一个再添加`, 'error');
      return;
    }
    onPatch({ contestedHeroIds: [...markedHeroes, id] });
  }

  return (
    <section className="panel r2-competition-panel">
      <button
        type="button"
        className="r2-competition-toggle"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        <span className="r2-section-icon">
          <Users size={16} />
        </span>
        <b>同行判断</b>
        <span className="r2-competition-count">
          同行阵容 {markedLineups.length}/{MAX_CONTESTED_LINEUPS} · 争抢英雄 {markedHeroes.length}/
          {MAX_CONTESTED_HEROES}
        </span>
        <ChevronDown size={16} className={clsx('rec-chevron', open && 'is-open')} />
      </button>
      {open ? (
        <div className="r2-competition-body">
          <p className="r2-competition-hint">
            只使用你手动标记的信息，不读取客户端，也不会自动获取。被标记为同行阵容的阵容下调{' '}
            {Math.round(COMPETITION_PENALTY_PLAN * 100)} 分；每个被争抢英雄在这套阵容中命中时下调{' '}
            {Math.round(COMPETITION_PENALTY_HERO * 100)} 分（单套最多{' '}
            {Math.round(COMPETITION_PENALTY_HERO_CAP * 100)} 分）；单套总折扣最多 50 分（满分 100）。
          </p>

          <div className="r2-comp-group">
            <div className="r2-comp-head">
              <b>同行阵容</b>
              <span>
                最多 {MAX_CONTESTED_LINEUPS} 套 · 已标记 {markedLineups.length}/{MAX_CONTESTED_LINEUPS}
              </span>
              {markedLineups.length ? (
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => onPatch({ contestedLineupIds: [] })}
                >
                  清空
                </button>
              ) : null}
            </div>
            {markedLineups.length ? (
              <div className="r2-selected-chips">
                {markedLineups.map((id) => {
                  const lineup = season.lineups.find((item) => item.id === id);
                  if (!lineup) return null;
                  return (
                    <span className="r2-chip" key={id}>
                      <TierBadge tier={lineup.quality} label={false} />
                      <b title={lineup.name || lineup.title}>{lineup.name || lineup.title}</b>
                      <button
                        type="button"
                        onClick={() => toggleLineup(id)}
                        aria-label={`移除同行阵容 ${lineup.name || lineup.title}`}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  );
                })}
              </div>
            ) : (
              <p className="r2-sec-note">尚未标记同行阵容。</p>
            )}
            <div className="search-box r2-search">
              <input
                type="search"
                value={lineupQuery}
                onChange={(event) => setLineupQuery(event.target.value)}
                placeholder="按阵容名或英雄搜索，例如 爵士 / 金克丝"
                aria-label="搜索同行阵容"
              />
            </div>
            <div className="r2-comp-list">
              {lineupCandidates.map((lineup) => {
                const active = markedLineups.includes(lineup.id);
                const atLimit = markedLineups.length >= MAX_CONTESTED_LINEUPS && !active;
                return (
                  <button
                    type="button"
                    key={lineup.id}
                    className={clsx('r2-comp-option', active && 'is-on')}
                    onClick={() => toggleLineup(lineup.id)}
                    aria-pressed={active}
                    aria-disabled={atLimit}
                    title={lineup.name || lineup.title}
                  >
                    <TierBadge tier={lineup.quality} label={false} />
                    <span>{lineup.name || lineup.title}</span>
                    {active ? <Check size={13} /> : <Plus size={13} />}
                  </button>
                );
              })}
              {lineupCandidates.length === 0 ? <p className="r2-empty-hint">没有匹配的官方阵容</p> : null}
            </div>
          </div>

          <div className="r2-comp-group">
            <div className="r2-comp-head">
              <b>被争抢的英雄</b>
              <span>
                最多 {MAX_CONTESTED_HEROES} 个 · 已标记 {markedHeroes.length}/{MAX_CONTESTED_HEROES}
              </span>
              {markedHeroes.length ? (
                <button type="button" className="link-btn" onClick={() => onPatch({ contestedHeroIds: [] })}>
                  清空
                </button>
              ) : null}
            </div>
            {markedHeroes.length ? (
              <div className="r2-selected-chips">
                {markedHeroes.map((id) => {
                  const hero = season.heroes[id];
                  if (!hero) return null;
                  return (
                    <span className="r2-chip r2-chip-hero" key={id}>
                      <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} />
                      <b title={hero.name}>{hero.name}</b>
                      <button
                        type="button"
                        onClick={() => toggleHero(id)}
                        aria-label={`移除被争抢英雄 ${hero.name}`}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  );
                })}
              </div>
            ) : (
              <p className="r2-sec-note">尚未标记被争抢的英雄。</p>
            )}
            <div className="search-box r2-search">
              <input
                type="search"
                value={heroQuery}
                onChange={(event) => setHeroQuery(event.target.value)}
                placeholder="按英雄名或羁绊搜索，支持拼音，例如 jks"
                aria-label="搜索被争抢的英雄"
              />
            </div>
            <div className="r2-grid r2-comp-hero-grid">
              {heroCandidates.map((hero) => {
                const active = markedHeroes.includes(hero.id);
                return (
                  <button
                    type="button"
                    key={hero.id}
                    className={clsx('r2-hero-pick', `cost-${hero.cost}`, active && 'is-on')}
                    onClick={() => toggleHero(hero.id)}
                    aria-pressed={active}
                    data-tip={`hero:${hero.id}`}
                  >
                    <span className="r2-hero-pick-img">
                      <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} />
                      {active ? (
                        <span className="r2-pick-check">
                          <Check size={11} />
                        </span>
                      ) : null}
                    </span>
                    <span className="r2-hero-name">{hero.name}</span>
                  </button>
                );
              })}
              {heroCandidates.length === 0 ? <p className="r2-empty-hint">没有匹配的英雄</p> : null}
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

const PRESSURE_LABEL: Record<ReturnType<typeof competitionPressure>, string> = {
  high: '高',
  medium: '中',
  low: '低',
  none: '无',
};

/**
 * 竞争信息区块：当前首选压力、排序变化说明、基于英雄交集计算的转型方向。
 * 只在进阶模式且存在标记时由工作台渲染。
 */
export function CompetitionResult({
  season,
  ranked,
  best,
  change,
  hasHand,
}: {
  season: RecSeason & { slug: string };
  ranked: RecommendationAnalysis[];
  best: RecommendationAnalysis | undefined;
  change: CompetitionChange | null;
  hasHand: boolean;
}) {
  const pressure = best ? competitionPressure(best) : 'none';
  const transitions = best ? suggestTransitionLineups(ranked, best, 3) : [];
  const bestName = best ? best.lineup.name || best.lineup.title : '';
  const contestedNames = best
    ? best.competition.contestedHeroIds.map((id) => season.heroes[id]?.name || '').filter(Boolean)
    : [];

  return (
    <section className="panel r2-competition-result" aria-label="同行判断结果">
      <div className="r2-comp-result-head">
        <h3>同行判断与竞争提示</h3>
        <span className={clsx('r2-pressure', `is-${pressure}`)}>竞争压力：{PRESSURE_LABEL[pressure]}</span>
      </div>
      {best ? (
        <p className="r2-comp-result-line">
          {best.competition.penalty > 0 ? (
            <>
              当前首选「{bestName}」已应用竞争折扣{' '}
              <b>-{Math.round(best.competition.penalty * 100)} 分</b>
              {best.competition.lineupContested ? '（同行阵容标记）' : ''}
              {contestedNames.length ? `（命中被争抢英雄：${contestedNames.join('、')}）` : ''}。
            </>
          ) : (
            <>当前首选「{bestName}」未命中同行阵容或被争抢英雄。</>
          )}
          {hasHand && best.score != null
            ? ` 当前匹配度 ${Math.round(best.score * 100)}%。`
            : ' 当前没有个性化匹配百分比，排序依据为官方评级减去竞争折扣。'}
        </p>
      ) : null}
      {change ? <p className="r2-comp-change">{change.text}</p> : null}
      {transitions.length ? (
        <div className="r2-transitions">
          <span className="r2-transitions-label">
            可选转型方向（优先未被竞争标记、且与当前首选英雄重合度较低的靠前阵容）
          </span>
          <div className="r2-transition-list">
            {transitions.map(({ analysis, sharedHeroIds, overlapRatio, clean }) => {
              const name = analysis.lineup.name || analysis.lineup.title;
              const tier = String(analysis.lineup.quality || 'C').toUpperCase();
              return (
                <div className="r2-transition" key={analysis.lineup.id}>
                  <div className="r2-transition-main">
                    <TierBadge tier={analysis.lineup.quality} label={false} />
                    <Link href={`/lineups/${season.slug}/${analysis.lineup.id}`} title={name}>
                      {name}
                    </Link>
                    {clean ? (
                      <span className="r2-pill">无竞争标记</span>
                    ) : (
                      <span className="r2-pill is-rival">仍有竞争标记</span>
                    )}
                  </div>
                  <span className="r2-transition-meta">
                    与当前首选共有 {sharedHeroIds.length} 个英雄（重合 {Math.round(overlapRatio * 100)}%）
                    {hasHand && analysis.score != null
                      ? ` · 匹配度 ${Math.round(analysis.score * 100)}%`
                      : ` · 官方评级 ${tier}`}
                  </span>
                  {analysis.reasons[0]?.text ? (
                    <span className="r2-transition-reason">依据：{analysis.reasons[0].text}</span>
                  ) : null}
                  <Link
                    className="r2-transition-link"
                    href={`/lineups/${season.slug}/${analysis.lineup.id}`}
                  >
                    查看详情
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <p className="r2-sec-note">没有其他可推荐的转型阵容。</p>
      )}
    </section>
  );
}
