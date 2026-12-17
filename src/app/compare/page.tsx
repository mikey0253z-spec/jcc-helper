import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { CompareView, type CompareSeason } from '@/components/compare-view';
import { getSeason } from '@/lib/data';
import type { Lineup, SeasonData } from '@/lib/types';

export const metadata: Metadata = {
  title: '阵容对比',
  description:
    '横向对比腾讯官方阵容库里的 2–3 套金铲铲阵容：评级、标签、英雄组成、共同/不同英雄、核心羁绊、主C装备、装备散件需求、推荐强化符文、成型等级与运营节奏。',
};

/** 剔除去重与 Tooltip 专用的大段描述，只保留对比页用到的字段，降低 RSC 负载。 */
function buildCompareSeason(season: SeasonData): CompareSeason {
  const heroes: CompareSeason['heroes'] = {};
  for (const [id, hero] of Object.entries(season.heroes)) {
    heroes[id] = {
      id: hero.id,
      name: hero.name,
      cost: hero.cost,
      pic: hero.pic,
      paint: '',
      traits: hero.traits,
      skillName: '',
      skillDesc: '',
      skillIcon: '',
      skillValueDesc: '',
      stats: hero.stats,
      buyable: hero.buyable,
    };
  }

  const items: CompareSeason['items'] = {};
  for (const [id, item] of Object.entries(season.items)) {
    items[id] = {
      id: item.id,
      name: item.name,
      pic: item.pic,
      type: '',
      basic: '',
      desc: '',
      from: item.from || [],
      fetter: item.fetter,
    };
  }

  const traits: CompareSeason['traits'] = {};
  for (const [id, trait] of Object.entries(season.traits)) {
    traits[id] = {
      id: trait.id,
      name: trait.name,
      kind: trait.kind,
      pic: trait.pic,
      prefix: '',
      desc: '',
      levelsText: '',
      levels: (trait.levels || []).map((level) => ({ num: level.num, color: level.color })),
    };
  }

  const augments: CompareSeason['augments'] = {};
  for (const [id, augment] of Object.entries(season.augments)) {
    augments[id] = {
      id: augment.id,
      name: augment.name,
      icon: augment.icon,
      desc: '',
      level: augment.level,
    };
  }

  const lineups: Lineup[] = season.lineups.map((lineup) => ({
    id: lineup.id,
    slug: lineup.slug,
    seasonId: season.slug,
    title: lineup.title,
    name: lineup.name,
    sub: '',
    quality: lineup.quality,
    tag: lineup.tag,
    tagName: lineup.tagName,
    author: null,
    time: '',
    version: '',
    sortId: 0,
    shareCode: '',
    guide: {
      early: '',
      dTime: lineup.guide?.dTime || '',
      position: '',
      enemy: '',
      hex: '',
      equip: '',
      card: '',
      task: '',
    },
    hexRec: Array.isArray(lineup.hexRec) ? lineup.hexRec : [],
    hexAlt: [],
    equipOrder: [],
    carryMain: Array.isArray(lineup.carryMain) ? lineup.carryMain : [],
    carryBackup: Array.isArray(lineup.carryBackup) ? lineup.carryBackup : [],
    board: (lineup.board || []).map((unit) => ({
      hero: unit.hero,
      items: Array.isArray(unit.items) ? unit.items : [],
      r: 0,
      c: 0,
      carry: unit.carry,
    })),
    carries: Array.isArray(lineup.carries) ? lineup.carries : [],
    // 对比页只需要 final 阶段的标签文字；成型等级的兜底用棋盘人数。
    stages: (lineup.stages || [])
      .filter((stage) => stage.key === 'final')
      .map((stage) => ({ key: stage.key, label: stage.label, units: [] })),
    three: [],
    replace: [],
  }));

  return {
    slug: season.slug,
    name: season.name,
    seasonCode: season.seasonCode,
    version: season.version,
    heroes,
    items,
    traits,
    augments,
    lineups,
  };
}

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ season?: string }>;
}) {
  const params = await searchParams;
  const season = await getSeason(params.season);
  const compareSeason = buildCompareSeason(season);
  const lineupsHref = `/lineups?season=${encodeURIComponent(season.slug)}`;

  return (
    <div className="compare-page">
      <div className="page-head compare-page-head">
        <div>
          <h1>阵容对比</h1>
          <p>
            从腾讯官方阵容库挑选 2–3 套阵容，横向对比评级、英雄组成、核心羁绊、主C装备与运营节奏。最多同时对比
            3 套，选择仅保存在本机浏览器，并按赛季隔离。
          </p>
        </div>
        <Link href={lineupsHref} className="btn btn-sm compare-page-back">
          <ArrowLeft size={15} aria-hidden="true" />
          返回阵容库
        </Link>
      </div>
      <CompareView season={compareSeason} />
    </div>
  );
}
