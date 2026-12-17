import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CodexScreen, type CodexTabKey } from '@/components/codex-screen';
import { getHeroUnlocks, getSeason } from '@/lib/data';

const SLUGS: Record<string, { tab: CodexTabKey; title: string }> = {
  heroes: { tab: 'champions', title: '英雄' },
  items: { tab: 'items', title: '装备合成' },
  traits: { tab: 'traits', title: '羁绊' },
  hexes: { tab: 'augments', title: '海克斯' },
};

type Params = { tab: string };
type QueryValue = string | string[] | undefined;

function firstValue(value: QueryValue): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const { tab } = await params;
  const meta = SLUGS[tab];
  return meta
    ? { title: `${meta.title} · 图鉴`, description: `腾讯官方金铲铲之战${meta.title}数据，图标与原文全部来自官方资料库。` }
    : {};
}

export default async function CodexSlugPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<{
    season?: QueryValue;
    focus?: QueryValue;
    q?: QueryValue;
    cost?: QueryValue;
    itemType?: QueryValue;
    itemView?: QueryValue;
    augmentLevel?: QueryValue;
    onlyRecommended?: QueryValue;
    unlock?: QueryValue;
  }>;
}) {
  const [{ tab: slug }, query] = await Promise.all([params, searchParams]);
  const meta = SLUGS[slug];
  if (!meta) notFound();
  const season = await getSeason(firstValue(query.season));
  const tab = meta.tab;

  const heroUnlocks = tab === 'champions' ? await getHeroUnlocks(season.slug) : null;
  const initialQuery = firstValue(query.q);
  const costRaw = Number(firstValue(query.cost));
  const validHeroCosts = new Set(
    season.pool
      .map((id) => {
        const override = heroUnlocks?.heroes[id]?.cost;
        return typeof override === 'number' && Number.isFinite(override) && override >= 1
          ? override
          : season.heroes[id]?.cost;
      })
      .filter((cost): cost is number => typeof cost === 'number' && cost >= 1),
  );
  const initialCost =
    tab === 'champions' && Number.isInteger(costRaw) && validHeroCosts.has(costRaw) ? costRaw : 0;
  const initialItemType = tab === 'items' ? firstValue(query.itemType) || 'all' : 'all';
  const initialItemView =
    tab === 'items' && firstValue(query.itemView) === 'list' ? 'list' : 'matrix';
  const augmentRaw = Number(firstValue(query.augmentLevel));
  const initialAugmentLevel =
    tab === 'augments' && Number.isInteger(augmentRaw) && augmentRaw >= 1 && augmentRaw <= 3
      ? augmentRaw
      : 0;
  const onlyRecommendedRaw = firstValue(query.onlyRecommended).toLowerCase();
  const initialOnlyRecommended =
    tab === 'augments' &&
    (onlyRecommendedRaw === '1' || onlyRecommendedRaw === 'true' || onlyRecommendedRaw === 'on');
  const unlockRaw = firstValue(query.unlock).toLowerCase();
  const initialUnlockOnly =
    tab === 'champions' && (unlockRaw === '1' || unlockRaw === 'true' || unlockRaw === 'on');

  return (
    <CodexScreen
      season={season}
      tab={tab}
      focus={firstValue(query.focus)}
      initialQuery={initialQuery}
      initialCost={initialCost}
      initialItemType={initialItemType}
      initialItemView={initialItemView}
      initialAugmentLevel={initialAugmentLevel}
      initialOnlyRecommended={initialOnlyRecommended}
      initialUnlockOnly={initialUnlockOnly}
      heroUnlocks={heroUnlocks}
    />
  );
}
