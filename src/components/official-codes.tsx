'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { ArrowUpRight, Check, Copy, Star, ThumbsUp } from 'lucide-react';
import { formatTimeText } from '@/lib/display';
import { VOTE_OPTIONS, verdictFor, type OfficialCodeCard } from '@/lib/official-codes';
import { useToast, useUserData } from './providers';
import { GameImage } from './game-image';
import { TierBadge } from './tier-badge';

export type { OfficialCodeCard } from '@/lib/official-codes';

/** 阵容码的票数回填、投票（按卡片独立 pending，失败只回滚当前卡） */
export function useOfficialCodeVotes(initialCodes: OfficialCodeCard[]) {
  const { toast } = useToast();
  const { user } = useUserData();
  const [codes, setCodes] = useState(initialCodes);
  const [pendingIds, setPendingIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    setCodes(initialCodes);
  }, [initialCodes]);

  const voteIds = useMemo(() => initialCodes.map((code) => code.voteId).join(','), [initialCodes]);

  useEffect(() => {
    if (!voteIds) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/v1/codes/votes?ids=${encodeURIComponent(voteIds)}`, {
          credentials: 'same-origin',
          cache: 'no-store',
        });
        const data = await res.json();
        if (!res.ok || !data.ok || cancelled) return;
        setCodes((current) =>
          current.map((code) => {
            const summary = data.items?.[code.voteId];
            return summary
              ? { ...code, counts: summary.counts, total: summary.total, myVote: summary.myVote }
              : code;
          }),
        );
      } catch {
        /* 保留服务端初始票数，可继续手动投票 */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, voteIds]);

  const vote = useCallback(
    async (code: OfficialCodeCard, value: number) => {
      if (pendingIds.has(code.voteId)) return;
      const target = code.myVote === value ? null : value;
      const previous = code;
      setCodes((current) =>
        current.map((item) => {
          if (item.voteId !== code.voteId) return item;
          const counts = item.counts.slice();
          if (item.myVote) counts[item.myVote - 1] = Math.max(0, counts[item.myVote - 1] - 1);
          if (target) counts[target - 1] += 1;
          return { ...item, counts, total: counts.reduce((sum, count) => sum + count, 0), myVote: target };
        }),
      );
      setPendingIds((current) => new Set(current).add(code.voteId));
      try {
        const res = await fetch(`/api/v1/codes/${encodeURIComponent(code.voteId)}/vote`, {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ value: target }),
          credentials: 'same-origin',
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data?.error?.message || '投票失败');
        setCodes((current) =>
          current.map((item) =>
            item.voteId === code.voteId
              ? { ...item, counts: data.counts, total: data.total, myVote: data.myVote }
              : item,
          ),
        );
        toast(target ? `已投「${VOTE_OPTIONS.find((option) => option.value === target)?.label}」` : '已取消投票', 'success');
      } catch (error) {
        setCodes((current) =>
          current.map((item) => (item.voteId === code.voteId ? previous : item)),
        );
        toast(error instanceof Error ? error.message : '投票失败，请稍后再试', 'error');
      } finally {
        setPendingIds((current) => {
          const next = new Set(current);
          next.delete(code.voteId);
          return next;
        });
      }
    },
    [pendingIds, toast],
  );

  return { codes, vote, pendingIds };
}

export function OfficialCodeCardView({
  code,
  favorite,
  copied,
  pending,
  showSeason = false,
  onCopy,
  onVote,
  onToggleFav,
}: {
  code: OfficialCodeCard;
  favorite: boolean;
  copied: boolean;
  pending: boolean;
  showSeason?: boolean;
  onCopy: (code: OfficialCodeCard) => void;
  onVote: (code: OfficialCodeCard, value: number) => void;
  onToggleFav: (code: OfficialCodeCard) => void;
}) {
  const total = code.counts.reduce((sum, count) => sum + count, 0);
  const verdict = verdictFor(code.counts);
  return (
    <article className="official-code-card">
      <div className="code-rank">
        <span className={clsx('rank-badge', code.rank > 0 && code.rank <= 3 && `rank-${code.rank}`)}>
          {String(code.rank).padStart(2, '0')}
        </span>
      </div>
      <div className={`code-avatar cost-edge-${code.tier}`}>
        <GameImage src={code.carryPic} alt={code.carryName} fallback={code.carryName} />
      </div>
      <div className="code-main">
        <div className="code-head">
          <div className="code-title-row">
            {showSeason && (code.seasonCode || code.seasonName) ? (
              <span className="pill code-season-pill">{code.seasonCode || code.seasonName}</span>
            ) : null}
            <TierBadge tier={code.tier} label={false} />
            <h2>{code.name}</h2>
            {code.tagName ? <span className="pill pill-gold">{code.tagName}</span> : null}
          </div>
          <div className="code-meta-row">
            <span>{code.authorName || '官方阵容'}</span>
            <span>{formatTimeText(code.updatedAt)} 更新</span>
            <Link href={`/lineups/${code.seasonSlug}/${code.lineupId}`} className="code-detail-link">
              查看阵容 <ArrowUpRight size={13} />
            </Link>
          </div>
          <p className="code-subtitle">{code.title}</p>
        </div>

        <div className="code-string-row">
          <button
            type="button"
            className="code-string code-string-copy"
            onClick={() => onCopy(code)}
            title="点击复制掌盟阵容码"
          >
            {code.shareCode}
          </button>
          <button type="button" className="btn btn-sm btn-primary code-copy-btn" onClick={() => onCopy(code)}>
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? '已复制' : '复制'}
          </button>
          <button
            type="button"
            className={clsx('icon-action code-fav-btn', favorite && 'is-fav')}
            onClick={() => onToggleFav(code)}
            aria-label={favorite ? '取消收藏阵容码' : '收藏阵容码'}
            aria-pressed={favorite}
            title={favorite ? '取消收藏' : '收藏阵容码'}
          >
            <Star size={16} fill={favorite ? 'currentColor' : 'none'} />
          </button>
        </div>

        <div className="code-vote-area">
          <div className="code-vote-summary">
            <div className="code-vote-bar" aria-hidden="true">
              {total ? (
                VOTE_OPTIONS.map((option, optionIndex) =>
                  code.counts[optionIndex] ? (
                    <i
                      key={option.value}
                      className={`vote-bar-${option.tone}`}
                      style={{ flexGrow: code.counts[optionIndex] }}
                    />
                  ) : null,
                )
              ) : (
                <i className="vote-bar-empty" />
              )}
            </div>
            <span>
              {verdict ? (
                <>
                  大家觉得 <b className={`vote-verdict-${verdict.tone}`}>{verdict.label}</b> · {total} 票
                </>
              ) : (
                '还没有人投票，来给出第一票'
              )}
            </span>
          </div>
          <div className="code-vote-options" role="group" aria-label={`给 ${code.name} 投票`}>
            {VOTE_OPTIONS.map((option, optionIndex) => {
              const count = code.counts[optionIndex] || 0;
              const percent = total ? Math.round((count / total) * 100) : 0;
              const active = code.myVote === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  className={clsx('vote-btn', `vote-${option.tone}`, active && 'is-on')}
                  onClick={() => onVote(code, option.value)}
                  disabled={pending}
                  aria-pressed={active}
                  title={active ? '再点一次取消投票' : `投「${option.label}」`}
                >
                  <span>
                    {active ? <Check size={11} /> : <ThumbsUp size={11} />}
                    {option.label}
                  </span>
                  <b>{total ? `${percent}%` : '—'}</b>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </article>
  );
}
