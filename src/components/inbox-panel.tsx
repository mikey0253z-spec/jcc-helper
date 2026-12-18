'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import {
  AlertCircle,
  Bell,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  LogIn,
  Mail,
  Megaphone,
  RefreshCw,
  Send,
  Star,
} from 'lucide-react';
import type { InboxMessage } from '@/lib/types';
import { useAuthUi } from './auth-ui';
import { useToast, useUserData } from './providers';
import { CenterHero } from './center-hero';

type InboxFilter = 'all' | 'unread';

function extractError(data: unknown, fallback: string): string {
  if (data && typeof data === 'object') {
    const obj = data as { error?: { message?: string }; msg?: string };
    return obj.error?.message || obj.msg || fallback;
  }
  return fallback;
}

function formatTimestamp(ts: number): string {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function InboxSkeleton() {
  return (
    <div className="cy-card cy-inbox-board cy-inbox-skeleton" aria-busy="true" aria-label="正在读取消息">
      <div className="cy-inbox-skeleton-head">
        <span className="cy-skel-line" style={{ width: 168, height: 16 }} />
        <span className="cy-skel-line" style={{ width: 220, height: 14 }} />
      </div>
      {[0, 1].map((row) => (
        <div className="cy-inbox-skeleton-row" key={row}>
          <span className="cy-skel-tile" />
          <div>
            <span className="cy-skel-line" style={{ width: '34%', height: 16 }} />
            <span className="cy-skel-line" style={{ width: '86%', height: 13 }} />
            <span className="cy-skel-line" style={{ width: '64%', height: 13 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function InboxPanel() {
  const { toast } = useToast();
  const { openLogin } = useAuthUi();
  const { user, authLoading, unreadCount, refreshInbox } = useUserData();
  const [messages, setMessages] = useState<InboxMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  const [filter, setFilter] = useState<InboxFilter>('all');
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(async () => {
    if (!user) {
      setMessages([]);
      setLoadError('');
      return;
    }
    setLoading(true);
    setLoadError('');
    try {
      const response = await fetch('/api/inbox', { credentials: 'same-origin', cache: 'no-store' });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) {
        throw new Error(extractError(data, '消息加载失败，请稍后重试'));
      }
      setMessages(Array.isArray(data.items) ? data.items : []);
      void refreshInbox();
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : '消息加载失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  }, [refreshInbox, user]);

  useEffect(() => {
    void load();
  }, [load]);

  async function markRead(ids: number[] | 'all') {
    if (!user) return;
    if (ids === 'all' && markingAll) return;
    if (ids === 'all') setMarkingAll(true);
    try {
      const response = await fetch('/api/inbox/read', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(ids === 'all' ? { all: true } : { ids }),
        credentials: 'same-origin',
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) {
        throw new Error(extractError(data, '标记已读失败，请稍后再试'));
      }
      if (Array.isArray(data.items)) {
        setMessages(data.items);
      } else {
        setMessages((current) =>
          ids === 'all'
            ? current.map((message) => ({ ...message, read: true }))
            : current.map((message) => (ids.includes(message.id) ? { ...message, read: true } : message)),
        );
      }
      void refreshInbox();
    } catch (error) {
      toast(error instanceof Error ? error.message : '标记已读失败，请稍后再试', 'error');
    } finally {
      if (ids === 'all') setMarkingAll(false);
    }
  }

  function toggleMessage(message: InboxMessage) {
    if (openId === message.id) {
      setOpenId(null);
      return;
    }
    if (filter === 'unread') setFilter('all');
    setOpenId(message.id);
    if (!message.read) void markRead([message.id]);
  }

  const unread = messages.reduce((count, message) => count + (message.read ? 0 : 1), 0);
  const unreadForSubtitle = loading && !messages.length ? unreadCount : unread;
  const shown = filter === 'unread' ? messages.filter((message) => !message.read) : messages;
  const mobileSubtitle = authLoading
    ? '正在读取消息…'
    : !user
      ? '登录后查看站内消息'
      : unreadForSubtitle > 0
        ? `${unreadForSubtitle} 条未读消息`
        : '暂无未读消息';

  return (
    <div className="cy-page cy-inbox">
      <CenterHero
        title="消息中心"
        mobileTitle="站内消息"
        subtitle="查看系统通知、阵容码更新和反馈回复。"
        mobileSubtitle={mobileSubtitle}
        icon={<Mail size={38} strokeWidth={1.7} />}
      />

      {authLoading ? <InboxSkeleton /> : null}

      {!authLoading && !user ? (
        <div className="cy-card cy-state-card cy-inbox-guest">
          <span className="cy-state-icon" aria-hidden="true">
            <Bell size={28} />
          </span>
          <h2>登录后查看站内消息</h2>
          <p>站内消息只发给登录用户，用于账号提醒、同步消息和反馈回复。</p>
          <button type="button" className="cy-btn cy-btn-primary" onClick={openLogin}>
            <LogIn size={16} aria-hidden="true" /> 去登录
          </button>
        </div>
      ) : null}

      {!authLoading && user ? (
        <section className="cy-card cy-inbox-board" aria-label="站内消息">
          <header className="cy-inbox-toolbar">
            <div className="cy-inbox-tabs" role="tablist" aria-label="消息筛选">
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'all'}
                className={clsx('cy-inbox-tab', filter === 'all' && 'is-on')}
                onClick={() => setFilter('all')}
              >
                全部消息
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'unread'}
                className={clsx('cy-inbox-tab', filter === 'unread' && 'is-on')}
                onClick={() => setFilter('unread')}
              >
                未读
                {unread > 0 ? <em>{unread > 99 ? '99+' : unread}</em> : null}
              </button>
            </div>
            <div className="cy-inbox-actions">
              <button
                type="button"
                className="cy-text-btn"
                onClick={() => void load()}
                disabled={loading}
                aria-label="刷新消息"
              >
                <RefreshCw size={15} className={loading ? 'cy-spin' : ''} aria-hidden="true" />
                <span>刷新</span>
              </button>
              <span className="cy-inbox-action-sep" aria-hidden="true" />
              <button
                type="button"
                className="cy-text-btn"
                onClick={() => void markRead('all')}
                disabled={markingAll || loading || unread === 0}
              >
                <CheckCheck size={16} aria-hidden="true" />
                <span>{markingAll ? '处理中…' : '全部标为已读'}</span>
              </button>
            </div>
          </header>

          <div className="cy-inbox-content">
            {loadError ? (
              <div className={clsx('cy-inbox-error', messages.length && 'is-inline')} role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <div>
                  <b>{messages.length ? '消息刷新失败' : '消息加载失败'}</b>
                  <p>{loadError}</p>
                </div>
                <button type="button" className="cy-btn cy-btn-sm" onClick={() => void load()} disabled={loading}>
                  重试
                </button>
              </div>
            ) : null}

            {loading && !messages.length && !loadError ? (
              <div className="cy-inbox-inline-skeleton" aria-hidden="true">
                <span className="cy-skel-tile" />
                <div>
                  <span className="cy-skel-line" style={{ width: '38%', height: 15 }} />
                  <span className="cy-skel-line" style={{ width: '82%', height: 13 }} />
                </div>
              </div>
            ) : null}

            {!loadError || messages.length ? (
              shown.length ? (
                <div className="cy-inbox-list">
                  {shown.map((message) => {
                    const openIt = openId === message.id;
                    return (
                      <article
                        key={message.id}
                        className={clsx('cy-inbox-item', !message.read && 'is-unread', openIt && 'is-open')}
                      >
                        <span className="cy-inbox-item-icon" aria-hidden="true">
                          <Mail size={20} />
                        </span>
                        <div className="cy-inbox-item-main">
                          <div className="cy-inbox-item-top">
                            <button
                              type="button"
                              className="cy-inbox-title-btn"
                              aria-expanded={openIt}
                              onClick={() => toggleMessage(message)}
                            >
                              <b>{message.title}</b>
                              {!message.read ? <i className="cy-unread-dot" aria-label="未读" /> : null}
                            </button>
                            <time dateTime={new Date(message.createdAt).toISOString()}>
                              {formatTimestamp(message.createdAt)}
                            </time>
                          </div>
                          {openIt ? (
                            <div className="cy-inbox-item-body" id={`inbox-body-${message.id}`}>
                              <p>{message.body}</p>
                              <div className="cy-inbox-item-foot">
                                {message.link ? (
                                  message.link.startsWith('/') ? (
                                    <Link href={message.link} className="cy-btn cy-btn-soft cy-btn-sm">
                                      去看看 <ChevronRight size={14} aria-hidden="true" />
                                    </Link>
                                  ) : (
                                    <a
                                      href={message.link}
                                      className="cy-btn cy-btn-soft cy-btn-sm"
                                      target="_blank"
                                      rel="noopener noreferrer"
                                    >
                                      去看看 <ExternalLink size={14} aria-hidden="true" />
                                    </a>
                                  )
                                ) : null}
                                <button
                                  type="button"
                                  className="cy-inbox-toggle"
                                  onClick={() => toggleMessage(message)}
                                  aria-expanded={openIt}
                                >
                                  收起消息 <ChevronDown size={15} className="is-open" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <p className="cy-inbox-summary">{message.body.replace(/\s+/g, ' ')}</p>
                              <button
                                type="button"
                                className="cy-inbox-toggle"
                                onClick={() => toggleMessage(message)}
                                aria-expanded={false}
                              >
                                展开消息 <ChevronDown size={15} aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="cy-inbox-empty" role="status">
                  <span className="cy-inbox-empty-icon" aria-hidden="true">
                    <Bell size={26} />
                  </span>
                  <b>{filter === 'unread' ? '没有未读消息' : '还没有消息'}</b>
                  <p>
                    {filter === 'unread'
                      ? '所有消息都已读完，可以切回全部消息查看历史记录。'
                      : '有新消息时，顶部铃铛会出现未读提示。'}
                  </p>
                  {filter === 'unread' ? (
                    <button type="button" className="cy-btn cy-btn-sm" onClick={() => setFilter('all')}>
                      查看全部消息
                    </button>
                  ) : (
                    <button type="button" className="cy-btn cy-btn-sm" onClick={() => void load()} disabled={loading}>
                      <RefreshCw size={14} className={loading ? 'cy-spin' : ''} aria-hidden="true" /> 刷新
                    </button>
                  )}
                </div>
              )
            ) : null}
          </div>
        </section>
      ) : null}

      <section className="cy-quick-links" aria-label="常用入口">
        <h2>常用入口</h2>
        <div className="cy-quick-grid">
          <Link href="/favorites" className="cy-card cy-quick-card">
            <span className="cy-quick-icon is-gold">
              <Star size={20} aria-hidden="true" />
            </span>
            <span className="cy-quick-copy">
              <b>我的收藏</b>
              <small>查看收藏和本局预定</small>
            </span>
            <ChevronRight size={17} aria-hidden="true" />
          </Link>
          <Link href="/notices" className="cy-card cy-quick-card">
            <span className="cy-quick-icon is-blue">
              <Megaphone size={20} aria-hidden="true" />
            </span>
            <span className="cy-quick-copy">
              <b>官方公告</b>
              <small>了解最近的版本调整</small>
            </span>
            <ChevronRight size={17} aria-hidden="true" />
          </Link>
          <Link href="/feedback" className="cy-card cy-quick-card">
            <span className="cy-quick-icon is-teal">
              <Send size={20} aria-hidden="true" />
            </span>
            <span className="cy-quick-copy">
              <b>意见反馈</b>
              <small>告诉我们你遇到的问题</small>
            </span>
            <ChevronRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
