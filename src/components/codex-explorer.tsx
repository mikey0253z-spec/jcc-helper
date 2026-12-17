'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import clsx from 'clsx';
import {
  BookOpen,
  ChevronRight,
  Grid3X3,
  List,
  LockKeyhole,
  Search,
  Shield,
  Sparkles,
  Swords,
  Unlock,
  X,
} from 'lucide-react';
import type { Hero, Item, SeasonData, Trait } from '@/lib/types';
import type { HeroUnlockData, HeroUnlockEntry } from '@/lib/hero-unlocks';
import { COST_LABEL, TRAIT_COLOR_LABEL, cleanText } from '@/lib/display';
import { computeTraits, textMatches } from '@/lib/lineup-search';
import { useFocusTrap } from '@/lib/use-focus-trap';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { useScrollMemory } from '@/lib/use-scroll-memory';
import { recallHistorySearch, rememberHistorySearch } from '@/lib/history-entry-search';
import { GameImage } from './game-image';
import { TierBadge } from './tier-badge';
import { useToast } from './providers';

type TabKey = 'champions' | 'items' | 'traits' | 'augments';
type ModalState = { kind: 'champion' | 'item' | 'augment'; id: string } | null;
type ItemView = 'list' | 'matrix';

const CODEX_FILTER_PARAMS = ['q', 'cost', 'unlock', 'itemType', 'itemView', 'augmentLevel', 'onlyRecommended'] as const;

interface CodexFilterState {
  query: string;
  cost: number;
  unlockOnly: boolean;
  itemType: string;
  itemView: ItemView;
  augmentLevel: number;
  onlyRecommended: boolean;
}

function parseBoolParam(value: string | null): boolean {
  const normalized = (value || '').toLowerCase();
  return normalized === '1' || normalized === 'true' || normalized === 'on';
}

function collectItemTypes(items: Record<string, Item>): string[] {
  const priority = ['基础装备', '成型装备', '光明武器', '神器装备', '辅助装备', '特殊装备'];
  const all = [
    ...new Set(
      Object.values(items)
        .map((item) => item.type)
        .filter((type) => type && type !== '-1'),
    ),
  ];
  return all.sort((a, b) => {
    const ia = priority.indexOf(a);
    const ib = priority.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b, 'zh');
  });
}

/** 英雄真实费用：官方 chess.js 把 4 位 7 费英雄记为 5，有解锁补充数据时按真实费用显示 */
function heroDisplayCost(
  hero: Hero | undefined,
  unlockMap: Record<string, HeroUnlockEntry>,
): number {
  if (!hero) return 0;
  const cost = unlockMap?.[hero.id]?.cost;
  return typeof cost === 'number' && Number.isFinite(cost) && cost >= 1 ? cost : hero.cost;
}

function normalizeCost(value: number, season: SeasonData, unlockMap: Record<string, HeroUnlockEntry>): number {
  if (!value || !Number.isInteger(value) || value < 1) return 0;
  return season.pool.some((id) => heroDisplayCost(season.heroes[id], unlockMap) === value) ? value : 0;
}

function normalizeItemType(value: string | undefined, types: string[]): string {
  return value && value !== 'all' && types.includes(value) ? value : 'all';
}

function normalizeItemView(value: string | undefined): ItemView {
  return value === 'list' ? 'list' : 'matrix';
}

function normalizeAugmentLevel(value: number | undefined): number {
  return value === 1 || value === 2 || value === 3 ? value : 0;
}

function buildCodexParams(
  baseSearch: string,
  tab: TabKey,
  seasonSlug: string,
  state: CodexFilterState,
): URLSearchParams {
  const params = new URLSearchParams(baseSearch);
  for (const key of CODEX_FILTER_PARAMS) params.delete(key);
  params.set('season', seasonSlug);
  const q = state.query.trim();
  if (q) params.set('q', q);
  if (tab === 'champions' && state.unlockOnly) params.set('unlock', '1');
  if (tab === 'champions' && state.cost && !state.unlockOnly) params.set('cost', String(state.cost));
  if (tab === 'items') {
    if (state.itemType !== 'all') params.set('itemType', state.itemType);
    if (state.itemView === 'list') params.set('itemView', 'list');
  }
  if (tab === 'augments') {
    if (state.augmentLevel) params.set('augmentLevel', String(state.augmentLevel));
    if (state.onlyRecommended) params.set('onlyRecommended', '1');
  }
  return params;
}

const TABS: { key: TabKey; slug: string; label: string; icon: React.ReactNode }[] = [
  { key: 'champions', slug: 'heroes', label: '英雄', icon: <Swords size={16} /> },
  { key: 'items', slug: 'items', label: '装备', icon: <Shield size={16} /> },
  { key: 'traits', slug: 'traits', label: '羁绊', icon: <Sparkles size={16} /> },
  { key: 'augments', slug: 'hexes', label: '海克斯', icon: <BookOpen size={16} /> },
];

const AUGMENT_TIER: Record<number, string> = { 1: '白银', 2: '黄金', 3: '棱彩' };

function costLabel(cost: number) {
  return COST_LABEL[cost] || `${cost} 费`;
}

/** 羁绊描述：保留换行，把【关键词】加粗强调（纯 React 节点，不注入 HTML） */
function richTraitText(text: string): React.ReactNode[] {
  const lines = cleanText(text).split('\n');
  const nodes: React.ReactNode[] = [];
  lines.forEach((line, lineIndex) => {
    if (lineIndex > 0) nodes.push(<br key={`trait-br-${lineIndex}`} />);
    line.split(/(【[^】]+】)/g).forEach((part, partIndex) => {
      if (!part) return;
      if (/^【[^】]+】$/.test(part)) {
        nodes.push(
          <b className="trait-kw" key={`trait-kw-${lineIndex}-${partIndex}`}>
            {part}
          </b>,
        );
      } else {
        nodes.push(<span key={`trait-t-${lineIndex}-${partIndex}`}>{part}</span>);
      }
    });
  });
  return nodes;
}

export function CodexExplorer({
  season,
  initialTab,
  initialFocus,
  heading,
  initialQuery,
  initialCost,
  initialItemType,
  initialItemView,
  initialAugmentLevel,
  initialOnlyRecommended,
  initialUnlockOnly,
  heroUnlocks = null,
}: {
  season: SeasonData;
  initialTab: TabKey;
  initialFocus: string;
  heading: { title: string; description: string };
  initialQuery?: string;
  initialCost?: number;
  initialItemType?: string;
  initialItemView?: string;
  initialAugmentLevel?: number;
  initialOnlyRecommended?: boolean;
  initialUnlockOnly?: boolean;
  heroUnlocks?: HeroUnlockData | null;
}) {
  const tab = initialTab;
  const pathname = usePathname();
  const { toast } = useToast();
  const itemTypes = useMemo(() => collectItemTypes(season.items), [season.items]);
  const serverInitialized = initialQuery !== undefined;
  const unlockMap = useMemo(() => heroUnlocks?.heroes ?? {}, [heroUnlocks]);
  const unlockCount = useMemo(
    () => season.pool.filter((id) => Boolean(unlockMap[id]?.unlock)).length,
    [season.pool, unlockMap],
  );
  const canUnlock = tab === 'champions' && unlockCount > 0;
  const heroCosts = useMemo(
    () =>
      [...new Set(season.pool.map((id) => heroDisplayCost(season.heroes[id], unlockMap)))]
        .filter((cost) => cost >= 1)
        .sort((a, b) => a - b),
    [season.pool, season.heroes, unlockMap],
  );
  const unlockStorageKey = `yice:hero-unlocked:v1:${season.slug}`;
  const [heroMode, setHeroMode] = useState<'all' | 'unlock'>(() =>
    tab === 'champions' && canUnlock && initialUnlockOnly ? 'unlock' : 'all',
  );
  const [unlockedNames, setUnlockedNames] = useState<string[]>([]);

  const [ready, setReady] = useState(serverInitialized);
  const [historyHydrated, setHistoryHydrated] = useState(false);
  const [query, setQuery] = useState(initialQuery ?? '');
  const debouncedQuery = useDebouncedValue(query, 150);
  const deferredQuery = debouncedQuery.trim();
  const [costFilter, setCostFilter] = useState<number | 0>(() =>
    tab === 'champions' ? normalizeCost(initialCost ?? 0, season, unlockMap) : 0,
  );
  const [itemType, setItemType] = useState<string>(() =>
    tab === 'items' ? normalizeItemType(initialItemType, itemTypes) : 'all',
  );
  const [itemView, setItemView] = useState<ItemView>(() =>
    tab === 'items' ? normalizeItemView(initialItemView) : 'matrix',
  );
  const [augmentLevel, setAugmentLevel] = useState<number | 0>(() =>
    tab === 'augments' ? normalizeAugmentLevel(initialAugmentLevel) : 0,
  );
  const [onlyRecommended, setOnlyRecommended] = useState<boolean>(() =>
    tab === 'augments' ? Boolean(initialOnlyRecommended) : false,
  );
  const [modal, setModal] = useState<ModalState>(null);
  const [highlightTrait, setHighlightTrait] = useState<string | null>(null);
  const [matrixHover, setMatrixHover] = useState<{ row: string; col: string } | null>(null);
  const [splashFallback, setSplashFallback] = useState(false);
  const modalRef = useRef<HTMLElement>(null);
  const pendingHydrationQueryRef = useRef<string | null>(serverInitialized ? null : '');

  useFocusTrap(Boolean(modal), modalRef);

  useEffect(() => {
    setSplashFallback(false);
  }, [modal?.id]);

  // 「本局已解锁」只是玩家自己的对局标记，按赛季保存在本机
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(unlockStorageKey);
      if (!raw) {
        setUnlockedNames([]);
        return;
      }
      const parsed: unknown = JSON.parse(raw);
      setUnlockedNames(
        Array.isArray(parsed)
          ? parsed.filter((name): name is string => typeof name === 'string')
          : [],
      );
    } catch {
      setUnlockedNames([]);
    }
  }, [unlockStorageKey]);

  function toggleUnlocked(name: string) {
    const done = unlockedNames.includes(name);
    const next = done ? unlockedNames.filter((item) => item !== name) : [...unlockedNames, name];
    setUnlockedNames(next);
    try {
      window.localStorage.setItem(unlockStorageKey, JSON.stringify(next));
    } catch {
      /* 忽略隐私模式等存储异常 */
    }
    toast(
      done ? `已取消 ${name} 的本局解锁标记` : `已标记：本局解锁了 ${name}`,
      done ? 'info' : 'success',
    );
  }

  useEffect(() => {
    if (!initialFocus) return;
    if (initialTab === 'champions' && season.heroes[initialFocus]) {
      setModal({ kind: 'champion', id: initialFocus });
    } else if (initialTab === 'items' && season.items[initialFocus]) {
      setModal({ kind: 'item', id: initialFocus });
    } else if (initialTab === 'augments' && season.augments[initialFocus]) {
      setModal({ kind: 'augment', id: initialFocus });
    } else if (initialTab === 'traits' && season.traits[initialFocus]) {
      setHighlightTrait(initialFocus);
      window.setTimeout(() => {
        document.getElementById(`trait-${initialFocus}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 210);
    }
  }, [initialFocus, initialTab, season]);

  useEffect(() => {
    if (!modal) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setModal(null);
    };
    window.addEventListener('keydown', onKey);
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = original;
    };
  }, [modal]);

  // 只读取当前 Tab 适用的筛选参数；其它 Tab 的参数一律忽略并回落默认。
  function applyUrlValues(params: URLSearchParams) {
    const nextQuery = params.get('q') ?? '';
    pendingHydrationQueryRef.current = nextQuery;
    setQuery(nextQuery);
    setCostFilter(
      tab === 'champions' ? normalizeCost(Number(params.get('cost') ?? 0), season, unlockMap) : 0,
    );
    setHeroMode(
      tab === 'champions' && canUnlock && parseBoolParam(params.get('unlock')) ? 'unlock' : 'all',
    );
    setItemType(
      tab === 'items' ? normalizeItemType(params.get('itemType') ?? undefined, itemTypes) : 'all',
    );
    setItemView(
      tab === 'items' ? normalizeItemView(params.get('itemView') ?? undefined) : 'matrix',
    );
    setAugmentLevel(
      tab === 'augments' ? normalizeAugmentLevel(Number(params.get('augmentLevel') ?? 0)) : 0,
    );
    setOnlyRecommended(
      tab === 'augments' ? parseBoolParam(params.get('onlyRecommended')) : false,
    );
  }

  function applyServerValues() {
    pendingHydrationQueryRef.current = initialQuery ?? '';
    setQuery(initialQuery ?? '');
    setCostFilter(tab === 'champions' ? normalizeCost(initialCost ?? 0, season, unlockMap) : 0);
    setHeroMode(tab === 'champions' && canUnlock && initialUnlockOnly ? 'unlock' : 'all');
    setItemType(tab === 'items' ? normalizeItemType(initialItemType, itemTypes) : 'all');
    setItemView(tab === 'items' ? normalizeItemView(initialItemView) : 'matrix');
    setAugmentLevel(tab === 'augments' ? normalizeAugmentLevel(initialAugmentLevel) : 0);
    setOnlyRecommended(tab === 'augments' ? Boolean(initialOnlyRecommended) : false);
  }

  // /codex/[tab] 的服务端 props 变化（外部导航、路由跳转）时重新应用。
  const initialSignature = JSON.stringify([
    tab,
    initialQuery ?? null,
    initialCost ?? null,
    initialItemType ?? null,
    initialItemView ?? null,
    initialAugmentLevel ?? null,
    initialOnlyRecommended ?? null,
    initialUnlockOnly ?? null,
  ]);
  const appliedInitialRef = useRef(initialSignature);
  useEffect(() => {
    if (appliedInitialRef.current === initialSignature) return;
    appliedInitialRef.current = initialSignature;
    if (serverInitialized) {
      applyServerValues();
    } else if (typeof window !== 'undefined') {
      applyUrlValues(new URLSearchParams(window.location.search));
    }
  }, [initialSignature, serverInitialized]);

  // /codex 入口（无 tab）不经过 [tab] 页面传 props，挂载后从当前 URL 恢复筛选。
  useEffect(() => {
    if (serverInitialized) return;
    applyUrlValues(new URLSearchParams(window.location.search));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverInitialized]);

  // 等输入防抖结束、初始 URL 恢复稳定后，再开放 URL 写回与滚动恢复。
  useEffect(() => {
    if (ready) return;
    const pendingQuery = pendingHydrationQueryRef.current;
    if (pendingQuery !== null && query !== pendingQuery) return;
    if (query !== debouncedQuery) return;
    pendingHydrationQueryRef.current = null;
    setReady(true);
  }, [ready, query, debouncedQuery]);

  // 新赛季到达：费用 / 装备类型 / 装备视图 / 海克斯等级校验后回落默认，q 保留。
  const seasonSlugRef = useRef(season.slug);
  useEffect(() => {
    if (seasonSlugRef.current === season.slug) return;
    seasonSlugRef.current = season.slug;
    setCostFilter((current) => normalizeCost(current, season, unlockMap));
    setHeroMode((current) => (canUnlock ? current : 'all'));
    setItemType((current) => normalizeItemType(current, itemTypes));
    setItemView((current) => normalizeItemView(current));
    setAugmentLevel((current) => normalizeAugmentLevel(current));
  }, [season.slug, season.pool, season.heroes, itemTypes, canUnlock]);

  useEffect(() => {
    if (!canUnlock) setHeroMode('all');
  }, [canUnlock]);

  // 浏览器前进/后退到当前图鉴路径的历史项时，同步当前 Tab 的筛选。
  useEffect(() => {
    const onPopState = () => {
      if (window.location.pathname !== pathname) return;
      const remembered = recallHistorySearch(`codex:${pathname}`);
      applyUrlValues(new URLSearchParams(remembered ?? window.location.search));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [pathname, season, tab, itemTypes]);

  const traitsInPool = useMemo(() => {
    const used = new Set<string>();
    for (const id of season.pool) {
      for (const traitId of season.heroes[id]?.traits || []) {
        if (season.traits[traitId]) used.add(traitId);
      }
    }
    return used;
  }, [season.heroes, season.pool, season.traits]);

  const counts: Record<TabKey, number> = {
    champions: season.pool.length,
    items: Object.values(season.items).filter((item) => item.type && item.type !== '-1').length,
    traits: traitsInPool.size,
    augments: Object.keys(season.augments).length,
  };

  const traitUsage = useMemo(() => {
    const usage: Record<string, number> = {};
    for (const lineup of season.lineups) {
      for (const row of computeTraits(lineup.board, season)) {
        if (row.activeIndex >= 0) usage[row.trait.id] = (usage[row.trait.id] || 0) + 1;
      }
    }
    return usage;
  }, [season]);

  const augmentUsage = useMemo(() => {
    const usage: Record<string, number> = {};
    for (const lineup of season.lineups) {
      for (const id of new Set([...(lineup.hexRec || []), ...(lineup.hexAlt || [])])) {
        usage[id] = (usage[id] || 0) + 1;
      }
    }
    return usage;
  }, [season.lineups]);

  const filteredHeroes = useMemo(() => {
    const q = deferredQuery;
    return season.pool
      .map((id) => season.heroes[id])
      .filter((hero): hero is Hero => Boolean(hero))
      .filter(
        (hero) =>
          (!costFilter || heroDisplayCost(hero, unlockMap) === costFilter) &&
          (!q || textMatches(hero.name, q) || hero.traits.some((tid) => textMatches(season.traits[tid]?.name || '', q))),
      )
      .sort(
        (a, b) =>
          heroDisplayCost(a, unlockMap) - heroDisplayCost(b, unlockMap) ||
          a.name.localeCompare(b.name, 'zh'),
      );
  }, [costFilter, deferredQuery, season.heroes, season.pool, season.traits, unlockMap]);

  const unlockHeroes = useMemo(() => {
    const q = deferredQuery;
    return season.pool
      .map((id) => season.heroes[id])
      .filter((hero): hero is Hero => Boolean(hero && unlockMap[hero.id]?.unlock))
      .filter(
        (hero) =>
          !q ||
          textMatches(hero.name, q) ||
          hero.traits.some((tid) => textMatches(season.traits[tid]?.name || '', q)),
      )
      .sort(
        (a, b) =>
          heroDisplayCost(a, unlockMap) - heroDisplayCost(b, unlockMap) ||
          a.name.localeCompare(b.name, 'zh'),
      );
  }, [deferredQuery, season.heroes, season.pool, season.traits, unlockMap]);

  const allItems = useMemo(
    () => Object.values(season.items).filter((item) => item.type && item.type !== '-1'),
    [season.items],
  );

  const searchMatchedItems = useMemo(() => {
    const q = deferredQuery;
    if (!q) return [];
    return allItems
      .filter((item) => textMatches(item.name, q) || cleanText(item.desc + item.basic).toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => Number(a.id) - Number(b.id));
  }, [allItems, deferredQuery]);

  const searchMatchedIds = useMemo(() => new Set(searchMatchedItems.map((item) => item.id)), [searchMatchedItems]);

  const filteredItems = useMemo(() => {
    const q = deferredQuery;
    return allItems
      .filter((item) => (itemType === 'all' || item.type === itemType) && (!q || searchMatchedIds.has(item.id)))
      .sort((a, b) => {
        const ia = itemTypes.indexOf(a.type);
        const ib = itemTypes.indexOf(b.type);
        return ia - ib || Number(a.id) - Number(b.id);
      });
  }, [allItems, deferredQuery, itemType, itemTypes, searchMatchedIds]);

  const itemGroups = useMemo(() => {
    const types = ['光明武器', '神器装备', '辅助装备', '特殊装备'];
    return types
      .map((type) => ({ type, items: allItems.filter((item) => item.type === type).sort((a, b) => Number(a.id) - Number(b.id)) }))
      .filter((group) => group.items.length > 0);
  }, [allItems]);

  const traitGroups = useMemo(() => {
    const q = deferredQuery;
    const list = [...traitsInPool]
      .map((id) => season.traits[id])
      .filter((trait): trait is Trait => Boolean(trait))
      .filter((trait) => !q || textMatches(trait.name, q))
      .sort(
        (a, b) =>
          (traitUsage[b.id] || 0) - (traitUsage[a.id] || 0) ||
          b.levels.length - a.levels.length ||
          a.name.localeCompare(b.name, 'zh'),
      );
    const groups: { label: string; items: Trait[] }[] = [
      { label: '特质', items: list.filter((trait) => trait.kind === 'race' && trait.levels.length > 1) },
      { label: '职业', items: list.filter((trait) => trait.kind === 'job' && trait.levels.length > 1) },
      { label: '独特羁绊', items: list.filter((trait) => trait.levels.length <= 1) },
    ];
    return groups.filter((group) => group.items.length > 0);
  }, [deferredQuery, season.traits, traitUsage, traitsInPool]);

  const visibleTraits = useMemo(() => traitGroups.flatMap((group) => group.items), [traitGroups]);

  const filteredAugments = useMemo(() => {
    const q = deferredQuery;
    return Object.values(season.augments)
      .filter(
        (augment) =>
          (!augmentLevel || augment.level === augmentLevel) &&
          (!onlyRecommended || (augmentUsage[augment.id] || 0) > 0) &&
          (!q || textMatches(augment.name, q) || cleanText(augment.desc).toLowerCase().includes(q.toLowerCase())),
      )
      .sort(
        (a, b) =>
          (augmentUsage[b.id] || 0) - (augmentUsage[a.id] || 0) ||
          a.level - b.level ||
          a.name.localeCompare(b.name, 'zh'),
      );
  }, [augmentLevel, augmentUsage, deferredQuery, onlyRecommended, season.augments]);

  const matrix = useMemo(() => {
    const base = Object.values(season.items)
      .filter((item) => item.type === '基础装备')
      .sort((a, b) => Number(a.id) - Number(b.id));
    const pairs = new Map<string, Item>();
    for (const item of Object.values(season.items)) {
      if (item.from.length !== 2) continue;
      const key = item.from.slice().sort().join('+');
      if (!pairs.has(key) || item.type === '成型装备') pairs.set(key, item);
    }
    return { base, pairs };
  }, [season.items]);

  const modalHero = modal?.kind === 'champion' ? season.heroes[modal.id] : null;
  const modalUnlock = modalHero ? unlockMap[modalHero.id]?.unlock || '' : '';
  const modalCost = modalHero ? heroDisplayCost(modalHero, unlockMap) : 0;
  const modalItem = modal?.kind === 'item' ? season.items[modal.id] : null;
  const modalAugment = modal?.kind === 'augment' ? season.augments[modal.id] : null;
  const modalRelatedLineups = modalHero
    ? season.lineups.filter((lineup) => lineup.board.some((unit) => season.heroes[unit.hero]?.name === modalHero.name))
    : [];
  const seasonDir = `mode${season.mode}s${season.seasonCode.replace(/^S/i, '')}`.toLowerCase();
  const modalSplash = modalHero?.paint
    ? `https://game.gtimg.cn/images/jk/jkimg/${seasonDir}/1624x750/${modalHero.paint.toLowerCase()}.jpg`
    : '';
  const modalSplashSrc = modalHero ? (splashFallback || !modalSplash ? modalHero.pic : modalSplash) : '';

  const codexFilterState: CodexFilterState = {
    query: deferredQuery,
    cost: costFilter,
    unlockOnly: tab === 'champions' && heroMode === 'unlock',
    itemType,
    itemView,
    augmentLevel,
    onlyRecommended,
  };

  // 从其它页面返回时组件会重新挂载：挂载时按历史项 key 找回本 Tab 的筛选（Next 后退可能重写地址栏）。
  useEffect(() => {
    const remembered = recallHistorySearch(`codex:${pathname}`);
    if (remembered != null) applyUrlValues(new URLSearchParams(remembered));
    setHistoryHydrated(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // 原生 replaceState 更新当前历史项（不新增历史、不触发 RSC 往返）；
  // 只保留当前 Tab 适用的筛选参数，season 始终写入，focus / tab 等其它参数按原样保留。
  useEffect(() => {
    if (!ready || !historyHydrated) return;
    if (query !== debouncedQuery) return;
    const params = buildCodexParams(window.location.search, tab, season.slug, codexFilterState);
    const nextSearch = params.toString();
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}`;
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (currentUrl !== nextUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
    rememberHistorySearch(`codex:${pathname}`, nextSearch);
  }, [
    ready,
    historyHydrated,
    query,
    debouncedQuery,
    tab,
    season.slug,
    pathname,
    deferredQuery,
    costFilter,
    heroMode,
    itemType,
    itemView,
    augmentLevel,
    onlyRecommended,
  ]);

  const resultsAnchorRef = useRef<HTMLDivElement>(null);
  const scrollKeyParams = buildCodexParams('', tab, season.slug, codexFilterState);
  if (initialFocus) scrollKeyParams.set('focus', initialFocus);
  if (pathname === '/codex') scrollKeyParams.set('tab', tab);
  const resetKey = `${tab}|${season.slug}|${deferredQuery}|${costFilter}|${heroMode}|${itemType}|${itemView}|${augmentLevel}|${onlyRecommended ? '1' : '0'}`;
  useScrollMemory({
    storageKey: `${pathname}?${scrollKeyParams.toString()}`,
    enabled: ready,
    resetKey,
    resetAnchorRef: resultsAnchorRef,
  });

  function tabHref(targetTab: TabKey, slug: string): string {
    const params = new URLSearchParams();
    if (season.slug) params.set('season', season.slug);
    const q = query.trim();
    if (q) params.set('q', q);
    // 当前 Tab 保留自己的筛选；跳往其它 Tab 时只带 season + q。
    if (targetTab === tab) {
      if (tab === 'champions' && heroMode === 'unlock') params.set('unlock', '1');
      if (tab === 'champions' && costFilter && heroMode === 'all') params.set('cost', String(costFilter));
      if (tab === 'items') {
        if (itemType !== 'all') params.set('itemType', itemType);
        if (itemView === 'list') params.set('itemView', 'list');
      }
      if (tab === 'augments') {
        if (augmentLevel) params.set('augmentLevel', String(augmentLevel));
        if (onlyRecommended) params.set('onlyRecommended', '1');
      }
    }
    const search = params.toString();
    return `/codex/${slug}${search ? `?${search}` : ''}`;
  }

  const placeholder: Record<TabKey, string> = {
    champions: '搜英雄、羁绊名或拼音，例如 法师 / jks',
    items: '搜装备，例如 鬼索 / 无尽 / 法爆',
    traits: '搜羁绊，例如 法师 / 护卫',
    augments: '搜海克斯名称或效果，例如 金币 / 经验',
  };

  const renderItemCard = (item: Item) => (
    <button type="button" className="item-card" key={item.id} onClick={() => setModal({ kind: 'item', id: item.id })} data-tip={`equip:${item.id}`}>
      <span className="item-card-icon"><GameImage src={item.pic} alt={item.name} fallback={item.name} /></span>
      <span className="item-card-text">
        <b>{item.name}</b>
        <em>{item.type}</em>
        <span>{cleanText(item.desc || item.basic).slice(0, 46) || item.basic}</span>
      </span>
    </button>
  );

  const renderTraitCard = (trait: Trait) => {
    const holders = season.pool
      .map((id) => season.heroes[id])
      .filter((hero): hero is Hero => Boolean(hero?.traits.includes(trait.id)))
      .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'zh'));
    const useCount = traitUsage[trait.id] || 0;
    const descText = cleanText(trait.prefix || trait.levelsText || trait.desc) || '官方未提供文字说明。';
    return (
      <article className={clsx('trait-card', highlightTrait === trait.id && 'is-highlight')} id={`trait-${trait.id}`} key={trait.id}>
        <div className="trait-card-head" data-tip={`trait:${trait.id}`}>
          <span className="trait-card-icon"><GameImage src={trait.pic} alt={trait.name} fallback={trait.name} /></span>
          <div className="trait-card-title">
            <b>{trait.name}</b>
            <div className="trait-levels">
              {trait.levels.length ? trait.levels.map((level) => (
                <em key={level.num} className={`level-dot trait-c${level.color}`} aria-label={TRAIT_COLOR_LABEL[level.color] || ''}>{level.num}</em>
              )) : <em className="level-dot">独特</em>}
            </div>
          </div>
          {useCount ? <span className="trait-use" aria-label={`${useCount} 套官方阵容激活该羁绊`}>{useCount}</span> : null}
        </div>
        <p className="trait-desc">{richTraitText(descText)}</p>
        {holders.length ? (
          <div className="trait-holders">
            {holders.map((hero) => (
              <button
                type="button"
                key={hero.id}
                aria-label={hero.name}
                data-tip={`hero:${hero.id}`}
                onClick={() => setModal({ kind: 'champion', id: hero.id })}
              >
                <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} />
              </button>
            ))}
          </div>
        ) : null}
      </article>
    );
  };

  return (
    <div className="codex-explorer">
      <div className="page-head codex-page-head">
        <div>
          <h1>{heading.title}</h1>
          <p>
            {season.seasonCode} {season.name} 官方数据 · 共 {counts[tab]} 条。{heading.description}
          </p>
        </div>
        <div className="search-box codex-search">
          <Search size={17} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={placeholder[tab]}
            aria-label="搜索图鉴"
          />
          {query ? (
            <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="清空搜索">
              <X size={15} />
            </button>
          ) : null}
        </div>
      </div>

      <div className="codex-tabs panel panel-flat" role="tablist" aria-label="图鉴分类">
        {TABS.map((item) => (
          <Link
            key={item.key}
            href={tabHref(item.key, item.slug)}
            role="tab"
            aria-selected={tab === item.key}
            className={clsx('codex-tab', tab === item.key && 'is-on')}
          >
            {item.icon}
            <span>{item.label}</span>
            <em>{counts[item.key]}</em>
          </Link>
        ))}
      </div>

      {tab !== 'traits' ? (
      <div className="codex-toolbar">
        {tab === 'champions' ? (
          <>
            {canUnlock ? (
              <div className="segmented segmented-sm" role="group" aria-label="英雄范围">
                <button
                  type="button"
                  className={heroMode === 'all' ? 'is-on' : ''}
                  onClick={() => setHeroMode('all')}
                >
                  全部
                </button>
                <button
                  type="button"
                  className={heroMode === 'unlock' ? 'is-on' : ''}
                  onClick={() => setHeroMode('unlock')}
                >
                  <LockKeyhole size={13} aria-hidden="true" /> 需要解锁 <em>{unlockCount}</em>
                </button>
              </div>
            ) : null}
            {heroMode === 'all' ? (
              <div className="segmented segmented-sm" role="group" aria-label="按费用筛选">
                <button type="button" className={costFilter === 0 ? 'is-on' : ''} onClick={() => setCostFilter(0)}>全部</button>
                {heroCosts.map((cost) => (
                  <button key={cost} type="button" className={costFilter === cost ? 'is-on' : ''} onClick={() => setCostFilter(costFilter === cost ? 0 : cost)}>
                    {cost} 费
                  </button>
                ))}
              </div>
            ) : null}
          </>
        ) : null}
        {tab === 'items' ? (
          <div className="codex-toolbar-row">
            {itemView === 'list' ? (
              <div className="segmented segmented-sm" role="group" aria-label="按装备类型筛选">
                <button type="button" className={itemType === 'all' ? 'is-on' : ''} onClick={() => setItemType('all')}>全部</button>
                {itemTypes.map((type) => (
                  <button key={type} type="button" className={itemType === type ? 'is-on' : ''} onClick={() => setItemType(itemType === type ? 'all' : type)}>
                    {type}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="segmented segmented-sm codex-view-switch" role="group" aria-label="装备展示方式">
              <button type="button" className={itemView === 'matrix' ? 'is-on' : ''} onClick={() => setItemView('matrix')}>
                <Grid3X3 size={13} /> 合成矩阵
              </button>
              <button type="button" className={itemView === 'list' ? 'is-on' : ''} onClick={() => setItemView('list')}>
                <List size={13} /> 列表
              </button>
            </div>
          </div>
        ) : null}
        {tab === 'augments' ? (
          <>
            <div className="segmented segmented-sm" role="group" aria-label="按海克斯等级筛选">
              {[[0, '全部'], [1, '白银'], [2, '黄金'], [3, '棱彩']].map(([value, label]) => (
                <button key={value} type="button" className={augmentLevel === value ? 'is-on' : ''} onClick={() => setAugmentLevel(Number(value))}>
                  {label}
                </button>
              ))}
            </div>
            <label className="codex-check">
              <input type="checkbox" checked={onlyRecommended} onChange={(event) => setOnlyRecommended(event.target.checked)} />
              <span>只看阵容推荐过的</span>
            </label>
          </>
        ) : null}
      </div>
      ) : null}

      <div className="codex-meta" ref={resultsAnchorRef}>
        {tab === 'champions' ? (
          <span>
            {heroMode === 'unlock'
              ? `${unlockHeroes.length} 位需要解锁的英雄`
              : `${filteredHeroes.length} 位英雄${canUnlock ? `，其中 ${unlockCount} 位需要解锁` : ''}`}
          </span>
        ) : null}
        {tab === 'items' && itemView === 'list' ? <span>{filteredItems.length} 件装备</span> : null}
        {tab === 'items' && itemView === 'matrix' ? (
          <span>{deferredQuery ? `找到 ${searchMatchedItems.length} 件，匹配项已在矩阵中高亮` : '横竖两件基础装备的交叉处为合成结果'}</span>
        ) : null}
        {tab === 'traits' ? <span>{visibleTraits.length} 个羁绊</span> : null}
        {tab === 'augments' ? <span>{filteredAugments.length} 个海克斯</span> : null}
        <span>
          {tab === 'champions'
            ? heroMode === 'unlock'
              ? '解锁条件为第三方整理，以游戏内为准'
              : canUnlock
                ? '英雄数据来自腾讯官方资料库'
                : '全部来自腾讯官方资料库'
            : '全部来自腾讯官方资料库'}
        </span>
      </div>

      {tab === 'champions' && heroMode === 'unlock' ? (
        unlockHeroes.length ? (
          <>
            <div className="unlock-grid">
              {unlockHeroes.map((hero) => {
                const info = unlockMap[hero.id];
                if (!info?.unlock) return null;
                const done = unlockedNames.includes(hero.name);
                const displayCost = heroDisplayCost(hero, unlockMap);
                return (
                  <article className={clsx('unlock-card', `cost-${displayCost}`, done && 'is-done')} key={hero.id}>
                    <button
                      type="button"
                      className="unlock-head"
                      onClick={() => setModal({ kind: 'champion', id: hero.id })}
                      aria-label={`查看 ${hero.name} 的技能和相关阵容`}
                    >
                      <span className="unlock-portrait">
                        <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} />
                        <span className="hero-cost">{displayCost}</span>
                      </span>
                      <span className="unlock-title">
                        <b>{hero.name}</b>
                        <small>
                          {displayCost} 费 ·{' '}
                          {hero.traits
                            .map((tid) => season.traits[tid]?.name)
                            .filter(Boolean)
                            .join(' / ')}
                        </small>
                      </span>
                    </button>
                    <p className="unlock-cond">
                      <LockKeyhole size={13} aria-hidden="true" />
                      <span>{richTraitText(info.unlock)}</span>
                    </p>
                    <button
                      type="button"
                      className={clsx('unlock-toggle', done && 'is-on')}
                      aria-pressed={done}
                      onClick={() => toggleUnlocked(hero.name)}
                    >
                      {done ? <Unlock size={13} aria-hidden="true" /> : <LockKeyhole size={13} aria-hidden="true" />}
                      <span>{done ? '本局已解锁' : '标记本局已解锁'}</span>
                    </button>
                  </article>
                );
              })}
            </div>
            <p className="source-note unlock-source">
              解锁条件来自
              {heroUnlocks?.source?.url ? (
                <a href={heroUnlocks.source.url} target="_blank" rel="noopener noreferrer">
                  {heroUnlocks.source.name}
                </a>
              ) : (
                heroUnlocks?.source?.name || '第三方整理'
              )}
              整理，非腾讯官方资料，以游戏内为准。
            </p>
          </>
        ) : (
          <div className="empty-state">
            <Search size={25} />
            <b>没有找到匹配的解锁英雄</b>
            <p>换个关键词，或切回“全部”查看所有英雄。</p>
          </div>
        )
      ) : null}

      {tab === 'champions' && heroMode === 'all' ? (
        filteredHeroes.length ? (
          <div className="cost-groups">
            {heroCosts.map((cost) => {
              const group = filteredHeroes.filter((hero) => heroDisplayCost(hero, unlockMap) === cost);
              if (!group.length) return null;
              return (
                <section className="cost-group" key={cost}>
                  <h3 className="cost-h">
                    <span className={`cost-h-name cost-c${cost}`}>{cost} 费英雄</span>
                    <em>{group.length}</em>
                  </h3>
                  <div className="hero-grid codex-hero-grid">
                    {group.map((hero) => {
                      const displayCost = heroDisplayCost(hero, unlockMap);
                      return (
                      <button
                        type="button"
                        className={clsx('hero-card', `cost-${displayCost}`, unlockMap[hero.id]?.unlock && 'is-gated')}
                        key={hero.id}
                        onClick={() => setModal({ kind: 'champion', id: hero.id })}
                        data-tip={`hero:${hero.id}`}
                      >
                        <span className="hero-card-portrait">
                          <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} />
                          <span className="hero-cost">{displayCost}</span>
                          {unlockMap[hero.id]?.unlock ? (
                            <span className="hero-lock" aria-label="需要解锁">
                              <LockKeyhole size={12} aria-hidden="true" />
                            </span>
                          ) : null}
                        </span>
                        <b className="hero-card-name">{hero.name}</b>
                        <span className="hero-card-traits">
                          {hero.traits.map((tid) => {
                            const trait = season.traits[tid];
                            return trait ? (
                              <span className="hero-card-trait" key={tid}>
                                <span className="hero-trait-ico">
                                  <GameImage src={trait.pic} alt={trait.name} className="hero-mini-trait" fallback={trait.name} />
                                </span>
                                {trait.name}
                              </span>
                            ) : null;
                          })}
                        </span>
                      </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        ) : (
          <div className="empty-state"><Search size={25} /><b>没有找到匹配的英雄</b><p>换个关键词或费用再看。</p></div>
        )
      ) : null}

      {tab === 'items' && itemView === 'matrix' ? (
        <>
          {deferredQuery ? (
            searchMatchedItems.length ? (
              <section className="codex-item-hits panel panel-flat">
                <div className="codex-section-head">
                  <h3><Search size={15} /> 找到 {searchMatchedItems.length} 件</h3>
                  <span>下方矩阵中已高亮命中的装备</span>
                </div>
                <div className="item-grid codex-item-grid">
                  {searchMatchedItems.slice(0, 30).map((item) => renderItemCard(item))}
                </div>
                {searchMatchedItems.length > 30 ? <p className="source-note">仅列出前 30 件，可继续输入关键词缩小范围。</p> : null}
              </section>
            ) : (
              <div className="empty-state"><Search size={25} /><b>没有找到这个装备</b><p>换个关键词，或切到列表按装备类型查看。</p></div>
            )
          ) : null}
          <div className="item-matrix-wrap panel panel-flat">
            <div
              className={clsx('item-matrix', matrixHover && 'is-hovering', deferredQuery && 'is-searching')}
              style={{ gridTemplateColumns: `repeat(${matrix.base.length + 1}, 48px)` }}
              onMouseLeave={() => setMatrixHover(null)}
            >
              <div className="matrix-corner" />
              {matrix.base.map((item) => (
                <button
                  key={`col-${item.id}`}
                  type="button"
                  className={clsx(
                    'matrix-head',
                    deferredQuery && searchMatchedIds.has(item.id) && 'is-match',
                    matrixHover?.col === item.id && 'is-hl',
                  )}
                  aria-label={`${item.name}，查看装备详情`}
                  data-tip={`equip:${item.id}`}
                  onClick={() => setModal({ kind: 'item', id: item.id })}
                >
                  <GameImage src={item.pic} alt={item.name} fallback={item.name} />
                </button>
              ))}
              {matrix.base.map((rowItem) => (
                <div className="matrix-row" key={`row-wrap-${rowItem.id}`} style={{ display: 'contents' }}>
                  <button
                    type="button"
                    className={clsx(
                      'matrix-head',
                      deferredQuery && searchMatchedIds.has(rowItem.id) && 'is-match',
                      matrixHover?.row === rowItem.id && 'is-hl',
                    )}
                    aria-label={`${rowItem.name}，查看装备详情`}
                    data-tip={`equip:${rowItem.id}`}
                    onClick={() => setModal({ kind: 'item', id: rowItem.id })}
                  >
                    <GameImage src={rowItem.pic} alt={rowItem.name} fallback={rowItem.name} />
                  </button>
                  {matrix.base.map((colItem) => {
                    const key = [rowItem.id, colItem.id].sort().join('+');
                    const result = matrix.pairs.get(key);
                    return (
                      <button
                        key={`${rowItem.id}-${colItem.id}`}
                        type="button"
                        className={clsx(
                          'matrix-cell',
                          !result && 'is-empty',
                          rowItem.id === colItem.id && 'is-diag',
                          deferredQuery && result && searchMatchedIds.has(result.id) && 'is-match',
                          matrixHover && (matrixHover.row === rowItem.id || matrixHover.col === colItem.id) && 'is-hl',
                        )}
                        aria-label={result ? `${rowItem.name} + ${colItem.name} 合成 ${result.name}` : `${rowItem.name} + ${colItem.name}，暂无合成结果`}
                        data-tip={result ? `equip:${result.id}` : undefined}
                        onClick={() => result && setModal({ kind: 'item', id: result.id })}
                        onMouseEnter={() => setMatrixHover({ row: rowItem.id, col: colItem.id })}
                        disabled={!result}
                      >
                        {result ? <GameImage src={result.pic} alt={result.name} fallback={result.name} /> : null}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            <p className="source-note">悬停查看装备属性，点击可打开完整详情。仅有官方配置中存在的配方会显示结果。</p>
          </div>
          {itemGroups.map((group) => (
            <section className="codex-equip-section panel panel-flat" key={group.type}>
              <div className="codex-section-head">
                <h3>{group.type}</h3>
                <span>{group.items.length} 件</span>
              </div>
              <div className="codex-equip-grid">
                {group.items.map((item) => (
                  <button type="button" className="codex-equip-card" key={item.id} onClick={() => setModal({ kind: 'item', id: item.id })} data-tip={`equip:${item.id}`}>
                    <span className="codex-equip-card-icon"><GameImage src={item.pic} alt={item.name} fallback={item.name} /></span>
                    <span className="codex-equip-card-text">
                      <b>{item.name}</b>
                      <span>{cleanText(item.desc || item.basic).slice(0, 46)}</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </>
      ) : null}

      {tab === 'items' && itemView === 'list' ? (
        filteredItems.length ? (
          <div className="item-grid codex-item-grid">
            {filteredItems.map((item) => renderItemCard(item))}
          </div>
        ) : (
          <div className="empty-state"><Search size={25} /><b>没有找到匹配的装备</b><p>换个关键词或装备类型再看。</p></div>
        )
      ) : null}

      {tab === 'traits' ? (
        visibleTraits.length ? (
          <div className="trait-groups">
            {traitGroups.map((group) => (
              <section className="trait-group" key={group.label}>
                <h2 className="trait-group-h">{group.label}<em>{group.items.length}</em></h2>
                <div className="trait-grid codex-trait-grid">
                  {group.items.map((trait) => renderTraitCard(trait))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="empty-state"><Search size={25} /><b>没有找到匹配的羁绊</b><p>换个关键词再看。</p></div>
        )
      ) : null}

      {tab === 'augments' ? (
        filteredAugments.length ? (
          <div className="augment-grid codex-augment-grid">
            {filteredAugments.map((augment) => {
              const useCount = augmentUsage[augment.id] || 0;
              return (
                <button type="button" className={`augment-card level-${augment.level}`} key={augment.id} onClick={() => setModal({ kind: 'augment', id: augment.id })} data-tip={`hex:${augment.id}`}>
                  <span className="augment-card-icon"><GameImage src={augment.icon} alt={augment.name} fallback={augment.name} /></span>
                  <span className={clsx('augment-card-text', useCount > 0 && 'has-use')}>
                    <b>{augment.name}</b>
                    <em>{AUGMENT_TIER[augment.level] || '海克斯'}</em>
                    {useCount > 0 ? <em className="augment-use" aria-label={`被 ${useCount} 套官方阵容推荐`}>{useCount}</em> : null}
                    <span>{cleanText(augment.desc)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="empty-state"><Search size={25} /><b>没有找到匹配的海克斯</b><p>换个关键词或等级再看。</p></div>
        )
      ) : null}

      {modal ? (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setModal(null)}>
          <section ref={modalRef} className={clsx('modal-card codex-modal', modalHero && 'codex-modal-hero')} role="dialog" aria-modal="true" aria-label="图鉴详情" onMouseDown={(event) => event.stopPropagation()}>
            <button type="button" className="modal-close" onClick={() => setModal(null)} aria-label="关闭详情" autoFocus><X size={19} /></button>
            {modalHero ? (
              <div className="hero-modal">
                <div className="hero-modal-banner">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    key={modal?.id}
                    src={modalSplashSrc}
                    alt=""
                    className={clsx('hero-modal-splash', (splashFallback || !modalSplash) && 'is-portrait-fallback')}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    onError={() => {
                      if (!splashFallback) setSplashFallback(true);
                    }}
                  />
                  <div className="hero-modal-banner-in">
                    <div className={`hero-modal-portrait cost-${modalCost}`}>
                      <GameImage src={modalHero.pic} alt={modalHero.name} fallback={modalHero.name} />
                    </div>
                    <div className="hero-modal-banner-text">
                      <div className="hero-modal-title">
                        <h2>{modalHero.name}</h2>
                        <span className={`cost-pill cost-bg-${modalCost}`}>{costLabel(modalCost)}</span>
                      </div>
                      <div className="tag-row">
                        {modalHero.traits.map((tid) => {
                          const trait = season.traits[tid];
                          return trait ? (
                            <span className={`trait-chip trait-c${trait.levels[trait.levels.length - 1]?.color || 1} modal-trait-chip`} key={tid}>
                              <span className="trait-chip-icon">
                                <GameImage src={trait.pic} alt={trait.name} className="trait-chip-img" fallback={trait.name} />
                              </span>
                              {trait.name}
                            </span>
                          ) : null;
                        })}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="hero-modal-content">
                  {modalUnlock ? (
                    <div className="hero-unlock-note">
                      <p>
                        <LockKeyhole size={14} aria-hidden="true" />
                        <span>
                          <b>需要解锁：</b>
                          {richTraitText(modalUnlock)}
                        </span>
                      </p>
                      <small>
                        解锁条件来自{heroUnlocks?.source?.name || '第三方整理'}，非腾讯官方资料，以游戏内为准。
                      </small>
                    </div>
                  ) : null}
                  <div className="hero-stat-grid">
                    <div><span>生命值</span><b>{modalHero.stats.hp}</b></div>
                    <div><span>攻击力</span><b>{modalHero.stats.ad}</b></div>
                    <div><span>攻击速度</span><b>{modalHero.stats.as.toFixed(2)}</b></div>
                    <div><span>护甲</span><b>{modalHero.stats.armor}</b></div>
                    <div><span>魔抗</span><b>{modalHero.stats.mr}</b></div>
                    <div><span>攻击距离</span><b>{modalHero.stats.range}</b></div>
                    <div><span>法力值</span><b>{modalHero.stats.mana}</b></div>
                  </div>
                  {modalHero.skillName ? (
                    <div className="hero-skill">
                      <GameImage src={modalHero.skillIcon} alt={modalHero.skillName} fallback={modalHero.skillName} />
                      <div>
                        <h3>{modalHero.skillName}</h3>
                        <p>{cleanText(modalHero.skillDesc)}</p>
                        {modalHero.skillValueDesc ? <em>{cleanText(modalHero.skillValueDesc)}</em> : null}
                      </div>
                    </div>
                  ) : null}
                  {modalRelatedLineups.length ? (
                    <div className="hero-related">
                      <h3>出现在 {modalRelatedLineups.length} 套官方阵容里</h3>
                      <div className="hero-related-list">
                        {modalRelatedLineups.map((lineup) => {
                          const isCarry =
                            lineup.carries.includes(modalHero.id) ||
                            lineup.carries.some((heroId) => season.heroes[heroId]?.name === modalHero.name);
                          return (
                            <Link key={lineup.id} href={`/lineups/${season.slug}/${lineup.id}`} onClick={() => setModal(null)}>
                              <TierBadge tier={lineup.quality} label={false} />
                              <span>{lineup.name || lineup.title}</span>
                              {isCarry ? <em className="hero-related-core">核心</em> : null}
                              <ChevronRight size={14} />
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}

            {modalItem ? (
              <div className="item-modal">
                <div className="item-modal-head">
                  <span className="item-modal-icon"><GameImage src={modalItem.pic} alt={modalItem.name} fallback={modalItem.name} /></span>
                  <div>
                    <h2>{modalItem.name}</h2>
                    <div className="tag-row">
                      <span className="pill pill-accent">{modalItem.type || '装备'}</span>
                      {modalItem.fetter && season.traits[modalItem.fetter] ? <span className="pill pill-gold">{season.traits[modalItem.fetter].name}纹章</span> : null}
                    </div>
                  </div>
                </div>
                {modalItem.from.length === 2 ? (
                  <div className="item-recipe">
                    {modalItem.from.map((componentId) => {
                      const component = season.items[componentId];
                      return component ? (
                        <span className="icon-label" key={componentId}>
                          <GameImage src={component.pic} alt={component.name} fallback={component.name} />
                          {component.name}
                        </span>
                      ) : null;
                    })}
                  </div>
                ) : null}
                {modalItem.basic ? <p className="item-basic">{cleanText(modalItem.basic)}</p> : null}
                {modalItem.desc ? <p className="item-desc">{cleanText(modalItem.desc)}</p> : null}
              </div>
            ) : null}

            {modalAugment ? (
              <div className="augment-modal">
                <div className="item-modal-head">
                  <span className={`item-modal-icon augment-modal-icon augment-level-${modalAugment.level}`}><GameImage src={modalAugment.icon} alt={modalAugment.name} fallback={modalAugment.name} /></span>
                  <div>
                    <h2>{modalAugment.name}</h2>
                    <div className="tag-row">
                      <span className={`pill ${modalAugment.level === 1 ? 'pill-outline' : modalAugment.level === 2 ? 'pill-gold' : 'pill-signal'}`}>
                        {AUGMENT_TIER[modalAugment.level] || '海克斯'}
                      </span>
                    </div>
                  </div>
                </div>
                <p className="item-desc">{cleanText(modalAugment.desc)}</p>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </div>
  );
}
