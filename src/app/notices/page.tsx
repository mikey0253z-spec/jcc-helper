import type { Metadata } from 'next';
import Link from 'next/link';
import clsx from 'clsx';
import { NoticesExplorer } from '@/components/notices-explorer';
import { PatchesExplorer } from '@/components/patches-explorer';
import { getNotices, getSeason } from '@/lib/data';
import { extractPatchNotes } from '@/lib/patch-notes';

export const metadata: Metadata = {
  title: '官方公告',
  description:
    '《金铲铲之战》官方版本更新、热修、停服维护与活动公告，并提供基于官方公告的版本解读，保留原文链接。',
};

type OfficialTab = 'notices' | 'patches';

export default async function NoticesPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; tab?: string; season?: string }>;
}) {
  const params = await searchParams;
  const tab: OfficialTab = params.tab === 'patches' ? 'patches' : 'notices';
  const [season, data] = await Promise.all([getSeason(params.season), getNotices()]);
  const digest = extractPatchNotes(data, season);
  const validId =
    tab === 'notices' && params.id && data.items.some((item) => item.id === params.id) ? params.id : '';
  const seasonSlug = params.season && season.slug === params.season ? season.slug : '';

  const noticesQuery = new URLSearchParams();
  if (seasonSlug) noticesQuery.set('season', seasonSlug);
  if (validId) noticesQuery.set('id', validId);
  const noticesHref = noticesQuery.size ? `/notices?${noticesQuery.toString()}` : '/notices';

  const patchesQuery = new URLSearchParams();
  if (seasonSlug) patchesQuery.set('season', seasonSlug);
  patchesQuery.set('tab', 'patches');
  const patchesHref = `/notices?${patchesQuery.toString()}`;

  const clientData = {
    ...data,
    items: data.items.map((item) => ({ ...item, html: '' })),
  };

  return (
    <div className="notices-page official-updates-page">
      <div className="page-head official-updates-head">
        <div>
          <h1>官方公告</h1>
          <div className="segmented segmented-sm official-updates-tabs" role="tablist" aria-label="官方公告与版本解读">
            <Link
              id="official-tab-notices"
              href={noticesHref}
              role="tab"
              aria-selected={tab === 'notices'}
              className={clsx(tab === 'notices' && 'is-on')}
              scroll={false}
            >
              公告 <em>{data.items.length}</em>
            </Link>
            <Link
              id="official-tab-patches"
              href={patchesHref}
              role="tab"
              aria-selected={tab === 'patches'}
              className={clsx(tab === 'patches' && 'is-on')}
              scroll={false}
            >
              版本解读 <em>{digest.stats.total}</em>
            </Link>
          </div>
          <p>
            官方公告同步官网并保留原文链接；版本解读基于公告提取可确认调整并关联官方阵容库，不代表强度结论。
          </p>
        </div>
      </div>

      {tab === 'patches' ? (
        <div id="official-panel-patches" role="tabpanel" aria-labelledby="official-tab-patches">
          <PatchesExplorer
            entries={digest.entries}
            stats={digest.stats}
            seasonSlug={season.slug}
            seasonLabel={`${season.seasonCode} ${season.name}`}
          />
        </div>
      ) : (
        <div id="official-panel-notices" role="tabpanel" aria-labelledby="official-tab-notices">
          <NoticesExplorer data={clientData} initialId={validId} seasonVersion={season.version} />
        </div>
      )}
    </div>
  );
}
