'use client';

import { useMemo, useState } from 'react';
import clsx from 'clsx';
import type { Lineup, SeasonData } from '@/lib/types';
import { computeTraits } from '@/lib/lineup-search';
import { BoardView } from './board-view';
import { GameImage } from './game-image';

type StageSeason = Pick<SeasonData, 'heroes' | 'traits' | 'items'>;

export function StageSection({ season, lineup }: { season: StageSeason; lineup: Lineup }) {
  const stages = lineup.stages;
  const [current, setCurrent] = useState(Math.max(0, stages.length - 1));
  const stage = stages[current] || stages[stages.length - 1];
  const traits = useMemo(
    () => computeTraits(stage?.units || [], season).filter((row) => row.activeIndex >= 0),
    [season, stage],
  );
  const units = (stage?.units || []).slice().sort((a, b) => {
    const aHero = season.heroes[a.hero];
    const bHero = season.heroes[b.hero];
    return (bHero?.cost || 0) - (aHero?.cost || 0);
  });

  if (!stage) return null;

  return (
    <div className="stage-section panel">
      <div className="stage-section-head">
        <div>
          <h2>站位</h2>
        </div>
        <div className="stage-tabs" role="tablist" aria-label="阵容阶段">
          {stages.map((item, index) => (
            <button
              key={`${item.key}-${index}`}
              type="button"
              role="tab"
              aria-selected={index === current}
              className={clsx('stage-tab', index === current && 'is-on')}
              onClick={() => setCurrent(index)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="stage-layout">
        <div className="stage-board">
          <BoardView season={season} units={stage.units} carries={lineup.carries} />
        </div>
      </div>

      <div className="stage-info-row">
        <div className="stage-side-block">
          <h3>{stage.label}</h3>
          <p>共 {stage.units.length} 个弈子 · 官方推荐站位</p>
          <h4>上阵弈子</h4>
          <div className="stage-unit-list">
            {units.map((unit) => {
              const hero = season.heroes[unit.hero];
              if (!hero) return null;
              return (
                <span className={`stage-unit cost-edge-${hero.cost}`} key={`${unit.hero}-${unit.r}-${unit.c}`} data-tip={`hero:${unit.hero}`}>
                  <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} />
                  <span>
                    <b>{hero.name}</b>
                    <em>{hero.cost} 费</em>
                  </span>
                </span>
              );
            })}
          </div>
        </div>
        {traits.length ? (
          <div className="stage-side-block">
            <h3>已激活羁绊</h3>
            <p>{traits.length} 个羁绊生效</p>
            <div className="stage-trait-list">
              {traits.slice(0, 12).map((row) => (
                <span className={clsx('stage-trait', `trait-c${row.color}`)} key={row.trait.id} data-tip={`trait:${row.trait.id}`}>
                  <GameImage src={row.trait.pic} alt={row.trait.name} fallback={row.trait.name} />
                  <b>{row.count}</b>
                  {row.trait.name}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
