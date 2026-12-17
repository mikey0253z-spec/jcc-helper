import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { getNotices, getSeason } from '@/lib/data';
import { TIER_RANK, cleanText, formatTimeText, splashUrl } from '@/lib/display';
import { keyTraits } from '@/lib/lineup-search';
import { HomeHeroCarousel, type HeroSlide } from '@/components/home-hero-carousel';
import { HomeLineupTable, type HomeLineupRow } from '@/components/home-lineup-table';
import { HomeNotices, type HomeNoticeItem } from '@/components/home-notices';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ season?: string }>;
}) {
  const params = await searchParams;
  const season = await getSeason(params.season);
  const notices = await getNotices();
  const sortedLineups = season.lineups
    .slice()
    .sort((a, b) => (TIER_RANK[b.quality] || 0) - (TIER_RANK[a.quality] || 0) || b.sortId - a.sortId);

  const slides: HeroSlide[] = sortedLineups
    .map((lineup) => {
      const carryHero = season.heroes[lineup.carries[0]] || season.heroes[lineup.board[0]?.hero];
      if (!carryHero) return null;
      const splash = splashUrl(season, carryHero);
      if (!splash) return null;
      return {
        id: lineup.id,
        href: `/lineups/${season.slug}/${lineup.id}`,
        name: lineup.name || lineup.title,
        quality: lineup.quality,
        tagName: lineup.tagName || '官方攻略',
        splash,
        portrait: carryHero.pic,
        traits: keyTraits(lineup, season).slice(0, 3).map((row) => ({
          id: row.trait.id,
          name: row.trait.name,
          pic: row.trait.pic,
          count: row.count,
          color: row.color,
        })),
      };
    })
    .filter((slide): slide is HeroSlide => Boolean(slide))
    .slice(0, 5);

  const rows: HomeLineupRow[] = sortedLineups.map((lineup) => {
    const mainCarryId = lineup.carries[0] || lineup.board[0]?.hero || '';
    const carryUnit = lineup.board.find((unit) => unit.hero === mainCarryId);
    const itemIds = [...new Set([...(carryUnit?.items || []), ...lineup.carryMain, ...lineup.carryBackup])]
      .filter((id) => season.items[id])
      .slice(0, 3);
    const units = lineup.board
      .slice()
      .sort((a, b) => (season.heroes[a.hero]?.cost || 0) - (season.heroes[b.hero]?.cost || 0))
      .map((unit, index) => {
        const hero = season.heroes[unit.hero];
        if (!hero) return null;
        return {
          key: `${lineup.id}-${unit.hero}-${index}`,
          heroId: unit.hero,
          name: hero.name,
          pic: hero.pic,
          cost: hero.cost,
          isCarry: lineup.carries.includes(unit.hero),
        };
      })
      .filter((unit): unit is NonNullable<typeof unit> => Boolean(unit));
    return {
      id: lineup.id,
      name: lineup.name || lineup.title,
      quality: lineup.quality,
      tag: lineup.tag,
      tagName: lineup.tagName || '',
      time: lineup.time || '',
      href: `/lineups/${season.slug}/${lineup.id}`,
      traits: keyTraits(lineup, season).slice(0, 3).map((row) => ({
        id: row.trait.id,
        name: row.trait.name,
        count: row.count,
      })),
      units,
      items: itemIds.map((id) => ({
        id,
        name: season.items[id].name,
        pic: season.items[id].pic,
      })),
    };
  });

  const latestNotices: HomeNoticeItem[] = notices.items.slice(0, 4).map((notice) => {
    const date = formatTimeText(notice.publishedAt || notice.timeText);
    const summary = cleanText(notice.summary || '')
      .replace(/\s+/g, ' ')
      .replace(/^(亲爱的弈士|各位弈士|弈士们)[：:]\s*/, '')
      .trim();
    return {
      id: notice.id,
      title: notice.title.replace(/^《金铲铲之战》\s*/, ''),
      summary: summary.length > 24 ? `${summary.slice(0, 24)}…` : summary,
      category: notice.category,
      date: date.slice(5).replace('-', '/'),
    };
  });
  const quickLinks = [
    { label: '英雄', count: season.pool.length, href: `/codex/heroes?season=${season.slug}` },
    { label: '装备合成', count: Object.keys(season.items).length, href: `/codex/items?season=${season.slug}` },
    { label: '羁绊', count: Object.keys(season.traits).length, href: `/codex/traits?season=${season.slug}` },
    { label: '海克斯', count: Object.keys(season.augments).length, href: `/codex/hexes?season=${season.slug}` },
    {
      label: '热门阵容码',
      count: season.lineups.filter((lineup) => lineup.shareCode).length,
      href: `/codes?season=${season.slug}`,
    },
  ];

  return (
    <div className="home-page home-v2">
      <div className="home-top-grid">
        <HomeHeroCarousel slides={slides} />

        <HomeNotices notices={latestNotices} />
      </div>

      <HomeLineupTable seasonSlug={season.slug} rows={rows} total={season.lineups.length} />

      <nav className="home-quick-links" aria-label="快捷入口">
        {quickLinks.map((link) => (
          <Link key={link.label} href={link.href} className="home-quick-link">
            <span className="home-quick-name">{link.label}</span>
            <span className="home-quick-count">{link.count}</span>
            <ChevronRight size={16} className="home-quick-arrow" aria-hidden="true" />
          </Link>
        ))}
      </nav>
    </div>
  );
}
