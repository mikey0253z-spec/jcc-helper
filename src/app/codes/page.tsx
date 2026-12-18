import type { Metadata } from 'next';
import { OfficialCodes, type CodeSort } from '@/components/codes-explorer';
import { getSeason, getSeasonsIndex } from '@/lib/data';
import { buildOfficialCodes } from '@/lib/official-code-server';
import { pickSeasonBannerHero } from '@/lib/profile';

export const metadata: Metadata = {
  title: '热门阵容码',
  description: '腾讯官方攻略提供的金铲铲掌盟阵容码，一键复制到掌上英雄联盟 App 查看并应用，并查看玩家五档评价。',
};

export const dynamic = 'force-dynamic';

export default async function CodesPage({
  searchParams,
}: {
  searchParams: Promise<{
    season?: string;
    q?: string;
    tier?: string;
    fav?: string;
    sort?: string;
  }>;
}) {
  const params = await searchParams;
  const [season, index] = await Promise.all([getSeason(params.season), getSeasonsIndex()]);
  const initialCodes = buildOfficialCodes(season);
  const banner = pickSeasonBannerHero(season);

  const codeTiers = new Set(initialCodes.map((code) => code.tier));
  const tierParam = String(params.tier || '').toUpperCase();
  const initialTier = codeTiers.has(tierParam) ? tierParam : 'all';
  const initialSort: CodeSort =
    params.sort === 'votes' || params.sort === 'tier' || params.sort === 'updated'
      ? params.sort
      : 'overall';

  return (
    <div className="codes-page codes-redesign">
      <OfficialCodes
        key={season.slug}
        seasonSlug={season.slug}
        initialCodes={initialCodes}
        heroSplash={banner.splash}
        seasons={index.seasons.map((item) => ({
          slug: item.slug,
          name: item.name,
          seasonCode: item.seasonCode,
        }))}
        initialQuery={typeof params.q === 'string' ? params.q.slice(0, 80) : ''}
        initialTier={initialTier}
        initialFavoriteOnly={params.fav === '1'}
        initialSort={initialSort}
      />
    </div>
  );
}
