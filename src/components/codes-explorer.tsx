'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { pinyin } from 'pinyin-pro';
import {
  ArrowUpDown,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Clipboard,
  Copy,
  Crown,
  Flame,
  Info,
  Meh,
  MessageCircle,
  Search,
  Star,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import { TIER_RANK, formatTimeText } from '@/lib/display';
import { textMatches } from '@/lib/lineup-search';
import {
  CODE_COPY_FAILURE,
  CODE_COPY_SUCCESS,
  VOTE_OPTIONS,
  copyText,
  formatCodeText,
  verdictFor,
  type OfficialCodeCard,
  type OfficialCodeHero,
  type OfficialCodeItem,
} from '@/lib/official-codes';
import { rememberCodeSnapshots } from '@/lib/code-favorites';
import { recallHistorySearch, rememberHistorySearch } from '@/lib/history-entry-search';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { useToast, useUserData } from './providers';
import { GameImage } from './game-image';
import { TierBadge } from './tier-badge';
import { useOfficialCodeVotes } from './official-codes';

export type CodeSort = 'overall' | 'votes' | 'tier' | 'updated';

export interface CodeSeasonOption {
  slug: string;
  name: string;
  seasonCode: string;
}

const SORT_OPTIONS: { key: CodeSort; label: string }[] = [
  { key: 'overall', label: '综合排序' },
  { key: 'votes', label: '玩家票数' },
  { key: 'tier', label: '官方评级' },
  { key: 'updated', label: '最近更新' },
];

const TIER_KEYS = ['S', 'A', 'B', 'C', 'D'];
const VOTE_ICONS = {
  v1: Flame,
  v2: Crown,
  v3: ThumbsUp,
  v4: Meh,
  v5: ThumbsDown,
} as const;

const WAVE_BARS = [
  5, 9, 15, 23, 18, 11, 27, 35, 21, 13, 8, 19, 31, 43, 28, 16, 10, 25, 37, 29, 17, 12, 23, 39, 51,
  33, 19, 12, 26, 43, 35, 23, 14, 29, 47, 37, 21, 13, 19, 31, 23, 15, 9, 6,
];

const norm = (value: string) =>
  value.toLowerCase().replace(/[\s·・\-_#【】、，,.。:：|/]+/g, '');

function subseq(hay: string, needle: string): boolean {
  let index = 0;
  for (const ch of hay) {
    if (ch === needle[index]) index += 1;
  }
  return index === needle.length;
}

function pinyinFuzzyMatch(source: string, nq: string): boolean {
  if (!source || nq.length < 2) return false;
  const py = pinyin(source, { toneType: 'none', type: 'array' }).join('').toLowerCase();
  const pyi = pinyin(source, { pattern: 'first', toneType: 'none', type: 'array' }).join('').toLowerCase();
  return (pyi.startsWith(nq[0]) || py.startsWith(nq[0])) && (subseq(pyi, nq) || subseq(py, nq));
}

/** 保留原有阵容名/标题/赛季/阵容码模糊搜索，并增加阵容英雄名称搜索。 */
function codeMatches(code: OfficialCodeCard, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const heroNames = (code.heroes || []).map((hero) => hero.name).filter(Boolean);
  if (textMatches(code.name, q) || textMatches(code.title, q)) return true;
  if (textMatches(`${code.seasonCode || ''} ${code.seasonName || ''} ${code.seasonSlug}`, q)) return true;
  if (code.shareCode.toLowerCase().includes(q)) return true;
  for (const name of heroNames) {
    if (textMatches(name, q)) return true;
  }
  const nq = norm(q);
  if (!nq) return true;
  const nameText = norm(code.name);
  const seasonText = norm(`${code.seasonCode || ''}${code.seasonName || ''}${code.seasonSlug}`);
  if (subseq(nameText, nq) || (seasonText && subseq(`${seasonText}${nameText}`, nq))) return true;
  for (const name of heroNames) {
    if (subseq(norm(name), nq)) return true;
  }
  if (nq.length < 2) return false;
  return [code.name, ...heroNames].some((source) => pinyinFuzzyMatch(source, nq));
}

function sortCodes(list: OfficialCodeCard[], sort: CodeSort): OfficialCodeCard[] {
  const copy = list.slice();
  if (sort === 'overall') {
    copy.sort((a, b) => a.rank - b.rank);
  } else if (sort === 'votes') {
    copy.sort(
      (a, b) =>
        b.total - a.total ||
        (TIER_RANK[b.tier] || 0) - (TIER_RANK[a.tier] || 0) ||
        a.lineupId.localeCompare(b.lineupId),
    );
  } else if (sort === 'tier') {
    copy.sort(
      (a, b) =>
        (TIER_RANK[b.tier] || 0) - (TIER_RANK[a.tier] || 0) ||
        b.total - a.total ||
        a.lineupId.localeCompare(b.lineupId),
    );
  } else {
    copy.sort(
      (a, b) =>
        String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')) ||
        a.rank - b.rank ||
        a.lineupId.localeCompare(b.lineupId),
    );
  }
  return copy;
}

function sortNote(sort: CodeSort): string {
  if (sort === 'votes') return '当前按玩家票数排序；玩家评价不代表官方评级或胜率。';
  if (sort === 'tier') return '当前按官方评级排序，同级参考玩家票数与阵容编号。';
  if (sort === 'updated') return '当前按官方攻略最近更新排序；序号为当前排序位置。';
  return '优先按玩家投票数排序，票数相同时参考官方评级。';
}

function LaurelWreath() {
  return (
    <svg className="cc-laurel" viewBox="0 0 64 48" aria-hidden="true">
      <g fill="currentColor">
        <ellipse cx="17" cy="12.5" rx="4.3" ry="1.65" transform="rotate(-42 17 12.5)" />
        <ellipse cx="12.5" cy="18.5" rx="4.5" ry="1.65" transform="rotate(-22 12.5 18.5)" />
        <ellipse cx="10.5" cy="25.5" rx="4.5" ry="1.65" transform="rotate(-4 10.5 25.5)" />
        <ellipse cx="11.5" cy="32.5" rx="4.3" ry="1.65" transform="rotate(16 11.5 32.5)" />
        <ellipse cx="15" cy="38.5" rx="4.3" ry="1.65" transform="rotate(36 15 38.5)" />
        <ellipse cx="20" cy="42.5" rx="4.3" ry="1.65" transform="rotate(56 20 42.5)" />
        <ellipse cx="47" cy="12.5" rx="4.3" ry="1.65" transform="rotate(42 47 12.5)" />
        <ellipse cx="51.5" cy="18.5" rx="4.5" ry="1.65" transform="rotate(22 51.5 18.5)" />
        <ellipse cx="53.5" cy="25.5" rx="4.5" ry="1.65" transform="rotate(4 53.5 25.5)" />
        <ellipse cx="52.5" cy="32.5" rx="4.3" ry="1.65" transform="rotate(-16 52.5 32.5)" />
        <ellipse cx="49" cy="38.5" rx="4.3" ry="1.65" transform="rotate(-36 49 38.5)" />
        <ellipse cx="44" cy="42.5" rx="4.3" ry="1.65" transform="rotate(-56 44 42.5)" />
      </g>
      <g fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
        <path d="M20.5 7.5 C 10 16, 8 31, 20 42" />
        <path d="M43.5 7.5 C 54 16, 56 31, 44 42" />
      </g>
    </svg>
  );
}

function CodeRankBadge({
  rank,
  displayRank,
  leaderboard,
}: {
  rank: number;
  displayRank: number;
  leaderboard: boolean;
}) {
  const top = leaderboard && rank >= 1 && rank <= 3;
  const label = top ? `综合排名第 ${rank} 名` : leaderboard ? `综合排名第 ${rank} 名` : `当前排序第 ${displayRank} 位`;
  if (top) {
    return (
      <span className={clsx('cc-rank', `cc-rank-${rank}`)} aria-label={label} title={label}>
        <LaurelWreath />
        <b>{rank}</b>
      </span>
    );
  }
  return (
    <span className="cc-rank cc-rank-plain" aria-label={label} title={label}>
      <b>{String(displayRank).padStart(2, '0')}</b>
    </span>
  );
}

function SortMenu({ sort, onChange }: { sort: CodeSort; onChange: (next: CodeSort) => void }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const current = SORT_OPTIONS.find((option) => option.key === sort) || SORT_OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className={clsx('cc-sort', open && 'is-open')} ref={wrapRef}>
      <button
        type="button"
        className="cc-sort-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <ArrowUpDown size={16} aria-hidden="true" />
        <span>{current.label}</span>
        <ChevronDown size={15} className="cc-sort-chev" aria-hidden="true" />
      </button>
      {open ? (
        <div className="cc-sort-menu" role="listbox" aria-label="排序方式">
          {SORT_OPTIONS.map((option) => (
            <button
              key={option.key}
              type="button"
              role="option"
              aria-selected={sort === option.key}
              className={clsx('cc-sort-option', sort === option.key && 'is-on')}
              onClick={() => {
                onChange(option.key);
                setOpen(false);
              }}
            >
              <span>{option.label}</span>
              {sort === option.key ? <Check size={15} aria-hidden="true" /> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function CodeHeroGroup({ heroes }: { heroes: OfficialCodeHero[] }) {
  return (
    <div className="cc-hero-group" aria-label="英雄组成">
      {heroes.length ? (
        heroes.map((hero) => (
          <span
            key={hero.key}
            className={clsx(
              'hl-unit cc-hero-ico',
              `cost-edge-${Math.min(5, Math.max(1, hero.cost))}`,
              hero.isCarry && 'is-carry',
            )}
            data-tip={`hero:${hero.heroId}`}
          >
            <GameImage src={hero.pic} alt={hero.name} fallback={hero.name} />
          </span>
        ))
      ) : (
        <span className="cc-none">暂无英雄</span>
      )}
    </div>
  );
}

function CodeItems({ items }: { items: OfficialCodeItem[] }) {
  return (
    <div className="cc-items" aria-label="主C推荐装备">
      {items.length ? (
        items.map((item) => (
          <span key={item.id} className="hl-item cc-item" data-tip={`equip:${item.id}`}>
            <GameImage src={item.pic} alt={item.name} fallback={item.name} />
          </span>
        ))
      ) : (
        <span className="cc-none">暂无装备</span>
      )}
    </div>
  );
}

function CodeCopyControl({
  code,
  copied,
  onCopy,
}: {
  code: OfficialCodeCard;
  copied: boolean;
  onCopy: (code: OfficialCodeCard) => void;
}) {
  const full = formatCodeText(code.shareCode);
  return (
    <div className="cc-copy">
      <code className="cc-code-text" title={full} aria-label={`掌盟阵容码 ${code.shareCode}`}>
        {code.shareCode}
      </code>
      <button
        type="button"
        className={clsx('cc-copy-btn', copied && 'is-copied')}
        onClick={() => onCopy(code)}
        aria-label={copied ? '已复制掌盟阵容码' : `复制 ${code.name} 的掌盟阵容码`}
      >
        {copied ? <CheckCheck size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
        <span>{copied ? '已复制' : '复制掌盟码'}</span>
      </button>
    </div>
  );
}

function CodeCard({
  code,
  displayRank,
  leaderboard,
  favorite,
  copied,
  pending,
  onCopy,
  onVote,
  onToggleFav,
}: {
  code: OfficialCodeCard;
  displayRank: number;
  leaderboard: boolean;
  favorite: boolean;
  copied: boolean;
  pending: boolean;
  onCopy: (code: OfficialCodeCard) => void;
  onVote: (code: OfficialCodeCard, value: number) => void;
  onToggleFav: (code: OfficialCodeCard) => void;
}) {
  const total = code.counts.reduce((sum, count) => sum + count, 0);
  const verdict = verdictFor(code.counts);
  const href = `/lineups/${code.seasonSlug}/${code.lineupId}`;
  const name = code.name || code.title;
  const tagClass = code.tagName.includes('新手')
    ? 'is-beginner'
    : code.tagName.includes('高手')
      ? 'is-advanced'
      : '';
  const dateText = formatTimeText(code.updatedAt);
  const shortDate = /^\d{4}-\d{2}-\d{2}$/.test(dateText) ? dateText.slice(5) : dateText;
  const breakdown = VOTE_OPTIONS.map(
    (option, index) => `${option.label} ${code.counts[index] || 0} 票`,
  ).join(' · ');
  const rankBadge = (
    <CodeRankBadge rank={code.rank} displayRank={displayRank} leaderboard={leaderboard} />
  );

  return (
    <article className="cc-card" aria-label={`${name} 官方阵容码`}>
      <div className="cc-card-top">
        <div className="cc-rank-cell">{rankBadge}</div>
        <Link href={href} className="cc-avatar" aria-label={`查看 ${name} 阵容详情`}>
          <GameImage src={code.carryPic} alt={code.carryName || name} fallback={code.carryName || name} />
        </Link>
        <div className="cc-main">
          <div className="cc-title-row">
            <span className="cc-m-rank">{rankBadge}</span>
            <TierBadge tier={code.tier} label={false} />
            <Link href={href} className="cc-name" title={code.title || name}>
              {name}
            </Link>
            {code.tagName ? <span className={clsx('cc-tag', tagClass)}>{code.tagName}</span> : null}
          </div>
          <div className="cc-meta">
            <span className="cc-author">{code.authorName || '官方阵容'}</span>
            {shortDate ? (
              <>
                <span className="cc-meta-dot" aria-hidden="true">·</span>
                <span className="cc-date">{shortDate} 更新</span>
              </>
            ) : null}
          </div>
        </div>

        <div className="cc-assets">
          <CodeHeroGroup heroes={code.heroes || []} />
          <CodeItems items={code.items || []} />
        </div>

        <CodeCopyControl code={code} copied={copied} onCopy={onCopy} />

        <button
          type="button"
          className={clsx('cc-fav-btn', favorite && 'is-on')}
          aria-label={favorite ? `取消收藏 ${name}` : `收藏 ${name}`}
          aria-pressed={favorite}
          title={favorite ? '取消收藏阵容码' : '收藏阵容码'}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onToggleFav(code);
          }}
        >
          <Star size={20} fill={favorite ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      </div>

      <div className="cc-card-bottom">
        <div className="cc-vote-heading">
          <MessageCircle size={15} aria-hidden="true" />
          <span>玩家评价</span>
        </div>
        <div className="cc-vote-options" role="group" aria-label={`给 ${name} 投票`}>
          {VOTE_OPTIONS.map((option, optionIndex) => {
            const count = code.counts[optionIndex] || 0;
            const percent = total ? Math.round((count / total) * 100) : 0;
            const active = code.myVote === option.value;
            const Icon = VOTE_ICONS[option.tone as keyof typeof VOTE_ICONS] || ThumbsUp;
            return (
              <button
                key={option.value}
                type="button"
                className={clsx('cc-vote-btn', `cc-vote-${option.tone}`, active && 'is-on')}
                onClick={() => onVote(code, option.value)}
                disabled={pending}
                aria-pressed={active}
                title={active ? '再点一次取消投票' : `投「${option.label}」`}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{option.label}</span>
                {total > 0 ? <b className="cc-vote-pct">{percent}%</b> : null}
                {active ? (
                  <span className="cc-vote-active" aria-hidden="true">
                    <Check size={9} strokeWidth={3} />
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        <div className="cc-vote-summary">
          {total > 0 && verdict ? (
            <>
              <span className={clsx('cc-verdict', `cc-verdict-${verdict.tone}`)}>{verdict.label}</span>
              <span className="cc-vote-total">· {total} 人评价</span>
              <details className="cc-vote-stats">
                <summary title={breakdown} aria-label={`各档位票数：${breakdown}`}>
                  <span className="cc-vote-bar" aria-hidden="true">
                    {VOTE_OPTIONS.map((item, index) =>
                      code.counts[index] ? (
                        <i
                          key={item.value}
                          className={`cc-bar-${item.tone}`}
                          style={{ flexGrow: code.counts[index] }}
                        />
                      ) : null,
                    )}
                  </span>
                </summary>
                <div className="cc-vote-pop" role="status">
                  {VOTE_OPTIONS.map((item, index) => (
                    <span key={item.value}>
                      <i className={`cc-pop-dot cc-bar-${item.tone}`} aria-hidden="true" />
                      <span>{item.label}</span>
                      <b>{code.counts[index] || 0} 票</b>
                    </span>
                  ))}
                </div>
              </details>
            </>
          ) : (
            <span className="cc-vote-none">暂无投票</span>
          )}
        </div>
        <Link href={href} className="cc-detail">
          查看阵容 <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

function CodeEmpty({
  type,
  favoriteCount,
  seasons,
  seasonSlug,
  onClearFilters,
}: {
  type: 'no-codes' | 'no-match' | 'no-favorites';
  favoriteCount: number;
  seasons: CodeSeasonOption[];
  seasonSlug: string;
  onClearFilters: () => void;
}) {
  if (type === 'no-codes') {
    return (
      <div className="cc-empty">
        <span className="cc-empty-icon"><Clipboard size={26} aria-hidden="true" /></span>
        <h2>当前赛季暂未提供官方阵容码</h2>
        <p>可以切换其他赛季，或先查看官方阵容库。</p>
        <div className="cc-empty-actions">
          <Link
            href={`/lineups${seasonSlug ? `?season=${encodeURIComponent(seasonSlug)}` : ''}`}
            className="cc-empty-btn is-primary"
          >
            查看阵容库
          </Link>
          <details className="cc-empty-seasons">
            <summary className="cc-empty-btn">
              切换赛季 <ChevronDown size={15} aria-hidden="true" />
            </summary>
            <div className="cc-empty-season-menu">
              {seasons.map((season) => (
                <Link
                  key={season.slug}
                  href={`/codes?season=${encodeURIComponent(season.slug)}`}
                  className={clsx('cc-empty-season', season.slug === seasonSlug && 'is-on')}
                >
                  <span>{season.name}</span>
                  <small>{season.seasonCode}</small>
                </Link>
              ))}
            </div>
          </details>
        </div>
      </div>
    );
  }

  if (type === 'no-favorites') {
    return (
      <div className="cc-empty">
        <span className="cc-empty-icon"><Star size={26} aria-hidden="true" /></span>
        <h2>还没有收藏阵容码</h2>
        <p>
          {favoriteCount > 0
            ? '当前搜索或评级条件下没有已收藏的阵容码，可以清空筛选后再看。'
            : '在热门阵容码卡片点星标，收藏常用阵容码；收藏后换设备也会同步。'}
        </p>
        <div className="cc-empty-actions">
          <button type="button" className="cc-empty-btn is-primary" onClick={onClearFilters}>
            查看全部阵容码
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="cc-empty">
      <span className="cc-empty-icon"><Search size={26} aria-hidden="true" /></span>
      <h2>没有找到匹配的阵容码</h2>
      <p>换个关键词或评级再试。</p>
      <div className="cc-empty-actions">
        <button type="button" className="cc-empty-btn is-primary" onClick={onClearFilters}>
          清空搜索与筛选
        </button>
      </div>
    </div>
  );
}

export function OfficialCodes({
  seasonSlug,
  initialCodes,
  heroSplash,
  seasons,
  initialQuery = '',
  initialTier = 'all',
  initialFavoriteOnly = false,
  initialSort = 'overall',
}: {
  seasonSlug: string;
  initialCodes: OfficialCodeCard[];
  heroSplash: string;
  seasons: CodeSeasonOption[];
  initialQuery?: string;
  initialTier?: string;
  initialFavoriteOnly?: boolean;
  initialSort?: CodeSort;
}) {
  const { toast } = useToast();
  const { isCodeFav, toggleCodeFav, codeFavEntries } = useUserData();
  const { codes, vote, pendingIds } = useOfficialCodeVotes(initialCodes);
  const [query, setQuery] = useState(initialQuery);
  const debouncedQuery = useDebouncedValue(query, 150);
  const effectiveQuery = debouncedQuery.trim();
  const [tier, setTier] = useState(initialTier);
  const [favoriteOnly, setFavoriteOnly] = useState(initialFavoriteOnly);
  const [sort, setSort] = useState<CodeSort>(initialSort);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [heroFailed, setHeroFailed] = useState(false);
  const [compactPlaceholder, setCompactPlaceholder] = useState(false);
  const [urlReady, setUrlReady] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const availableTiers = useMemo(
    () => TIER_KEYS.filter((key) => initialCodes.some((code) => code.tier === key)),
    [initialCodes],
  );

  useEffect(() => {
    const media = window.matchMedia('(max-width: 640px)');
    const sync = () => setCompactPlaceholder(media.matches);
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  const normalizeTier = useCallback(
    (value: string | null | undefined) => {
      const upper = String(value || 'all').toUpperCase();
      return availableTiers.includes(upper) ? upper : 'all';
    },
    [availableTiers],
  );

  const applySearch = useCallback(
    (search: string) => {
      const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
      const rawSort = params.get('sort') || '';
      const nextSort: CodeSort = SORT_OPTIONS.some((option) => option.key === rawSort)
        ? (rawSort as CodeSort)
        : 'overall';
      setQuery(params.get('q') ?? '');
      setTier(normalizeTier(params.get('tier')));
      setFavoriteOnly(params.get('fav') === '1');
      setSort(nextSort);
    },
    [normalizeTier],
  );

  // 从 URL / 当前历史项恢复筛选与排序；组件会在赛季切换时用 key 重新挂载。
  useEffect(() => {
    const remembered = recallHistorySearch('codes');
    applySearch(remembered != null ? remembered : window.location.search);
    setUrlReady(true);
    const onPopState = () => {
      const again = recallHistorySearch('codes');
      applySearch(again != null ? again : window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [applySearch]);

  const canonicalSearch = useMemo(() => {
    const params = new URLSearchParams();
    if (seasonSlug) params.set('season', seasonSlug);
    if (effectiveQuery) params.set('q', effectiveQuery);
    if (tier !== 'all') params.set('tier', tier);
    if (favoriteOnly) params.set('fav', '1');
    if (sort !== 'overall') params.set('sort', sort);
    return params.toString();
  }, [effectiveQuery, favoriteOnly, seasonSlug, sort, tier]);

  // URL 写回（replaceState 不增加历史）；等输入防抖稳定后再写。
  useEffect(() => {
    if (!urlReady || query !== debouncedQuery) return;
    const search = canonicalSearch ? `?${canonicalSearch}` : '';
    const next = `${window.location.pathname}${search}${window.location.hash}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (current !== next) window.history.replaceState(null, '', next);
    rememberHistorySearch('codes', canonicalSearch);
  }, [canonicalSearch, debouncedQuery, query, urlReady]);

  const favoriteIds = useMemo(
    () => new Set(codeFavEntries().map((entry) => entry.id)),
    [codeFavEntries],
  );

  // 已收藏的码在页面上出现时刷新本机快照（跨设备收藏也能补上数据）。
  useEffect(() => {
    const favorited = codes.filter((code) => favoriteIds.has(code.voteId));
    if (favorited.length) rememberCodeSnapshots(favorited);
  }, [codes, favoriteIds]);

  const shown = useMemo(() => {
    const filtered = codes.filter((code) => {
      if (tier !== 'all' && code.tier !== tier) return false;
      if (favoriteOnly && !favoriteIds.has(code.voteId)) return false;
      if (effectiveQuery && !codeMatches(code, effectiveQuery)) return false;
      return true;
    });
    return sortCodes(filtered, sort);
  }, [codes, effectiveQuery, favoriteIds, favoriteOnly, sort, tier]);

  const filtersActive = Boolean(effectiveQuery) || tier !== 'all' || favoriteOnly;

  function clearFilters() {
    setQuery('');
    setTier('all');
    setFavoriteOnly(false);
    inputRef.current?.focus();
  }

  async function copyCode(code: OfficialCodeCard) {
    const ok = await copyText(formatCodeText(code.shareCode));
    if (!ok) {
      toast(CODE_COPY_FAILURE, 'error');
      return;
    }
    setCopiedId(code.voteId);
    window.setTimeout(() => setCopiedId((current) => (current === code.voteId ? null : current)), 1800);
    toast(CODE_COPY_SUCCESS, 'success');
  }

  function toggleFavorite(code: OfficialCodeCard) {
    if (!isCodeFav(code.voteId)) rememberCodeSnapshots([code]);
    toggleCodeFav(code.voteId);
  }

  function captureDetailNavigation(event: ReactMouseEvent<HTMLDivElement>) {
    const target = event.target as Element | null;
    if (!target || !target.closest('a[href^="/lineups/"]')) return;
    rememberHistorySearch('codes', canonicalSearch);
  }

  const placeholder = compactPlaceholder
    ? '搜阵容名、赛季或阵容码'
    : '搜阵容名、赛季或阵容码，支持拼音和首字母';

  return (
    <div className="codes-explorer codes-redesign">
      <section
        className={clsx('cc-hero', (!heroSplash || heroFailed) && 'is-fallback')}
        aria-label="热门阵容码"
      >
        <div className="cc-hero-bg" aria-hidden="true">
          {heroSplash && !heroFailed ? (
            // 官方英雄原画；加载失败时保留渐变兜底
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="cc-hero-img"
              src={heroSplash}
              alt=""
              decoding="async"
              referrerPolicy="no-referrer"
              draggable={false}
              onError={() => setHeroFailed(true)}
            />
          ) : null}
          <span className="cc-hero-shade" />
          <svg className="cc-hero-wave" viewBox="0 0 760 120" preserveAspectRatio="xMidYMid meet">
            <g className="cc-wave-bars">
              {WAVE_BARS.map((height, index) => (
                <rect
                  key={index}
                  x={index * 17}
                  y={68 - height / 2}
                  width="6"
                  height={height}
                  rx="3"
                />
              ))}
            </g>
            <g className="cc-wave-lines" fill="none" stroke="currentColor" strokeWidth="1">
              <path d="M0 84 C 140 52, 260 42, 400 66 S 640 98, 760 66" />
              <path d="M0 98 C 160 72, 280 62, 420 82 S 650 110, 760 84" />
              <path d="M0 70 C 120 38, 260 30, 400 52 S 640 86, 760 52" />
            </g>
          </svg>
        </div>
        <div className="cc-hero-copy">
          <div className="cc-hero-title-row">
            <h1 className="cc-hero-title">
              <span className="cc-only-desktop">热门阵容码</span>
              <span className="cc-only-mobile">{codes.length} 套官方阵容码</span>
            </h1>
            <span className="cc-hero-pill cc-only-desktop">官方阵容码 {codes.length} 套</span>
          </div>
          <p className="cc-hero-sub">
            <Clipboard size={16} aria-hidden="true" />
            <span className="cc-only-desktop">复制掌盟阵容码后，在掌上英雄联盟 App 查看并应用</span>
            <span className="cc-only-mobile">复制后在掌盟 App 查看并应用</span>
          </p>
        </div>
      </section>

      {codes.length === 0 ? (
        <CodeEmpty
          type="no-codes"
          favoriteCount={favoriteIds.size}
          seasons={seasons}
          seasonSlug={seasonSlug}
          onClearFilters={clearFilters}
        />
      ) : (
        <>
          <div className="cc-toolbar">
            <div className="cc-search">
              <Search size={17} aria-hidden="true" />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={placeholder}
                aria-label="搜索阵容码、阵容名、赛季或英雄"
                autoComplete="off"
                spellCheck={false}
                maxLength={80}
              />
              {query ? (
                <button
                  type="button"
                  className="cc-search-clear"
                  onClick={() => {
                    setQuery('');
                    inputRef.current?.focus();
                  }}
                  aria-label="清空搜索"
                  title="清空搜索"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <div className="cc-seg" role="group" aria-label="按官方评级筛选">
              <button
                type="button"
                className={tier === 'all' ? 'is-on' : ''}
                aria-pressed={tier === 'all'}
                onClick={() => setTier('all')}
              >
                全部
              </button>
              {availableTiers.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={tier === item ? 'is-on' : ''}
                  aria-pressed={tier === item}
                  onClick={() => setTier(item)}
                >
                  {item} 级
                </button>
              ))}
            </div>

            <label className={clsx('cc-check', favoriteOnly && 'is-on')}>
              <input
                type="checkbox"
                checked={favoriteOnly}
                onChange={(event) => setFavoriteOnly(event.target.checked)}
              />
              <span className="cc-checkbox" aria-hidden="true">
                {favoriteOnly ? <Check size={12} strokeWidth={3} /> : null}
              </span>
              <span>只看收藏</span>
            </label>

            <SortMenu sort={sort} onChange={setSort} />
          </div>

          {shown.length ? (
            <div className="cc-list" onClickCapture={captureDetailNavigation}>
              {shown.map((code, index) => (
                <CodeCard
                  key={code.voteId}
                  code={code}
                  displayRank={sort === 'overall' ? code.rank : index + 1}
                  leaderboard={sort === 'overall'}
                  favorite={favoriteIds.has(code.voteId)}
                  copied={copiedId === code.voteId}
                  pending={pendingIds.has(code.voteId)}
                  onCopy={(item) => void copyCode(item)}
                  onVote={vote}
                  onToggleFav={toggleFavorite}
                />
              ))}
            </div>
          ) : (
            <CodeEmpty
              type={favoriteOnly ? 'no-favorites' : 'no-match'}
              favoriteCount={favoriteIds.size}
              seasons={seasons}
              seasonSlug={seasonSlug}
              onClearFilters={clearFilters}
            />
          )}

          <div className="cc-footer">
            <span className="cc-footer-note">
              <Info size={14} aria-hidden="true" />
              {sortNote(sort)}
            </span>
            <span className="cc-footer-count">
              {filtersActive ? `当前显示 ${shown.length} / ${codes.length} 套` : `共 ${codes.length} 套官方阵容码`}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
