'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import {
  ChevronDown,
  Clock3,
  ExternalLink,
  FileText,
  Info,
  Package,
  Search,
  SlidersHorizontal,
  Sparkles,
  Swords,
  TrendingDown,
  TrendingUp,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { GameImage } from '@/components/game-image';
import { TierBadge } from '@/components/tier-badge';
import type { PatchDirection, PatchEntry, PatchKind, PatchStats } from '@/lib/patch-notes';
import { formatTimeText, timeAgoText } from '@/lib/display';

type DirectionKey = 'all' | PatchDirection;
type KindKey = 'all' | PatchKind;

const DIRECTION_LABEL: Record<PatchDirection, string> = {
  buff: '加强',
  nerf: '削弱',
  adjust: '调整',
  fix: '修复',
};

const KIND_LABEL: Record<PatchKind, string> = {
  hero: '英雄',
  item: '装备',
  trait: '羁绊',
  augment: '强化符文',
};

const DIRECTION_TABS: { key: DirectionKey; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'buff', label: '加强' },
  { key: 'nerf', label: '削弱' },
  { key: 'adjust', label: '调整' },
  { key: 'fix', label: '修复' },
];

const KIND_TABS: { key: KindKey; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'hero', label: '英雄' },
  { key: 'item', label: '装备' },
  { key: 'trait', label: '羁绊' },
  { key: 'augment', label: '强化符文' },
];

const KIND_ICON = {
  hero: Swords,
  item: Package,
  trait: Users,
  augment: Sparkles,
} as const;

const DIRECTION_ICON = {
  buff: TrendingUp,
  nerf: TrendingDown,
  adjust: SlidersHorizontal,
  fix: Wrench,
} as const;

function shortNoticeTitle(title: string): string {
  return String(title || '').replace(/^《金铲铲之战》\s*/, '');
}

function tipFor(entry: Pick<PatchEntry, 'kind' | 'entityId'>): string {
  if (entry.kind === 'hero') return `hero:${entry.entityId}`;
  if (entry.kind === 'item') return `equip:${entry.entityId}`;
  if (entry.kind === 'trait') return `trait:${entry.entityId}`;
  return `hex:${entry.entityId}`;
}

function PatchCard({ entry, seasonSlug }: { entry: PatchEntry; seasonSlug: string }) {
  const KindIcon = KIND_ICON[entry.kind];
  const DirectionIcon = DIRECTION_ICON[entry.direction];
  const timeValue = entry.publishedAt || entry.timeText;
  const dateText = formatTimeText(timeValue) || entry.timeText;
  const agoText = timeAgoText(timeValue);
  const shortTitle = shortNoticeTitle(entry.noticeTitle);

  return (
    <article className={clsx('patch-card', `patch-direction-${entry.direction}`)}>
      <header className="patch-card-head">
        <span className={clsx('patch-icon', `patch-icon-${entry.kind}`)}>
          <GameImage
            src={entry.icon}
            alt={entry.entityName}
            fallback={entry.entityName}
            dataTip={tipFor(entry)}
            className="patch-icon-img"
          />
        </span>
        <div className="patch-card-heading">
          <div className="patch-card-tags">
            <span className="patch-kind">
              <KindIcon size={12} aria-hidden="true" />
              {KIND_LABEL[entry.kind]}
            </span>
            <span className={clsx('patch-badge', `patch-badge-${entry.direction}`)}>
              <DirectionIcon size={12} aria-hidden="true" />
              {DIRECTION_LABEL[entry.direction]}
            </span>
            {entry.context ? (
              <span className="patch-context" title={entry.context}>
                {entry.context}
              </span>
            ) : null}
          </div>
          <h3 className="patch-entity" title={entry.entityName}>
            {entry.entityName}
          </h3>
        </div>
      </header>

      <ul className="patch-changes">
        {entry.changeLines.map((line, index) => (
          <li key={`${index}-${line}`}>{line}</li>
        ))}
      </ul>

      <div className="patch-related">
        <span className="patch-related-title">相关官方阵容</span>
        {entry.relatedLineups.length ? (
          <ul className="patch-lineups">
            {entry.relatedLineups.map((lineup) => (
              <li key={lineup.id}>
                <Link className="patch-lineup" href={`/lineups/${seasonSlug}/${lineup.id}`}>
                  <TierBadge tier={lineup.quality} />
                  <span className="patch-lineup-name">{lineup.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <span className="patch-related-empty">官方阵容库暂无直接关联</span>
        )}
      </div>

      <footer className="patch-card-foot">
        <div className="patch-source">
          <Link
            className="patch-notice-link"
            href={`/notices?id=${encodeURIComponent(entry.noticeId)}`}
            title={`查看公告：${entry.noticeTitle}`}
          >
            <FileText size={13} aria-hidden="true" />
            <span>{shortTitle}</span>
          </Link>
          <span className="patch-time" title={`发布时间：${entry.timeText || dateText}`}>
            <Clock3 size={12} aria-hidden="true" />
            <span>{dateText}</span>
            {agoText && agoText !== dateText ? (
              <span className="patch-time-ago">· {agoText}</span>
            ) : null}
          </span>
        </div>
        <a
          className="patch-origin"
          href={entry.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          title="前往官网查看公告原文"
        >
          原文
          <ExternalLink size={12} aria-hidden="true" />
        </a>
      </footer>
    </article>
  );
}

export function PatchesExplorer({
  entries,
  stats,
  seasonSlug,
  seasonLabel,
}: {
  entries: PatchEntry[];
  stats: PatchStats;
  seasonSlug: string;
  seasonLabel?: string;
}) {
  const [direction, setDirection] = useState<DirectionKey>('all');
  const [kind, setKind] = useState<KindKey>('all');
  const [noticeId, setNoticeId] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => setAppliedQuery(query), 150);
    return () => window.clearTimeout(timer);
  }, [query]);

  const directionCounts = useMemo(() => {
    const counts: Record<DirectionKey, number> = { all: entries.length, buff: 0, nerf: 0, adjust: 0, fix: 0 };
    for (const entry of entries) counts[entry.direction] += 1;
    return counts;
  }, [entries]);

  const kindCounts = useMemo(() => {
    const counts: Record<KindKey, number> = { all: entries.length, hero: 0, item: 0, trait: 0, augment: 0 };
    for (const entry of entries) counts[entry.kind] += 1;
    return counts;
  }, [entries]);

  const noticeOptions = useMemo(() => {
    const map = new Map<string, { id: string; title: string; count: number }>();
    for (const entry of entries) {
      const existing = map.get(entry.noticeId);
      if (existing) existing.count += 1;
      else map.set(entry.noticeId, { id: entry.noticeId, title: entry.noticeTitle, count: 1 });
    }
    return [...map.values()];
  }, [entries]);

  const normalizedQuery = appliedQuery.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      entries.filter((entry) => {
        if (direction !== 'all' && entry.direction !== direction) return false;
        if (kind !== 'all' && entry.kind !== kind) return false;
        if (noticeId !== 'all' && entry.noticeId !== noticeId) return false;
        if (normalizedQuery) {
          const name = entry.entityName.toLowerCase();
          if (!name.includes(normalizedQuery)) return false;
        }
        return true;
      }),
    [entries, direction, kind, noticeId, normalizedQuery],
  );

  const filtersActive =
    direction !== 'all' || kind !== 'all' || noticeId !== 'all' || query.trim().length > 0;

  const resetFilters = () => {
    setDirection('all');
    setKind('all');
    setNoticeId('all');
    setQuery('');
    setAppliedQuery('');
  };

  return (
    <div className="patches-explorer">
      <div className="patch-meta">
        <span>
          <FileText size={14} aria-hidden="true" /> 共 <b>{stats.total}</b> 条可确认调整 · 来自{' '}
          <b>{stats.notices}</b> 条官方公告
          {seasonLabel ? <> · 关联阵容 {seasonLabel}</> : null}
        </span>
        <span>
          当前筛选 <b>{filtered.length}</b> 条
          {filtersActive ? (
            <button type="button" className="patch-reset" onClick={resetFilters}>
              清空筛选
            </button>
          ) : null}
        </span>
      </div>

      <section className="patch-tools" aria-label="筛选版本解读条目">
        <div className="patch-tool-row">
          <span className="patch-tool-label">方向</span>
          <div className="patch-tabs" role="tablist" aria-label="按变更方向筛选">
            {DIRECTION_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={direction === tab.key}
                className={clsx('patch-tab', direction === tab.key && 'is-on')}
                onClick={() => setDirection(tab.key)}
              >
                {tab.label}
                <em>{directionCounts[tab.key]}</em>
              </button>
            ))}
          </div>
        </div>

        <div className="patch-tool-row">
          <span className="patch-tool-label">类型</span>
          <div className="patch-tabs" role="tablist" aria-label="按内容类型筛选">
            {KIND_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={kind === tab.key}
                className={clsx('patch-tab', kind === tab.key && 'is-on')}
                onClick={() => setKind(tab.key)}
              >
                {tab.label}
                <em>{kindCounts[tab.key]}</em>
              </button>
            ))}
          </div>
        </div>

        <div className="patch-tool-row patch-tool-row-filters">
          <div className="patch-select-wrap">
            <label className="patch-sr-only" htmlFor="patch-notice-filter">
              按公告筛选
            </label>
            <select
              id="patch-notice-filter"
              className="patch-select"
              value={noticeId}
              onChange={(event) => setNoticeId(event.target.value)}
            >
              <option value="all">全部公告（{noticeOptions.length}）</option>
              {noticeOptions.map((option) => (
                <option key={option.id} value={option.id}>
                  {shortNoticeTitle(option.title)}（{option.count}）
                </option>
              ))}
            </select>
            <ChevronDown size={14} className="patch-select-arrow" aria-hidden="true" />
          </div>
          <div className="search-box patch-search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="按英雄 / 装备 / 羁绊 / 强化符文名称搜索"
              aria-label="按实体名称搜索调整条目"
            />
            {query ? (
              <button
                type="button"
                className="search-clear"
                onClick={() => {
                  setQuery('');
                  setAppliedQuery('');
                }}
                aria-label="清空搜索"
              >
                <X size={15} />
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {filtered.length ? (
        <div className="patch-grid">
          {filtered.map((entry, index) => (
            <PatchCard
              key={`${entry.noticeId}-${entry.kind}-${entry.entityId}-${entry.direction}-${index}`}
              entry={entry}
              seasonSlug={seasonSlug}
            />
          ))}
        </div>
      ) : (
        <div className="empty-state patch-empty">
          <Search size={24} aria-hidden="true" />
          <b>暂无可确认的调整</b>
          <p>仅收录公告中能明确确认的条目；数值方向未明写时标为调整。</p>
          {filtersActive ? <p>当前筛选条件下没有匹配条目，可切换筛选或清空搜索后再看。</p> : null}
        </div>
      )}

      <section className="patch-method" aria-label="提取口径与数据来源">
        <Info size={15} aria-hidden="true" />
        <div>
          <b>口径与数据来源</b>
          <p>
            仅解析腾讯官方「版本更新」「问题修复」公告：在明确的英雄 / 羁绊 / 强化符文 / 装备调整分节内，按官方资料库中的实体名称匹配标题，保留原文中可确认的数值与改动行；修复条目只收录同时包含「修复」和已知实体名的句子。方向只按公告文本里的明确方向词判断（加强、削弱、修复等），数值升降不会被自动当作加强或削弱；无法确认时标为「调整」。
          </p>
          <p>
            关联阵容来自官方资料库：英雄按登场、装备按携带 / 主副 C 装备、羁绊按已激活、强化符文按推荐 / 备选来关联，仅表示官方阵容库中涉及该内容，不代表强度变化或上分结论。数据来源：腾讯《金铲铲之战》官方公告、官方资料库；每条卡片保留公告原文链接与发布时间。
          </p>
        </div>
      </section>
    </div>
  );
}
