import type { SeasonData } from './types';
import { getVoteSummary } from './db';
import { TIER_RANK } from './display';
import { buildLineupComposition } from './profile';
import type { OfficialCodeCard } from './official-codes';

/** 服务端：按官方攻略里带 shareCode 的阵容生成阵容码列表，按初始票数 + 评级排序 */
export function buildOfficialCodes(season: SeasonData): OfficialCodeCard[] {
  const ranked = season.lineups
    .filter((lineup) => lineup.shareCode)
    .map((lineup) => {
      const carry = season.heroes[lineup.carries[0]] || season.heroes[lineup.board[0]?.hero];
      const voteId = `${season.slug}--${lineup.id}`;
      const summary = getVoteSummary(voteId, null);
      const composition = buildLineupComposition(season, lineup);
      return {
        voteId,
        seasonSlug: season.slug,
        seasonCode: season.seasonCode,
        seasonName: season.name,
        lineupId: lineup.id,
        name: lineup.name || lineup.title,
        title: lineup.title,
        tier: lineup.quality,
        tagName: lineup.tagName || '',
        authorName: lineup.author?.name || '',
        shareCode: lineup.shareCode,
        carryName: carry?.name || '',
        carryPic: carry?.pic || '',
        updatedAt: lineup.time,
        counts: summary.counts,
        total: summary.total,
        myVote: null,
        heroes: composition.units,
        items: composition.items,
      };
    })
    .sort(
      (a, b) =>
        b.total - a.total ||
        (TIER_RANK[b.tier] || 0) - (TIER_RANK[a.tier] || 0) ||
        a.lineupId.localeCompare(b.lineupId),
    );
  return ranked.map((code, index) => ({ ...code, rank: index + 1 }));
}
