'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import {
  ArrowRight,
  Check,
  ChevronRight,
  Cloud,
  Copy,
  Flag,
  Info,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  ThumbsUp,
  X,
} from 'lucide-react';
import type { SeasonData } from '@/lib/types';
import { TIER_ORDER, TIER_RANK } from '@/lib/display';
import { computeTraits, lineupMatchesQuery } from '@/lib/lineup-search';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { buildProfileLineup, type ProfileLineup } from '@/lib/profile';
import {
  VOTE_OPTIONS,
  copyText,
  formatCodeText,
  verdictFor,
  type OfficialCodeCard,
} from '@/lib/official-codes';
import { useOfficialCodeVotes } from './official-codes';
import {
  readCodeSnapshots,
  rememberCodeSnapshots,
  type CodeFavSnapshot,
} from '@/lib/code-favorites';
import { useToast, useUserData } from './providers';
import { useAuthUi } from './auth-ui';
import { GameImage } from './game-image';
import { TierBadge } from './tier-badge';
import { CenterHero } from './center-hero';

type FavTab = 'lineups' | 'plans' | 'codes';
type FeaturedAction = 'fav' | 'plan';

const MAX_PLANS = 4;

function isFavTab(value: string | null): value is FavTab {
  return value === 'lineups' || value === 'plans' || value === 'codes';
}

function edgeCost(cost?: number) {
  return Math.min(5, Math.max(1, Math.round(cost || 1)));
}

function clockText(ts: number) {
  return new Date(ts).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
}

export function FavoritesView({
  season,
  initialCodes,
  initialTab = 'lineups',
  heroSplash = '',
}: {
  season: SeasonData;
  initialCodes: OfficialCodeCard[];
  initialTab?: FavTab;
  heroSplash?: string;
}) {
  const { toast } = useToast();
  const { openLogin } = useAuthUi();
  const {
    user,
    authLoading,
    syncing,
    syncError,
    lastSyncAt,
    syncNow,
    isFav,
    isPlanned,
    toggleFav,
    togglePlan,
    isCodeFav,
    toggleCodeFav,
    favEntries,
    activePlanIds,
    codeFavEntries,
  } = useUserData();
  const [tab, setTab] = useState<FavTab>(initialTab);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<Record<string, CodeFavSnapshot>>({});
  const [showFilters, setShowFilters] = useState(false);
  const [filterQuery, setFilterQuery] = useState('');
  const [filterTier, setFilterTier] = useState('all');
  const [filterTag, setFilterTag] = useState('all');
  const [filterTrait, setFilterTrait] = useState('');
  const [filterHasCode, setFilterHasCode] = useState(false);
  const [filterSort, setFilterSort] = useState<'fav' | 'recent'>('fav');
  const [voteOpenId, setVoteOpenId] = useState<string | null>(null);
  const deferredFilterQuery = useDebouncedValue(filterQuery, 150).trim();

  useEffect(() => {
    setSnapshots(readCodeSnapshots());
  }, []);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // 标签状态写入 URL（replaceState 不增加历史）；刷新、前进/后退都以地址栏为准。
  useEffect(() => {
    const readTabFromUrl = () => {
      const value = new URLSearchParams(window.location.search).get('tab');
      if (isFavTab(value)) setTab(value);
    };
    readTabFromUrl();
    window.addEventListener('popstate', readTabFromUrl);
    return () => window.removeEventListener('popstate', readTabFromUrl);
  }, []);

  function switchTab(next: FavTab) {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.replaceState(window.history.state, '', url.toString());
  }

  const profileById = useMemo(
    () => new Map(season.lineups.map((lineup) => [lineup.id, buildProfileLineup(season, lineup)])),
    [season],
  );
  const rawById = useMemo(
    () => new Map(season.lineups.map((lineup) => [lineup.id, lineup])),
    [season.lineups],
  );
  const liveCodeMap = useMemo(
    () => new Map(initialCodes.map((code) => [code.voteId, code])),
    [initialCodes],
  );

  const favoriteEntries = favEntries(season.slug);
  const favoriteLineups = favoriteEntries
    .map((entry) => profileById.get(entry.id))
    .filter((lineup): lineup is ProfileLineup => Boolean(lineup));
  const favoriteRaws = favoriteEntries
    .map((entry) => rawById.get(entry.id))
    .filter((lineup): lineup is NonNullable<typeof lineup> => Boolean(lineup));

  const filterTiers = TIER_ORDER.filter((tier) => favoriteRaws.some((lineup) => lineup.quality === tier));
  const filterTags = [...new Map(favoriteRaws.filter((lineup) => lineup.tag).map((lineup) => [lineup.tag, lineup.tagName || lineup.tag])).entries()];
  const traitCounts = new Map<string, number>();
  for (const lineup of favoriteRaws) {
    for (const row of computeTraits(lineup.board, season)) {
      if (row.activeIndex >= 0) traitCounts.set(row.trait.id, (traitCounts.get(row.trait.id) || 0) + 1);
    }
  }
  const filterTraits = [...traitCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 18)
    .map(([id]) => season.traits[id])
    .filter((trait): trait is NonNullable<typeof trait> => Boolean(trait));
  const filterActiveCount =
    Number(filterTier !== 'all') +
    Number(filterTag !== 'all') +
    Number(Boolean(filterTrait)) +
    Number(filterHasCode);
  const filterActive = Boolean(filterActiveCount || deferredFilterQuery);
  const filteredEntries = favoriteEntries.filter((entry) => {
    const lineup = rawById.get(entry.id);
    if (!lineup) return false;
    if (filterTier !== 'all' && lineup.quality !== filterTier) return false;
    if (filterTag !== 'all' && lineup.tag !== filterTag) return false;
    if (filterHasCode && !lineup.shareCode) return false;
    if (filterTrait) {
      const hasTrait = computeTraits(lineup.board, season).some(
        (row) => row.trait.id === filterTrait && row.activeIndex >= 0,
      );
      if (!hasTrait) return false;
    }
    if (deferredFilterQuery && !lineupMatchesQuery(lineup, season, deferredFilterQuery)) return false;
    return true;
  });
  if (filterSort === 'recent') {
    filteredEntries.sort((a, b) => {
      const lineupA = rawById.get(a.id);
      const lineupB = rawById.get(b.id);
      return (
        String(lineupB?.time || '').localeCompare(String(lineupA?.time || '')) ||
        (lineupB?.sortId || 0) - (lineupA?.sortId || 0)
      );
    });
  }
  const visibleLineups = filteredEntries
    .map((entry) => profileById.get(entry.id))
    .filter((lineup): lineup is ProfileLineup => Boolean(lineup));

  function resetFilters() {
    setFilterQuery('');
    setFilterTier('all');
    setFilterTag('all');
    setFilterTrait('');
    setFilterHasCode(false);
    setFilterSort('fav');
  }

  const planIds = activePlanIds(season.slug);
  const plans = planIds
    .map((id) => profileById.get(id))
    .filter((lineup): lineup is ProfileLineup => Boolean(lineup))
    .slice(0, MAX_PLANS);
  const codeFavList = codeFavEntries();
  const favoritesLoading = authLoading && !favoriteLineups.length && !plans.length && !codeFavList.length;

  const featuredLineups = useMemo(() => {
    const ranked = season.lineups
      .slice()
      .sort(
        (a, b) =>
          (TIER_RANK[b.quality] || 0) - (TIER_RANK[a.quality] || 0) ||
          (b.sortId || 0) - (a.sortId || 0),
      );
    return ranked
      .slice(0, 3)
      .map((lineup) => profileById.get(lineup.id))
      .filter((lineup): lineup is ProfileLineup => Boolean(lineup));
  }, [profileById, season.lineups]);
  const featuredCodes = initialCodes.slice(0, 2);

  const codeIdsKey = codeFavList.map((entry) => entry.id).join(',');
  const voteSeedCodes = useMemo(() => {
    const favoriteIds = new Set(codeIdsKey ? codeIdsKey.split(',') : []);
    return initialCodes.filter((code) => favoriteIds.has(code.voteId));
  }, [initialCodes, codeIdsKey]);
  const { codes: votedCodes, vote: voteCode, pendingIds: votePendingIds } = useOfficialCodeVotes(voteSeedCodes);
  const votedCodeMap = useMemo(
    () => new Map(votedCodes.map((code) => [code.voteId, code])),
    [votedCodes],
  );
  // 收藏列表里出现的 live 阵容码刷新快照（跨设备收藏也能补上数据）
  useEffect(() => {
    const ids = codeIdsKey ? codeIdsKey.split(',') : [];
    const toRemember = ids
      .map((id) => liveCodeMap.get(id))
      .filter((code): code is OfficialCodeCard => Boolean(code));
    if (!toRemember.length) return;
    rememberCodeSnapshots(toRemember);
    setSnapshots(readCodeSnapshots());
  }, [codeIdsKey, liveCodeMap]);

  const tabs: { key: FavTab; label: string; mobileLabel?: string; icon: React.ReactNode; badge: string }[] = [
    { key: 'lineups', label: '收藏阵容', icon: <Star size={15} />, badge: String(favoriteLineups.length) },
    { key: 'plans', label: '本局预定', icon: <Flag size={15} />, badge: `${plans.length}/${MAX_PLANS}` },
    {
      key: 'codes',
      label: '收藏阵容码',
      mobileLabel: '阵容码',
      icon: <QrCode size={15} />,
      badge: String(codeFavList.length),
    },
  ];

  const tabNote =
    tab === 'codes' ? '阵容码跨赛季保留' : tab === 'plans' ? '每局最多预定 4 套' : '最近收藏优先';

  const syncLabel =
    !user
      ? authLoading
        ? '读取登录状态…'
        : '本机保存'
      : syncError
        ? '同步失败'
        : syncing
          ? '正在同步…'
          : lastSyncAt
            ? `已同步 ${clockText(lastSyncAt)}`
            : '尚未同步';

  async function handleSync() {
    if (syncing) return;
    const ok = await syncNow();
    toast(ok ? '账号数据已同步' : '同步没有完成，请稍后重试', ok ? 'success' : 'error');
  }

  async function copyCode(name: string, shareCode: string, id: string) {
    const ok = await copyText(formatCodeText(name, shareCode));
    if (!ok) {
      toast('复制没有成功，请手动选择阵容码复制', 'error');
      return;
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((current) => (current === id ? null : current)), 1800);
    toast('已复制官方阵容码，到游戏内「阵容 → 导入」使用', 'success');
  }

  function toggleCodeFavorite(code: OfficialCodeCard) {
    if (!isCodeFav(code.voteId)) rememberCodeSnapshots([code]);
    toggleCodeFav(code.voteId);
  }

  function renderTraitLine(lineup: ProfileLineup) {
    return lineup.traits.length
      ? lineup.traits.map((trait) => `${trait.count} ${trait.name}`).join(' · ')
      : lineup.tagName || '官方攻略';
  }

  function renderFeatureCard(lineup: ProfileLineup, action: FeaturedAction) {
    const favorite = isFav(season.slug, lineup.id);
    const planned = isPlanned(season.slug, lineup.id);
    const active = action === 'fav' ? favorite : planned;
    return (
      <article className="cy-feature-card" key={lineup.id}>
        <Link
          href={lineup.href}
          className="cy-feature-head"
          style={lineup.splash ? { backgroundImage: `url("${lineup.splash}")` } : undefined}
        >
          <span className="cy-feature-shade" aria-hidden="true" />
          <span className="cy-feature-copy">
            <span className="cy-feature-title hl-tier">
              <TierBadge tier={lineup.quality} />
              <b>{lineup.name}</b>
            </span>
            <span className="cy-feature-traits">{renderTraitLine(lineup)}</span>
          </span>
        </Link>
        <div className="cy-feature-body">
          <div className="cy-feature-units" aria-label="英雄组成">
            {lineup.units.map((unit) => (
              <span
                key={unit.key}
                className={clsx(
                  'hl-unit',
                  'cy-feature-unit',
                  `cost-edge-${edgeCost(unit.cost)}`,
                  unit.isCarry && 'is-carry',
                )}
                data-tip={`hero:${unit.heroId}`}
              >
                <GameImage src={unit.pic} alt={unit.name} fallback={unit.name} />
              </span>
            ))}
          </div>
          <button
            type="button"
            className={clsx('cy-feature-action', active && 'is-on')}
            aria-pressed={active}
            onClick={() => {
              if (action === 'fav') toggleFav(season.slug, lineup.id, '收藏');
              else togglePlan(season.slug, lineup.id, '预定阵容');
            }}
          >
            {action === 'fav' ? (
              favorite ? <Check size={15} /> : <Star size={15} />
            ) : planned ? (
              <Check size={15} />
            ) : (
              <Flag size={15} />
            )}
            {action === 'fav' ? (favorite ? '已收藏' : '收藏') : planned ? '已预定' : '预定'}
          </button>
        </div>
      </article>
    );
  }

  function renderFeaturedCodeCard(code: OfficialCodeCard) {
    const lineup = profileById.get(code.lineupId);
    const copyName = lineup?.name || code.name;
    const favorite = isCodeFav(code.voteId);
    return (
      <article className="cy-code-feature-card" key={code.voteId}>
        <Link
          href={`/lineups/${code.seasonSlug}/${code.lineupId}`}
          className="cy-feature-head"
          style={lineup?.splash ? { backgroundImage: `url("${lineup.splash}")` } : undefined}
        >
          <span className="cy-feature-shade" aria-hidden="true" />
          <span className="cy-feature-copy">
            <span className="cy-feature-title hl-tier">
              <TierBadge tier={code.tier} />
              <b>{copyName}</b>
            </span>
            <span className="cy-feature-traits">
              {lineup ? renderTraitLine(lineup) : `${code.seasonName || code.seasonCode || ''} · 官方阵容码`}
            </span>
          </span>
        </Link>
        <div className="cy-code-feature-body">
          <code title={formatCodeText(copyName, code.shareCode)}>{code.shareCode}</code>
          <div className="cy-code-feature-actions">
            <button
              type="button"
              className="cy-btn cy-btn-soft cy-btn-sm"
              onClick={() => void copyCode(copyName, code.shareCode, code.voteId)}
            >
              {copiedId === code.voteId ? <Check size={14} /> : <Copy size={14} />}
              {copiedId === code.voteId ? '已复制' : '复制阵容码'}
            </button>
            <button
              type="button"
              className="cy-btn cy-btn-sm"
              aria-pressed={favorite}
              onClick={() => toggleCodeFavorite(code)}
            >
              <Star size={14} fill={favorite ? 'currentColor' : 'none'} />
              {favorite ? '已收藏' : '收藏'}
            </button>
          </div>
        </div>
      </article>
    );
  }

  function renderPlanCard(lineup: ProfileLineup) {
    return (
      <article className="cy-plan-card" key={lineup.id} data-href={lineup.href} tabIndex={0}>
        <div
          className="cy-plan-splash"
          style={lineup.splash ? { backgroundImage: `url("${lineup.splash}")` } : undefined}
        >
          <span className="cy-plan-shade" aria-hidden="true" />
          <div className="cy-plan-title hl-tier">
            <TierBadge tier={lineup.quality} />
            <h3>{lineup.name}</h3>
          </div>
          {lineup.items.length ? (
            <div className="cy-plan-items" aria-label="主C装备">
              {lineup.items.map((item) => (
                <span key={item.id} className="hl-item" data-tip={`equip:${item.id}`}>
                  <GameImage src={item.pic} alt={item.name} fallback={item.name} />
                </span>
              ))}
            </div>
          ) : null}
        </div>
        <div className="cy-plan-body">
          <div className="cy-plan-units" aria-label="英雄组成">
            {lineup.units.map((unit) => (
              <span
                key={unit.key}
                className={clsx(
                  'hl-unit',
                  `cost-edge-${edgeCost(unit.cost)}`,
                  unit.isCarry && 'is-carry',
                )}
                data-tip={`hero:${unit.heroId}`}
              >
                <GameImage src={unit.pic} alt={unit.name} fallback={unit.name} />
              </span>
            ))}
          </div>
          <div className="cy-plan-foot">
            <Link href={lineup.href} className="cy-plan-link">
              查看阵容 <ChevronRight size={15} aria-hidden="true" />
            </Link>
            <button
              type="button"
              className="cy-plan-cancel"
              onClick={() => togglePlan(season.slug, lineup.id, '预定阵容')}
            >
              取消预定
            </button>
          </div>
        </div>
      </article>
    );
  }

  function renderLiveCodeRow(code: OfficialCodeCard) {
    const copyName = code.name;
    const carryHero = code.heroes.find((hero) => hero.isCarry) || code.heroes[0];
    const votedCode = votedCodeMap.get(code.voteId) || code;
    const voteCounts = votedCode.counts || [0, 0, 0, 0, 0];
    const voteTotal = voteCounts.reduce((sum, count) => sum + count, 0);
    const voteVerdict = verdictFor(voteCounts);
    const voteOpen = voteOpenId === code.voteId;
    const votePending = votePendingIds.has(code.voteId);
    return (
      <article
        className="cy-code-row"
        key={code.voteId}
        data-href={`/lineups/${code.seasonSlug}/${code.lineupId}`}
        tabIndex={0}
      >
        <span className={clsx('cy-code-avatar', carryHero && `cost-edge-${edgeCost(carryHero.cost)}`)}>
          <GameImage src={code.carryPic} alt={code.carryName} fallback={code.carryName} />
        </span>
        <div className="cy-code-info">
          <Link href={`/lineups/${code.seasonSlug}/${code.lineupId}`} className="cy-code-name">
            {code.name}
          </Link>
          <span>
            {code.seasonName || code.seasonCode || code.seasonSlug} · {code.tier} 级
          </span>
        </div>
        <div className="cy-code-heroes" aria-label="英雄组成">
          {code.heroes.length ? (
            code.heroes.map((hero) => (
              <span
                key={hero.key}
                className={clsx(
                  'hl-unit',
                  'cy-code-hero',
                  `cost-edge-${edgeCost(hero.cost)}`,
                  hero.isCarry && 'is-carry',
                )}
                data-tip={`hero:${hero.heroId}`}
              >
                <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} />
              </span>
            ))
          ) : (
            <span className="cy-code-no-heroes">主 C {code.carryName || '—'}</span>
          )}
        </div>
        <code className="cy-code-value" title={formatCodeText(copyName, code.shareCode)}>
          {code.shareCode}
        </code>
        <button
          type="button"
          className="cy-btn cy-btn-primary cy-btn-sm cy-copy-code"
          onClick={() => void copyCode(copyName, code.shareCode, code.voteId)}
        >
          {copiedId === code.voteId ? <Check size={14} /> : <Copy size={14} />}
          {copiedId === code.voteId ? '已复制' : '复制阵容码'}
        </button>
        <button
          type="button"
          className="cy-star-btn"
          aria-label={`取消收藏 ${copyName}`}
          title="取消收藏"
          onClick={() => toggleCodeFavorite(code)}
        >
          <Star size={18} fill="currentColor" />
        </button>
        <div className="cy-code-actions" data-no-card-nav>
          <Link
            href={`/lineups/${code.seasonSlug}/${code.lineupId}`}
            className="cy-row-detail"
            aria-label={`查看 ${copyName} 阵容详情`}
          >
            查看阵容 <ChevronRight size={16} aria-hidden="true" />
          </Link>
          <button
            type="button"
            className="cy-code-vote-toggle"
            aria-expanded={voteOpen}
            aria-controls={`cy-code-vote-${code.voteId}`}
            title="玩家评价"
            onClick={() => setVoteOpenId(voteOpen ? null : code.voteId)}
          >
            <ThumbsUp size={13} aria-hidden="true" /> 评价
          </button>
        </div>
        {voteOpen ? (
          <div className="cy-code-vote-panel" id={`cy-code-vote-${code.voteId}`} data-no-card-nav aria-live="polite">
            <div className="cy-code-vote-head">
              <b>{voteVerdict ? voteVerdict.label : '暂无投票'}</b>
              <span>{voteTotal ? `${voteTotal} 人评价` : '做第一个评价的人'}</span>
            </div>
            <div className="cy-code-vote-options" role="group" aria-label={`评价 ${copyName}`}>
              {VOTE_OPTIONS.map((option, index) => (
                <button
                  key={option.value}
                  type="button"
                  className={clsx('cy-code-vote-btn', votedCode.myVote === option.value && 'is-on')}
                  aria-pressed={votedCode.myVote === option.value}
                  disabled={votePending}
                  onClick={() => void voteCode(votedCode, option.value)}
                >
                  {option.label}
                  {voteCounts[index] ? <em>{voteCounts[index]}</em> : null}
                </button>
              ))}
            </div>
            {voteTotal ? (
              <p className="cy-code-vote-counts">
                {VOTE_OPTIONS.map((option, index) => {
                  const count = voteCounts[index] || 0;
                  return `${option.label} ${count}${count ? `（${Math.round((count / voteTotal) * 100)}%）` : ''}`;
                }).join(' · ')}
              </p>
            ) : null}
          </div>
        ) : null}
      </article>
    );
  }

  function renderSnapshotRow(snapshot: CodeFavSnapshot) {
    const currentLineup = snapshot.seasonSlug === season.slug ? profileById.get(snapshot.lineupId) : undefined;
    return (
      <article className="cy-code-row" key={snapshot.id}>
        <span className={clsx('cy-code-avatar', `cost-edge-${edgeCost(undefined)}`)}>
          <GameImage src={snapshot.carryPic} alt={snapshot.carryName} fallback={snapshot.carryName || '码'} />
        </span>
        <div className="cy-code-info">
          <b className="cy-code-name">{snapshot.name}</b>
          <span>
            {snapshot.seasonName || snapshot.seasonCode || snapshot.seasonSlug} · {snapshot.tier} 级 · 收藏快照
          </span>
        </div>
        <div className="cy-code-heroes" aria-label="主C">
          <span className="cy-code-no-heroes">主 C {snapshot.carryName || '—'}</span>
        </div>
        <code className="cy-code-value" title={formatCodeText(snapshot.name, snapshot.shareCode)}>
          {snapshot.shareCode}
        </code>
        <button
          type="button"
          className="cy-btn cy-btn-primary cy-btn-sm cy-copy-code"
          onClick={() => void copyCode(snapshot.name, snapshot.shareCode, snapshot.id)}
        >
          {copiedId === snapshot.id ? <Check size={14} /> : <Copy size={14} />}
          {copiedId === snapshot.id ? '已复制' : '复制阵容码'}
        </button>
        <button
          type="button"
          className="cy-star-btn"
          aria-label={`取消收藏 ${snapshot.name}`}
          title="取消收藏"
          onClick={() => toggleCodeFav(snapshot.id)}
        >
          <Star size={18} fill="currentColor" />
        </button>
        {currentLineup ? (
          <Link href={`/lineups/${snapshot.seasonSlug}/${snapshot.lineupId}`} className="cy-row-detail">
            查看阵容 <ChevronRight size={16} aria-hidden="true" />
          </Link>
        ) : (
          <span className="cy-row-detail is-muted">历史快照</span>
        )}
      </article>
    );
  }

  return (
    <div className="cy-page cy-favorites">
      <CenterHero title="我的收藏" artSrc={heroSplash}>
        <span className={clsx('cy-hero-meta-item', syncError && user && 'is-error')}>
          {user && syncing ? (
            <RefreshCw size={15} className="cy-spin" aria-hidden="true" />
          ) : (
            <Cloud size={15} aria-hidden="true" />
          )}
          {syncLabel}
        </span>
        <span className="cy-hero-meta-sep" aria-hidden="true" />
        <span className="cy-hero-meta-item">{season.name}</span>
        {user && syncError ? (
          <button type="button" className="cy-hero-link" onClick={() => void handleSync()} disabled={syncing}>
            重试同步
          </button>
        ) : null}
        {!user && !authLoading ? (
          <button type="button" className="cy-hero-link" onClick={openLogin}>
            登录后跨设备同步
          </button>
        ) : null}
      </CenterHero>

      <section className="cy-card cy-fav-board" aria-label="我的收藏内容">
        <header className="cy-fav-toolbar">
          <div className="cy-fav-tabs" role="tablist" aria-label="收藏分类">
            {tabs.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={tab === item.key}
                className={clsx('cy-fav-tab', tab === item.key && 'is-on')}
                onClick={() => switchTab(item.key)}
              >
                {item.icon}
                <span className="cy-fav-tab-label">
                  <span className="cy-desktop-only">{item.label}</span>
                  <span className="cy-mobile-only">{item.mobileLabel || item.label}</span>
                </span>
                <em>{item.badge}</em>
              </button>
            ))}
          </div>
          <div className="cy-fav-toolbar-right">
            <span className="cy-fav-note">{tabNote}</span>
            {tab === 'lineups' && favoriteLineups.length ? (
              <button
                type="button"
                className={clsx('cy-fav-filter-toggle', showFilters && 'is-on')}
                aria-expanded={showFilters}
                aria-controls="cy-fav-filters"
                onClick={() => setShowFilters((value) => !value)}
              >
                <SlidersHorizontal size={15} aria-hidden="true" />
                <span>筛选</span>
                {filterActiveCount ? <em>{filterActiveCount}</em> : null}
              </button>
            ) : null}
          </div>
        </header>

        {tab === 'lineups' && favoriteLineups.length && showFilters ? (
          <div className="cy-fav-filters" id="cy-fav-filters">
            <div className="cy-fav-search">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={filterQuery}
                onChange={(event) => setFilterQuery(event.target.value)}
                placeholder="搜已收藏的阵容、英雄或羁绊"
                aria-label="搜索收藏阵容"
              />
              {filterQuery ? (
                <button
                  type="button"
                  className="cy-fav-search-clear"
                  onClick={() => setFilterQuery('')}
                  aria-label="清空搜索"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <label className="cy-fav-filter-field">
              <span>评级</span>
              <select value={filterTier} onChange={(event) => setFilterTier(event.target.value)}>
                <option value="all">全部</option>
                {filterTiers.map((tier) => (
                  <option key={tier} value={tier}>
                    {tier} 级
                  </option>
                ))}
              </select>
            </label>
            <label className="cy-fav-filter-field">
              <span>标签</span>
              <select value={filterTag} onChange={(event) => setFilterTag(event.target.value)}>
                <option value="all">全部</option>
                {filterTags.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label className="cy-fav-filter-field">
              <span>羁绊</span>
              <select value={filterTrait} onChange={(event) => setFilterTrait(event.target.value)}>
                <option value="">全部</option>
                {filterTraits.map((trait) => (
                  <option key={trait.id} value={trait.id}>
                    {trait.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="cy-fav-filter-field">
              <span>排序</span>
              <select
                value={filterSort}
                onChange={(event) => setFilterSort(event.target.value === 'recent' ? 'recent' : 'fav')}
              >
                <option value="fav">收藏顺序</option>
                <option value="recent">最近更新</option>
              </select>
            </label>
            <label className="cy-fav-check">
              <input
                type="checkbox"
                checked={filterHasCode}
                onChange={(event) => setFilterHasCode(event.target.checked)}
              />
              <span>只看有阵容码</span>
            </label>
            <button
              type="button"
              className="cy-fav-filter-clear"
              onClick={resetFilters}
              disabled={!filterActiveCount && !filterQuery}
            >
              清空筛选
            </button>
          </div>
        ) : null}

        {favoritesLoading ? (
          <div className="cy-fav-loading" aria-busy="true" aria-label="正在读取收藏">
            {[0, 1, 2].map((row) => (
              <div className="cy-fav-loading-row" key={row}>
                <span className="cy-skel-tile" />
                <div className="cy-fav-loading-copy">
                  <span className="cy-skel-line" style={{ width: '38%', height: 16 }} />
                  <span className="cy-skel-line" style={{ width: '62%', height: 12 }} />
                </div>
                <span className="cy-skel-line" style={{ width: 140, height: 30 }} />
              </div>
            ))}
          </div>
        ) : null}

        {!favoritesLoading && tab === 'lineups' ? (
          favoriteLineups.length ? (
            visibleLineups.length ? (
            <div className="cy-fav-rows" role="tabpanel" aria-label="收藏阵容">
              {visibleLineups.map((lineup) => {
                const carry = lineup.units.find((unit) => unit.isCarry) || lineup.units[0];
                const planned = isPlanned(season.slug, lineup.id);
                return (
                  <article key={lineup.id} className="cy-fav-row" data-href={lineup.href} tabIndex={0}>
                    <span className={clsx('cy-fav-carry', `cost-edge-${edgeCost(carry?.cost)}`)}>
                      {carry ? (
                        <GameImage src={carry.pic} alt={carry.name} fallback={carry.name} />
                      ) : (
                        <span className="cy-code-no-heroes">?</span>
                      )}
                    </span>
                    <span className="hl-tier cy-fav-tier">
                      <TierBadge tier={lineup.quality} />
                    </span>
                    <div className="cy-fav-info">
                      <Link href={lineup.href} className="cy-fav-name">
                        {lineup.name}
                      </Link>
                      <p className="cy-fav-traits">{renderTraitLine(lineup)}</p>
                    </div>
                    <div className="cy-fav-heroes" aria-label="英雄组成">
                      {lineup.units.map((unit) => (
                        <span
                          key={unit.key}
                          className={clsx(
                            'hl-unit',
                            'cy-fav-hero',
                            `cost-edge-${edgeCost(unit.cost)}`,
                            unit.isCarry && 'is-carry',
                          )}
                          data-tip={`hero:${unit.heroId}`}
                        >
                          <GameImage src={unit.pic} alt={unit.name} fallback={unit.name} />
                        </span>
                      ))}
                    </div>
                    <div className="cy-fav-items" aria-label="主C装备">
                      {lineup.items.length ? (
                        lineup.items.map((item) => (
                          <span key={item.id} className="hl-item" data-tip={`equip:${item.id}`}>
                            <GameImage src={item.pic} alt={item.name} fallback={item.name} />
                          </span>
                        ))
                      ) : (
                        <span className="hl-empty">—</span>
                      )}
                    </div>
                    <button
                      type="button"
                      className={clsx('cy-plan-btn', planned && 'is-on')}
                      aria-pressed={planned}
                      onClick={() => togglePlan(season.slug, lineup.id, '预定阵容')}
                    >
                      {planned ? <Check size={15} /> : <Flag size={15} />}
                      <span>{planned ? '已预定' : '预定'}</span>
                    </button>
                    <button
                      type="button"
                      className="cy-star-btn"
                      aria-label={`取消收藏 ${lineup.name}`}
                      title="取消收藏"
                      onClick={() => toggleFav(season.slug, lineup.id, '收藏')}
                    >
                      <Star size={18} fill="currentColor" />
                    </button>
                    <Link
                      href={lineup.href}
                      className="cy-row-arrow"
                      aria-label={`查看 ${lineup.name} 详情`}
                      title="查看阵容详情"
                    >
                      <ChevronRight size={19} aria-hidden="true" />
                    </Link>
                  </article>
                );
              })}
            </div>
            ) : (
              <div className="cy-fav-empty cy-fav-nomatch" role="tabpanel" aria-label="筛选无结果">
                <span className="cy-empty-illustration" aria-hidden="true">
                  <span className="cy-empty-tile is-lineups">
                    <Search size={30} />
                  </span>
                </span>
                <div className="cy-empty-copy">
                  <h2>没有找到符合条件的收藏阵容</h2>
                  <p>试试更换关键词，或清空评级、标签、羁绊条件。</p>
                </div>
                <button type="button" className="cy-btn" onClick={resetFilters}>
                  清空筛选
                </button>
              </div>
            )
          ) : (
            <div className="cy-fav-empty" role="tabpanel" aria-label="收藏阵容空状态">
              <span className="cy-empty-illustration" aria-hidden="true">
                <span className="cy-empty-tile is-lineups">
                  <Star size={30} />
                </span>
              </span>
              <div className="cy-empty-copy">
                <h2>还没有收藏阵容</h2>
                <p>点亮阵容旁的星标，以后就能在这里找到它。</p>
              </div>
              <Link href={`/lineups?season=${encodeURIComponent(season.slug)}`} className="cy-btn cy-btn-primary">
                去阵容库 <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          )
        ) : null}

        {!favoritesLoading && tab === 'plans' ? (
          plans.length ? (
            <div className="cy-plan-content" role="tabpanel" aria-label="本局预定">
              <div className="cy-plan-grid">
                {plans.map((lineup) => renderPlanCard(lineup))}
                {Array.from({ length: Math.max(0, MAX_PLANS - plans.length) }).map((_, index) => (
                  <Link
                    key={`plan-slot-${index}`}
                    href={`/lineups?season=${encodeURIComponent(season.slug)}`}
                    className="cy-plan-slot"
                  >
                    <span>
                      <Plus size={22} aria-hidden="true" />
                    </span>
                    <b>添加阵容</b>
                  </Link>
                ))}
              </div>
              <div className="cy-plan-bottom">
                <p>智能推荐将从这 {plans.length} 套阵容中，根据你的手牌进行匹配。</p>
                <Link
                  href={`/recommend?season=${encodeURIComponent(season.slug)}&mode=plan`}
                  className="cy-btn cy-btn-primary"
                >
                  <Sparkles size={16} aria-hidden="true" /> 开始智能推荐
                </Link>
              </div>
            </div>
          ) : (
            <div className="cy-fav-empty" role="tabpanel" aria-label="本局预定空状态">
              <span className="cy-empty-illustration" aria-hidden="true">
                <span className="cy-empty-tile is-plans">
                  <Flag size={30} />
                </span>
              </span>
              <div className="cy-empty-copy">
                <h2>这局还没选阵容</h2>
                <p>选好几套想玩的阵容，智能推荐会根据手牌帮你挑选。</p>
              </div>
              <Link href={`/lineups?season=${encodeURIComponent(season.slug)}`} className="cy-btn cy-btn-primary">
                去挑选阵容 <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          )
        ) : null}

        {!favoritesLoading && tab === 'codes' ? (
          codeFavList.length ? (
            <div className="cy-code-rows" role="tabpanel" aria-label="收藏阵容码">
              {codeFavList.map(({ id }) => {
                const live = liveCodeMap.get(id);
                if (live) return renderLiveCodeRow(live);
                const snapshot = snapshots[id];
                if (snapshot) return renderSnapshotRow(snapshot);
                return (
                  <article className="cy-code-missing" key={id}>
                    <span className="cy-code-missing-icon" aria-hidden="true">
                      <QrCode size={22} />
                    </span>
                    <div className="cy-code-info">
                      <b className="cy-code-name">收藏的阵容码</b>
                      <span>本机暂无这条阵容码的快照</span>
                      <p>
                        可能是在其他设备收藏的。到对应赛季的热门阵容码页打开一次即可补全展示；也可以先取消收藏。
                      </p>
                    </div>
                    <button
                      type="button"
                      className="cy-btn cy-btn-sm"
                      onClick={() => toggleCodeFav(id)}
                    >
                      取消收藏
                    </button>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="cy-fav-empty" role="tabpanel" aria-label="收藏阵容码空状态">
              <span className="cy-empty-illustration" aria-hidden="true">
                <span className="cy-empty-tile is-codes">
                  <QrCode size={30} />
                </span>
              </span>
              <div className="cy-empty-copy">
                <h2>还没有收藏阵容码</h2>
                <p>收藏常用的阵容码，换赛季后也能在这里复制。</p>
              </div>
              <Link href={`/codes?season=${encodeURIComponent(season.slug)}`} className="cy-btn cy-btn-primary">
                浏览阵容码 <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          )
        ) : null}
      </section>

      {!favoritesLoading && tab === 'lineups' && !favoriteLineups.length ? (
        <section className="cy-pick-section" aria-label="本赛季节选阵容">
          <div className="cy-section-head">
            <h2>
              <Sparkles size={19} aria-hidden="true" /> 本赛季节选阵容
            </h2>
            <Link href={`/lineups?season=${encodeURIComponent(season.slug)}`}>
              全部阵容 <ChevronRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <div className="cy-feature-grid">
            {featuredLineups.map((lineup) => renderFeatureCard(lineup, 'fav'))}
          </div>
        </section>
      ) : null}

      {!favoritesLoading && tab === 'plans' && !plans.length ? (
        <section className="cy-pick-section" aria-label="选一套加入本局预定">
          <div className="cy-section-head">
            <h2>
              <Flag size={18} aria-hidden="true" /> 选一套加入本局预定
            </h2>
            <Link href={`/lineups?season=${encodeURIComponent(season.slug)}`}>
              全部阵容 <ChevronRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <div className="cy-feature-grid">
            {featuredLineups.map((lineup) => renderFeatureCard(lineup, 'plan'))}
          </div>
        </section>
      ) : null}

      {!favoritesLoading && tab === 'codes' && !codeFavList.length ? (
        <section className="cy-pick-section" aria-label="本赛季节选阵容码">
          <div className="cy-section-head">
            <h2>
              <QrCode size={18} aria-hidden="true" /> 本赛季节选阵容码
            </h2>
            <Link href={`/codes?season=${encodeURIComponent(season.slug)}`}>
              全部阵容码 <ChevronRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <div className="cy-feature-grid cy-feature-grid-codes">
            {featuredCodes.map((code) => renderFeaturedCodeCard(code))}
          </div>
        </section>
      ) : null}

      {!favoritesLoading && tab === 'lineups' && favoriteLineups.length ? (
        <div className="cy-fav-foot">
          <span>
            <Info size={16} aria-hidden="true" /> 点击「预定」即可将阵容加入本局预定。
          </span>
          <Link href={`/lineups?season=${encodeURIComponent(season.slug)}`}>
            浏览更多阵容 <ChevronRight size={15} aria-hidden="true" />
          </Link>
        </div>
      ) : null}

      {!favoritesLoading && tab === 'plans' && plans.length ? (
        <div className="cy-fav-foot">
          <span>
            <Info size={16} aria-hidden="true" /> 取消预定不会影响你收藏的阵容。
          </span>
          <Link href={`/lineups?season=${encodeURIComponent(season.slug)}`}>
            浏览更多阵容 <ChevronRight size={15} aria-hidden="true" />
          </Link>
        </div>
      ) : null}

      {!favoritesLoading && tab === 'codes' && codeFavList.length ? (
        <div className="cy-fav-foot">
          <span>
            <Info size={16} aria-hidden="true" /> 收藏的阵容码不分赛季；历史赛季的阵容码可能无法在当前赛季导入。
          </span>
          <Link href={`/codes?season=${encodeURIComponent(season.slug)}`}>
            浏览热门阵容码 <ChevronRight size={15} aria-hidden="true" />
          </Link>
        </div>
      ) : null}
    </div>
  );
}
