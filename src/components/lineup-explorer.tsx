'use client';

import { useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { ChevronRight, Filter, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import clsx from 'clsx';
import type { Lineup, SeasonData } from '@/lib/types';
import { TIER_ORDER } from '@/lib/display';
import { computeTraits, keyTraits, lineupMatchesQuery } from '@/lib/lineup-search';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { lineupsLastSearchKey, saveScrollNow, useScrollMemory } from '@/lib/use-scroll-memory';
import { recallHistorySearch, rememberHistorySearch } from '@/lib/history-entry-search';
import { GameImage } from './game-image';
import { TierBadge } from './tier-badge';
import { LineupCardActions } from './lineup-card-actions';

type SortMode = 'default' | 'recent';

const LINEUPS_PATH = '/lineups';

function buildLineupSearch(
  seasonSlug: string,
  state: {
    query: string;
    tier: string;
    tag: string;
    traitId: string | null;
    hasCode: boolean;
    sort: SortMode;
  },
): string {
  const params = new URLSearchParams();
  params.set('season', seasonSlug);
  const q = state.query.trim();
  if (q) params.set('q', q);
  if (state.tier !== 'all') params.set('tier', state.tier);
  if (state.tag !== 'all') params.set('tag', state.tag);
  if (state.traitId) params.set('trait', state.traitId);
  if (state.hasCode) params.set('code', '1');
  if (state.sort === 'recent') params.set('sort', 'recent');
  return params.toString();
}

function parseBoolParam(value: string | null): boolean {
  const normalized = (value || '').toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'on';
}

export function LineupExplorer({
  season,
  heading,
  sourceLineups,
  emptyCopy,
  syncUrl = true,
  initialQuery,
  initialTier,
  initialTag,
  initialTrait,
  initialHasCode,
  initialSort,
}: {
  season: SeasonData;
  heading?: { title: string; subtitle: ReactNode };
  sourceLineups?: Lineup[];
  emptyCopy?: { title: string; description: string };
  /** 是否把筛选状态同步到 /lineups 的 URL query；收藏页传 false。 */
  syncUrl?: boolean;
  initialQuery?: string;
  initialTier?: string;
  initialTag?: string;
  initialTrait?: string | null;
  initialHasCode?: boolean;
  initialSort?: SortMode;
}) {
  const pool = sourceLineups ?? season.lineups;

  const tags = useMemo(() => {
    const map = new Map<string, string>();
    pool.forEach((lineup) => {
      if (lineup.tag) map.set(lineup.tag, lineup.tagName || `标签 ${lineup.tag}`);
    });
    return [...map.entries()].map(([id, name]) => ({ id, name }));
  }, [pool]);

  const popularTraits = useMemo(() => {
    const counts = new Map<string, number>();
    for (const lineup of pool) {
      for (const row of computeTraits(lineup.board, season)) {
        if (row.activeIndex >= 0) counts.set(row.trait.id, (counts.get(row.trait.id) || 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 18)
      .map(([id, count]) => ({ trait: season.traits[id], count }))
      .filter((row) => row.trait);
  }, [pool, season]);

  const hasAnyCode = useMemo(() => pool.some((lineup) => Boolean(lineup.shareCode)), [pool]);
  const serverInitialized =
    initialQuery !== undefined ||
    initialTier !== undefined ||
    initialTag !== undefined ||
    initialTrait !== undefined ||
    initialHasCode !== undefined ||
    initialSort !== undefined;

  const [ready, setReady] = useState(!syncUrl || serverInitialized);
  const [query, setQuery] = useState(initialQuery ?? '');
  const debouncedQuery = useDebouncedValue(query, 150);
  const deferredQuery = debouncedQuery.trim();
  const [tier, setTier] = useState<string>(() =>
    initialTier && initialTier !== 'all' && pool.some((lineup) => lineup.quality === initialTier)
      ? initialTier
      : 'all',
  );
  const [tag, setTag] = useState<string>(() =>
    initialTag && initialTag !== 'all' && pool.some((lineup) => lineup.tag === initialTag)
      ? initialTag
      : 'all',
  );
  const [traitId, setTraitId] = useState<string | null>(() =>
    initialTrait && popularTraits.some((row) => row.trait.id === initialTrait) ? initialTrait : null,
  );
  const [hasCode, setHasCode] = useState(() => Boolean(initialHasCode) && hasAnyCode);
  const [sort, setSort] = useState<SortMode>(() => (initialSort === 'recent' ? 'recent' : 'default'));
  const [showFilters, setShowFilters] = useState(false);

  const normalizeTier = (value: string | null | undefined): string =>
    value && value !== 'all' && pool.some((lineup) => lineup.quality === value) ? value : 'all';
  const normalizeTag = (value: string | null | undefined): string =>
    value && value !== 'all' && pool.some((lineup) => lineup.tag === value) ? value : 'all';
  const normalizeTrait = (value: string | null | undefined): string | null =>
    value && popularTraits.some((row) => row.trait.id === value) ? value : null;

  function applyFilterSearch(search: string) {
    const params = new URLSearchParams(search);
    setQuery(params.get('q') ?? '');
    setTier(normalizeTier(params.get('tier')));
    setTag(normalizeTag(params.get('tag')));
    setTraitId(normalizeTrait(params.get('trait')));
    setHasCode(parseBoolParam(params.get('code')) && hasAnyCode);
    setSort(params.get('sort') === 'recent' ? 'recent' : 'default');
  }

  // 以服务端 props 作为初始状态；之后的外部导航（顶栏、赛季切换、浏览器前进后退）
  // 若带来新的 query props，则重新应用。组件内部 replaceState 不会改变这些 props。
  const initialSignature = JSON.stringify([
    initialQuery ?? null,
    initialTier ?? null,
    initialTag ?? null,
    initialTrait ?? null,
    initialHasCode ?? null,
    initialSort ?? null,
  ]);
  const appliedInitialRef = useRef(initialSignature);
  useEffect(() => {
    if (appliedInitialRef.current === initialSignature) return;
    appliedInitialRef.current = initialSignature;
    if (!syncUrl) return;
    setQuery(initialQuery ?? '');
    setTier(normalizeTier(initialTier));
    setTag(normalizeTag(initialTag));
    setTraitId(normalizeTrait(initialTrait));
    setHasCode(Boolean(initialHasCode) && hasAnyCode);
    setSort(initialSort === 'recent' ? 'recent' : 'default');
  }, [
    initialSignature,
    syncUrl,
    initialQuery,
    initialTier,
    initialTag,
    initialTrait,
    initialHasCode,
    initialSort,
    hasAnyCode,
  ]);

  // 直接使用 LineupExplorer 且未传服务端初始 props 时，从当前 URL 读取一次。
  const pendingHydrationQueryRef = useRef<string | null>(
    syncUrl && !serverInitialized ? '' : null,
  );
  useEffect(() => {
    if (!syncUrl || serverInitialized) return;
    const params = new URLSearchParams(window.location.search);
    const nextQuery = params.get('q') ?? '';
    pendingHydrationQueryRef.current = nextQuery;
    setQuery(nextQuery);
    setTier(normalizeTier(params.get('tier')));
    setTag(normalizeTag(params.get('tag')));
    setTraitId(normalizeTrait(params.get('trait')));
    setHasCode(parseBoolParam(params.get('code')) && hasAnyCode);
    setSort(params.get('sort') === 'recent' ? 'recent' : 'default');
  }, [syncUrl, serverInitialized, hasAnyCode]);

  // 等输入防抖结束、初始 URL 恢复稳定后再开放 URL 写回和滚动恢复。
  useEffect(() => {
    if (ready) return;
    const pendingQuery = pendingHydrationQueryRef.current;
    if (pendingQuery !== null && query !== pendingQuery) return;
    if (query !== debouncedQuery) return;
    pendingHydrationQueryRef.current = null;
    setReady(true);
  }, [ready, query, debouncedQuery]);

  // 新赛季到达：校验 tier/tag/trait/code 是否仍有效，无效回落默认；q 与 sort 保留。
  const seasonSlugRef = useRef(season.slug);
  useEffect(() => {
    if (seasonSlugRef.current === season.slug) return;
    seasonSlugRef.current = season.slug;
    setTier((current) => normalizeTier(current));
    setTag((current) => normalizeTag(current));
    setTraitId((current) => normalizeTrait(current));
    setHasCode((current) => (current && !hasAnyCode ? false : current));
  }, [season.slug, pool, popularTraits, hasAnyCode]);

  // 浏览器前进/后退到本站 /lineups 历史项时同步本地状态。
  useEffect(() => {
    if (!syncUrl) return;
    const onPopState = () => {
      // Next 16 在 popstate 时可能按内部 renderedSearch 重写地址栏，抹掉原生 replaceState 写入的筛选参数；
      // 用 Navigation API 的历史项 key 找回该历史项对应的筛选 query。
      const remembered = recallHistorySearch(`lineups:${season.slug}`);
      applyFilterSearch(remembered ?? window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncUrl, pool, popularTraits, hasAnyCode, season.slug]);

  // 从详情页返回时组件会重新挂载：popstate 事件早于新监听器，因此挂载时也要按历史项 key 恢复一次。
  const [historyHydrated, setHistoryHydrated] = useState(!syncUrl);
  useEffect(() => {
    if (!syncUrl) return;
    const remembered = recallHistorySearch(`lineups:${season.slug}`);
    if (remembered != null) applyFilterSearch(remembered);
    setHistoryHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncUrl, season.slug]);

  const filtered = useMemo(() => {
    const list = pool.filter((lineup) => {
      if (tier !== 'all' && lineup.quality !== tier) return false;
      if (tag !== 'all' && lineup.tag !== tag) return false;
      if (hasCode && !lineup.shareCode) return false;
      if (traitId) {
        const hasTrait = computeTraits(lineup.board, season).some(
          (row) => row.trait.id === traitId && row.activeIndex >= 0,
        );
        if (!hasTrait) return false;
      }
      if (deferredQuery && !lineupMatchesQuery(lineup, season, deferredQuery)) return false;
      return true;
    });
    const copy = list.slice();
    if (sort === 'recent') {
      copy.sort((a, b) => String(b.time).localeCompare(String(a.time)) || b.sortId - a.sortId);
    }
    return copy;
  }, [deferredQuery, hasCode, pool, season, sort, tag, tier, traitId]);

  const activeFilterCount =
    Number(tier !== 'all') +
    Number(tag !== 'all') +
    Number(Boolean(traitId)) +
    Number(hasCode);
  const activeSummary: string[] = [];
  if (tier !== 'all') activeSummary.push(`${tier} 级`);
  if (tag !== 'all') activeSummary.push(tags.find((item) => item.id === tag)?.name || '标签');
  if (traitId) activeSummary.push(season.traits[traitId]?.name || '羁绊');
  if (hasCode) activeSummary.push('官方阵容码');
  if (deferredQuery) activeSummary.push(`「${deferredQuery}」`);

  const canonicalSearch = buildLineupSearch(season.slug, {
    query: deferredQuery,
    tier,
    tag,
    traitId,
    hasCode,
    sort,
  });

  // 用原生 history.replaceState 更新当前历史项（不新增历史、不触发 RSC 往返）。
  // Next.js 会把它与 useSearchParams 同步，SeasonSwitcher 因此能读到最新 query。
  useEffect(() => {
    if (!syncUrl || !ready || !historyHydrated) return;
    // 输入仍在 150ms 防抖期间：不写 URL，避免每敲一个字符就改地址。
    if (query !== debouncedQuery) return;
    const nextUrl = `${LINEUPS_PATH}?${canonicalSearch}`;
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (currentUrl !== nextUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
    rememberHistorySearch(`lineups:${season.slug}`, canonicalSearch);
    try {
      window.sessionStorage.setItem(lineupsLastSearchKey(season.slug), `?${canonicalSearch}`);
    } catch {
      // 忽略隐私模式等存储异常。
    }
  }, [syncUrl, ready, historyHydrated, query, debouncedQuery, canonicalSearch, season.slug]);

  const listAnchorRef = useRef<HTMLDivElement>(null);
  const navigatingRef = useRef(false);
  const resetKey = `${season.slug}|${tier}|${tag}|${traitId ?? ''}|${hasCode ? '1' : '0'}|${deferredQuery}`;
  useScrollMemory({
    storageKey: syncUrl ? `${LINEUPS_PATH}?${canonicalSearch}` : null,
    enabled: syncUrl && ready,
    resetKey,
    resetAnchorRef: listAnchorRef,
    pausedRef: navigatingRef,
  });

  /** 点击整行/标题准备跳转时先同步保存滚动位置，跳转期间的滚动归位不会覆盖它。 */
  function captureListNavigation(event: ReactMouseEvent<HTMLDivElement>) {
    if (!syncUrl || !ready) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    const target = event.target as Element | null;
    if (!target) return;
    if (target.closest('button, input, select, textarea, [data-tip]')) return;
    if (!target.closest('a[href^="/lineups/"]') && !target.closest('[data-href]')) return;
    navigatingRef.current = true;
    const main = document.querySelector<HTMLElement>('.app-main');
    if (main) saveScrollNow(`${LINEUPS_PATH}?${canonicalSearch}`, main.scrollTop);
  }

  function reset() {
    setQuery('');
    setTier('all');
    setTag('all');
    setTraitId(null);
    setHasCode(false);
  }

  const searchBox = (
    <div className="search-box explorer-search lineup-head-search">
      <Search size={17} />
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="搜阵容、英雄或羁绊，支持拼音与首字母"
        aria-label="搜索官方阵容"
      />
      {query ? (
        <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="清空搜索">
          <X size={15} />
        </button>
      ) : null}
    </div>
  );

  return (
    <div className="lineup-explorer">
      {heading ? (
        <div className="page-head lineup-head">
          <div>
            <h1>{heading.title}</h1>
            <p>{heading.subtitle}</p>
          </div>
          {searchBox}
        </div>
      ) : null}

      <div className="explorer-toolbar panel panel-flat">
        {!heading ? searchBox : null}
        <div className="explorer-toolbar-right">
          <button
            type="button"
            className={clsx('btn btn-sm filter-toggle', showFilters && 'is-open')}
            onClick={() => setShowFilters((open) => !open)}
            aria-expanded={showFilters}
            aria-controls="lineup-filter-panel"
          >
            <SlidersHorizontal size={15} />
            筛选{activeFilterCount ? ` · ${activeFilterCount}` : ''}
          </button>
          <div className="segmented segmented-sm" role="group" aria-label="排序方式">
            <button type="button" className={sort === 'default' ? 'is-on' : ''} onClick={() => setSort('default')}>
              官方综合
            </button>
            <button type="button" className={sort === 'recent' ? 'is-on' : ''} onClick={() => setSort('recent')}>
              最近更新
            </button>
          </div>
        </div>
      </div>

      <button
        type="button"
        className="filter-summary"
        onClick={() => setShowFilters((open) => !open)}
        aria-expanded={showFilters}
        aria-controls="lineup-filter-panel"
      >
        <span>
          <Filter size={14} />
          {activeSummary.length ? activeSummary.join(' · ') : sourceLineups ? '全部收藏阵容' : '全部官方阵容'}
        </span>
        <em>{filtered.length} 套</em>
      </button>

      <div id="lineup-filter-panel" className={clsx('filter-panel panel panel-flat', showFilters && 'is-open')}>
        <div className="filter-row">
          <span className="filter-label">评级</span>
          <div className="filter-options">
            <button type="button" className={clsx('filter-chip', tier === 'all' && 'is-on')} onClick={() => setTier('all')}>
              全部
            </button>
            {TIER_ORDER.filter((item) => pool.some((lineup) => lineup.quality === item)).map((item) => (
              <button
                key={item}
                type="button"
                className={clsx('filter-chip', `tier-${item}`, tier === item && 'is-on')}
                onClick={() => setTier(tier === item ? 'all' : item)}
              >
                {item} 级
              </button>
            ))}
          </div>
        </div>
        {tags.length ? (
          <div className="filter-row">
            <span className="filter-label">标签</span>
            <div className="filter-options">
              <button type="button" className={clsx('filter-chip', tag === 'all' && 'is-on')} onClick={() => setTag('all')}>
                全部标签
              </button>
              {tags.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={clsx('filter-chip', tag === item.id && 'is-on')}
                  onClick={() => setTag(tag === item.id ? 'all' : item.id)}
                >
                  {item.name}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        <div className="filter-row">
          <span className="filter-label">热门羁绊</span>
          <div className="filter-options">
            {popularTraits.map(({ trait, count }) => (
              <button
                key={trait.id}
                type="button"
                className={clsx('filter-chip trait-filter', traitId === trait.id && 'is-on')}
                onClick={() => setTraitId(traitId === trait.id ? null : trait.id)}
                title={`${count} 套官方阵容用到`}
              >
                <GameImage src={trait.pic} alt={trait.name} className="filter-trait-img" fallback={trait.name} />
                {trait.name}
                <em>{count}</em>
              </button>
            ))}
          </div>
        </div>
        <div className="filter-row filter-row-last">
          <span className="filter-label">更多</span>
          <div className="filter-options">
            <button type="button" className={clsx('filter-chip', hasCode && 'is-on')} onClick={() => setHasCode((value) => !value)}>
              只看有官方阵容码
            </button>
            {activeFilterCount > 0 || deferredQuery ? (
              <button type="button" className="filter-clear" onClick={reset}>
                <RotateCcw size={13} /> 清空全部条件
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="explorer-summary">
        <p>
          <Filter size={14} />
          找到 <b>{filtered.length}</b> 套{sourceLineups ? '收藏' : '官方'}阵容
          {deferredQuery ? <span className="summary-query">「{deferredQuery}」</span> : null}
        </p>
        <span className="summary-hint">全部内容来自腾讯官方资料库</span>
      </div>

      {filtered.length ? (
        <div
          className="home-lineup-table lineup-explorer-table"
          ref={listAnchorRef}
          onClickCapture={captureListNavigation}
        >
          <div className="home-lineup-head" aria-hidden="true">
            <span>评级</span>
            <span>阵容名称 / 核心羁绊</span>
            <span>英雄组成</span>
            <span>主C装备</span>
            <span>操作</span>
          </div>
          {filtered.map((lineup) => {
            const href = `/lineups/${season.slug}/${lineup.id}`;
            const name = lineup.name || lineup.title;
            const mainCarryId = lineup.carries[0] || lineup.board[0]?.hero || '';
            const carryUnit = lineup.board.find((unit) => unit.hero === mainCarryId);
            const itemIds = [
              ...new Set([...(carryUnit?.items || []), ...lineup.carryMain, ...lineup.carryBackup]),
            ]
              .filter((id) => season.items[id])
              .slice(0, 3);
            const units = lineup.board
              .slice()
              .sort((a, b) => (season.heroes[a.hero]?.cost || 0) - (season.heroes[b.hero]?.cost || 0))
              .map((unit, index) => {
                const hero = season.heroes[unit.hero];
                if (!hero) return null;
                return {
                  key: `${lineup.id}-${unit.hero}-${index}`,
                  heroId: unit.hero,
                  name: hero.name,
                  pic: hero.pic,
                  cost: hero.cost,
                  isCarry: lineup.carries.includes(unit.hero),
                };
              })
              .filter((unit): unit is NonNullable<typeof unit> => Boolean(unit));
            const traits = keyTraits(lineup, season).slice(0, 3);
            return (
              <article key={lineup.id} className="home-lineup-row" data-href={href} tabIndex={0}>
                <div className="hl-tier">
                  <TierBadge tier={lineup.quality} />
                </div>
                <div className="hl-info">
                  <Link href={href} className="hl-name">
                    {name}
                  </Link>
                  <p className="hl-traits">
                    {traits.length
                      ? traits.map((row) => `${row.count} ${row.trait.name}`).join(' · ')
                      : lineup.tagName || '官方攻略'}
                  </p>
                </div>
                <div className="hl-units">
                  {units.map((unit) => (
                    <span
                      key={unit.key}
                      className={clsx(
                        'hl-unit',
                        `cost-edge-${Math.min(5, Math.max(1, unit.cost))}`,
                        unit.isCarry && 'is-carry',
                      )}
                      data-tip={`hero:${unit.heroId}`}
                    >
                      <GameImage src={unit.pic} alt={unit.name} fallback={unit.name} />
                    </span>
                  ))}
                </div>
                <div className="hl-items">
                  {itemIds.length ? (
                    itemIds.map((id) => {
                      const item = season.items[id];
                      return (
                        <span key={id} className="hl-item" data-tip={`equip:${id}`}>
                          <GameImage src={item.pic} alt={item.name} fallback={item.name} />
                        </span>
                      );
                    })
                  ) : (
                    <span className="hl-empty">—</span>
                  )}
                </div>
                <div className="hl-actions">
                  <LineupCardActions
                    seasonSlug={season.slug}
                    lineupId={lineup.id}
                    title={name}
                    showCompare
                  />
                  <Link href={href} className="hl-arrow" aria-label={`查看 ${name} 详情`} title="查看阵容详情">
                    <ChevronRight size={18} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty-state" ref={listAnchorRef}>
          <Search size={26} />
          <b>{emptyCopy?.title || '没有找到符合条件的官方阵容'}</b>
          <p>{emptyCopy?.description || '试试换一个关键词，或者清空评级、标签、羁绊条件后再看。'}</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={reset}>
            <RotateCcw size={14} /> 清空筛选
          </button>
        </div>
      )}
    </div>
  );
}
