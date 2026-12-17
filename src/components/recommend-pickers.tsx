'use client';

import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { Check, Minus, Search } from 'lucide-react';
import type { Item } from '@/lib/types';
import type { RecSeason } from '@/lib/recommend';
import { cleanText } from '@/lib/display';
import { textMatches } from '@/lib/lineup-search';
import { GameImage } from './game-image';

/** 轻量防抖 Hook：搜索框即时回显，过滤在 140ms 后进行。 */
export function useDebouncedValue<T>(value: T, delay = 140): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/* -------------------------------------------------------------------------- */
/* 英雄选择                                                                    */
/* -------------------------------------------------------------------------- */

export function HeroPicker({
  season,
  selected,
  onToggle,
  plannedHeroNames,
  allowPlanFilter = false,
}: {
  season: RecSeason;
  selected: string[];
  onToggle: (id: string) => void;
  plannedHeroNames?: Set<string>;
  allowPlanFilter?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [costFilter, setCostFilter] = useState<number | 'plan'>(0);
  const debouncedQuery = useDebouncedValue(query, 140);
  const effectiveCost: number | 'plan' =
    costFilter === 'plan' && (!allowPlanFilter || !plannedHeroNames?.size) ? 0 : costFilter;

  const candidates = useMemo(() => {
    const q = debouncedQuery.trim();
    return season.pool
      .map((id) => season.heroes[id])
      .filter(Boolean)
      .filter((hero) => {
        if (effectiveCost === 'plan') return plannedHeroNames?.has(hero.name) ?? false;
        return !effectiveCost || hero.cost === effectiveCost;
      })
      .filter(
        (hero) =>
          !q ||
          textMatches(hero.name, q) ||
          hero.traits.some((traitId) => textMatches(season.traits[traitId]?.name || '', q)),
      )
      .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'zh'));
  }, [debouncedQuery, effectiveCost, plannedHeroNames, season]);

  return (
    <div className="r2-picker">
      <div className="search-box r2-search">
        <Search size={15} />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜英雄或羁绊，支持拼音，例如 jks"
          aria-label="搜索英雄"
        />
      </div>
      <div className="segmented segmented-sm r2-filter" role="group" aria-label="按费用筛选英雄">
        <button type="button" className={effectiveCost === 0 ? 'is-on' : ''} onClick={() => setCostFilter(0)}>
          全部
        </button>
        {allowPlanFilter && plannedHeroNames?.size ? (
          <button
            type="button"
            className={effectiveCost === 'plan' ? 'is-on' : ''}
            onClick={() => setCostFilter('plan')}
          >
            预定
          </button>
        ) : null}
        {[1, 2, 3, 4, 5].map((cost) => (
          <button
            key={cost}
            type="button"
            className={effectiveCost === cost ? 'is-on' : ''}
            onClick={() => setCostFilter(effectiveCost === cost ? 0 : cost)}
          >
            {cost} 费
          </button>
        ))}
      </div>
      <div className="r2-grid r2-hero-grid">
        {candidates.map((hero) => {
          const active = selected.includes(hero.id);
          return (
            <button
              key={hero.id}
              type="button"
              className={clsx('r2-hero-pick', `cost-${hero.cost}`, active && 'is-on')}
              onClick={() => onToggle(hero.id)}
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
        {candidates.length === 0 ? <p className="r2-empty-hint">没有匹配的英雄</p> : null}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 装备选择（散件 + 成装 + 散件合成）                                           */
/* -------------------------------------------------------------------------- */

export function ItemPicker({
  season,
  items,
  onChange,
  onCraft,
}: {
  season: RecSeason;
  items: Record<string, number>;
  onChange: (id: string, delta: number) => void;
  onCraft: (item: Item) => void;
}) {
  const [query, setQuery] = useState('');
  const [showAllItems, setShowAllItems] = useState(false);
  const debouncedQuery = useDebouncedValue(query, 140);
  const q = debouncedQuery.trim().toLowerCase();

  const baseItems = useMemo(
    () =>
      Object.values(season.items)
        .filter((item) => item.type === '基础装备')
        .sort((a, b) => Number(a.id) - Number(b.id)),
    [season.items],
  );

  const browseItems = useMemo(
    () =>
      Object.values(season.items)
        .filter(
          (item) =>
            item.type && item.type !== '-1' && item.type !== '基础装备' && item.type !== '特殊装备',
        )
        .sort((a, b) => Number(a.id) - Number(b.id)),
    [season.items],
  );

  const searchableItems = useMemo(
    () =>
      Object.values(season.items)
        .filter((item) => item.type && item.type !== '-1' && item.type !== '特殊装备')
        .sort((a, b) => Number(a.id) - Number(b.id)),
    [season.items],
  );

  const itemCandidates = useMemo(() => {
    const base = q ? searchableItems : browseItems;
    if (!q) return base;
    return base.filter(
      (item) =>
        textMatches(item.name, q) || cleanText(item.basic + item.desc).toLowerCase().includes(q),
    );
  }, [browseItems, q, searchableItems]);

  const ownedFullItems = useMemo(
    () =>
      Object.keys(items)
        .filter((id) => season.items[id] && season.items[id].type !== '基础装备' && (items[id] || 0) > 0)
        .map((id) => season.items[id])
        .filter(Boolean),
    [items, season.items],
  );

  const craftableItems = useMemo(
    () =>
      Object.values(season.items).filter((item) => {
        if ((item.type !== '成型装备' && item.type !== '转职纹章') || item.from.length !== 2) return false;
        const need = new Map<string, number>();
        item.from.forEach((id) => need.set(id, (need.get(id) || 0) + 1));
        return [...need.entries()].every(([id, count]) => (items[id] || 0) >= count);
      }),
    [items, season.items],
  );

  const totalCount = Object.values(items).reduce((sum, count) => sum + (count > 0 ? count : 0), 0);

  function renderItemTile(item: Item) {
    const count = items[item.id] || 0;
    return (
      <div className={clsx('r2-item-pick', count > 0 && 'is-on')} key={item.id}>
        <button
          type="button"
          className="r2-item-pick-main"
          onClick={() => onChange(item.id, 1)}
          aria-label={`添加 ${item.name}`}
          data-tip={`equip:${item.id}`}
        >
          <GameImage src={item.pic} alt={item.name} fallback={item.name} />
          {count > 0 ? <span className="r2-item-count">{count > 1 ? `×${count}` : '✓'}</span> : null}
        </button>
        {count > 0 ? (
          <button
            type="button"
            className="r2-item-minus"
            onClick={() => onChange(item.id, -1)}
            aria-label={`减少 ${item.name}`}
          >
            <Minus size={10} />
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="r2-picker">
      <div className="search-box r2-search">
        <Search size={15} />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜装备，例如 鬼索 / 大剑 / 拳套"
          aria-label="搜索装备"
        />
      </div>

      {!q ? (
        <>
          <div className="r2-subhead">
            散件 <span>点一下加一件</span>
          </div>
          <div className="r2-grid r2-base-grid">{baseItems.map((item) => renderItemTile(item))}</div>

          {ownedFullItems.length ? (
            <>
              <div className="r2-subhead">
                已拿到的成装 <span>点一下加一件</span>
              </div>
              <div className="r2-grid owned-item-grid r2-owned-grid">
                {ownedFullItems.map((item) => renderItemTile(item))}
              </div>
            </>
          ) : null}

          {craftableItems.length ? (
            <div className="r2-craftable">
              <div className="r2-subhead">
                这些散件能合成 <span>{craftableItems.length} 件</span>
              </div>
              <div className="r2-craftable-row">
                {craftableItems.slice(0, 10).map((item) => (
                  <button
                    type="button"
                    className="r2-craft-chip"
                    key={item.id}
                    onClick={() => onCraft(item)}
                    data-tip={`equip:${item.id}`}
                  >
                    <GameImage src={item.pic} alt={item.name} fallback={item.name} />
                    <span>{item.name}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      <div className="r2-subhead">
        {q ? (
          <>
            搜索结果 <span>{itemCandidates.length} 件</span>
          </>
        ) : (
          <>
            成装与特殊装备 <span>或直接展开全部</span>
          </>
        )}
      </div>
      <div className="r2-grid r2-item-grid">
        {itemCandidates.slice(0, q || showAllItems ? itemCandidates.length : 28).map((item) => renderItemTile(item))}
        {q && itemCandidates.length === 0 ? <p className="r2-empty-hint">没有找到这个装备</p> : null}
      </div>
      {itemCandidates.length > 28 && !q ? (
        <button
          type="button"
          className="link-btn r2-toggle-all"
          onClick={() => setShowAllItems((value) => !value)}
        >
          {showAllItems ? '收起成装列表' : `展开全部 ${itemCandidates.length} 件成装`}
        </button>
      ) : null}
      <p className="r2-picker-hint">
        散件点一下加一件；点可合成的装备会消耗对应散件。已选 {totalCount} 件。
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 海克斯选择（最多 3 个，父级限制数量）                                        */
/* -------------------------------------------------------------------------- */

export function AugmentPicker({
  season,
  selected,
  onToggle,
  plannedLineupIds,
}: {
  season: RecSeason;
  selected: string[];
  onToggle: (id: string) => void;
  plannedLineupIds: string[];
}) {
  const [query, setQuery] = useState('');
  const [hexLevel, setHexLevel] = useState(0);
  const debouncedQuery = useDebouncedValue(query, 140);

  const augmentUsage = useMemo(() => {
    const usage: Record<string, number> = {};
    season.lineups.forEach((lineup) => {
      [...lineup.hexRec, ...lineup.hexAlt].forEach((id) => {
        usage[id] = (usage[id] || 0) + 1;
      });
    });
    return usage;
  }, [season.lineups]);

  const planHexIds = useMemo(() => {
    const set = new Set<string>();
    plannedLineupIds.forEach((id) => {
      const lineup = season.lineups.find((item) => item.id === id);
      [...(lineup?.hexRec || []), ...(lineup?.hexAlt || [])].forEach((hexId) => set.add(hexId));
    });
    return set;
  }, [plannedLineupIds, season.lineups]);

  const { list, total } = useMemo(() => {
    const q = debouncedQuery.trim();
    const all = Object.values(season.augments)
      .filter((augment) => !hexLevel || augment.level === hexLevel)
      .filter(
        (augment) =>
          !q ||
          textMatches(augment.name, q) ||
          cleanText(augment.desc).toLowerCase().includes(q.toLowerCase()),
      )
      .sort(
        (a, b) =>
          Number(planHexIds.has(b.id)) - Number(planHexIds.has(a.id)) ||
          (augmentUsage[b.id] || 0) - (augmentUsage[a.id] || 0) ||
          a.level - b.level ||
          a.name.localeCompare(b.name, 'zh'),
      );
    const seen = new Set<string>();
    const deduped = all.filter((augment) => {
      const key = `${augment.name}|${augment.level}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return { list: deduped.slice(0, q ? 60 : 36), total: deduped.length };
  }, [augmentUsage, debouncedQuery, hexLevel, planHexIds, season.augments]);

  return (
    <div className="r2-picker">
      <div className="search-box r2-search">
        <Search size={15} />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜海克斯名称或效果，例如 珠光 / 金币"
          aria-label="搜索海克斯"
        />
      </div>
      <div className="segmented segmented-sm r2-filter" role="group" aria-label="按海克斯等级筛选">
        {([[0, '全部'], [1, '白银'], [2, '黄金'], [3, '棱彩']] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={hexLevel === value ? 'is-on' : ''}
            onClick={() => setHexLevel(hexLevel === value ? 0 : value)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="r2-grid r2-augment-grid">
        {list.map((augment) => {
          const active = selected.includes(augment.id);
          const planned = planHexIds.has(augment.id);
          const used = augmentUsage[augment.id] || 0;
          return (
            <button
              key={augment.id}
              type="button"
              className={clsx('r2-augment-pick', `augment-level-${augment.level}`, active && 'is-on')}
              onClick={() => onToggle(augment.id)}
              aria-pressed={active}
              data-tip={`hex:${augment.id}`}
            >
              <GameImage src={augment.icon} alt={augment.name} fallback={augment.name} />
              <span className="r2-augment-name">{augment.name}</span>
              {planned ? (
                <em className="r2-augment-tag is-plan">预定</em>
              ) : used ? (
                <em className="r2-augment-tag">{used}</em>
              ) : null}
              {active ? <Check size={12} className="r2-augment-check" /> : null}
            </button>
          );
        })}
      </div>
      <p className="r2-picker-hint">
        {total > list.length
          ? `显示前 ${list.length} 个，共 ${total} 个；输入关键词可精确查找。`
          : `共 ${total} 个官方海克斯。最多选 3 个。`}
      </p>
    </div>
  );
}
