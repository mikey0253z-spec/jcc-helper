import type { Metadata } from 'next';
import { FavoritesView } from '@/components/favorites-view';
import { getSeason } from '@/lib/data';
import { buildOfficialCodes } from '@/lib/official-code-server';
import { pickSeasonBannerHero } from '@/lib/profile';

export const metadata: Metadata = {
  title: '我的收藏',
  description: '收藏的官方阵容、本局预定阵容与官方阵容码。',
};

export default async function FavoritesPage({
  searchParams,
}: {
  searchParams: Promise<{ season?: string; tab?: string }>;
}) {
  const params = await searchParams;
  const season = await getSeason(params.season);
  const initialCodes = buildOfficialCodes(season);
  const heroSplash = pickSeasonBannerHero(season).splash;
  const initialTab =
    params.tab === 'plans' || params.tab === 'codes' || params.tab === 'lineups' ? params.tab : 'lineups';
  return <FavoritesView season={season} initialCodes={initialCodes} initialTab={initialTab} heroSplash={heroSplash} />;
}
