import type { Lineup, SeasonData } from './types';
import { keyTraits } from './lineup-search';
import { splashUrl } from './display';

/** 个人中心使用的紧凑阵容数据：只包含收藏行与预定卡片会渲染的字段。 */
export interface ProfileTrait {
  id: string;
  name: string;
  count: number;
}

export interface ProfileUnit {
  key: string;
  heroId: string;
  name: string;
  pic: string;
  cost: number;
  isCarry: boolean;
}

export interface ProfileItem {
  id: string;
  name: string;
  pic: string;
}

export interface ProfileLineup {
  id: string;
  name: string;
  quality: string;
  tagName: string;
  seasonSlug: string;
  href: string;
  traits: ProfileTrait[];
  units: ProfileUnit[];
  items: ProfileItem[];
  splash: string;
}

export interface ProfileSeasonPayload {
  slug: string;
  name: string;
  seasonCode: string;
  version: string;
  fetchedAt: string;
  lineups: ProfileLineup[];
  heroSplash: string;
  heroPortrait: string;
}

/** 主 C 三件推荐装备：官方棋盘装备 + 主 C 出装（与首页阵容表同一口径）。 */
export function carryItemIds(lineup: Lineup, season: Pick<SeasonData, 'heroes' | 'items'>): string[] {
  const mainCarryId = lineup.carries[0] || lineup.board[0]?.hero || '';
  const carryUnit = lineup.board.find((unit) => unit.hero === mainCarryId);
  return [...new Set([...(carryUnit?.items || []), ...lineup.carryMain, ...lineup.carryBackup])]
    .filter((id) => season.items[id])
    .slice(0, 3);
}

export function buildProfileLineup(season: SeasonData, lineup: Lineup): ProfileLineup {
  const mainCarryId = lineup.carries[0] || lineup.board[0]?.hero || '';
  const carryHero = season.heroes[mainCarryId];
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
    .filter((unit): unit is ProfileUnit => Boolean(unit));

  return {
    id: lineup.id,
    name: lineup.name || lineup.title,
    quality: lineup.quality,
    tagName: lineup.tagName || '',
    seasonSlug: season.slug,
    href: `/lineups/${season.slug}/${lineup.id}`,
    traits: keyTraits(lineup, season)
      .slice(0, 3)
      .map((row) => ({ id: row.trait.id, name: row.trait.name, count: row.count })),
    units,
    items: carryItemIds(lineup, season).map((id) => ({
      id,
      name: season.items[id].name,
      pic: season.items[id].pic,
    })),
    splash: splashUrl(season, carryHero),
  };
}

/** 个人中心横幅默认背景：优先使用金克丝的官方原画，缺失时回退到首位主 C 原画。 */
function buildHeroSplash(season: SeasonData): { splash: string; portrait: string } {
  const heroes = Object.values(season.heroes);
  const jinx = heroes.find((hero) => hero.name === '金克丝' && splashUrl(season, hero));
  if (jinx) {
    return { splash: splashUrl(season, jinx), portrait: jinx.pic };
  }
  for (const lineup of season.lineups) {
    const carryId = lineup.carries[0] || lineup.board[0]?.hero;
    const carry = carryId ? season.heroes[carryId] : undefined;
    const splash = splashUrl(season, carry);
    if (splash && carry) return { splash, portrait: carry.pic };
  }
  return { splash: '', portrait: '' };
}

export function buildProfileSeason(season: SeasonData): ProfileSeasonPayload {
  const hero = buildHeroSplash(season);
  return {
    slug: season.slug,
    name: season.name,
    seasonCode: season.seasonCode,
    version: season.version,
    fetchedAt: season.fetchedAt,
    lineups: season.lineups.map((lineup) => buildProfileLineup(season, lineup)),
    heroSplash: hero.splash,
    heroPortrait: hero.portrait,
  };
}

/** 个人主页只展示脱敏邮箱；账号设置中再展示完整邮箱。 */
export function maskEmail(email: string | null | undefined): string {
  const value = String(email || '').trim();
  const at = value.lastIndexOf('@');
  if (at <= 0) return value;
  const local = value.slice(0, at);
  const domain = value.slice(at);
  if (local.length <= 1) return `${local}*****${domain}`;
  if (local.length <= 3) return `${local.slice(0, 1)}*****${local.slice(-1)}${domain}`;
  return `${local.slice(0, 2)}*****${local.slice(-2)}${domain}`;
}
