'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import clsx from 'clsx';
import {
  Bell,
  Bookmark,
  ChevronRight,
  Cloud,
  Database,
  Download,
  LogIn,
  LogOut,
  MessageSquare,
  Pencil,
  QrCode,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  Smartphone,
  Star,
  UserRound,
} from 'lucide-react';
import type { OfficialCodeCard } from '@/lib/official-codes';
import { formatTimeText } from '@/lib/display';
import {
  maskEmail,
  type ProfileLineup,
  type ProfileSeasonPayload,
} from '@/lib/profile';
import type { User } from '@/lib/types';
import { useFocusTrap } from '@/lib/use-focus-trap';
import { useAuthUi } from './auth-ui';
import { useToast, useUserData } from './providers';
import { UserAvatar } from './user-avatar';
import { ProfileBattlePlans, PROFILE_MAX_PLANS } from './profile-plans';
import { ProfileRecentFavorites } from './profile-favorites';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function ProfileCenter({
  profile,
  initialCodes,
}: {
  profile: ProfileSeasonPayload;
  initialCodes: OfficialCodeCard[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const { openLogin, openAccount } = useAuthUi();
  const {
    user,
    isAdmin,
    authLoading,
    unreadCount,
    syncing,
    syncError,
    lastSyncAt,
    syncNow,
    logout,
    favEntries,
    codeFavEntries,
    activePlanIds,
  } = useUserData();
  const [showLogout, setShowLogout] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [isApp, setIsApp] = useState(false);
  const [refreshingOfficial, setRefreshingOfficial] = useState(false);

  useEffect(() => {
    setIsApp(/ChanyijuApp\//.test(navigator.userAgent || ''));
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  useEffect(() => {
    if (!user) setShowLogout(false);
  }, [user]);

  const lineupMap = useMemo(
    () => new Map(profile.lineups.map((lineup) => [lineup.id, lineup])),
    [profile.lineups],
  );
  const favoriteLineups = useMemo(
    () =>
      favEntries(profile.slug)
        .map((entry) => lineupMap.get(entry.id))
        .filter((lineup): lineup is ProfileLineup => Boolean(lineup)),
    [favEntries, lineupMap, profile.slug],
  );
  const plans = useMemo(
    () =>
      activePlanIds(profile.slug)
        .map((id) => lineupMap.get(id))
        .filter((lineup): lineup is ProfileLineup => Boolean(lineup))
        .slice(0, PROFILE_MAX_PLANS),
    [activePlanIds, lineupMap, profile.slug],
  );
  const codeEntries = codeFavEntries();

  async function handleSync() {
    if (syncing || !user) return;
    const ok = await syncNow();
    if (ok) toast('账号数据已同步', 'success');
    else toast('同步失败，请稍后重试', 'error');
  }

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

  async function confirmLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
      setShowLogout(false);
      toast('已退出登录，本机收藏与预定仍保留', 'info');
    } finally {
      setLoggingOut(false);
    }
  }

  if (authLoading) return <ProfileSkeleton />;

  return (
    <div className="me-page profile-center">
      <section className="pc-card pc-profile-card" aria-label="个人资料">
        <ProfileHero
          profile={profile}
          user={user}
          syncing={syncing}
          syncError={syncError}
          lastSyncAt={lastSyncAt}
          onAccount={() => openAccount('profile')}
          onEditNickname={() => openAccount('profile')}
          onSync={() => void handleSync()}
          onLogin={openLogin}
        />
        <ProfileStats
          seasonSlug={profile.slug}
          favoriteCount={favoriteLineups.length}
          planCount={plans.length}
          codeCount={codeEntries.length}
          unreadCount={user ? unreadCount : 0}
        />
      </section>

      <div className="pc-main-grid">
        <ProfileRecentFavorites
          profile={profile}
          favoriteLineups={favoriteLineups}
          codeEntries={codeEntries}
          initialCodes={initialCodes}
        />
        <ProfileBattlePlans profile={profile} plans={plans} />
      </div>

      {isAdmin ? (
        <section className="pc-card pc-admin-card" aria-label="管理工具">
          <div className="pc-admin-main">
            <span className="pc-admin-icon"><Database size={18} /></span>
            <div className="pc-admin-text">
              <b>管理工具</b>
              <span>
                官方数据刷新 · 仅管理员可见 · {profile.seasonCode} {profile.name} · 游戏版本 v{profile.version} · 同步于{' '}
                {formatTimeText(profile.fetchedAt)}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => void refreshOfficialData()}
            disabled={refreshingOfficial}
          >
            <RefreshCw size={14} className={refreshingOfficial ? 'pc-spin' : ''} />
            {refreshingOfficial ? '刷新中…' : '刷新官方数据'}
          </button>
        </section>
      ) : null}

      <section className="pc-card pc-support" aria-label="账号与支持">
        <button
          type="button"
          className="pc-support-item"
          onClick={() => (user ? openAccount('security') : openLogin())}
        >
          <ShieldCheck size={18} aria-hidden="true" />
          <span>账号安全</span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
        <Link href="/feedback" className="pc-support-item">
          <MessageSquare size={18} aria-hidden="true" />
          <span>意见反馈</span>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
        <Link href="/privacy" className="pc-support-item">
          <Shield size={18} aria-hidden="true" />
          <span>隐私说明</span>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
        {!isApp ? (
          <a href="/downloads/chanyiju-android-latest.apk" download className="pc-support-item">
            <Smartphone size={18} aria-hidden="true" />
            <span>下载安卓 App</span>
            <ChevronRight size={16} aria-hidden="true" />
          </a>
        ) : null}
        {installPrompt ? (
          <button type="button" className="pc-support-item" onClick={() => void installApp()}>
            <Download size={18} aria-hidden="true" />
            <span>添加到桌面</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        ) : null}
        {user ? (
          <button
            type="button"
            className="pc-support-item pc-support-logout"
            onClick={() => setShowLogout(true)}
          >
            <LogOut size={18} aria-hidden="true" />
            <span>退出登录</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        ) : (
          <button type="button" className="pc-support-item pc-support-login" onClick={openLogin}>
            <LogIn size={18} aria-hidden="true" />
            <span>登录 / 注册</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        )}
      </section>

      {showLogout && user ? (
        <LogoutConfirmDialog
          busy={loggingOut}
          onCancel={() => setShowLogout(false)}
          onConfirm={() => void confirmLogout()}
        />
      ) : null}
    </div>
  );
}

function ProfileHero({
  profile,
  user,
  syncing,
  syncError,
  lastSyncAt,
  onAccount,
  onEditNickname,
  onSync,
  onLogin,
}: {
  profile: ProfileSeasonPayload;
  user: User | null;
  syncing: boolean;
  syncError: boolean;
  lastSyncAt: number | null;
  onAccount: () => void;
  onEditNickname: () => void;
  onSync: () => void;
  onLogin: () => void;
}) {
  const [bgFailed, setBgFailed] = useState(false);
  useEffect(() => {
    setBgFailed(false);
  }, [profile.heroSplash]);

  const displayName = user ? user.nickname?.trim() || '棋逢对手' : '';
  const syncText = syncing ? '正在同步' : syncError ? '同步失败' : lastSyncAt ? '已同步' : '尚未同步';
  const syncTitle = lastSyncAt
    ? `最近同步：${new Date(lastSyncAt).toLocaleString('zh-CN')}`
    : '还没有完成过一次同步';

  return (
    <div className="pc-hero">
      <div className="pc-hero-bg" aria-hidden="true">
        {profile.heroSplash && !bgFailed ? (
          // 官方英雄原画；加载失败时保留渐变兜底
          // eslint-disable-next-line @next/next/no-img-element
          <img
            className="pc-hero-img"
            src={profile.heroSplash}
            alt=""
            decoding="async"
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setBgFailed(true)}
          />
        ) : null}
        <span className="pc-hero-shade" />
        <svg className="pc-hero-lines" viewBox="0 0 900 260" preserveAspectRatio="xMidYMid slice">
          <g fill="none" stroke="currentColor" strokeWidth="1">
            <circle cx="190" cy="135" r="96" />
            <circle cx="190" cy="135" r="152" />
            <circle cx="190" cy="135" r="214" />
            <path d="M-40 228 C 210 92, 440 76, 690 24" />
            <path d="M-70 272 C 230 132, 470 116, 760 52" />
          </g>
        </svg>
      </div>

      <div className="pc-hero-body">
        {user ? (
          <span className="pc-avatar">
            <UserAvatar user={user} className="pc-avatar-face" />
            <span className="pc-online-dot" aria-hidden="true" />
          </span>
        ) : (
          <span className="pc-avatar pc-avatar-guest">
            <UserRound size={44} aria-hidden="true" />
          </span>
        )}

        <div className="pc-hero-copy">
          {user ? (
            <>
              <div className="pc-name-row">
                <h1 className="pc-name">{displayName}</h1>
                <button
                  type="button"
                  className="pc-edit-name"
                  onClick={onEditNickname}
                  aria-label="编辑昵称"
                  title="编辑昵称"
                >
                  <Pencil size={17} aria-hidden="true" />
                </button>
              </div>
              <div className="pc-meta-row">
                <span className="pc-email">{maskEmail(user.email)}</span>
                <span className="pc-meta-sep" aria-hidden="true" />
                <span className={clsx('pc-sync-state', syncError && 'is-error')} title={syncTitle}>
                  {syncing ? (
                    <RefreshCw size={15} className="pc-spin" aria-hidden="true" />
                  ) : (
                    <Cloud size={15} aria-hidden="true" />
                  )}
                  {syncText}
                </span>
              </div>
              <div className="pc-hero-actions">
                <button type="button" className="pc-btn-hero" onClick={onAccount}>
                  <Settings size={16} aria-hidden="true" />
                  账号设置
                </button>
                <button type="button" className="pc-btn-hero-text" onClick={onSync} disabled={syncing}>
                  <RefreshCw size={15} className={syncing ? 'pc-spin' : ''} aria-hidden="true" />
                  立即同步
                </button>
              </div>
            </>
          ) : (
            <>
              <h1 className="pc-name">登录 / 注册</h1>
              <p className="pc-guest-sub">登录后，收藏、本局预定与消息可在设备间同步。</p>
              <div className="pc-hero-actions">
                <button type="button" className="pc-btn-hero" onClick={onLogin}>
                  <LogIn size={16} aria-hidden="true" />
                  登录 / 注册
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function ProfileStats({
  seasonSlug,
  favoriteCount,
  planCount,
  codeCount,
  unreadCount,
}: {
  seasonSlug: string;
  favoriteCount: number;
  planCount: number;
  codeCount: number;
  unreadCount: number;
}) {
  const seasonQuery = encodeURIComponent(seasonSlug);
  const stats: {
    key: string;
    label: string;
    icon: ReactNode;
    tone: string;
    href: string;
    value: ReactNode;
  }[] = [
    {
      key: 'favorites',
      label: '收藏阵容',
      icon: <Star size={20} aria-hidden="true" />,
      tone: 'gold',
      href: `/favorites?season=${seasonQuery}&tab=lineups`,
      value: favoriteCount,
    },
    {
      key: 'plans',
      label: '本局预定',
      icon: <Bookmark size={20} aria-hidden="true" />,
      tone: 'teal',
      href: `/favorites?season=${seasonQuery}&tab=plans`,
      value: (
        <>
          {planCount}
          <small> / {PROFILE_MAX_PLANS}</small>
        </>
      ),
    },
    {
      key: 'codes',
      label: '收藏阵容码',
      icon: <QrCode size={20} aria-hidden="true" />,
      tone: 'violet',
      href: `/favorites?season=${seasonQuery}&tab=codes`,
      value: codeCount,
    },
    {
      key: 'inbox',
      label: '未读消息',
      icon: <Bell size={20} aria-hidden="true" />,
      tone: 'coral',
      href: '/inbox',
      value: unreadCount > 99 ? '99+' : unreadCount,
    },
  ];

  return (
    <nav className="pc-stats" aria-label="个人数据入口">
      {stats.map((stat) => (
        <Link key={stat.key} href={stat.href} className="pc-stat">
          <span className={clsx('pc-stat-icon', `is-${stat.tone}`)}>{stat.icon}</span>
          <span className="pc-stat-label">{stat.label}</span>
          <span className="pc-stat-value">{stat.value}</span>
          <ChevronRight size={17} className="pc-stat-arrow" aria-hidden="true" />
        </Link>
      ))}
    </nav>
  );
}

function LogoutConfirmDialog({
  busy,
  onCancel,
  onConfirm,
}: {
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(true, dialogRef);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [busy, onCancel]);

  return (
    <div
      className="modal-backdrop pc-confirm-backdrop"
      role="presentation"
      onMouseDown={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        className="modal-card pc-confirm"
        role="dialog"
        aria-modal="true"
        aria-label="退出登录确认"
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <span className="pc-confirm-icon"><LogOut size={20} aria-hidden="true" /></span>
        <h2>退出登录？</h2>
        <p>退出后，本机上的收藏、本局预定与阵容码收藏仍会保留；下次登录可以继续同步。</p>
        <div className="pc-confirm-actions">
          <button type="button" className="btn" onClick={onCancel} disabled={busy} autoFocus>
            取消
          </button>
          <button type="button" className="btn pc-danger-btn" onClick={onConfirm} disabled={busy}>
            {busy ? '正在退出…' : '退出登录'}
          </button>
        </div>
      </div>
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="me-page profile-center pc-skeleton" aria-busy="true" aria-label="正在加载个人中心">
      <div className="pc-sk-profile">
        <div className="pc-sk-hero">
          <span className="pc-sk pc-sk-circle" />
          <div className="pc-sk-copy">
            <span className="pc-sk pc-sk-line" style={{ width: 170, height: 30 }} />
            <span className="pc-sk pc-sk-line" style={{ width: 230 }} />
            <span className="pc-sk pc-sk-line" style={{ width: 140, height: 36 }} />
          </div>
        </div>
        <div className="pc-sk-stats">
          {[0, 1, 2, 3].map((item) => (
            <div className="pc-sk-stat" key={item}>
              <span className="pc-sk pc-sk-tile" />
              <span className="pc-sk pc-sk-line" style={{ width: 66 }} />
              <span className="pc-sk pc-sk-line" style={{ width: 36, height: 24 }} />
            </div>
          ))}
        </div>
      </div>
      <div className="pc-main-grid">
        <div className="pc-card pc-sk-card">
          <span className="pc-sk pc-sk-line" style={{ width: 140, height: 22 }} />
          {[0, 1, 2].map((row) => (
            <div className="pc-sk-row" key={row}>
              <span className="pc-sk pc-sk-tile" />
              <span className="pc-sk pc-sk-line" style={{ width: '24%', height: 16 }} />
              <span className="pc-sk pc-sk-line" style={{ flex: 1, height: 34 }} />
              <span className="pc-sk pc-sk-line" style={{ width: 100, height: 34 }} />
            </div>
          ))}
        </div>
        <div className="pc-card pc-sk-card">
          <span className="pc-sk pc-sk-line" style={{ width: 120, height: 22 }} />
          {[0, 1].map((row) => (
            <span className="pc-sk pc-sk-plan" key={row} />
          ))}
          <span className="pc-sk pc-sk-button" />
        </div>
      </div>
      <div className="pc-sk pc-sk-bar" />
    </div>
  );
}
