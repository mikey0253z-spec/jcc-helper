import type { Metadata } from 'next';
import { ProfileCenter } from '@/components/profile-center';
import { getSeason } from '@/lib/data';
import { buildOfficialCodes } from '@/lib/official-code-server';
import { buildProfileSeason } from '@/lib/profile';

export const metadata: Metadata = {
  title: '个人中心',
  description: '个人资料、收藏、本局预定、收藏的阵容码、消息与账号设置。',
};

export default async function MePage({
  searchParams,
}: {
  searchParams: Promise<{ season?: string }>;
}) {
  const params = await searchParams;
  const season = await getSeason(params.season);
  const profile = buildProfileSeason(season);
  const initialCodes = buildOfficialCodes(season);
  return <ProfileCenter key={season.slug} profile={profile} initialCodes={initialCodes} />;
}
