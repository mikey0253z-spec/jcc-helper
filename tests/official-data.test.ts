import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { computeTraits, keyTraits, lineupMatchesQuery, textMatches } from '../src/lib/lineup-search';
import {
  analyzeLineup,
  estimateLevel,
  findExclusiveAugment,
  rankLineups,
  roundsForStage,
  type RecInput,
  type RecSeason,
} from '../src/lib/recommend';
import { buildLineupComposition } from '../src/lib/profile';
import type { SeasonData, SeasonsIndex } from '../src/lib/types';

const dataDir = path.join(process.cwd(), 'public', 'data');
const index = JSON.parse(fs.readFileSync(path.join(dataDir, 'seasons.json'), 'utf8')) as SeasonsIndex;
const season = JSON.parse(fs.readFileSync(path.join(dataDir, 'mode19-s20.json'), 'utf8')) as SeasonData;
const notices = JSON.parse(fs.readFileSync(path.join(dataDir, 'notices.json'), 'utf8')) as {
  items: { id: string; title: string; html: string; sourceUrl: string; category: string }[];
};
const report = JSON.parse(fs.readFileSync(path.join(dataDir, 'sync-report.json'), 'utf8')) as {
  failed: number;
  seasons: Record<
    string,
    {
      status: string;
      version: string;
      counts: {
        lineups: number;
        champions: number;
        pool: number;
        traits: number;
        items: number;
        augments: number;
      };
      urls: Record<string, string | null>;
    }
  >;
};

const recSeason: RecSeason = season;

function isOfficialUrl(url: string | undefined) {
  if (!url) return true;
  return url.startsWith('https://game.gtimg.cn/');
}

test('赛季索引与同步报告完整', () => {
  assert.equal(index.currentSeasonId, 'mode19-s20');
  assert.equal(index.seasons.length, 4);
  assert.equal(report.failed, 0);
  for (const meta of index.seasons) {
    assert.equal(report.seasons[meta.slug]?.status, 'ok', `${meta.slug} 同步未成功`);
    assert.ok(fs.existsSync(path.join(dataDir, `${meta.slug}.json`)));
  }
  const current = report.seasons['mode19-s20'];
  assert.ok(current, '缺少 mode19-s20 同步报告');
  assert.equal(season.version, current.version, '赛季数据版本与同步报告不一致');
  assert.equal(season.lineups.length, current.counts.lineups);
  assert.equal(season.pool.length, current.counts.pool);
  assert.equal(Object.keys(season.items).length, current.counts.items);
  assert.equal(Object.keys(season.traits).length, current.counts.traits);
  assert.equal(Object.keys(season.augments).length, current.counts.augments);
  assert.ok(season.lineups.length > 0);
});

test('官方来源 URL 全部指向腾讯资料库', () => {
  for (const key of ['basicConfig', 'versionConfig', 'tagConfig']) {
    const url = index.source[key as keyof typeof index.source];
    assert.ok(url.includes('qq.com') || url.includes('gtimg.cn'), `${key} 来源不是腾讯官方域名`);
  }
  assert.ok(season.sourceUrls.chess?.startsWith('https://game.gtimg.cn/'));
  assert.ok(season.sourceUrls.lineup?.startsWith('https://game.gtimg.cn/'));
  assert.equal(season.sourceUrls.chess, report.seasons['mode19-s20']?.urls.chess);
  assert.ok(season.sourceUrls.chess?.includes(`${season.version}-S20`));
});

test('图标全部来自腾讯官方 CDN', () => {
  for (const hero of Object.values(season.heroes)) {
    assert.ok(isOfficialUrl(hero.pic), `英雄 ${hero.name} 头像来源异常: ${hero.pic}`);
    assert.ok(isOfficialUrl(hero.skillIcon), `英雄 ${hero.name} 技能图标来源异常: ${hero.skillIcon}`);
  }
  for (const item of Object.values(season.items)) {
    assert.ok(isOfficialUrl(item.pic), `装备 ${item.name} 图标来源异常: ${item.pic}`);
  }
  for (const trait of Object.values(season.traits)) {
    assert.ok(isOfficialUrl(trait.pic), `羁绊 ${trait.name} 图标来源异常: ${trait.pic}`);
  }
  for (const augment of Object.values(season.augments)) {
    assert.ok(isOfficialUrl(augment.icon), `海克斯 ${augment.name} 图标来源异常: ${augment.icon}`);
  }
});

test('官方阵容引用关系完整', () => {
  let unitCount = 0;
  let stageCount = 0;
  for (const lineup of season.lineups) {
    assert.ok(lineup.id && lineup.title, '阵容缺少标题或 ID');
    assert.ok(lineup.board.length >= 3, `${lineup.name} 棋盘为空`);
    for (const unit of lineup.board) {
      assert.ok(season.heroes[unit.hero], `${lineup.name} 引用了不存在的英雄 ${unit.hero}`);
      for (const itemId of unit.items) assert.ok(season.items[itemId], `${lineup.name} 引用了不存在的装备 ${itemId}`);
      assert.ok(unit.r >= 1 && unit.r <= 4 && unit.c >= 1 && unit.c <= 7, '站位坐标越界');
      unitCount += 1;
    }
    for (const traitId of lineup.hexRec.concat(lineup.hexAlt)) {
      assert.ok(season.augments[traitId], `${lineup.name} 引用了不存在的海克斯 ${traitId}`);
    }
    for (const itemId of lineup.carryMain.concat(lineup.carryBackup, lineup.equipOrder)) {
      assert.ok(season.items[itemId], `${lineup.name} 装备方案引用了不存在的装备 ${itemId}`);
    }
    for (const stage of lineup.stages) {
      assert.ok(stage.units.length > 0);
      stageCount += 1;
    }
    assert.ok(lineup.stages.some((stage) => stage.key === 'final'), `${lineup.name} 缺少成型阶段`);
  }
  assert.equal(season.lineups.filter((lineup) => lineup.shareCode).length, 13);
  assert.ok(unitCount > 300);
  assert.ok(stageCount > 80);
});

test('官方公告已完成清洗并保留原文链接', () => {
  assert.equal(notices.items.length, 48);
  for (const notice of notices.items) {
    assert.ok(notice.title.length > 0);
    assert.ok(notice.sourceUrl === `https://jcc.qq.com/#/news/${notice.id}`);
    assert.ok(!/<script/i.test(notice.html), '公告正文仍包含脚本标签');
    assert.ok(!/\son\w+\s*=/i.test(notice.html), '公告正文仍包含事件属性');
    assert.ok(!/javascript:/i.test(notice.html), '公告正文仍包含 javascript 链接');
    assert.ok(notice.html.length > 0);
  }
});

test('拼音、首字母与别名搜索可用', () => {
  assert.equal(textMatches('金克丝', 'jks'), true);
  assert.equal(textMatches('金克丝', 'jinkesi'), true);
  assert.equal(textMatches('金克丝', '金克'), true);
  assert.equal(textMatches('金克丝', 'abc'), false);
  assert.ok(season.lineups.some((lineup) => lineupMatchesQuery(lineup, season, 'jks')));
  assert.ok(season.lineups.some((lineup) => lineupMatchesQuery(lineup, season, '爵士')));
});

test('羁绊计算基于官方数据与装备纹章', () => {
  const lineup = season.lineups[0];
  const traits = computeTraits(lineup.board, season);
  assert.ok(traits.length > 0);
  assert.ok(traits.some((row) => row.activeIndex >= 0));
  const key = keyTraits(lineup, season);
  assert.ok(key.every((row) => row.activeIndex >= 0));
  assert.ok(key.some((row) => lineup.title.includes(row.trait.name)) || key.length > 0);
});

test('推荐引擎输出可解释且按分数排序', () => {
  const lineup = season.lineups[0];
  const carry = lineup.carries[0] || lineup.board[0].hero;
  const input: RecInput = {
    stage: 4,
    round: '4-1',
    level: 8,
    gold: 50,
    hp: '60-80',
    heroes: [carry, ...lineup.board.map((unit) => unit.hero)],
    items: { ...(lineup.carryMain[0] ? { [lineup.carryMain[0]]: 1 } : {}) },
    augments: lineup.hexRec.slice(0, 1),
    plannedLineupIds: [lineup.id],
    mode: 'plan',
    threeDone: [],
  };
  const ranked = rankLineups(input, recSeason);
  assert.equal(ranked.length, season.lineups.length);
  const gateGroup = (row: (typeof ranked)[number]) => {
    const gate = row.augmentGate?.gate;
    return gate === 'miss' ? 1 : gate === 'gone' ? 2 : 0;
  };
  for (let i = 1; i < ranked.length; i += 1) {
    const prevGroup = gateGroup(ranked[i - 1]);
    const curGroup = gateGroup(ranked[i]);
    assert.ok(prevGroup <= curGroup, '未满足专属门槛的阵容不应排在满足门槛的阵容之前');
    if (prevGroup === curGroup) {
      assert.ok((ranked[i - 1].score ?? -1) >= (ranked[i].score ?? -1), '同门槛分组内推荐结果未按分数降序');
    }
  }
  for (const row of ranked) {
    assert.ok(row.score != null && row.score >= 0 && row.score <= 1);
    assert.ok(row.battle.action.length > 0);
    assert.ok(row.battle.route.length > 0);
    assert.ok(row.battle.phases.length > 0);
    assert.ok(row.reasons.length > 0);
  }
  const analysis = analyzeLineup(lineup, input, recSeason);
  assert.ok(analysis.components.hero && analysis.components.hero > 0.5);
  assert.ok(analysis.reasons.some((reason) => reason.kind === 'plan'));
  assert.ok(analysis.score != null && analysis.score > 0.5);
  assert.ok(analysis.battle.buy.must.length > 0);
  assert.ok(analysis.battle.where.includes('4-1'));
});

test('低血量时作战卡给出稳血动作', () => {
  const lineup = season.lineups[0];
  const input: RecInput = {
    stage: 4,
    round: '4-2',
    level: 7,
    gold: 40,
    hp: '<20',
    heroes: [],
    items: {},
    augments: [],
    plannedLineupIds: [],
    mode: 'all',
    threeDone: [],
  };
  const analysis = analyzeLineup(lineup, input, recSeason);
  assert.equal(analysis.battle.tone, 'urgent');
  assert.ok(/血量告急/.test(analysis.battle.action));
});

test('不填手牌时仍按官方评级排序，但不给出匹配百分比', () => {
  const input: RecInput = {
    stage: 2,
    round: '2-1',
    level: 0,
    gold: 0,
    hp: '',
    heroes: [],
    items: {},
    augments: [],
    plannedLineupIds: [],
    mode: 'all',
    threeDone: [],
  };
  const ranked = rankLineups(input, recSeason);
  assert.ok(['S', 'A'].includes(ranked[0].lineup.quality));
  for (const row of ranked) assert.equal(row.score, null);
  assert.ok(ranked[0].reasons.some((reason) => reason.kind === 'meta'));
});

test('阶段回合与等级估算', () => {
  assert.deepEqual(roundsForStage(1), ['1-1', '1-2', '1-3', '1-4']);
  assert.ok(roundsForStage(6).includes('7-7'));
  assert.equal(estimateLevel('', 0), 0);
  assert.equal(estimateLevel('4-1', 4), 8);
});

test('专属海克斯门槛生效', () => {
  const exclusive = season.lineups.find((lineup) => findExclusiveAugment(lineup, recSeason));
  assert.ok(exclusive, '官方数据里应存在专属海克斯阵容');
  const augmentId = findExclusiveAugment(exclusive, recSeason) as string;
  assert.ok(season.augments[augmentId]);
  const base: RecInput = {
    stage: 3,
    round: '3-1',
    level: 7,
    gold: 40,
    hp: '60-80',
    heroes: exclusive.board.map((unit) => unit.hero),
    items: {},
    augments: [],
    plannedLineupIds: [],
    mode: 'all',
    threeDone: [],
  };
  const missing = analyzeLineup(exclusive, base, recSeason);
  assert.equal(missing.augmentGate?.gate, 'miss');
  assert.ok(missing.reasons.some((reason) => reason.text.includes(season.augments[augmentId].name)));
  const owned = analyzeLineup(exclusive, { ...base, augments: [augmentId] }, recSeason);
  assert.equal(owned.augmentGate?.gate, 'have');
  assert.ok((owned.score ?? 0) > (missing.score ?? 0));
  const gone = analyzeLineup(exclusive, { ...base, stage: 4, round: '4-3' }, recSeason);
  assert.equal(gone.augmentGate?.gate, 'gone');
});

test('作战卡阶段路线与拿牌已有标记可用', () => {
  const lineup = season.lineups[0];
  const input: RecInput = {
    stage: 4,
    round: '4-1',
    level: 8,
    gold: 60,
    hp: '60-80',
    heroes: [lineup.carries[0], ...lineup.board.map((unit) => unit.hero)],
    items: {},
    augments: [],
    plannedLineupIds: [],
    mode: 'all',
    threeDone: [],
  };
  const analysis = analyzeLineup(lineup, input, recSeason);
  assert.ok(analysis.score != null);
  assert.ok(analysis.battle.phases.length > 0);
  assert.ok(analysis.battle.buy.must.some((row) => row.owned));
  assert.ok(analysis.battle.grab.length > 0);
});

test('recommend competition marks apply a real score discount', async () => {
  const { COMPETITION_PENALTY_PLAN, competitionForLineup } = await import('../src/lib/recommend');
  const lineup = season.lineups[0];
  const base: RecInput = {
    stage: 4,
    round: '4-1',
    level: 8,
    gold: 40,
    hp: '60-80',
    heroes: [lineup.carries[0], ...lineup.board.map((unit) => unit.hero)],
    items: {},
    augments: [],
    plannedLineupIds: [],
    mode: 'all',
    threeDone: [],
  };
  const clean = analyzeLineup(lineup, base, recSeason);
  const marked = analyzeLineup(lineup, { ...base, contestedLineupIds: [lineup.id] }, recSeason);
  assert.ok(clean.score != null && marked.score != null);
  assert.ok(Math.abs(clean.score - marked.score - COMPETITION_PENALTY_PLAN) < 1e-9);
  assert.ok(marked.reasons.some((reason) => reason.kind === 'rival'));
  const comp = competitionForLineup(lineup, { ...base, contestedLineupIds: [lineup.id] }, recSeason);
  assert.equal(comp.lineupContested, true);
});

import {makeDefaultInput,sanitizeSavedInput} from '../src/lib/recommend-v2';

test('金克丝：单弓只分配一次，合成羊刀不会降分',()=>{
  const l=season.lineups.find(x=>x.title.includes('离子火花-金克丝'))!;
  const run=(items:Record<string,number>)=>analyzeLineup(l,{...makeDefaultInput(''),heroes:l.carries,items},recSeason);
  const [hero,bow,craft,ready]=[run({}),run({1002:1}),run({1002:1,1003:1}),run({2010:1})];
  assert.equal(bow.items.rows.flatMap(r=>r.have).length,1);
  assert.ok(hero.score! < bow.score! && bow.score! < craft.score!);
  assert.equal(craft.score,ready.score);
  assert.equal(craft.items.craft[0]?.itemId,'2010');
  assert.equal(ready.items.ready[0]?.itemId,'2010');
  console.log('Jinx', [hero,bow,craft,ready].map(r=>r.score));
});

test('不同英雄同名装备有独立槽位',()=>{
  const l=season.lineups.find(x=>x.name.includes('非主流男枪'))!;
  const id=Object.values(season.items).find(a=>a.name==='夜之锋刃')!.id;
  for(const n of [1,2]){
    const r=analyzeLineup(l,{...makeDefaultInput(''),items:{[id]:n}},recSeason);
    assert.equal(r.items.ready.filter(a=>a.itemId===id).length,n);
  }
});

test('未满足专属海克斯门槛的阵容不进首位但保留可选',()=>{
  const hero = Object.values(season.heroes).find((item) => item.name === '奥拉夫' && season.pool.includes(item.id))!;
  const input: RecInput = {
    stage: 0,
    round: '',
    level: 0,
    gold: 0,
    hp: '',
    heroes: [hero.id],
    items: {},
    augments: [],
    plannedLineupIds: [],
    mode: 'all',
    threeDone: [],
  };
  const ranked = rankLineups(input, recSeason);
  const topGate = ranked[0].augmentGate?.gate;
  assert.ok(!topGate || topGate === 'have', '首位不应是未满足专属门槛的阵容');
  assert.equal(ranked.length, season.lineups.length, '未满足门槛的阵容不能被移出结果列表');
  const exclusive = ranked.find((row) => row.lineup.name.includes('狂斧渐强音'));
  assert.ok(exclusive && exclusive.augmentGate?.gate === 'miss', '专属阵容应保留并标注未满足门槛');
  assert.ok(ranked.indexOf(exclusive) > 0, '专属阵容不应排在首位');
});

test('锁定目标仅可恢复至有效阵容',()=>{
  const saved={lockedId:season.lineups[0].id};
  assert.equal(sanitizeSavedInput(saved,recSeason,makeDefaultInput('')).lockedId,saved.lockedId);
  assert.equal(sanitizeSavedInput(saved,{...recSeason,lineups:[]},makeDefaultInput('')).lockedId,undefined);
});

test('官方阵容码复用的英雄组成与主 C 装备口径与首页一致', () => {
  const codes = season.lineups.filter((lineup) => lineup.shareCode);
  assert.equal(codes.length, 13);
  for (const lineup of codes) {
    const composition = buildLineupComposition(season, lineup);
    assert.equal(composition.units.length, lineup.board.length);
    assert.ok(composition.units.every((unit) => unit.heroId && unit.name && unit.pic));
    assert.equal(composition.items.length, 3);
    assert.ok(composition.items.every((item) => season.items[item.id]));
    const costs = composition.units.map((unit) => unit.cost);
    assert.deepEqual(costs, costs.slice().sort((a, b) => a - b));
    const carryIds = new Set(lineup.carries);
    assert.deepEqual(
      composition.units.map((unit) => unit.isCarry),
      composition.units.map((unit) => carryIds.has(unit.heroId)),
    );
  }
  const jinx = codes.find((lineup) => (lineup.name || '').includes('金克丝'))!;
  assert.deepEqual(buildLineupComposition(season, jinx).items.map((item) => item.id), ['2010', '2001', '2037']);
});

test('主 C 装备不足三件时按实际数量返回，不补造装备', () => {
  const lineup = season.lineups.find((item) => item.shareCode)!;
  const mainCarry = lineup.carries[0] || lineup.board[0]?.hero || '';
  const onlyItem = Object.values(season.items)[0].id;
  const synthetic = {
    ...lineup,
    carryMain: [],
    carryBackup: [],
    board: lineup.board.map((unit) => ({
      ...unit,
      items: unit.hero === mainCarry ? [onlyItem] : [],
    })),
  };
  const composition = buildLineupComposition(season, synthetic);
  assert.deepEqual(composition.items.map((item) => item.id), [onlyItem]);
  assert.equal(composition.units.length, lineup.board.length);
});
