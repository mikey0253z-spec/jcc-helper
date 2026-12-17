import Link from 'next/link';
import type { Lineup, SeasonData } from '@/lib/types';
import { cleanText } from '@/lib/display';
import { GameImage } from './game-image';

const AUGMENT_TIER: Record<number, string> = { 1: '白银', 2: '黄金', 3: '棱彩' };

export function LineupDetailSide({ season, lineup }: { season: SeasonData; lineup: Lineup }) {
  const coreUnits = lineup.board
    .filter((unit) => lineup.carries.includes(unit.hero) || unit.items.length > 0)
    .sort(
      (a, b) =>
        Number(lineup.carries.includes(b.hero)) - Number(lineup.carries.includes(a.hero)) ||
        b.items.length - a.items.length,
    );
  const recommendedAugments = lineup.hexRec.map((id) => season.augments[id]).filter(Boolean);
  const alternativeAugments = lineup.hexAlt.map((id) => season.augments[id]).filter(Boolean);
  const hasEquipPlan = lineup.carryMain.length || lineup.carryBackup.length || lineup.equipOrder.length;
  const hasAugments = recommendedAugments.length || alternativeAugments.length;
  const hasUpgrade = lineup.three.length || lineup.replace.length;

  return (
    <div className="detail-data-stack">
      <section className="panel detail-side-panel">
        <div className="panel-heading">
          <div>
            <h2>出装</h2>
          </div>
          {coreUnits.length ? <span className="panel-count">核心 {coreUnits.length} 位</span> : null}
        </div>

        <div className="core-units">
          {coreUnits.map((unit) => {
            const hero = season.heroes[unit.hero];
            if (!hero) return null;
            const items = (unit.items.length ? unit.items : lineup.carries.includes(unit.hero) ? lineup.carryMain : [])
              .map((id) => season.items[id])
              .filter(Boolean);
            return (
              <div className="core-unit" key={`${unit.hero}-${unit.r}-${unit.c}`}>
                <Link
                  href={`/codex/heroes?season=${season.slug}&focus=${hero.id}`}
                  className={`core-unit-hero cost-edge-${hero.cost}`}
                  data-tip={`hero:${hero.id}`}
                >
                  <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} />
                </Link>
                <div className="core-unit-main">
                  <div className="core-unit-name">
                    <b>{hero.name}</b>
                    <span>
                      {hero.cost} 费{lineup.carries.includes(unit.hero) ? ' · 核心' : ''}
                    </span>
                  </div>
                  <div className="core-unit-items">
                    {items.length ? (
                      items.map((item) => (
                        <span className="core-item" key={item.id} data-tip={`equip:${item.id}`}>
                          <GameImage src={item.pic} alt={item.name} fallback={item.name} />
                          <em>{item.name}</em>
                        </span>
                      ))
                    ) : (
                      <span className="core-unit-empty">装备以对局掉落为准</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {hasEquipPlan ? (
          <div className="detail-equip-plan">
            {lineup.carryMain.length ? (
              <div className="equip-group">
                <h4>核心装备</h4>
                <div className="icon-label-row">
                  {lineup.carryMain.map((id) => {
                    const item = season.items[id];
                    return item ? (
                      <span className="icon-label" key={id} data-tip={`equip:${id}`}>
                        <GameImage src={item.pic} alt={item.name} fallback={item.name} />
                        {item.name}
                      </span>
                    ) : null;
                  })}
                </div>
              </div>
            ) : null}
            {lineup.carryBackup.length ? (
              <div className="equip-group">
                <h4>备选装备</h4>
                <div className="icon-label-row">
                  {lineup.carryBackup.map((id) => {
                    const item = season.items[id];
                    return item ? (
                      <span className="icon-label" key={id} data-tip={`equip:${id}`}>
                        <GameImage src={item.pic} alt={item.name} fallback={item.name} />
                        {item.name}
                      </span>
                    ) : null;
                  })}
                </div>
              </div>
            ) : null}
            {lineup.equipOrder.length ? (
              <div className="equip-group">
                <h4>散件优先级</h4>
                <div className="icon-label-row">
                  {lineup.equipOrder.map((id, index) => {
                    const item = season.items[id];
                    return item ? (
                      <span className="icon-label" key={id} data-tip={`equip:${id}`}>
                        <span className="order-index">{index + 1}</span>
                        <GameImage src={item.pic} alt={item.name} fallback={item.name} />
                        {item.name}
                      </span>
                    ) : null;
                  })}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {hasAugments ? (
        <section className="panel detail-side-panel">
          <div className="panel-heading">
            <div>
              <h2>海克斯</h2>
            </div>
            {recommendedAugments.length ? <span className="panel-count">优先 {recommendedAugments.length} 个</span> : null}
          </div>
          {recommendedAugments.length ? (
            <div className="equip-group">
              <h4>优先推荐</h4>
              <div className="augment-list">
                {recommendedAugments.map((augment) => (
                  <div className={`augment-row augment-level-${augment.level}`} key={augment.id} data-tip={`hex:${augment.id}`}>
                    <GameImage src={augment.icon} alt={augment.name} fallback={augment.name} />
                    <div>
                      <b>{augment.name}</b>
                      <span>{AUGMENT_TIER[augment.level] || '海克斯'}</span>
                      <p>{cleanText(augment.desc)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          {alternativeAugments.length ? (
            <div className="equip-group">
              <h4>备选推荐</h4>
              <div className="icon-label-row">
                {alternativeAugments.map((augment) => (
                  <span
                    className={`icon-label augment-level-${augment.level}`}
                    key={augment.id}
                    data-tip={`hex:${augment.id}`}
                  >
                    <GameImage src={augment.icon} alt={augment.name} fallback={augment.name} />
                    {augment.name}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {hasUpgrade ? (
        <section className="panel detail-side-panel">
          <div className="panel-heading">
            <div>
              <h2>追三与替换</h2>
            </div>
          </div>
          {lineup.three.length ? (
            <div className="equip-group">
              <h4>推荐追三星</h4>
              <div className="icon-label-row">
                {lineup.three.map((id) => {
                  const hero = season.heroes[id];
                  return hero ? (
                    <Link
                      className="icon-label icon-label-link"
                      key={id}
                      href={`/codex/heroes?season=${season.slug}&focus=${id}`}
                      data-tip={`hero:${id}`}
                    >
                      <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} />
                      {hero.name}
                    </Link>
                  ) : null;
                })}
              </div>
            </div>
          ) : null}
          {lineup.replace.length ? (
            <div className="equip-group">
              <h4>英雄替换</h4>
              <div className="replace-list">
                {lineup.replace.map((row) => {
                  const from = season.heroes[row.hero];
                  if (!from) return null;
                  return (
                    <div className="replace-row" key={row.hero}>
                      <span className="icon-label" data-tip={`hero:${from.id}`}>
                        <GameImage src={from.pic} alt={from.name} fallback={from.name} />
                        {from.name}
                      </span>
                      <span className="replace-arrow" aria-hidden="true">→</span>
                      <div className="icon-label-row">
                        {row.alts.map((altId) => {
                          const alt = season.heroes[altId];
                          return alt ? (
                            <span className="icon-label" key={altId} data-tip={`hero:${alt.id}`}>
                              <GameImage src={alt.pic} alt={alt.name} fallback={alt.name} />
                              {alt.name}
                            </span>
                          ) : null;
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
