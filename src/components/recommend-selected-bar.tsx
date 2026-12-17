'use client';

import { X } from 'lucide-react';
import type { RecInput, RecSeason } from '@/lib/recommend';
import { GameImage } from './game-image';

/**
 * 已选条件条：快速/进阶模式共用。
 * 英雄、装备、海克斯即时展示为 chips，支持单项移除；「清空手牌」只清这三类，
 * 不改阶段、回合、等级、金币、血量、追三、预定与同行判断。
 */
export function RecommendSelectedBar({
  season,
  input,
  onToggleHero,
  onChangeItem,
  onToggleAugment,
  onClearHand,
}: {
  season: RecSeason;
  input: RecInput;
  onToggleHero: (id: string) => void;
  onChangeItem: (id: string, delta: number) => void;
  onToggleAugment: (id: string) => void;
  onClearHand: () => void;
}) {
  const heroes = input.heroes.map((id) => ({ id, hero: season.heroes[id] })).filter((row) => row.hero);
  const items = Object.entries(input.items)
    .filter(([id, count]) => count > 0 && Boolean(season.items[id]))
    .map(([id, count]) => ({ id, count, item: season.items[id] }));
  const augments = input.augments
    .map((id) => ({ id, augment: season.augments[id] }))
    .filter((row) => row.augment);
  const itemsCount = items.reduce((sum, row) => sum + row.count, 0);
  const any = heroes.length > 0 || items.length > 0 || augments.length > 0;

  return (
    <div className="r2-selected">
      <div className="r2-selected-head">
        <b>我的手牌</b>
        <span className="r2-selected-counts">
          英雄 {heroes.length} · 装备 {itemsCount} · 海克斯 {augments.length}
        </span>
        <button
          type="button"
          className="link-btn r2-clear-hand"
          onClick={onClearHand}
          disabled={!any}
          title="清空手牌只清空英雄、装备、海克斯，不动阶段等局面信息"
        >
          清空手牌
        </button>
      </div>
      {any ? (
        <div className="r2-selected-chips">
          {heroes.map(({ id, hero }) => (
            <span className="r2-chip r2-chip-hero" key={`hero-${id}`}>
              <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} />
              <b title={hero.name}>{hero.name}</b>
              <button
                type="button"
                onClick={() => onToggleHero(id)}
                aria-label={`移除英雄 ${hero.name}`}
                title={`移除 ${hero.name}`}
              >
                <X size={11} />
              </button>
            </span>
          ))}
          {items.map(({ id, count, item }) => (
            <span className="r2-chip r2-chip-item" key={`item-${id}`}>
              <GameImage src={item.pic} alt={item.name} fallback={item.name} />
              <b title={item.name}>{item.name}</b>
              {count > 1 ? <em>×{count}</em> : null}
              <button
                type="button"
                onClick={() => onChangeItem(id, -count)}
                aria-label={`移除装备 ${item.name}`}
                title={`移除 ${item.name}`}
              >
                <X size={11} />
              </button>
            </span>
          ))}
          {augments.map(({ id, augment }) => (
            <span
              className={`r2-chip r2-chip-augment augment-level-${augment.level}`}
              key={`augment-${id}`}
            >
              <GameImage src={augment.icon} alt={augment.name} fallback={augment.name} />
              <b title={augment.name}>{augment.name}</b>
              <button
                type="button"
                onClick={() => onToggleAugment(id)}
                aria-label={`移除海克斯 ${augment.name}`}
                title={`移除 ${augment.name}`}
              >
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className="r2-selected-empty">
          暂无手牌，当前展示官方精选。
        </p>
      )}
      {any ? (
        <p className="r2-clear-note">清空手牌只清空英雄、装备、海克斯，阶段等局面设置保留。</p>
      ) : null}
    </div>
  );
}
