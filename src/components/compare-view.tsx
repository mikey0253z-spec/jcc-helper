'use client';

import { useMemo, type ChangeEvent, type ReactNode } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { ArrowLeft, GitCompare, Trash2, X } from 'lucide-react';
import type { Lineup, SeasonData } from '@/lib/types';
import { cleanText } from '@/lib/display';
import { computeTraits, type ComputedTrait } from '@/lib/lineup-search';
import { COMPARE_MAX, useCompare } from '@/lib/compare';
import { GameImage } from './game-image';
import { TierBadge } from './tier-badge';

/** 对比页真正用到的赛季数据；服务端页面会把大段描述字段剔除后再传入。 */
export interface CompareSeason {
  slug: string;
  name: string;
  seasonCode: string;
  version: string;
  heroes: SeasonData['heroes'];
  items: SeasonData['items'];
  traits: SeasonData['traits'];
  augments: SeasonData['augments'];
  lineups: Lineup[];
}

interface HeroChipData {
  id: string;
  name: string;
  pic: string;
  cost: number;
  isCarry: boolean;
}

interface ItemChipData {
  id: string;
  name: string;
  pic: string;
}

interface HexChipData {
  id: string;
  name: string;
  icon: string;
}

interface ColumnData {
  lineup: Lineup;
  name: string;
  href: string;
  carryName: string;
  heroes: HeroChipData[];
  heroIds: Set<string>;
  coreItems: ItemChipData[];
  /** 基础散件 id → 该套核心装备配方中的需求件数（仅统计 item.from）。 */
  coreBaseCounts: Map<string, number>;
  traits: ComputedTrait[];
  hexes: HexChipData[];
  levelText: string;
  guideFull: string;
  guidePreview: string;
  guideMissing: boolean;
}

interface SharedBaseItem {
  id: string;
  name: string;
  pic: string;
  /** 各套阵容中该散件需求量的最大值，即每套最多需 max 件。 */
  max: number;
  breakdown: { name: string; count: number }[];
}

type CompareRow =
  | { key: string; label: string; hint?: string; kind: 'columns'; render: (col: ColumnData) => ReactNode }
  | { key: string; label: string; hint?: string; kind: 'shared'; render: () => ReactNode };

const GUIDE_PREVIEW_LENGTH = 100;

function HeroChip({ hero, showCarry = true }: { hero: HeroChipData; showCarry?: boolean }) {
  const cost = Math.min(5, Math.max(1, hero.cost || 1));
  return (
    <span className="compare-hero-chip" data-tip={`hero:${hero.id}`}>
      <span className={clsx('compare-chip-avatar', `cost-edge-${cost}`)}>
        <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} />
      </span>
      <span className="compare-chip-name" title={hero.name}>
        {hero.name}
      </span>
      {showCarry && hero.isCarry ? <em className="compare-carry-tag">主C</em> : null}
    </span>
  );
}

function EmptyMark() {
  return <span className="compare-empty-mark">—</span>;
}

export function CompareView({ season }: { season: CompareSeason }) {
  const { ids, remove, replace, clear } = useCompare(season.slug);
  const lineupsHref = `/lineups?season=${encodeURIComponent(season.slug)}`;

  // 按本地保存的 ids 顺序生成列；只保留当前赛季真实存在的阵容。
  const cols = useMemo<ColumnData[]>(() => {
    const byId = new Map(season.lineups.map((lineup) => [lineup.id, lineup]));
    const list: ColumnData[] = [];

    for (const id of ids) {
      const lineup = byId.get(id);
      if (!lineup) continue;

      const seenHeroes = new Set<string>();
      const heroes: HeroChipData[] = [];
      for (const unit of lineup.board || []) {
        if (!unit?.hero || seenHeroes.has(unit.hero)) continue;
        const hero = season.heroes[unit.hero];
        if (!hero) continue;
        seenHeroes.add(unit.hero);
        heroes.push({
          id: unit.hero,
          name: hero.name,
          pic: hero.pic,
          cost: hero.cost,
          isCarry: (lineup.carries || []).includes(unit.hero),
        });
      }
      const heroIds = new Set(heroes.map((hero) => hero.id));

      const carryHeroId = lineup.carries?.[0] || lineup.board?.[0]?.hero || '';
      const carryUnit = lineup.board?.find((unit) => unit.hero === carryHeroId);
      const coreItemIds = [
        ...new Set([
          ...(carryUnit?.items || []),
          ...(lineup.carryMain || []),
          ...(lineup.carryBackup || []),
        ]),
      ].filter((itemId) => Boolean(season.items[itemId]));
      const coreItems: ItemChipData[] = coreItemIds.map((itemId) => ({
        id: itemId,
        name: season.items[itemId].name,
        pic: season.items[itemId].pic,
      }));

      // 只基于 item.from 统计基础散件，不推算、不补全缺失配方。
      const coreBaseCounts = new Map<string, number>();
      for (const itemId of coreItemIds) {
        for (const baseId of season.items[itemId].from || []) {
          if (!season.items[baseId]) continue;
          coreBaseCounts.set(baseId, (coreBaseCounts.get(baseId) || 0) + 1);
        }
      }

      const traits = computeTraits(lineup.board || [], season)
        .filter((row) => row.activeIndex >= 0)
        .sort((a, b) => b.count - a.count || b.color - a.color)
        .slice(0, 6);

      const hexes: HexChipData[] = (lineup.hexRec || []).map((id) => {
        const augment = season.augments[id];
        return augment
          ? { id, name: augment.name, icon: augment.icon }
          : { id, name: id, icon: '' };
      });

      const finalStage = (lineup.stages || []).find((stage) => stage.key === 'final');
      const levelMatch = finalStage?.label?.match(/(\d+)\s*级/);
      const levelText = levelMatch
        ? `${levelMatch[1]} 级`
        : `成型 ${(lineup.board || []).length} 人口（按棋盘人数）`;

      const guideFull = cleanText(lineup.guide?.dTime).replace(/\s+/g, ' ').trim();
      const guideMissing = !guideFull;
      const guidePreview = guideMissing
        ? ''
        : guideFull.length > GUIDE_PREVIEW_LENGTH
          ? `${guideFull.slice(0, GUIDE_PREVIEW_LENGTH)}…`
          : guideFull;

      list.push({
        lineup,
        name: lineup.name || lineup.title || lineup.id,
        href: `/lineups/${season.slug}/${lineup.id}`,
        carryName: carryHeroId ? season.heroes[carryHeroId]?.name || '' : '',
        heroes,
        heroIds,
        coreItems,
        coreBaseCounts,
        traits,
        hexes,
        levelText,
        guideFull,
        guidePreview,
        guideMissing,
      });
    }
    return list;
  }, [ids, season]);

  // 共同英雄：所有列英雄 id 的交集；不足 2 套直接按空处理。
  const commonHeroes = useMemo<HeroChipData[]>(() => {
    if (cols.length < 2) return [];
    const shared = new Set(cols[0].heroIds);
    for (const col of cols.slice(1)) {
      for (const id of Array.from(shared)) {
        if (!col.heroIds.has(id)) shared.delete(id);
      }
    }
    return cols[0].heroes.filter((hero) => shared.has(hero.id));
  }, [cols]);

  // 不同英雄：每列各自计算「本套英雄集合 - 其他已选阵容英雄集合」。
  const uniqueHeroesByCol = useMemo<Map<string, HeroChipData[]>>(() => {
    const map = new Map<string, HeroChipData[]>();
    for (const col of cols) {
      const others = new Set<string>();
      for (const other of cols) {
        if (other.lineup.id === col.lineup.id) continue;
        for (const id of other.heroIds) others.add(id);
      }
      map.set(
        col.lineup.id,
        col.heroes.filter((hero) => !others.has(hero.id)),
      );
    }
    return map;
  }, [cols]);

  // 共同装备需求：只看核心装备配方里的基础散件（item.from），取所有列都有的散件。
  const commonBaseItems = useMemo<SharedBaseItem[]>(() => {
    if (!cols.length) return [];
    let shared: string[] = [...cols[0].coreBaseCounts.keys()];
    for (const col of cols.slice(1)) {
      shared = shared.filter((id) => col.coreBaseCounts.has(id));
    }
    const rows: SharedBaseItem[] = [];
    for (const id of shared) {
      const item = season.items[id];
      if (!item) continue;
      const counts = cols.map((col) => col.coreBaseCounts.get(id) || 0);
      const max = Math.max(...counts);
      if (max <= 0) continue;
      rows.push({
        id,
        name: item.name,
        pic: item.pic,
        max,
        breakdown: cols.map((col, index) => ({ name: col.name, count: counts[index] })),
      });
    }
    rows.sort((a, b) => b.max - a.max || a.name.localeCompare(b.name, 'zh-CN'));
    return rows;
  }, [cols, season.items]);

  function handleReplace(oldId: string, event: ChangeEvent<HTMLSelectElement>) {
    const newId = event.target.value;
    if (!newId || newId === oldId) return;
    // 新阵容已在其他列：忽略选择并把原生 select 的值复位到当前列。
    if (ids.includes(newId)) {
      event.target.value = oldId;
      return;
    }
    replace(oldId, newId);
  }

  const rows: CompareRow[] = [
    {
      key: 'tier',
      label: '评级',
      hint: '官方评级',
      kind: 'columns',
      render: (col) => <TierBadge tier={col.lineup.quality} />,
    },
    {
      key: 'tag',
      label: '难度 / 标签',
      hint: '官方 tagName',
      kind: 'columns',
      render: (col) => (
        <span className={clsx('compare-tag', !col.lineup.tagName && 'is-empty')}>
          {col.lineup.tagName || '官方未标注'}
        </span>
      ),
    },
    {
      key: 'heroes',
      label: '英雄组成',
      hint: '棋盘英雄，按 id 去重',
      kind: 'columns',
      render: (col) =>
        col.heroes.length ? (
          <div className="compare-chip-list">
            {col.heroes.map((hero) => (
              <HeroChip key={hero.id} hero={hero} />
            ))}
          </div>
        ) : (
          <EmptyMark />
        ),
    },
    {
      key: 'common-heroes',
      label: '共同英雄',
      hint: '所有已选阵容都有',
      kind: 'shared',
      render: () =>
        cols.length < 2 || !commonHeroes.length ? (
          <EmptyMark />
        ) : (
          <div className="compare-chip-list">
            {commonHeroes.map((hero) => (
              <HeroChip key={hero.id} hero={hero} showCarry={false} />
            ))}
          </div>
        ),
    },
    {
      key: 'unique-heroes',
      label: '不同英雄',
      hint: '本套独有',
      kind: 'columns',
      render: (col) => {
        const list = uniqueHeroesByCol.get(col.lineup.id) || [];
        return list.length ? (
          <div className="compare-chip-list">
            {list.map((hero) => (
              <HeroChip key={hero.id} hero={hero} />
            ))}
          </div>
        ) : (
          <EmptyMark />
        );
      },
    },
    {
      key: 'traits',
      label: '核心羁绊',
      hint: '生效中的前 6 个',
      kind: 'columns',
      render: (col) =>
        col.traits.length ? (
          <div className="compare-chip-list">
            {col.traits.map((row) => (
              <span
                key={row.trait.id}
                className="compare-trait-chip"
                data-tip={`trait:${row.trait.id}`}
              >
                <span className="compare-chip-avatar">
                  <GameImage src={row.trait.pic} alt={row.trait.name} fallback={row.trait.name} />
                </span>
                <span className="compare-chip-text">
                  {row.count} {row.trait.name}
                </span>
              </span>
            ))}
          </div>
        ) : (
          <EmptyMark />
        ),
    },
    {
      key: 'carry-items',
      label: '主C装备',
      hint: '棋盘装备 + carryMain + carryBackup',
      kind: 'columns',
      render: (col) =>
        col.coreItems.length ? (
          <div className="compare-stack">
            {col.carryName ? <p className="compare-sub">主C：{col.carryName}</p> : null}
            <div className="compare-chip-list">
              {col.coreItems.map((item) => (
                <span key={item.id} className="compare-item-chip" data-tip={`equip:${item.id}`}>
                  <span className="compare-chip-avatar">
                    <GameImage src={item.pic} alt={item.name} fallback={item.name} />
                  </span>
                  <span className="compare-chip-text">{item.name}</span>
                </span>
              ))}
            </div>
          </div>
        ) : (
          <EmptyMark />
        ),
    },
    {
      key: 'common-items',
      label: '共同装备需求',
      hint: '按 item.from 配方交集',
      kind: 'shared',
      render: () =>
        commonBaseItems.length ? (
          <div className="compare-stack">
            <p className="compare-sub">
              只列所有已选阵容都需要的散件；×N 为各套需求的最大值（每套最多需 N 件）。
            </p>
            <div className="compare-chip-list">
              {commonBaseItems.map((item) => (
                <span
                  key={item.id}
                  className="compare-item-chip"
                  data-tip={`equip:${item.id}`}
                  title={item.breakdown.map((row) => `${row.name}：${row.count} 件`).join('；')}
                >
                  <span className="compare-chip-avatar">
                    <GameImage src={item.pic} alt={item.name} fallback={item.name} />
                  </span>
                  <span className="compare-chip-text">
                    {item.name}
                    <em className="compare-item-count">×{item.max}</em>
                  </span>
                </span>
              ))}
            </div>
          </div>
        ) : (
          <EmptyMark />
        ),
    },
    {
      key: 'hexes',
      label: '推荐强化符文',
      hint: '官方推荐 hexRec',
      kind: 'columns',
      render: (col) =>
        col.hexes.length ? (
          <div className="compare-chip-list">
            {col.hexes.map((hex) => (
              <span key={hex.id} className="compare-hex-chip" data-tip={`hex:${hex.id}`}>
                <span className="compare-chip-avatar">
                  <GameImage src={hex.icon} alt={hex.name} fallback={hex.name} />
                </span>
                <span className="compare-chip-text">{hex.name}</span>
              </span>
            ))}
          </div>
        ) : (
          <EmptyMark />
        ),
    },
    {
      key: 'level',
      label: '成型等级',
      hint: 'final 阶段标签',
      kind: 'columns',
      render: (col) => <span className="compare-level">{col.levelText}</span>,
    },
    {
      key: 'guide',
      label: '运营节奏',
      hint: '官方 dTime 节选',
      kind: 'columns',
      render: (col) =>
        col.guideMissing ? (
          <span className="compare-empty-mark">官方未写明</span>
        ) : (
          <p className="compare-guide" title={col.guideFull}>
            {col.guidePreview}
          </p>
        ),
    },
  ];

  return (
    <div className="compare-view">
      <div className="compare-toolbar">
        <div className="compare-toolbar-info">
          <GitCompare size={16} aria-hidden="true" />
          <span>
            已选 <b>{cols.length}</b>/{COMPARE_MAX} 套
          </span>
          <span className="compare-toolbar-season" title={`${season.seasonCode} ${season.name}`}>
            {season.seasonCode} {season.name}
          </span>
          {ids.length > cols.length ? (
            <span className="compare-stale-note">已忽略 {ids.length - cols.length} 个失效阵容</span>
          ) : null}
        </div>
        <div className="compare-toolbar-actions">
          <Link href={lineupsHref} className="btn btn-sm compare-back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            返回阵容库
          </Link>
          <button
            type="button"
            className="btn btn-sm compare-clear-all"
            onClick={clear}
            disabled={ids.length === 0}
          >
            <Trash2 size={15} aria-hidden="true" />
            清空对比
          </button>
        </div>
      </div>

      {cols.length === 0 ? (
        <div className="empty-state compare-empty">
          <GitCompare size={26} aria-hidden="true" />
          <b>还没有选择要对比的阵容</b>
          <p>
            在阵容库、阵容详情或推荐页点击对比按钮，最多同时选择 3 套。选择只保存在本机浏览器，并按赛季隔离。
          </p>
          <Link href={lineupsHref} className="btn btn-primary btn-sm compare-empty-go">
            去阵容库挑选
          </Link>
        </div>
      ) : (
        <>
          {cols.length === 1 ? (
            <div className="compare-hint" role="status">
              <span className="compare-hint-main">
                <GitCompare size={15} aria-hidden="true" />
                <span>再选 1–2 套阵容即可对比</span>
              </span>
              <Link href={lineupsHref}>去挑选更多</Link>
            </div>
          ) : null}

          <div className="compare-table-wrap" role="region" aria-label="阵容对比表" tabIndex={0}>
            <table
              className="compare-table"
              style={{ minWidth: 120 + cols.length * 224 }}
            >
              <caption className="compare-sr-only">
                阵容对比：{cols.map((col) => col.name).join('、')}
              </caption>
              <colgroup>
                <col className="compare-col-label" />
                {cols.map((col) => (
                  <col key={col.lineup.id} className="compare-col-lineup" />
                ))}
              </colgroup>
              <thead>
                <tr>
                  <th scope="col" className="compare-corner">
                    对比项
                  </th>
                  {cols.map((col) => (
                    <th scope="col" key={col.lineup.id} className="compare-head-cell">
                      <div className="compare-head-top">
                        <TierBadge tier={col.lineup.quality} />
                        <span
                          className={clsx('compare-head-tag', !col.lineup.tagName && 'is-empty')}
                        >
                          {col.lineup.tagName || '官方未标注'}
                        </span>
                      </div>
                      <Link href={col.href} className="compare-name" title={col.name}>
                        {col.name}
                      </Link>
                      <div className="compare-head-actions">
                        <select
                          className="compare-select"
                          aria-label="替换阵容"
                          value={col.lineup.id}
                          onChange={(event) => handleReplace(col.lineup.id, event)}
                        >
                          {season.lineups.map((option) => (
                            <option key={option.id} value={option.id}>
                              {option.name || option.title || option.id}
                              {option.quality ? ` · ${option.quality} 级` : ''}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className="icon-action compare-remove"
                          aria-label={`移除 ${col.name}`}
                          title="移除这套阵容"
                          onClick={() => remove(col.lineup.id)}
                        >
                          <X size={16} aria-hidden="true" />
                        </button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.key}>
                    <th scope="row" className="compare-row-label">
                      <span>{row.label}</span>
                      {row.hint ? <small>{row.hint}</small> : null}
                    </th>
                    {row.kind === 'shared' ? (
                      <td className="compare-cell compare-cell-shared" colSpan={cols.length}>
                        {row.render()}
                      </td>
                    ) : (
                      cols.map((col) => (
                        <td key={col.lineup.id} className="compare-cell">
                          {row.render(col)}
                        </td>
                      ))
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="compare-footnote">
            <ul>
              <li>
                评级、难度标签、英雄、羁绊、推荐强化符文与运营节奏均来自腾讯官方阵容库；「难度 /
                标签」直接使用官方 tagName，未标注时显示「官方未标注」。
              </li>
              <li>
                成型等级取官方 final 阶段标签中的数字等级（如「成型 · 9级」显示为「9
                级」）；标签中没有等级时，按棋盘英雄人数显示「成型 N 人口（按棋盘人数）」。
              </li>
              <li>
                共同英雄、不同英雄按英雄 id 计算；运营节奏为官方 dTime 经 cleanText
                清理并截取前 {GUIDE_PREVIEW_LENGTH} 字的节选，悬停可查看完整原文。
              </li>
              <li>
                共同装备需求只统计核心装备（主C棋盘装备 + carryMain + carryBackup
                去重）配方中的基础散件（item.from）；仅列出所有已选阵容都需要的散件，×N
                为该散件在各套需求中的最大值，即每套最多需 N 件（悬停可看各套数量）。
              </li>
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
