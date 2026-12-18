'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { ArrowRight, Check, ChevronRight, Copy, QrCode, Star } from 'lucide-react';
import type { OfficialCodeCard } from '@/lib/official-codes';
import {
  CODE_COPY_FAILURE,
  CODE_COPY_SUCCESS,
  copyText,
  formatCodeText,
} from '@/lib/official-codes';
import {
  readCodeSnapshots,
  rememberCodeSnapshots,
  type CodeFavSnapshot,
} from '@/lib/code-favorites';
import type { ProfileLineup, ProfileSeasonPayload } from '@/lib/profile';
import { useToast, useUserData } from './providers';
import { GameImage } from './game-image';
import { TierBadge } from './tier-badge';

type RecentTab = 'lineups' | 'codes';

export function ProfileRecentFavorites({
  profile,
  favoriteLineups,
  codeEntries,
  initialCodes,
}: {
  profile: ProfileSeasonPayload;
  favoriteLineups: ProfileLineup[];
  codeEntries: { id: string; ts: number }[];
  initialCodes: OfficialCodeCard[];
}) {
  const { toast } = useToast();
  const { toggleFav, toggleCodeFav } = useUserData();
  const [tab, setTab] = useState<RecentTab>('lineups');
  const [snapshots, setSnapshots] = useState<Record<string, CodeFavSnapshot>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const lineupMap = useMemo(
    () => new Map(profile.lineups.map((lineup) => [lineup.id, lineup])),
    [profile.lineups],
  );
  const liveMap = useMemo(
    () => new Map(initialCodes.map((code) => [code.voteId, code])),
    [initialCodes],
  );
  const shownLineups = favoriteLineups.slice(0, 3);
  const shownCodes = codeEntries.slice(0, 3);
  const favIdsKey = codeEntries.map((entry) => entry.id).join(',');

  useEffect(() => {
    setSnapshots(readCodeSnapshots());
  }, []);

  // 本机打开的官方阵容码快照会刷新收藏码缓存（跨设备收藏也能补齐展示信息）
  useEffect(() => {
    const ids = favIdsKey ? favIdsKey.split(',') : [];
    const toRemember = ids
      .map((id) => liveMap.get(id))
      .filter((code): code is OfficialCodeCard => Boolean(code));
    if (!toRemember.length) return;
    rememberCodeSnapshots(toRemember);
    setSnapshots(readCodeSnapshots());
  }, [favIdsKey, liveMap]);

  function removeFavorite(lineup: ProfileLineup) {
    toggleFav(profile.slug, lineup.id, '收藏');
  }

  function removeCode(id: string) {
    toggleCodeFav(id);
  }

  async function copyCode(shareCode: string, id: string) {
    const ok = await copyText(formatCodeText(shareCode));
    if (!ok) {
      toast(CODE_COPY_FAILURE, 'error');
      return;
    }
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((current) => (current === id ? null : current)), 1800);
    toast(CODE_COPY_SUCCESS, 'success');
  }

  const allHref = `/favorites?season=${encodeURIComponent(profile.slug)}&tab=${tab}`;

  return (
    <section className="pc-card pc-recent-card" aria-label="最近收藏">
      <header className="pc-card-head pc-recent-head">
        <h2>最近收藏</h2>
        <span className="pc-head-divider" aria-hidden="true" />
        <div className="pc-recent-tabs" role="tablist" aria-label="最近收藏类型">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'lineups'}
            className={clsx(tab === 'lineups' && 'is-on')}
            onClick={() => setTab('lineups')}
          >
            阵容
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'codes'}
            className={clsx(tab === 'codes' && 'is-on')}
            onClick={() => setTab('codes')}
          >
            阵容码
          </button>
        </div>
        <Link href={allHref} className="pc-card-more">
          全部收藏 <ChevronRight size={15} aria-hidden="true" />
        </Link>
      </header>

      {tab === 'lineups' ? (
        shownLineups.length ? (
          <div className="pc-fav-list" role="tabpanel" aria-label="最近收藏的阵容">
            {shownLineups.map((lineup) => (
              <article key={lineup.id} className="pc-fav-row" data-href={lineup.href} tabIndex={0}>
                <div className="hl-tier pc-row-tier">
                  <TierBadge tier={lineup.quality} />
                </div>
                <div className="pc-row-info">
                  <Link href={lineup.href} className="pc-row-name">
                    {lineup.name}
                  </Link>
                  <p className="pc-row-traits">
                    {lineup.traits.length
                      ? lineup.traits.map((trait) => `${trait.count} ${trait.name}`).join(' · ')
                      : lineup.tagName || '官方攻略'}
                  </p>
                </div>
                <div className="pc-row-units" aria-label="英雄组成">
                  {lineup.units.map((unit) => (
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
                <div className="pc-row-items" aria-label="主C推荐装备">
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
                <div className="pc-row-actions">
                  <button
                    type="button"
                    className="pc-fav-star"
                    aria-label={`取消收藏 ${lineup.name}`}
                    title="取消收藏"
                    onClick={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      removeFavorite(lineup);
                    }}
                  >
                    <Star size={18} fill="currentColor" />
                  </button>
                  <Link
                    href={lineup.href}
                    className="pc-row-arrow"
                    aria-label={`查看 ${lineup.name} 详情`}
                    title="查看阵容详情"
                  >
                    <ChevronRight size={19} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="pc-empty pc-empty-lineups" role="tabpanel" aria-label="最近收藏的阵容">
            <span className="pc-empty-icon"><Star size={26} /></span>
            <b>还没有收藏阵容</b>
            <p>在官方阵容库或阵容详情页点星标，把常用阵容收进来。</p>
            <Link href={`/lineups?season=${encodeURIComponent(profile.slug)}`} className="pc-empty-btn">
              去阵容库看看 <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        )
      ) : (
        shownCodes.length ? (
          <div className="pc-code-list" role="tabpanel" aria-label="最近收藏的阵容码">
            {shownCodes.map(({ id }) => {
              const live = liveMap.get(id);
              const snapshot = snapshots[id];
              const snapshotLineup =
                snapshot && snapshot.seasonSlug === profile.slug
                  ? lineupMap.get(snapshot.lineupId)
                  : undefined;
              const liveLineup = live ? lineupMap.get(live.lineupId) : undefined;
              const lineup = liveLineup || snapshotLineup;
              const name = live?.name || snapshot?.name || '收藏的阵容码';
              const shareCode = live?.shareCode || snapshot?.shareCode || '';
              const tier = live?.tier || snapshot?.tier || '';
              const seasonCode = live?.seasonCode || snapshot?.seasonCode;
              const tagName = live?.tagName || snapshot?.tagName;
              const carryName = live?.carryName || snapshot?.carryName || '';
              const carryPic = live?.carryPic || snapshot?.carryPic || '';
              const href = lineup?.href;

              return (
                <article key={id} className="pc-code-row">
                  <div className="pc-code-head">
                    <div className="hl-tier pc-code-tier">
                      <TierBadge tier={tier || '?'} />
                    </div>
                    <div className="pc-code-title">
                      {href ? (
                        <Link href={href} className="pc-code-name">
                          {name}
                        </Link>
                      ) : (
                        <span className="pc-code-name">{name}</span>
                      )}
                      <div className="pc-code-tags">
                        {seasonCode ? <span className="pc-code-season">{seasonCode}</span> : null}
                        {tagName ? <span>{tagName}</span> : null}
                        {carryName ? <span>主C {carryName}</span> : null}
                        {!live && !snapshot ? <span className="pc-code-missing">本机暂无快照</span> : null}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="pc-fav-star"
                      aria-label={`取消收藏 ${name}`}
                      title="取消收藏"
                      onClick={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        removeCode(id);
                      }}
                    >
                      <Star size={17} fill="currentColor" />
                    </button>
                  </div>
                  <div className="pc-code-body">
                    <div className="pc-code-heroes" aria-label="相关英雄">
                      {lineup ? (
                        lineup.units.slice(0, 8).map((unit) => (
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
                        ))
                      ) : carryPic || carryName ? (
                        <span className="pc-code-carry">
                          {carryPic ? (
                            <span className="hl-unit pc-carry-fallback">
                              <GameImage src={carryPic} alt={carryName} fallback={carryName} />
                            </span>
                          ) : null}
                          <span>{carryName ? `主C ${carryName}` : '主C'}</span>
                        </span>
                      ) : (
                        <span className="pc-code-nosnap">快照缺失</span>
                      )}
                    </div>
                    {shareCode ? (
                      <>
                        <code className="pc-code-value" title={formatCodeText(shareCode)}>
                          {shareCode}
                        </code>
                        <button
                          type="button"
                          className="pc-code-copy"
                          title="复制掌盟阵容码"
                          onClick={() => void copyCode(shareCode, id)}
                        >
                          {copiedId === id ? <Check size={14} /> : <Copy size={14} />}
                          {copiedId === id ? '已复制' : '复制'}
                        </button>
                      </>
                    ) : null}
                  </div>
                  {!live && !snapshot ? (
                    <p className="pc-code-note">
                      这条阵容码可能是在其他设备收藏的，到对应赛季的阵容码页打开一次即可补全快照。
                      <Link href={`/codes?season=${encodeURIComponent(profile.slug)}`}>去阵容码页</Link>
                    </p>
                  ) : null}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="pc-empty" role="tabpanel" aria-label="最近收藏的阵容码">
            <span className="pc-empty-icon"><QrCode size={26} /></span>
            <b>还没有收藏阵容码</b>
            <p>在热门阵容码页点星标，收藏常用的官方阵容码。</p>
            <Link href={`/codes?season=${encodeURIComponent(profile.slug)}`} className="pc-empty-btn">
              去阵容码看看 <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        )
      )}
    </section>
  );
}
