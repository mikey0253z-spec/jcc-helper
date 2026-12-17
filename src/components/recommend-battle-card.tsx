'use client';

import { Fragment } from 'react';
import clsx from 'clsx';
import { Flag, Info, Lock, Target, Zap } from 'lucide-react';
import type { Lineup } from '@/lib/types';
import {
  roundValue,
  type ItemPlanRow,
  type RecInput,
  type RecSeason,
  type RecommendationAnalysis,
} from '@/lib/recommend';
import { GameImage } from './game-image';

const ITEM_STATUS_LABEL: Record<ItemPlanRow['status'], string> = {
  ready: '已有成装',
  craft: '现在合',
  partial: '留着',
  need: '还缺',
};

const ITEM_STATUS_TONE: Record<ItemPlanRow['status'], string> = {
  ready: 'status-ready',
  craft: 'status-craft',
  partial: 'status-partial',
  need: 'status-need',
};

const ITEM_STATUS_RANK: Record<ItemPlanRow['status'], number> = {
  craft: 0,
  partial: 1,
  need: 2,
  ready: 3,
};

/**
 * 完整作战卡：节奏动作、阶段路线、装备优先级、选秀目标、拿牌优先级与追三进度。
 * 快速模式默认折叠，进阶模式始终展示；数据全部来自 recommend.ts 的真实计算。
 */
export function BattleCard({
  season,
  lineup,
  analysis,
  input,
  best,
  onToggleThree,
  currentRoundValue,
}: {
  season: RecSeason;
  lineup: Lineup;
  analysis: RecommendationAnalysis;
  input: RecInput;
  best: RecommendationAnalysis;
  onToggleThree: (name: string) => void;
  currentRoundValue: number;
}) {
  void currentRoundValue;
  const battle = analysis.battle;
  const itemRows = analysis.items.rows;
  const threeNames = [
    ...new Set(
      lineup.three
        .map((id) => season.heroes[id]?.name)
        .filter((name): name is string => Boolean(name)),
    ),
  ];
  const doneCount = threeNames.filter((name) => input.threeDone.includes(name)).length;
  const gate = analysis.augmentGate;
  const showSwitch =
    best.lineup.id !== lineup.id &&
    analysis.score != null &&
    best.score != null &&
    best.score - analysis.score > 0.1;
  const sortedRows = itemRows.slice().sort((a, b) => ITEM_STATUS_RANK[a.status] - ITEM_STATUS_RANK[b.status]);
  const buyGroups = [
    { key: 'must', label: '必拿', rows: battle.buy.must },
    { key: 'can', label: '能拿', rows: battle.buy.can },
    ...(battle.buy.level === 0 || battle.buy.level <= 6
      ? [{ key: 'transition', label: '过渡', rows: battle.buy.transition }]
      : []),
  ];

  return (
    <section className={clsx('panel battle-card', `battle-tone-${battle.tone}`)}>
      <div className="battle-head">
        <div>
          <h2>作战卡</h2>
        </div>
        <div className="battle-head-meta">
          {battle.where ? <span>{battle.where}</span> : null}
          <em>
            <Target size={13} /> {battle.styleLabel}
          </em>
        </div>
      </div>

      {showSwitch ? (
        <p className="battle-switch">
          「{best.lineup.name || best.lineup.title}」现在更顺（{Math.round((best.score ?? 0) * 100)}% 对{' '}
          {Math.round((analysis.score ?? 0) * 100)}%），可以考虑转。
        </p>
      ) : null}

      {gate && gate.gate !== 'have' ? (
        <p className="battle-needhex">
          <Lock size={13} />
          {gate.gate === 'gone'
            ? `这套是专属阵容，要拿到专属海克斯「${season.augments[gate.augmentId]?.name || ''}」才成立；这局已经拿不到了，换一套吧。`
            : `这套是专属阵容，要拿到海克斯「${season.augments[gate.augmentId]?.name || ''}」才成立。没刷到就别跟，拿到后在「我的海克斯」里点上。`}
        </p>
      ) : null}

      <div className="battle-action">
        <span className="battle-action-icon">
          {battle.tone === 'urgent' ? <Zap size={19} /> : <Flag size={18} />}
        </span>
        <div>
          <span className="battle-action-label">
            {battle.tone === 'urgent' ? '当前优先动作' : battle.tone === 'idle' ? '等待局面' : '这一步'}
          </span>
          <p>{battle.action}</p>
          {battle.hint ? <em className="battle-hint">{battle.hint}</em> : null}
          {battle.assumed && !battle.hint ? (
            <em className="battle-assumed">官方攻略没有写明升级节奏，当前使用常规运营默认路线。</em>
          ) : null}
        </div>
      </div>

      {battle.rawGuide ? (
        <details className="battle-raw">
          <summary>看攻略原文</summary>
          <p>{battle.rawGuide}</p>
        </details>
      ) : null}

      <div className="battle-grid">
        <div className="battle-block battle-block-wide">
          <h3>阶段路线</h3>
          {battle.phases.length ? (
            <div className="battle-phases">
              {battle.phases.map((phase) => (
                <div
                  className={clsx('battle-phase', phase.current && 'is-current', phase.done && 'is-done')}
                  key={phase.key}
                >
                  <div className="battle-phase-top">
                    <i />
                    <b>{phase.label}</b>
                    {phase.sub ? <small>{phase.sub}</small> : null}
                  </div>
                  <div className="battle-phase-units">
                    {phase.units.slice(0, 4).map((id) => {
                      const hero = season.heroes[id];
                      return hero ? (
                        <span className="battle-phase-unit" key={id} title={hero.name}>
                          <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} />
                        </span>
                      ) : null;
                    })}
                    {phase.units.length > 4 ? <em>+{phase.units.length - 4}</em> : null}
                  </div>
                  <div className="battle-phase-goal">{phase.goal}</div>
                </div>
              ))}
            </div>
          ) : (
            <div className="battle-route">
              {battle.route.map((event) => {
                const done = currentRoundValue > 0 && roundValue(event.round) < currentRoundValue;
                const current = currentRoundValue > 0 && roundValue(event.round) === currentRoundValue;
                return (
                  <div className={clsx('battle-route-row', done && 'is-done', current && 'is-current')} key={event.round}>
                    <span className="battle-route-round">{event.round}</span>
                    <span className="battle-route-line">
                      <i />
                    </span>
                    <div>
                      <b>
                        {event.level ? `上 ${event.level} 级` : '按节奏推进'}
                        {event.roll ? ' · 启动 D 牌' : ''}
                      </b>
                      <em>{event.roll ? `找 ${event.targets || '核心牌'}` : '存钱 / 稳步过渡'}</em>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="battle-block">
          <h3>
            装备优先级 <em className="battle-block-note">从上往下合</em>
          </h3>
          {sortedRows.length ? (
            <>
              <div className="battle-items">
                {sortedRows.slice(0, 5).map((row) => {
                  const item = season.items[row.itemId];
                  const hero = season.heroes[row.heroId];
                  return item ? (
                    <div className="battle-item-row" key={`${row.itemId}-${row.heroId}`}>
                      <span className="battle-item-icon">
                        <GameImage src={item.pic} alt={item.name} fallback={item.name} />
                      </span>
                      <div className="battle-item-main">
                        <b>
                          {item.name}
                          {hero ? <em> · {hero.name}</em> : null}
                        </b>
                        <span>
                          {row.have.map((id) => {
                            const comp = season.items[id];
                            return comp ? (
                              <GameImage key={`h-${id}`} src={comp.pic} alt={comp.name} fallback={comp.name} />
                            ) : null;
                          })}
                          {row.lack.map((id, index) => {
                            const comp = season.items[id];
                            return comp ? (
                              <span className="battle-lack" key={`l-${id}-${index}`}>
                                <GameImage src={comp.pic} alt={comp.name} fallback={comp.name} />
                                <span>缺</span>
                              </span>
                            ) : null;
                          })}
                          {row.status === 'craft' && item.from.length === 2 ? (
                            <span className="battle-recipe">
                              {item.from.map((id, index) => {
                                const comp = season.items[id];
                                return comp ? (
                                  <Fragment key={`r-${id}-${index}`}>
                                    {index > 0 ? <i>+</i> : null}
                                    <GameImage src={comp.pic} alt={comp.name} fallback={comp.name} />
                                  </Fragment>
                                ) : null;
                              })}
                            </span>
                          ) : null}
                        </span>
                      </div>
                      <span className={clsx('battle-item-status', ITEM_STATUS_TONE[row.status])}>
                        {ITEM_STATUS_LABEL[row.status]}
                      </span>
                    </div>
                  ) : null;
                })}
              </div>
              {battle.grab.length ? (
                <div className="battle-grab">
                  <span className="battle-mini-k">
                    <Target size={12} /> {battle.grabFull ? '选秀抢成装' : '选秀 / 抢装备'}
                  </span>
                  <div className="battle-grab-list">
                    {battle.grab.map((grabbed, index) => {
                      const item = season.items[grabbed.itemId];
                      if (!item) return null;
                      const hero = grabbed.heroId ? season.heroes[grabbed.heroId] : null;
                      const forItem = grabbed.forItemId ? season.items[grabbed.forItemId] : null;
                      return (
                        <span className="battle-grab-item" key={`${grabbed.itemId}-${index}`}>
                          <span className="battle-grab-icon">
                            <GameImage src={item.pic} alt={item.name} fallback={item.name} />
                          </span>
                          <span>
                            <b>{item.name}</b>
                            <i>
                              {index === 0 ? '先抢' : '其次'}
                              {grabbed.full && hero ? ` · 给 ${hero.name}` : forItem ? ` · 合 ${forItem.name}` : ''}
                            </i>
                          </span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              ) : null}
              {battle.dontCraft.map((entry) => {
                const item = season.items[entry.itemId];
                const comp = season.items[entry.compId];
                if (!item) return null;
                return (
                  <p className="battle-dont" key={entry.itemId}>
                    <Info size={12} /> 先别合 <b>{item.name}</b>：会用掉 {comp?.name || '散件'}，核心装还要它。
                  </p>
                );
              })}
            </>
          ) : (
            <p className="battle-empty">
              在输入区添加几件装备，就能看到哪些核心装已经就绪、哪些散件还需要留意。
            </p>
          )}
        </div>

        <div className="battle-block">
          <h3>
            拿牌优先级
            <em className="battle-block-note">
              {battle.buy.level ? `约 ${battle.buy.level} 级 · 当前最高可刷 ${battle.buy.maxCost} 费` : '按当前等级'}
            </em>
          </h3>
          <div className="battle-buy-groups">
            {buyGroups.map(({ key, label, rows }) => {
              if (!rows.length) return null;
              const shown = rows.filter((row) => row.reachable);
              const later = rows.filter((row) => !row.reachable);
              return (
                <div className="battle-buy-group" key={key}>
                  <span>{label}</span>
                  <div className="battle-buy-chips">
                    {shown.slice(0, 10).map((row) => {
                      const hero = season.heroes[row.heroId];
                      return hero ? (
                        <span
                          className="battle-buy-chip"
                          key={row.heroId}
                          title={row.why ? `${hero.name} · ${row.why}` : hero.name}
                        >
                          <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} />
                          <b>{hero.name}</b>
                          {row.owned ? <em>已有</em> : row.why ? <em>{row.why}</em> : null}
                        </span>
                      ) : null;
                    })}
                    {later.length ? (
                      <span className="battle-buy-later">
                        <Lock size={11} /> {later.map((row) => season.heroes[row.heroId]?.name).filter(Boolean).join('、')}{' '}
                        要更高等级才刷得到
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {threeNames.length ? (
          <div className="battle-block battle-block-wide">
            <h3>
              追三进度
              <em className="battle-block-note">
                {doneCount}/{threeNames.length} 已三星
              </em>
            </h3>
            <div className="battle-three-row">
              {threeNames.map((name) => {
                const done = input.threeDone.includes(name);
                const hero = Object.values(season.heroes).find((item) => item.name === name && item.buyable);
                return (
                  <button
                    type="button"
                    key={name}
                    className={clsx('battle-three-chip', done && 'is-on')}
                    onClick={() => onToggleThree(name)}
                    aria-pressed={done}
                  >
                    {hero ? <GameImage src={hero.pic} alt={name} fallback={name} /> : null}
                    {name}
                    <span>{done ? <CheckIcon /> : '未三星'}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function CheckIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
