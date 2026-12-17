import type { Metadata } from 'next';
import { CodexScreen, type CodexTabKey } from '@/components/codex-screen';
import { getHeroUnlocks, getSeason } from '@/lib/data';

export const metadata: Metadata = {
  title: '英雄与图鉴',
  description: '腾讯官方英雄、装备、羁绊与海克斯图鉴，含属性、技能、合成公式与效果说明。',
};

const TABS: CodexTabKey[] = ['champions', 'items', 'traits', 'augments'];

export default async function CodexPage({
  searchParams,
}: {
  searchParams: Promise<{ season?: string; tab?: string; focus?: string }>;
}) {
  const params = await searchParams;
  const season = await getSeason(params.season);
  const tab = TABS.includes(params.tab as CodexTabKey) ? (params.tab as CodexTabKey) : 'champions';
  const heroUnlocks = tab === 'champions' ? await getHeroUnlocks(season.slug) : null;
  return (
    <CodexScreen season={season} tab={tab} focus={params.focus || ''} heroUnlocks={heroUnlocks} />
  );
}
