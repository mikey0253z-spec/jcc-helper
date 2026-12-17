'use client';

import { useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react';

const NOTICE_TAG: Record<string, string> = {
  ver: '版本',
  fix: '热修',
  maint: '维护',
  other: '公告',
};

export interface HomeNoticeItem {
  id: string;
  title: string;
  /** 官方公告原始摘要（cleanText 截断）；缺失时为空串，只展示标题 */
  summary: string;
  category: string;
  /** 已格式化的 MM/DD 日期 */
  date: string;
}

/** 首页赛季公告：桌面展示最近 4 条；手机默认最近 2 条，可展开查看其余公告。 */
export function HomeNotices({ notices }: { notices: HomeNoticeItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const hasExtra = notices.length > 2;

  return (
    <aside className="home-notices-card" aria-label="赛季公告">
      <div className="home-notices-head">
        <h2>赛季公告</h2>
        <Link href="/notices" className="home-notices-all">
          全部公告 <ChevronRight size={15} aria-hidden="true" />
        </Link>
      </div>
      {notices.length ? (
        <ul className={clsx('home-notice-list', expanded && 'is-expanded')}>
          {notices.map((notice, index) => (
            <li key={notice.id} className={clsx(index >= 2 && 'home-notice-extra')}>
              <Link href={`/notices?id=${notice.id}`} className="home-notice-row">
                <span className={`home-notice-tag is-${notice.category}`}>
                  {NOTICE_TAG[notice.category] || '公告'}
                </span>
                <span className="home-notice-text">
                  <span className="home-notice-title" title={notice.title}>
                    {notice.title}
                  </span>
                  {notice.summary ? (
                    <span className="home-notice-summary" title={notice.summary}>
                      {notice.summary}
                    </span>
                  ) : null}
                </span>
                <span className="home-notice-date">{notice.date}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="home-notices-empty">暂无可展示的官方公告。</p>
      )}
      {hasExtra ? (
        <button
          type="button"
          className="home-notices-more"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
        >
          {expanded ? (
            <>
              收起公告 <ChevronUp size={14} aria-hidden="true" />
            </>
          ) : (
            <>
              查看更多 {notices.length - 2} 条 <ChevronDown size={14} aria-hidden="true" />
            </>
          )}
        </button>
      ) : null}
    </aside>
  );
}
