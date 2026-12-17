import type { Metadata } from 'next';
import { LineupExplorer } from '@/components/lineup-explorer';
import { getSeason } from '@/lib/data';
import { gameVersionText } from '@/lib/display';

export const metadata: Metadata = {
  title: '官方阵容库',
  description: '腾讯《金铲铲之战》官方阵容库：按评级、标签、羁绊与关键词筛选，支持拼音首字母搜索。',
};

type QueryValue = string | string[] | undefined;

function firstValue(value: QueryValue): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export default async function LineupsPage({
  searchParams,
}: {
  searchParams: Promise<{
    season?: QueryValue;
    q?: QueryValue;
    tier?: QueryValue;
    tag?: QueryValue;
    trait?: QueryValue;
    code?: QueryValue;
    sort?: QueryValue;
  }>;
}) {
  const params = await searchParams;
  const season = await getSeason(firstValue(params.season));
  const sTier = season.lineups.filter((lineup) => lineup.quality === 'S').length;
  const codeCount = season.lineups.filter((lineup) => lineup.shareCode).length;

  const initialQuery = firstValue(params.q);
  const initialTier = firstValue(params.tier) || 'all';
  const initialTag = firstValue(params.tag) || 'all';
  const initialTrait = firstValue(params.trait) || null;
  const codeRaw = firstValue(params.code).toLowerCase();
  const initialHasCode = codeRaw === '1' || codeRaw === 'true';
  const initialSort = firstValue(params.sort) === 'recent' ? ('recent' as const) : ('default' as const);

  return (
    <div className="lineups-page">
      <LineupExplorer
        season={season}
        initialQuery={initialQuery}
        initialTier={initialTier}
        initialTag={initialTag}
        initialTrait={initialTrait}
        initialHasCode={initialHasCode}
        initialSort={initialSort}
        heading={{
          title: '官方阵容库',
          subtitle: `${season.seasonCode} ${season.name} · ${gameVersionText(season.version)} · 腾讯官方资料库 ${season.lineups.length} 套阵容 · ${sTier} 套 S 级 · ${codeCount} 个官方阵容码。每套保留官方评级、站位、出装与运营原文。`,
        }}
      />
    </div>
  );
}
