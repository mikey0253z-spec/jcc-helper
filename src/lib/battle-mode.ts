import { cleanText } from './display';
import { analyzeLineup, parseRollEvents, type RecInput } from './recommend';
import type { Lineup, SeasonData, Unit } from './types';

export type BattlePhaseKey = 'early' | 'mid' | 'late';

export type BattleCoreRole = 'main' | 'carry' | 'equipped';

export const BATTLE_PHASE_TABS: { key: BattlePhaseKey; label: string }[] = [
  { key: 'early', label: '前期' },
  { key: 'mid', label: '中期' },
  { key: 'late', label: '后期' },
];

/** 官方攻略没有写明升/搜节点时，对默认常规路线的固定说明。 */
export const BATTLE_ASSUMED_NOTE = '官方攻略未写明升/搜节点，按常规节奏提示';

export interface BattleLineupInfo {
  id: string;
  slug: string;
  title: string;
  name: string;
  quality: string;
  sub: string;
  version: string;
}

export interface BattleSeasonInfo {
  slug: string;
  name: string;
  seasonCode: string;
}

export interface BattleHeroInfo {
  id: string;
  name: string;
  cost: number;
  pic: string;
}

export interface BattleItemInfo {
  id: string;
  name: string;
  pic: string;
  type: string;
  basic: string;
  isBasic: boolean;
  /** item.from 中能解析到官方字典的散件 id 列表。 */
  components: string[];
}

export interface BattleCoreHero {
  heroId: string;
  role: BattleCoreRole;
  roleLabel: string;
}

export interface BattleCoreItem {
  itemId: string;
  ownerId: string;
  ownerRole: BattleCoreRole;
  ownerLabel: string;
}

export interface BattleAugmentInfo {
  id: string;
  name: string;
  icon: string;
  level: number;
  quality: string;
}

export interface BattleBoardUnit {
  hero: string;
  items: string[];
  r: number;
  c: number;
  carry: boolean;
}

export interface BattleRhythm {
  routeLabel: string;
  routeGoal: string;
  text: string;
  /** 阶段目标由默认常规路线计算得出时置为 true。 */
  assumed: boolean;
}

export interface BattleRollEvent {
  round: string;
  alt: string;
  level: number;
  roll: boolean;
}

export interface BattleRollPlan {
  events: BattleRollEvent[];
  assumed: boolean;
  styleLabel: string;
  /** 仅当 assumed=true 时非空。 */
  note: string;
  rawGuide: string;
  noRollBefore: number;
}

export interface BattleAction {
  text: string;
  hint: string;
  tone: 'idle' | 'plan' | 'urgent';
  where: string;
  styleLabel: string;
  assumed: boolean;
}

export interface BattlePhasePanel {
  key: BattlePhaseKey;
  tabLabel: string;
  /** 官方阶段标签；官方缺失该阶段时回落到 Tab 文案。 */
  stageLabel: string;
  boardLabel: string;
  boardFallback: boolean;
  units: BattleBoardUnit[];
  rhythm: BattleRhythm;
  roll: BattleRollPlan;
  action: BattleAction;
}

/**
 * 阵容详情页「对局模式」的最小自包含数据。
 * 只包含字符串、数字、布尔与普通对象，可直接从 Server Component 传给 Client Component。
 */
export interface BattleModeData {
  lineup: BattleLineupInfo;
  season: BattleSeasonInfo;
  /** 所有面板/核心英雄/装备合成路径引用到的英雄，仅含所需字段。 */
  heroes: Record<string, BattleHeroInfo>;
  /** 所有面板/核心装备/合成路径引用到的装备，仅含所需字段。 */
  items: Record<string, BattleItemInfo>;
  coreHeroes: BattleCoreHero[];
  coreItems: BattleCoreItem[];
  augments: BattleAugmentInfo[];
  panels: BattlePhasePanel[];
}

const ROLE_LABEL: Record<BattleCoreRole, string> = {
  main: '主C',
  carry: '核心',
  equipped: '带装',
};

/** 每个 Tab 用于调用推荐算法时的“默认阶段输入”；hp/gold/level 均留空，避免伪装成玩家手牌。 */
const PHASE_INPUT: Record<BattlePhaseKey, { stage: number; round: string }> = {
  early: { stage: 2, round: '2-1' },
  mid: { stage: 3, round: '3-2' },
  late: { stage: 5, round: '5-1' },
};

function unique<T>(list: T[]): T[] {
  return [...new Set(list)];
}

/** 清洗并压缩官方富文本，超长时截断。 */
function shorten(value: unknown, max: number): string {
  const text = cleanText(value).replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** analyzeLineup 的作战建议里可能引用推荐页的“左侧”输入区；对局模式中改成中性文案。 */
function neutralizeBattleText(value: unknown): string {
  return cleanText(value)
    .replace(/先在左侧点一下当前阶段。?/g, '先在上方选择当前阶段。')
    .replace(/先在左侧选择当前阶段/g, '先在上方选择当前阶段')
    .replace(/左侧/g, '上方输入区')
    .replace(/追三英雄都三星后，在下面「追三进度」里勾上。?/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function augmentQuality(level: number): string {
  if (level === 1) return '白银';
  if (level === 2) return '黄金';
  if (level === 3) return '棱彩';
  if (level === 4) return '特殊';
  return '';
}

/**
 * 把官方 season / lineup 数据整理为对局模式所需的数据。
 * 站位、装备、强化符文与节奏原文来自官方字段；节奏解析与阶段建议复用 recommend.ts 的算法，
 * 当解析结果来自默认常规路线时保留 assumed 标记，由 UI 明确提示。
 */
export function buildBattleModeData(season: SeasonData, lineup: Lineup): BattleModeData {
  const heroes: Record<string, BattleHeroInfo> = {};
  const items: Record<string, BattleItemInfo> = {};

  const touchHero = (heroId: string): BattleHeroInfo | null => {
    if (!heroId) return null;
    if (heroes[heroId]) return heroes[heroId];
    const hero = season.heroes[heroId];
    if (!hero) return null;
    const info: BattleHeroInfo = {
      id: heroId,
      name: hero.name || heroId,
      cost: Number(hero.cost) || 0,
      pic: hero.pic || '',
    };
    heroes[heroId] = info;
    return info;
  };

  const touchItem = (itemId: string): BattleItemInfo | null => {
    if (!itemId) return null;
    if (items[itemId]) return items[itemId];
    const item = season.items[itemId];
    if (!item) return null;
    const info: BattleItemInfo = {
      id: itemId,
      name: item.name || itemId,
      pic: item.pic || '',
      type: item.type || '',
      basic: cleanText(item.basic || ''),
      isBasic: item.type === '基础装备',
      components: [],
    };
    items[itemId] = info;
    const from = Array.isArray(item.from) ? item.from : [];
    info.components = unique(from.filter((componentId) => Boolean(season.items[componentId])));
    for (const componentId of info.components) touchItem(componentId);
    return info;
  };

  const toBoardUnits = (units: Unit[]): BattleBoardUnit[] => {
    const board: BattleBoardUnit[] = [];
    for (const unit of units) {
      if (!season.heroes[unit.hero]) continue;
      const r = Math.trunc(Number(unit.r));
      const c = Math.trunc(Number(unit.c));
      if (!Number.isFinite(r) || !Number.isFinite(c) || r < 1 || r > 4 || c < 1 || c > 7) continue;
      board.push({
        hero: unit.hero,
        items: unique((unit.items || []).filter((itemId) => Boolean(season.items[itemId]))),
        r,
        c,
        carry: Boolean(unit.carry),
      });
    }
    return board;
  };

  const stages = Array.isArray(lineup.stages) ? lineup.stages : [];
  const officialStage = (key: string) => {
    const stage = stages.find((item) => item.key === key);
    return stage && Array.isArray(stage.units) && stage.units.length ? stage : null;
  };
  const finalBoard = Array.isArray(lineup.board) ? lineup.board : [];

  const phaseDefs: { key: BattlePhaseKey; tabLabel: string; stageKey: string }[] = [
    { key: 'early', tabLabel: '前期', stageKey: 'early' },
    { key: 'mid', tabLabel: '中期', stageKey: 'mid' },
    { key: 'late', tabLabel: '后期', stageKey: 'final' },
  ];

  const panels: BattlePhasePanel[] = phaseDefs.map((def) => {
    const stage = officialStage(def.stageKey);
    const fallback = !stage;
    const rawUnits = stage ? stage.units : finalBoard;
    for (const unit of rawUnits) {
      touchHero(unit.hero);
      for (const itemId of unit.items || []) touchItem(itemId);
    }
    const units = toBoardUnits(rawUnits);

    let boardLabel: string;
    if (stage) boardLabel = `官方${def.tabLabel}站位`;
    else if (units.length) boardLabel = `官方未提供${def.tabLabel}站位，显示成型阵容`;
    else boardLabel = `官方未提供${def.tabLabel}站位`;

    const cfg = PHASE_INPUT[def.key];
    const input: RecInput = {
      stage: cfg.stage,
      round: cfg.round,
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
    const parsed = parseRollEvents(input, lineup, season);
    const analysis = analyzeLineup(lineup, input, season);
    const battle = analysis.battle;
    const phase = battle.phases.find((item) => item.key === def.stageKey);

    const rhythmText = shorten(lineup.guide?.dTime, 96);
    const routeGoal = phase?.goal ? shorten(phase.goal, 64) : '';
    const rhythm: BattleRhythm = {
      routeLabel: phase?.label || stage?.label || def.tabLabel,
      routeGoal,
      text: rhythmText,
      assumed: Boolean(parsed.assumed && def.key !== 'early' && routeGoal),
    };

    const roll: BattleRollPlan = {
      events: parsed.events.map((event) => ({
        round: event.round,
        alt: event.alt,
        level: event.level,
        roll: event.roll,
      })),
      assumed: parsed.assumed,
      styleLabel: parsed.styleLabel,
      note: parsed.assumed ? BATTLE_ASSUMED_NOTE : '',
      rawGuide: shorten(battle.rawGuide, 64),
      noRollBefore: parsed.noRollBefore,
    };

    const action: BattleAction = {
      text: neutralizeBattleText(battle.action),
      hint: neutralizeBattleText(battle.hint),
      tone: battle.tone,
      where: battle.where,
      styleLabel: battle.styleLabel,
      assumed: battle.assumed,
    };

    return {
      key: def.key,
      tabLabel: def.tabLabel,
      stageLabel: stage?.label || def.tabLabel,
      boardLabel,
      boardFallback: fallback,
      units,
      rhythm,
      roll,
      action,
    };
  });

  /* ---------- 核心英雄：lineup.carries + 带装备的成型弈子，主C置顶 ---------- */
  const finalUnits = finalBoard.length ? finalBoard : officialStage('final')?.units || [];
  const validCarries = unique((lineup.carries || []).filter((heroId) => Boolean(season.heroes[heroId])));
  const flaggedCarry = finalUnits.find((unit) => unit.carry && season.heroes[unit.hero])?.hero;
  const firstWithItems = finalUnits.find(
    (unit) => (unit.items || []).length > 0 && season.heroes[unit.hero],
  )?.hero;
  const mainCarryId = validCarries[0] || flaggedCarry || firstWithItems || '';

  const coreHeroes: BattleCoreHero[] = [];
  const seenCoreHeroes = new Set<string>();
  const pushCoreHero = (heroId: string, role: BattleCoreRole) => {
    if (!heroId || seenCoreHeroes.has(heroId) || !touchHero(heroId)) return;
    seenCoreHeroes.add(heroId);
    coreHeroes.push({ heroId, role, roleLabel: ROLE_LABEL[role] });
  };

  for (const heroId of validCarries) {
    pushCoreHero(heroId, heroId === mainCarryId ? 'main' : 'carry');
  }
  for (const unit of finalUnits) {
    const hasItems = (unit.items || []).length > 0;
    if (!hasItems && !unit.carry) continue;
    const role: BattleCoreRole =
      unit.hero === mainCarryId ? 'main' : unit.carry ? 'carry' : 'equipped';
    pushCoreHero(unit.hero, role);
  }
  if (mainCarryId) pushCoreHero(mainCarryId, 'main');

  /* ---------- 核心装备：主C先取 unit.items，再 carryMain / carryBackup；其他带装英雄排后 ---------- */
  const coreItems: BattleCoreItem[] = [];
  const seenCoreItems = new Set<string>();
  const pushCoreItem = (itemId: string, ownerId: string, ownerRole: BattleCoreRole) => {
    if (!itemId || !ownerId || seenCoreItems.has(`${ownerId}:${itemId}`)) return;
    if (!touchHero(ownerId) || !touchItem(itemId)) return;
    seenCoreItems.add(`${ownerId}:${itemId}`);
    coreItems.push({ itemId, ownerId, ownerRole, ownerLabel: ROLE_LABEL[ownerRole] });
  };

  if (mainCarryId) {
    const mainUnit = finalUnits.find((unit) => unit.hero === mainCarryId);
    const mainItemIds = unique([
      ...((mainUnit?.items || []) as string[]),
      ...(lineup.carryMain || []),
      ...(lineup.carryBackup || []),
    ]);
    for (const itemId of mainItemIds) pushCoreItem(itemId, mainCarryId, 'main');
  }
  for (const unit of finalUnits) {
    if (!unit.hero || unit.hero === mainCarryId || !season.heroes[unit.hero]) continue;
    const ownerRole: BattleCoreRole =
      unit.carry || validCarries.includes(unit.hero) ? 'carry' : 'equipped';
    for (const itemId of unique(unit.items || [])) pushCoreItem(itemId, unit.hero, ownerRole);
  }

  /* ---------- 强化符文：只取 hexRec，不混入 hexAlt ---------- */
  const augments: BattleAugmentInfo[] = [];
  const seenAugments = new Set<string>();
  for (const augmentId of lineup.hexRec || []) {
    if (seenAugments.has(augmentId)) continue;
    const augment = season.augments?.[augmentId];
    if (!augment) continue;
    seenAugments.add(augmentId);
    const level = Number(augment.level) || 0;
    augments.push({
      id: augmentId,
      name: augment.name || augmentId,
      icon: augment.icon || '',
      level,
      quality: augmentQuality(level),
    });
  }

  return {
    lineup: {
      id: lineup.id,
      slug: lineup.slug,
      title: lineup.title || lineup.name || '',
      name: lineup.name || lineup.title || '',
      quality: String(lineup.quality || ''),
      sub: lineup.sub || '',
      version: lineup.version || '',
    },
    season: {
      slug: season.slug,
      name: season.name || '',
      seasonCode: season.seasonCode || '',
    },
    heroes,
    items,
    coreHeroes,
    coreItems,
    augments,
    panels,
  };
}
