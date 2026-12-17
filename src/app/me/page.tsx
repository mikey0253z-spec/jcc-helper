import type { Metadata } from 'next';
import { AccountCenter } from '@/components/account-center';
import { MeExtras } from '@/components/me-extras';
import { getSeasonsIndex } from '@/lib/data';

export const metadata: Metadata = {
  title: '我的',
  description: '账号、收藏、预算阵容、消息与官方数据入口。',
};

export default async function MePage() {
  const index = await getSeasonsIndex();
  const current = index.seasons.find((season) => season.slug === index.currentSeasonId) || index.seasons[0];
  return (
    <div className="me-page">
      <AccountCenter />
      <MeExtras
        seasonSlug={current.slug}
        seasonCode={current.seasonCode}
        seasonName={current.name}
        version={current.version}
        fetchedAt={current.fetchedAt}
      />
    </div>
  );
}
