import type { Metadata } from 'next';
import { RecommendWorkbench } from '@/components/recommend-workbench';
import { getSeason } from '@/lib/data';

export const metadata: Metadata = {
  title: '智能推荐',
  description: '选择英雄、装备或海克斯，比较阵容，锁定后查看本局出装和拿牌建议。',
};

export default async function RecommendPage({
  searchParams,
}: {
  searchParams: Promise<{ season?: string; plan?: string; lineup?: string; mode?: string }>;
}) {
  const params = await searchParams;
  const season = await getSeason(params.season);
  const planId = params.plan && season.lineups.some((lineup) => lineup.id === params.plan) ? params.plan : '';
  const lineupId = params.lineup && season.lineups.some((lineup) => lineup.id === params.lineup) ? params.lineup : '';
  const mode = params.mode === 'advanced' ? 'advanced' : params.mode === 'quick' ? 'quick' : '';
  const initialPlanMode = params.mode === 'plan';

  return (
    <RecommendWorkbench
      key={season.slug}
      season={{
        slug: season.slug,
        mode: season.mode,
        name: season.name,
        seasonCode: season.seasonCode,
        heroes: season.heroes,
        pool: season.pool,
        traits: season.traits,
        items: season.items,
        augments: season.augments,
        lineups: season.lineups,
      }}
      initialPlanId={planId}
      initialLineupId={lineupId}
      initialMode={mode}
      initialPlanMode={initialPlanMode}
    />
  );
}
