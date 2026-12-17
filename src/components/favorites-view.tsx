'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { ArrowRight, Check, Copy, Flag, QrCode, Star } from 'lucide-react';
import type { SeasonData } from '@/lib/types';
import { formatTimeText } from '@/lib/display';
import { copyText, formatCodeText, type OfficialCodeCard } from '@/lib/official-codes';
import {
  readCodeSnapshots,
  rememberCodeSnapshots,
  type CodeFavSnapshot,
} from '@/lib/code-favorites';
import { useToast, useUserData } from './providers';
import { useAuthUi } from './auth-ui';
import { LineupCard } from './lineup-card';
import { LineupExplorer } from './lineup-explorer';
import { GameImage } from './game-image';
import { TierBadge } from './tier-badge';
import { OfficialCodeCardView, useOfficialCodeVotes } from './official-codes';

type FavTab = 'lineups' | 'plans' | 'codes';

function isFavTab(value: string | null): value is FavTab {
  return value === 'lineups' || value === 'plans' || value === 'codes';
}

export function FavoritesView({
  season,
  initialCodes,
  initialTab = 'lineups',
}: {
  season: SeasonData;
  initialCodes: OfficialCodeCard[];
  initialTab?: FavTab;
}) {
  const { toast } = useToast();
  const { openLogin } = useAuthUi();
  const {
    user,
    isPlanned,
    isCodeFav,
    toggleCodeFav,
    syncing,
    lastSyncAt,
    favEntries,
    codeFavEntries,
  } = useUserData();
  const [tab, setTab] = useState<FavTab>(initialTab);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [snapshots, setSnapshots] = useState<Record<string, CodeFavSnapshot>>({});
  const { codes, vote, pendingIds } = useOfficialCodeVotes(initialCodes);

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

  const favoriteEntries = favEntries(season.slug);
  const favoriteLineups = useMemo(
    () =>
      favoriteEntries
        .map((entry) => season.lineups.find((lineup) => lineup.id === entry.id))
        .filter((lineup): lineup is SeasonData['lineups'][number] => Boolean(lineup)),
    [favoriteEntries, season.lineups],
  );
  const plans = useMemo(() => season.lineups.filter((lineup) => isPlanned(season.slug, lineup.id)), [isPlanned, season]);

  const codeFavList = codeFavEntries();
  const liveCodeMap = useMemo(() => new Map(codes.map((code) => [code.voteId, code])), [codes]);

  // 收藏列表里出现的 live 阵容码刷新快照（跨设备收藏也能补上数据）
  useEffect(() => {
    const toRemember = codeFavList
      .map((entry) => liveCodeMap.get(entry.id))
      .filter((code): code is OfficialCodeCard => Boolean(code));
    if (!toRemember.length) return;
    rememberCodeSnapshots(toRemember);
    setSnapshots(readCodeSnapshots());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codes, codeFavList.map((entry) => entry.id).join(',')]);

  const tabs: { key: FavTab; label: string; icon: React.ReactNode; count: number }[] = [
    { key: 'lineups', label: '阵容', icon: <Star size={14} />, count: favoriteLineups.length },
    { key: 'plans', label: '预定', icon: <Flag size={14} />, count: plans.length },
    { key: 'codes', label: '阵容码', icon: <QrCode size={14} />, count: codeFavList.length },
  ];

  const syncText = user
    ? syncing
      ? '正在同步…'
      : lastSyncAt
        ? `已同步 · ${new Date(lastSyncAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}`
        : '已登录，收藏会跨设备同步。'
    : '';

  const subtitle =
    tab === 'codes'
      ? '收藏的阵容码不分赛季，换赛季也在。'
      : tab === 'plans'
        ? `${season.seasonCode} ${season.name}的本局预定。`
        : `${season.seasonCode} ${season.name}的收藏阵容。`;

  async function copyFavoriteCode(code: OfficialCodeCard) {
    const ok = await copyText(formatCodeText(code.name, code.shareCode));
    if (!ok) {
      toast('复制没有成功，请手动选择阵容码复制', 'error');
      return;
    }
    setCopiedId(code.voteId);
    window.setTimeout(() => setCopiedId((current) => (current === code.voteId ? null : current)), 1800);
    toast('已复制官方阵容码，到游戏内「阵容 → 导入」使用', 'success');
  }

  async function copySnapshot(snapshot: CodeFavSnapshot) {
    const ok = await copyText(formatCodeText(snapshot.name, snapshot.shareCode));
    if (!ok) {
      toast('复制没有成功，请手动选择阵容码复制', 'error');
      return;
    }
    setCopiedId(snapshot.id);
    window.setTimeout(() => setCopiedId((current) => (current === snapshot.id ? null : current)), 1800);
    toast('已复制官方阵容码，到游戏内「阵容 → 导入」使用', 'success');
  }

  function toggleCodeFromCard(code: OfficialCodeCard) {
    if (!isCodeFav(code.voteId)) rememberCodeSnapshots([code]);
    toggleCodeFav(code.voteId);
  }

  return (
    <div className="favorites-view">
      <div className="page-head favorites-page-head">
        <div>
          <h1>我的收藏</h1>
          <div className="segmented segmented-sm favorites-tabs" role="tablist" aria-label="收藏分类">
            {tabs.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={tab === item.key}
                className={clsx(tab === item.key && 'is-on')}
                onClick={() => switchTab(item.key)}
              >
                {item.icon} {item.label} <em>{item.count}</em>
              </button>
            ))}
          </div>
          <p className="fav-sub">
            {subtitle}
            {user ? syncText : (
              <>
                存在本机浏览器，<button type="button" className="inline-link-button" onClick={openLogin}>登录</button>后跨设备同步。
              </>
            )}
          </p>
        </div>
      </div>

      {tab === 'lineups' ? (
        favoriteLineups.length ? (
          <LineupExplorer
            season={season}
            sourceLineups={favoriteLineups}
            syncUrl={false}
            emptyCopy={{
              title: '没有找到符合条件的收藏阵容',
              description: '试试换一个关键词，或者清空评级、标签、羁绊条件后再看。',
            }}
          />
        ) : (
          <div className="empty-state">
            <Star size={28} />
            <b>还没有收藏官方阵容</b>
            <p>在官方阵容库或阵容详情页点星标，把常用阵容收进来。换赛季后每个赛季的收藏分开保存。</p>
            <Link href={`/lineups?season=${season.slug}`} className="btn btn-primary btn-sm">
              去官方阵容库 <ArrowRight size={14} />
            </Link>
          </div>
        )
      ) : null}

      {tab === 'plans' ? (
        plans.length ? (
          <>
            <div className="favorites-plan-hint">
              <Flag size={15} />
              <span>预定后可在智能推荐里选择「往预定靠」，只在预定的几套里排序，并可查看共同需求。</span>
              <Link href={`/recommend?season=${season.slug}`} className="text-link">
                去智能推荐 <ArrowRight size={14} />
              </Link>
            </div>
            <div className="lineup-grid">
              {plans.map((lineup) => (
                <LineupCard key={lineup.id} season={season} lineup={lineup} />
              ))}
            </div>
          </>
        ) : (
          <div className="empty-state">
            <Flag size={28} />
            <b>本局还没有预定阵容</b>
            <p>在官方阵容库或详情页点「预定」，在智能推荐里选择「往预定靠」，就能只在预定的几套里排序并汇总共同需求。</p>
            <Link href={`/lineups?season=${season.slug}`} className="btn btn-primary btn-sm">
              去挑选阵容 <ArrowRight size={14} />
            </Link>
          </div>
        )
      ) : null}

      {tab === 'codes' ? (
        codeFavList.length ? (
          <div className="code-fav-list">
            <div className="code-list favorites-code-list">
              {codeFavList.map(({ id }) => {
                const live = liveCodeMap.get(id);
                if (live) {
                  return (
                    <OfficialCodeCardView
                      key={id}
                      code={live}
                      favorite={isCodeFav(id)}
                      copied={copiedId === id}
                      pending={pendingIds.has(id)}
                      showSeason
                      onCopy={copyFavoriteCode}
                      onVote={vote}
                      onToggleFav={toggleCodeFromCard}
                    />
                  );
                }
                const snapshot = snapshots[id];
                if (snapshot) {
                  return (
                    <FavoriteCodeSnapshotCard
                      key={id}
                      snapshot={snapshot}
                      copied={copiedId === id}
                      onCopy={() => void copySnapshot(snapshot)}
                      onRemove={() => toggleCodeFav(id)}
                    />
                  );
                }
                return (
                  <div className="official-code-card code-snapshot-card" key={id}>
                    <div className="code-rank">
                      <span className="rank-badge">--</span>
                    </div>
                    <div className="code-avatar code-avatar-empty">码</div>
                    <div className="code-main">
                      <div className="code-head">
                        <div className="code-title-row">
                          <TierBadge tier="?" label={false} />
                          <h2>收藏的阵容码</h2>
                        </div>
                        <p className="code-snapshot-note">
                          本机还没有这条阵容码的快照（可能是在其他设备收藏的）。到对应赛季的热门阵容码页打开一次即可补全；也可以先取消收藏。
                        </p>
                      </div>
                      <div className="code-string-row">
                        <button type="button" className="btn btn-sm" onClick={() => toggleCodeFav(id)}>
                          取消收藏
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="favorites-code-note">
              <QrCode size={13} /> 收藏的阵容码不分赛季；已不在当前赛季官方攻略里的码仍保留快照，可以直接复制。
            </p>
          </div>
        ) : (
          <div className="empty-state">
            <QrCode size={28} />
            <b>还没有收藏官方阵容码</b>
            <p>在热门阵容码页点星标收藏常用的码，下次可以直接在这里找到。</p>
            <Link href={`/codes?season=${season.slug}`} className="btn btn-primary btn-sm">
              去热门阵容码 <ArrowRight size={14} />
            </Link>
          </div>
        )
      ) : null}
    </div>
  );
}

function FavoriteCodeSnapshotCard({
  snapshot,
  copied,
  onCopy,
  onRemove,
}: {
  snapshot: CodeFavSnapshot;
  copied: boolean;
  onCopy: () => void;
  onRemove: () => void;
}) {
  return (
    <article className="official-code-card code-snapshot-card">
      <div className="code-rank">
        <span className="rank-badge">--</span>
      </div>
      <div className={`code-avatar cost-edge-${snapshot.tier}`}>
        <GameImage src={snapshot.carryPic} alt={snapshot.carryName} fallback={snapshot.carryName} />
      </div>
      <div className="code-main">
        <div className="code-head">
          <div className="code-title-row">
            <span className="pill code-season-pill">{snapshot.seasonCode || snapshot.seasonSlug}</span>
            <TierBadge tier={snapshot.tier} label={false} />
            <h2>{snapshot.name}</h2>
            {snapshot.tagName ? <span className="pill pill-gold">{snapshot.tagName}</span> : null}
          </div>
          <div className="code-meta-row">
            <span>{snapshot.authorName || '官方阵容'}</span>
            {snapshot.updatedAt ? <span>{formatTimeText(snapshot.updatedAt)} 更新</span> : null}
          </div>
          <p className="code-snapshot-note">该阵容码已不在当前赛季官方攻略的阵容码列表里，快照仍可复制。</p>
        </div>
        <div className="code-string-row">
          <button
            type="button"
            className="code-string code-string-copy"
            onClick={onCopy}
            title="点击复制完整阵容码"
          >
            {snapshot.shareCode}
          </button>
          <button type="button" className="btn btn-sm btn-primary code-copy-btn" onClick={onCopy}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? '已复制' : '复制'}
          </button>
          <button
            type="button"
            className="icon-action code-fav-btn is-fav"
            onClick={onRemove}
            aria-label="取消收藏阵容码"
            title="取消收藏"
          >
            <Star size={16} fill="currentColor" />
          </button>
        </div>
      </div>
    </article>
  );
}
