import type { Metadata } from 'next';
import { OfficialCodes } from '@/components/official-codes';
import { getSeason } from '@/lib/data';
import { buildOfficialCodes } from '@/lib/official-code-server';

export const metadata: Metadata = {
  title: '热门阵容码',
  description: '腾讯官方攻略提供的金铲铲阵容码，一键复制到游戏内导入，并查看玩家五档评价。',
};

export const dynamic = 'force-dynamic';

export default async function CodesPage({
  searchParams,
}: {
  searchParams: Promise<{ season?: string }>;
}) {
  const params = await searchParams;
  const season = await getSeason(params.season);
  const initialCodes = buildOfficialCodes(season);

  return (
    <div className="codes-page">
      <div className="page-head">
        <div>
          <h1>热门阵容码</h1>
          <p>
            {season.seasonCode} {season.name} 官方攻略中带有阵容码的 {initialCodes.length} 套阵容。复制后到游戏内「阵容 → 导入」使用；投票为本站玩家评价。
          </p>
        </div>
      </div>
      <OfficialCodes seasonSlug={season.slug} initialCodes={initialCodes} />
    </div>
  );
}
