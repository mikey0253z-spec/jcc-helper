'use client';

import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import clsx from 'clsx';
import {
  Bell,
  BookOpen,
  ChevronDown,
  Home,
  Layers3,
  Menu,
  QrCode,
  Search,
  Shield,
  Smartphone,
  Sparkles,
  Star,
  Swords,
  User,
  X,
} from 'lucide-react';
import type { SeasonsIndex } from '@/lib/types';
import { CommandPalette } from './command-palette';
import { SeasonSwitcher, SeasonSwitcherFallback } from './season-switcher';
import { SeasonBar } from './season-bar';
import { ThemeToggle } from './theme-toggle';
import { TooltipLayer } from './tooltip-layer';
import { CompareDock } from './compare-dock';
import { useUserData } from './providers';
import { useAuthUi } from './auth-ui';
import { UserAvatar } from './user-avatar';

interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
}

const TOPNAV_PRIMARY: { href: string; label: string }[] = [
  { href: '/', label: '首页' },
  { href: '/lineups', label: '阵容库' },
  { href: '/recommend', label: '智能推荐' },
  { href: '/codes', label: '阵容码' },
];

const CODEX_NAV: NavItem[] = [
  { href: '/codex/items', label: '装备合成', icon: <Shield size={16} /> },
  { href: '/codex/heroes', label: '英雄', icon: <Swords size={16} /> },
  { href: '/codex/traits', label: '羁绊', icon: <Sparkles size={16} /> },
  { href: '/codex/hexes', label: '海克斯', icon: <BookOpen size={16} /> },
];

const MOBILE_TABS: NavItem[] = [
  { href: '/', label: '首页', icon: <Home size={19} /> },
  { href: '/lineups', label: '阵容', icon: <Layers3 size={19} /> },
  { href: '/recommend', label: '推荐', icon: <Sparkles size={19} /> },
  { href: '/codes', label: '阵容码', icon: <QrCode size={19} /> },
  { href: '/me', label: '我的', icon: <User size={19} /> },
];

const MOBILE_QUICK_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: '更多',
    items: [
      { href: '/notices', label: '官方公告', icon: <Bell size={18} /> },
      { href: '/favorites', label: '我的收藏', icon: <Star size={18} /> },
    ],
  },
  {
    title: '图鉴',
    items: CODEX_NAV,
  },
];

const PERSONAL_AREA_PATHS = ['/favorites', '/inbox', '/feedback', '/privacy'];

function isNavActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/';
  if (href === '/me') {
    return pathname === '/me' || pathname.startsWith('/me/') || PERSONAL_AREA_PATHS.includes(pathname);
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

function mobilePageTitle(pathname: string): string {
  if (pathname === '/') return '铲奕局';
  if (pathname === '/lineups') return '官方阵容库';
  if (pathname.startsWith('/lineups/')) return '阵容详情';
  if (pathname === '/recommend') return '智能推荐';
  if (pathname === '/codes') return '热门阵容码';
  if (pathname === '/compare') return '阵容对比';
  if (pathname === '/notices') return '官方公告';
  if (pathname === '/favorites') return '我的收藏';
  if (pathname === '/me') return '我的';
  if (pathname === '/inbox') return '消息中心';
  if (pathname === '/feedback') return '意见反馈';
  if (pathname === '/privacy') return '隐私说明';
  if (pathname.startsWith('/codex/')) {
    const tab = pathname.split('/')[2];
    if (tab === 'items') return '装备合成';
    if (tab === 'heroes') return '英雄';
    if (tab === 'traits') return '羁绊';
    if (tab === 'hexes') return '海克斯';
  }
  if (pathname.startsWith('/codex')) return '图鉴';
  return '铲奕局';
}

function Brand({ small = false }: { small?: boolean }) {
  return (
    <Link href="/" className={clsx('brand', small && 'brand-small')} aria-label="铲奕局首页">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className="brand-logo brand-logo-light"
        src="/brand/chanyiju.svg"
        alt=""
        width={356}
        height={100}
        draggable={false}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className="brand-logo brand-logo-dark"
        src="/brand/chanyiju-dark.svg"
        alt=""
        width={356}
        height={100}
        draggable={false}
      />
    </Link>
  );
}

function TopNavLink({ href, label }: { href: string; label: string }) {
  const pathname = usePathname();
  const active = isNavActive(pathname, href);
  return (
    <Link
      href={href}
      className={clsx('topnav-link', active && 'is-active')}
      aria-current={active ? 'page' : undefined}
    >
      {label}
    </Link>
  );
}

function MobileTab({ item }: { item: NavItem }) {
  const pathname = usePathname();
  const active = isNavActive(pathname, item.href);
  return (
    <Link href={item.href} className={clsx('mobile-tab', active && 'is-active')} aria-current={active ? 'page' : undefined}>
      {item.icon}
      <span>{item.label}</span>
    </Link>
  );
}

export function AppShell({
  children,
  index,
}: {
  children: ReactNode;
  index: SeasonsIndex;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { unreadCount, user, authLoading } = useUserData();
  const { openLogin } = useAuthUi();
  const isMe = pathname === '/me';
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [codexOpen, setCodexOpen] = useState(false);
  const codexRef = useRef<HTMLDivElement>(null);
  const isHome = pathname === '/';
  const currentMeta =
    index.seasons.find((season) => season.slug === index.currentSeasonId) || index.seasons[0];

  useEffect(() => {
    setMenuOpen(false);
    setCodexOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!codexOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (!codexRef.current?.contains(event.target as Node)) setCodexOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setCodexOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [codexOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [menuOpen]);

  useEffect(() => {
    // iPadOS Safari 只对鼠标可聚焦或原生可点击的节点补发 click；
    // 依赖整行委托跳转的 [data-href] 容器必须带 tabIndex={0}，否则触摸空白区、头像、徽章不会产生 click。
    const onCardClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as Element | null;
      // [data-tip] 元素在移动端轻触时用于查看英雄/装备信息，不触发整行跳转
      if (!target || target.closest('button, a, input, textarea, select, [role="button"], [data-no-card-nav], [data-tip]')) return;
      const card = target.closest('[data-href]');
      if (!card) return;
      const href = card.getAttribute('data-href');
      if (href) router.push(href);
    };
    const onCardKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter') return;
      const target = event.target as Element | null;
      if (!target || target.closest('button, a, input, textarea, select, [data-tip]')) return;
      const href = target.closest('[data-href]')?.getAttribute('data-href');
      if (href) router.push(href);
    };
    document.addEventListener('click', onCardClick);
    document.addEventListener('keydown', onCardKey);
    return () => {
      document.removeEventListener('click', onCardClick);
      document.removeEventListener('keydown', onCardKey);
    };
  }, [router]);

  return (
    <div className="app-shell">
      <header className="site-topnav">
        <div className="site-topnav-inner">
          <Brand />
          <nav className="topnav-links" aria-label="主导航">
            {TOPNAV_PRIMARY.map((item) => (
              <TopNavLink key={item.href} href={item.href} label={item.label} />
            ))}
            <div className="topnav-dropdown-wrap" ref={codexRef}>
              <button
                type="button"
                className={clsx('topnav-link topnav-dropdown-btn', pathname.startsWith('/codex') && 'is-active')}
                aria-haspopup="true"
                aria-expanded={codexOpen}
                onClick={() => setCodexOpen((open) => !open)}
              >
                游戏图鉴 <ChevronDown size={14} aria-hidden="true" />
              </button>
              {codexOpen ? (
                <div className="topnav-dropdown" role="menu" aria-label="游戏图鉴">
                  {CODEX_NAV.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      role="menuitem"
                      className={clsx('topnav-dropdown-item', isNavActive(pathname, item.href) && 'is-active')}
                      onClick={() => setCodexOpen(false)}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
            <TopNavLink href="/notices" label="官方公告" />
          </nav>
          <div className="topnav-actions">
            <button
              type="button"
              className="topnav-search"
              onClick={() => setPaletteOpen(true)}
              aria-label="全站搜索，快捷键 Ctrl+K"
              title="搜索阵容、英雄、装备（Ctrl+K）"
            >
              <Search size={16} aria-hidden="true" />
              <span className="topnav-search-text">搜索阵容、英雄或装备</span>
              <kbd>Ctrl K</kbd>
            </button>
            <Link
              href="/favorites"
              className={clsx('topnav-fav', isNavActive(pathname, '/favorites') && 'is-active')}
              title="我的收藏"
            >
              <Star size={17} aria-hidden="true" />
              <span>我的收藏</span>
            </Link>
            <a
              href="/downloads/chanyiju-android-latest.apk"
              download
              className="topnav-app-download"
              aria-label="下载安卓 App"
              title="下载安卓 App"
            >
              <Smartphone size={15} aria-hidden="true" />
              <span>下载 App</span>
            </a>
            <ThemeToggle />
            <Link href="/inbox" className="topnav-bell" aria-label="站内消息" title="站内消息">
              <Bell size={18} />
              {unreadCount > 0 ? <i>{unreadCount > 99 ? '99+' : unreadCount}</i> : null}
            </Link>
            {user ? (
              <Link
                href="/me"
                className={clsx('topnav-account topnav-account-icon', isMe && 'is-current')}
                title="个人中心"
                aria-label="个人中心"
                aria-current={isMe ? 'page' : undefined}
              >
                <UserAvatar user={user} className="topnav-account-avatar" />
              </Link>
            ) : (
              <button
                type="button"
                className="topnav-account is-guest"
                onClick={openLogin}
                disabled={authLoading}
              >
                {authLoading ? '…' : '登录 / 注册'}
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="app-main" id="main-content">
        <header className={clsx('topbar', 'has-account', isHome && 'is-home')}>
          <div className="topbar-left">
            <button
              type="button"
              className="topbar-icon-btn topbar-menu-btn"
              onClick={() => setMenuOpen(true)}
              aria-label="打开导航菜单"
            >
              <Menu size={20} />
            </button>
            {isHome ? (
              <div className="topbar-brand-mobile">
                <Brand small />
              </div>
            ) : (
              <span className="topbar-page-title">{mobilePageTitle(pathname)}</span>
            )}
          </div>
          <div className="topbar-actions">
            <Suspense fallback={<SeasonSwitcherFallback />}>
              <SeasonSwitcher seasons={index.seasons} currentSeasonId={index.currentSeasonId} />
            </Suspense>
            {isHome ? (
              <a
                href="/downloads/chanyiju-android-latest.apk"
                download
                className="topbar-icon-btn topbar-app-download"
                aria-label="下载安卓 App"
                title="下载安卓 App"
              >
                <Smartphone size={17} aria-hidden="true" />
              </a>
            ) : null}
            <ThemeToggle />
            <Link href="/inbox" className="topbar-icon-btn topbar-inbox" aria-label="站内消息" title="站内消息">
              <Bell size={17} />
              {unreadCount > 0 ? <i>{unreadCount > 99 ? '99+' : unreadCount}</i> : null}
            </Link>
            {user ? (
              <Link
                href="/me"
                className={clsx('topbar-icon-btn topbar-account topbar-account-user', isMe && 'is-current')}
                aria-label="个人中心"
                title="个人中心"
                aria-current={isMe ? 'page' : undefined}
              >
                <UserAvatar user={user} className="topnav-account-avatar topbar-account-avatar" />
              </Link>
            ) : (
              <button
                type="button"
                className="topbar-icon-btn topbar-account topbar-account-guest"
                aria-label="登录 / 注册"
                title="登录 / 注册"
                onClick={openLogin}
                disabled={authLoading}
              >
                <User size={17} />
              </button>
            )}
          </div>
        </header>

        <Suspense fallback={<div className="season-bar season-bar-fallback" aria-hidden="true" />}>
          <SeasonBar
            seasons={index.seasons}
            currentSeasonId={index.currentSeasonId}
            isHome={isHome}
          />
        </Suspense>

        <main className="page-content">{children}</main>

        <footer className="site-footer">
          <p className="site-footer-note">
            铲奕局 · 非官方玩家工具，与腾讯及《金铲铲之战》官方无关。游戏数据与素材权利归原权利方所有。
          </p>
          <div className="site-footer-links">
            <span className="site-footer-label">数据来源</span>
            <a href="https://jcc.qq.com/" target="_blank" rel="noopener noreferrer">腾讯官方资料库</a>
            <a href="/downloads/chanyiju-android-latest.apk" download>安卓 App</a>
            <Link href="/feedback">意见反馈</Link>
            <Link href="/privacy">隐私说明</Link>
          </div>
        </footer>
      </div>

      <nav className="mobile-tabs" aria-label="移动端主导航">
        {MOBILE_TABS.map((item) => (
          <MobileTab key={item.href} item={item} />
        ))}
      </nav>

      {menuOpen ? (
        <div className="mobile-menu-backdrop" role="presentation" onMouseDown={() => setMenuOpen(false)}>
          <div className="mobile-menu mobile-quick-menu" role="dialog" aria-modal="true" aria-label="更多导航" onMouseDown={(event) => event.stopPropagation()}>
            <div className="mobile-menu-head">
              <span className="mobile-quick-title">更多导航</span>
              <button type="button" className="topbar-icon-btn" onClick={() => setMenuOpen(false)} aria-label="关闭导航菜单">
                <X size={20} />
              </button>
            </div>
            <div className="mobile-quick-groups">
              {MOBILE_QUICK_GROUPS.map((group) => (
                <section className="mobile-quick-group" key={group.title}>
                  <h3>{group.title}</h3>
                  <div className="mobile-quick-grid">
                    {group.items.map((item) => {
                      const active = isNavActive(pathname, item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          className={clsx('mobile-quick-link', active && 'is-active')}
                          onClick={() => setMenuOpen(false)}
                        >
                          {item.icon}
                          <span>{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <TooltipLayer fallbackSeason={currentMeta.slug} />

      <CompareDock
        currentSeasonId={index.currentSeasonId}
        seasons={index.seasons.map((season) => ({
          slug: season.slug,
          seasonCode: season.seasonCode,
          name: season.name,
        }))}
      />

      <Suspense fallback={null}>
        <CommandPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          initialSeasonId={currentMeta.slug}
          seasons={index.seasons.map((season) => ({
            slug: season.slug,
            seasonCode: season.seasonCode,
            name: season.name,
          }))}
        />
      </Suspense>
    </div>
  );
}
