'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { Bell, Check, RefreshCw } from 'lucide-react';
import type { InboxMessage } from '@/lib/types';
import { useAuthUi } from './auth-ui';
import { useToast, useUserData } from './providers';

function formatTimestamp(ts: number): string {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getMonth() + 1}/${date.getDate()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function InboxPanel() {
  const { toast } = useToast();
  const { openLogin } = useAuthUi();
  const { user, authLoading, unreadCount, refreshInbox } = useUserData();
  const [messages, setMessages] = useState<InboxMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);

  const load = useCallback(async () => {
    if (!user) {
      setMessages([]);
      return;
    }
    setLoading(true);
    try {
      const response = await fetch('/api/inbox', { credentials: 'same-origin', cache: 'no-store' });
      const data = await response.json();
      if (response.ok && data.ok) {
        setMessages(data.items || []);
        void refreshInbox();
      }
    } catch {
      /* 保留现状，可手动刷新 */
    } finally {
      setLoading(false);
    }
  }, [refreshInbox, user]);

  useEffect(() => {
    void load();
  }, [load]);

  async function markRead(ids: number[] | 'all') {
    if (!user) return;
    try {
      const response = await fetch('/api/inbox/read', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(ids === 'all' ? { all: true } : { ids }),
        credentials: 'same-origin',
      });
      const data = await response.json();
      if (response.ok && data.ok) {
        setMessages(ids === 'all'
          ? messages.map((message) => ({ ...message, read: true }))
          : messages.map((message) => (ids.includes(message.id) ? { ...message, read: true } : message)));
        void refreshInbox();
      }
    } catch {
      toast('标记已读失败，请稍后再试', 'error');
    }
  }

  function open(message: InboxMessage) {
    if (openId === message.id) {
      setOpenId(null);
      return;
    }
    setOpenId(message.id);
    if (!message.read) void markRead([message.id]);
  }

  return (
    <div className="inbox-page">
      <div className="page-head">
        <div>
          <h1>消息</h1>
          <p>站内消息：版本更新、阵容码上新、反馈回复。只发给登录用户。</p>
        </div>
        {user && unreadCount > 0 ? (
          <button type="button" className="btn btn-sm" onClick={() => void markRead('all')}>
            <Check size={14} /> 全部已读
          </button>
        ) : null}
      </div>

      {authLoading ? (
        <div className="loading-state"><span className="spinner" /> 正在读取登录状态…</div>
      ) : !user ? (
        <div className="empty-state">
          <Bell size={26} />
          <b>登录后查看站内消息</b>
          <p>站内消息只发给登录用户，用于同步提醒、反馈回复与重要通知。</p>
          <button type="button" className="btn btn-primary btn-sm" onClick={openLogin}>去登录</button>
        </div>
      ) : (
        <>
          <div className="inbox-toolbar">
            <span>{unreadCount > 0 ? `${unreadCount} 条未读` : '全部已读'}</span>
            <button type="button" className="text-btn" onClick={() => void load()} disabled={loading}>
              <RefreshCw size={13} className={loading ? 'spin' : ''} /> 刷新
            </button>
          </div>
          {messages.length ? (
            <div className="inbox-accordion">
              {messages.map((message) => {
                const openIt = openId === message.id;
                return (
                  <article className={clsx('inbox-item', !message.read && 'is-unread', openIt && 'is-open')} key={message.id}>
                    <button type="button" className="inbox-item-head" onClick={() => open(message)} aria-expanded={openIt}>
                      <i className="inbox-dot" />
                      <b>{message.title}</b>
                      <time>{formatTimestamp(message.createdAt)}</time>
                    </button>
                    {openIt ? (
                      <div className="inbox-item-body">
                        <p>{message.body}</p>
                        {message.link ? (
                          message.link.startsWith('/') ? (
                            <Link href={message.link} className="btn btn-sm">去看看</Link>
                          ) : (
                            <a href={message.link} className="btn btn-sm" target="_blank" rel="noopener noreferrer">去看看</a>
                          )
                        ) : null}
                      </div>
                    ) : (
                      <p className="inbox-summary">{message.body.replace(/\s+/g, ' ').slice(0, 80)}</p>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="empty-state inbox-empty">
              <Bell size={24} />
              <b>{loading ? '正在加载消息…' : '还没有消息'}</b>
              <p>有新消息时，铃铛上会出现红点。</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
