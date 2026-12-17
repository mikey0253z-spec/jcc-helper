'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell,
  BookOpen,
  Database,
  Layers3,
  MessageSquare,
  QrCode,
  Shield,
  Smartphone,
  Sparkles,
  Star,
  Swords,
  User,
} from 'lucide-react';
import { useToast, useUserData } from './providers';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const TOOLS = [
  { href: '/codex/items', label: '装备合成', icon: <Shield size={18} /> },
  { href: '/notices', label: '官方公告', icon: <Bell size={18} /> },
  { href: '/codex/heroes', label: '英雄', icon: <Swords size={18} /> },
  { href: '/codex/traits', label: '羁绊', icon: <Sparkles size={18} /> },
  { href: '/codex/hexes', label: '海克斯', icon: <BookOpen size={18} /> },
  { href: '/codes', label: '热门阵容码', icon: <QrCode size={18} /> },
  { href: '/favorites', label: '我的收藏', icon: <Star size={18} /> },
  { href: '/privacy', label: '隐私说明', icon: <Layers3 size={18} /> },
];

export function MeExtras({
  seasonSlug,
  seasonCode,
  seasonName,
  version,
  fetchedAt,
}: {
  seasonSlug: string;
  seasonCode: string;
  seasonName: string;
  version: string;
  fetchedAt: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { user, isAdmin, favoriteCount, activePlanIds, unreadCount } = useUserData();
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [refreshingOfficial, setRefreshingOfficial] = useState(false);
  const plans = activePlanIds(seasonSlug).length;

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  async function installApp() {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
      toast('已添加到桌面', 'success');
    }
  }

  async function refreshOfficialData() {
    if (refreshingOfficial) return;
    setRefreshingOfficial(true);
    toast('正在重新抓取官方数据，请稍候…', 'info');
    try {
      const res = await fetch('/api/official/refresh', { method: 'POST', credentials: 'same-origin' });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error?.message || '官方数据刷新失败');
      toast('官方数据已更新', 'success');
      router.refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : '官方数据刷新失败，请稍后再试', 'error');
    } finally {
      setRefreshingOfficial(false);
    }
  }

  return (
    <div className="me-extras">
      <div className="me-stats">
        <Link className="me-stat" href="/favorites">
          <b>{favoriteCount()}</b>
          <span>收藏</span>
        </Link>
        <Link className="me-stat" href="/recommend">
          <b>{plans}<small>/4</small></b>
          <span>预定阵容</span>
        </Link>
        <Link className="me-stat" href="/inbox">
          <b className="me-bell">
            {unreadCount > 0 ? <>{unreadCount > 99 ? '99+' : unreadCount}<i /></> : <Bell size={18} />}
          </b>
          <span>{unreadCount > 0 ? '条未读消息' : '消息'}</span>
        </Link>
      </div>

      <section className="me-section">
        <h2>工具和图鉴</h2>
        <div className="me-tools-grid">
          {TOOLS.map((tool) => (
            <Link className="me-tool" href={tool.href} key={tool.href}>
              <span className="me-tool-icon">{tool.icon}</span>
              <span>{tool.label}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="me-section">
        <h2>设置</h2>
        <div className="me-settings panel">
          <Link className="me-row" href={`/lineups?season=${seasonSlug}`}>
            <span className="me-row-icon"><Layers3 size={17} /></span>
            <span className="me-row-label">赛季</span>
            <span className="me-row-value">{seasonCode} {seasonName}</span>
            <span className="me-row-btn">切换</span>
          </Link>
          {installPrompt ? (
            <button type="button" className="me-row me-row-button" onClick={() => void installApp()}>
              <span className="me-row-icon"><Smartphone size={17} /></span>
              <span className="me-row-label">添加到桌面</span>
              <span className="me-row-value">像 App 一样一点就开</span>
              <span className="me-row-btn">安装</span>
            </button>
          ) : null}
          <a
            className="me-row"
            href="/downloads/chanyiju-android-1.0.0.apk"
            download
          >
            <span className="me-row-icon"><Smartphone size={17} /></span>
            <span className="me-row-label">下载安卓 App</span>
            <span className="me-row-value">Android · v1.0.0</span>
            <span className="me-row-btn">下载</span>
          </a>
          {isAdmin ? (
            <button
              type="button"
              className="me-row me-row-button"
              onClick={() => void refreshOfficialData()}
              disabled={refreshingOfficial}
            >
              <span className="me-row-icon"><Database size={17} /></span>
              <span className="me-row-label">官方数据</span>
              <span className="me-row-value">v{version} · 同步于 {fetchedAt.slice(0, 10)}</span>
              <span className="me-row-btn">{refreshingOfficial ? '刷新中…' : '刷新'}</span>
            </button>
          ) : null}
          <Link className="me-row" href="/feedback">
            <span className="me-row-icon"><MessageSquare size={17} /></span>
            <span className="me-row-label">意见反馈</span>
            <span className="me-row-value">问题与建议</span>
          </Link>
          <Link className="me-row" href={user ? '/inbox' : '/me'}>
            <span className="me-row-icon"><Bell size={17} /></span>
            <span className="me-row-label">站内消息</span>
            <span className="me-row-value">{user ? (unreadCount ? `${unreadCount} 条未读` : '全部已读') : '登录后查看'}</span>
          </Link>
          <Link className="me-row" href="/me">
            <span className="me-row-icon"><User size={17} /></span>
            <span className="me-row-label">账号与同步</span>
            <span className="me-row-value">{user ? '已登录' : '未登录'}</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
