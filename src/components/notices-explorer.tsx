'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { CalendarDays, ChevronDown, Clock3, ExternalLink, FileText, Search, X } from 'lucide-react';
import type { NoticesData } from '@/lib/types';
import { cleanText, formatDateTime, formatTimeText, timeAgoText } from '@/lib/display';
import { textMatches } from '@/lib/lineup-search';

const CATEGORIES = [
  { key: 'all', label: '全部' },
  { key: 'ver', label: '版本更新' },
  { key: 'fix', label: '热修 / 平衡' },
  { key: 'maint', label: '停服维护' },
  { key: 'other', label: '其他公告' },
];

const CATEGORY_NAME: Record<string, string> = {
  ver: '版本更新',
  fix: '热修',
  maint: '维护',
  other: '公告',
};

export function NoticesExplorer({
  data,
  initialId,
  seasonVersion,
}: {
  data: NoticesData;
  initialId: string;
  seasonVersion?: string;
}) {
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set([initialId || data.items[0]?.id || ''].filter(Boolean)));
  const [bodies, setBodies] = useState<Record<string, string>>({});
  const [loadingIds, setLoadingIds] = useState<Set<string>>(() => new Set());
  const [bodyErrors, setBodyErrors] = useState<Record<string, string>>({});
  const loadingRef = useRef<Set<string>>(new Set());
  const loadedRef = useRef<Set<string>>(new Set());

  async function loadBody(id: string) {
    if (!id || loadedRef.current.has(id) || loadingRef.current.has(id)) return;
    loadingRef.current.add(id);
    setLoadingIds(new Set(loadingRef.current));
    setBodyErrors((current) => {
      if (!(id in current)) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
    try {
      const res = await fetch(`/api/notices/${encodeURIComponent(id)}`, { cache: 'no-store' });
      const payload = await res.json();
      if (!res.ok || !payload.ok) throw new Error(payload?.error?.message || '加载失败');
      loadedRef.current.add(id);
      setBodies((current) => ({ ...current, [id]: payload.html || '' }));
    } catch (error) {
      setBodyErrors((current) => ({
        ...current,
        [id]: error instanceof Error ? error.message : '公告正文加载失败',
      }));
    } finally {
      loadingRef.current.delete(id);
      setLoadingIds(new Set(loadingRef.current));
    }
  }

  useEffect(() => {
    const first = initialId || data.items[0]?.id || '';
    if (first) void loadBody(first);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!initialId) return;
    const timer = window.setTimeout(() => {
      document
        .getElementById(`notice-${initialId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [initialId]);

  useEffect(() => {
    const timer = window.setTimeout(() => setAppliedQuery(query), 120);
    return () => window.clearTimeout(timer);
  }, [query]);

  const filtered = useMemo(() => {
    const q = appliedQuery.trim();
    return data.items.filter((notice) => {
      if (category !== 'all' && notice.category !== category) return false;
      if (!q) return true;
      const body = bodies[notice.id] || notice.html;
      return (
        textMatches(notice.title, q) ||
        notice.summary.includes(q) ||
        cleanText(body).includes(q) ||
        notice.category === q ||
        CATEGORY_NAME[notice.category]?.includes(q)
      );
    });
  }, [appliedQuery, bodies, category, data.items]);

  const counts = useMemo(() => {
    const out: Record<string, number> = { all: data.items.length };
    for (const notice of data.items) out[notice.category] = (out[notice.category] || 0) + 1;
    return out;
  }, [data.items]);

  const latestVer = data.items.find((item) => item.category === 'ver');
  const latestFix = data.items.find((item) => item.category === 'fix');
  const latestNoticeVersion = latestVer?.title.match(/(\d+\.\d+[a-z]?)版本/i)?.[1] || '';
  const fixDate = latestFix ? formatTimeText(latestFix.publishedAt || latestFix.timeText).slice(5) : '';

  return (
    <div className="notices-explorer notices-accordion">
      <div className="notices-meta">
        <span>
          <CalendarDays size={14} /> 来自《金铲铲之战》官网公告栏 · 最近 {data.items.length} 条
          {seasonVersion ? ` · 游戏版本 v${seasonVersion.replace(/^v/i, '')}` : ''}
          {latestNoticeVersion ? ` · 最新版本公告 ${latestNoticeVersion}` : ''}
          {fixDate ? ` · 最近热修 ${fixDate}` : ''} · 找到 {filtered.length} 条
          {appliedQuery.trim() ? `「${appliedQuery.trim()}」` : ''}
        </span>
        <span>公告同步于 {formatDateTime(data.updatedAt)}</span>
        <a href={data.source.officialBase} target="_blank" rel="noopener noreferrer">
          前往官网公告栏 <ExternalLink size={12} />
        </a>
      </div>

      <section className="panel notices-tools-panel">
        <div className="notices-tools">
          <div className="notice-cats" role="tablist" aria-label="公告分类">
            {CATEGORIES.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={category === item.key}
                className={clsx('notice-cat-btn', category === item.key && 'is-on')}
                onClick={() => setCategory(item.key)}
              >
                {item.label}
                <em>{counts[item.key] || 0}</em>
              </button>
            ))}
          </div>
          <div className="search-box notice-search">
            <Search size={16} />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜公告标题或正文，例如 停服 / 19.1 / 平衡"
              aria-label="搜索官方公告"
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

      <div className="notice-accordion-list">
        {filtered.length ? filtered.map((notice) => {
          const open = openIds.has(notice.id);
          const published = notice.publishedAt ? new Date(notice.publishedAt).getTime() : 0;
          const isNew = published > 0 && Date.now() - published < 3 * 24 * 3600 * 1000;
          return (
            <article id={`notice-${notice.id}`} className={clsx('notice-accordion-item', open && 'is-open')} key={notice.id}>
              <button
                type="button"
                className="notice-accordion-head"
                aria-expanded={open}
                aria-controls={`notice-body-${notice.id}`}
                onClick={() => {
                  const willOpen = !openIds.has(notice.id);
                  setOpenIds((current) => {
                    const next = new Set(current);
                    if (next.has(notice.id)) next.delete(notice.id);
                    else next.add(notice.id);
                    return next;
                  });
                  if (willOpen) void loadBody(notice.id);
                }}
              >
                <span className={`notice-cat notice-cat-${notice.category}`}>{CATEGORY_NAME[notice.category] || '公告'}</span>
                <span className="notice-accordion-title">
                  <b>{notice.title.replace(/^《金铲铲之战》\s*/, '')}</b>
                  {isNew ? <em className="notice-new">新</em> : null}
                </span>
                <span className="notice-accordion-time" title={notice.timeText}>
                  <Clock3 size={12} /> {timeAgoText(notice.publishedAt || notice.timeText)}
                </span>
                <ChevronDown size={16} className="notice-accordion-arrow" aria-hidden="true" />
              </button>
              {open ? (
                <div className="notice-accordion-body" id={`notice-body-${notice.id}`}>
                  {loadingIds.has(notice.id) ? (
                    <div className="notice-body-state"><span className="spinner" /> 正在加载正文…</div>
                  ) : bodyErrors[notice.id] ? (
                    <div className="notice-body-state is-error">
                      <span>{bodyErrors[notice.id]}</span>
                      <button type="button" className="btn btn-sm" onClick={() => void loadBody(notice.id)}>重试</button>
                    </div>
                  ) : (
                    <div className="notice-html" dangerouslySetInnerHTML={{ __html: bodies[notice.id] || notice.html }} />
                  )}
                  <div className="notice-accordion-foot">
                    <span>
                      <FileText size={13} /> 发布时间：{notice.timeText}
                    </span>
                    <a className="btn btn-sm" href={notice.sourceUrl} target="_blank" rel="noopener noreferrer">
                      查看官网原文 <ExternalLink size={13} />
                    </a>
                  </div>
                </div>
              ) : null}
            </article>
          );
        }) : (
          <div className="empty-state notice-empty">
            <Search size={24} />
            <b>没有找到相关公告</b>
            <p>换个关键词或分类再试。</p>
          </div>
        )}
      </div>
    </div>
  );
}
