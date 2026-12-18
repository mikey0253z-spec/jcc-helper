import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import './styles/home.css';
import './styles/lineups.css';
import './styles/codex.css';
import './styles/recommend.css';
import './styles/community.css';
import './styles/clean.css';
import './styles/theme.css';
import './styles/shell.css';
import './styles/upgrade.css';
import './styles/redesign.css';
import './styles/unified.css';
import './styles/hero-unlock.css';
import './styles/persist.css';
import './styles/compare.css';
import './styles/patches.css';
import './styles/battle-mode.css';
import './styles/recommend-v2.css';
import './styles/round2.css';
import './styles/site-account.css';
import './styles/site-nav-app.css';
import './styles/profile-center.css';
import './styles/codes-redesign.css';
import './styles/center-v3.css';
import { AppProviders } from '@/components/providers';
import { AuthUiProvider } from '@/components/auth-ui';
import { AppShell } from '@/components/app-shell';
import { PwaRegister } from '@/components/pwa-register';
import { getSeasonsIndex } from '@/lib/data';

export const metadata: Metadata = {
  title: {
    default: '铲奕局 · 金铲铲作战台',
    template: '%s · 铲奕局',
  },
  description:
    '铲奕局是玩家自制的《金铲铲之战》非官方作战工具：腾讯官方阵容库、英雄/装备/羁绊/海克斯图鉴、智能推荐与作战卡、官方公告。',
  applicationName: '铲奕局',
  keywords: ['金铲铲之战', '阵容', '图鉴', '智能推荐', '铲奕局'],
  openGraph: {
    title: '铲奕局 · 金铲铲作战台',
    description:
      '铲奕局是玩家自制的《金铲铲之战》非官方作战工具：腾讯官方阵容库、英雄/装备/羁绊/海克斯图鉴、智能推荐与作战卡、官方公告。',
    siteName: '铲奕局',
    locale: 'zh_CN',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
  },
  robots: { index: true, follow: true },
  appleWebApp: { capable: true, title: '铲奕局', statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#f6f8fb',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const index = await getSeasonsIndex();
  return (
    <html lang="zh-CN" data-theme="light" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('yice-theme');document.documentElement.dataset.theme=t==='dark'?'dark':'light';}catch(e){document.documentElement.dataset.theme='light';}})();`,
          }}
        />
      </head>
      <body>
        <AppProviders>
          <AuthUiProvider>
            <AppShell index={index}>{children}</AppShell>
            <PwaRegister />
          </AuthUiProvider>
        </AppProviders>
      </body>
    </html>
  );
}
