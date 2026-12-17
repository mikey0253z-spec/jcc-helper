import { TIER_RANK } from './display';
import type { Item, Lineup, SeasonData } from './types';

export type RecSeason = Pick<
  SeasonData,
  'heroes' | 'pool' | 'traits' | 'items' | 'augments' | 'lineups'
>;

export type HpBand = '80+' | '60-80' | '40-60' | '20-40' | '<20';

/** 金币区间，value 为区间中值，0 表示未选 */
export const GOLD_BANDS: { value: number; label: string }[] = [
  { value: 5, label: '0–10' },
  { value: 20, label: '10–30' },
  { value: 40, label: '30–50' },
  { value: 60, label: '50+' },
];

/** 阶段 1..6（6 表示 6 阶段及之后，包含 7-x）；0 表示未选 */
export function roundsForStage(stage: number): string[] {
  if (stage === 1) return ['1-1', '1-2', '1-3', '1-4'];
  const one = (value: number) => [1, 2, 3, 4, 5, 6, 7].map((round) => `${value}-${round}`);
  if (stage <= 0) return [];
  if (stage >= 6) return [...one(6), ...one(7)];
  return one(stage);
}

export interface RecInput {
  lockedId?: string;
  /** 0 表示未选 */
  stage: number;
  /** '' 表示未选 */
  round: string;
  /** 0 表示未选，按回合估算等级 */
  level: number;
  /** 0 表示未选；其他为 GOLD_BANDS 中的中值 */
  gold: number;
  /** '' 表示未选 */
  hp: HpBand | '';
  heroes: string[];
  items: Record<string, number>;
  augments: string[];
  plannedLineupIds: string[];
  mode: 'plan' | 'all';
  threeDone: string[];
  /**
   * 进阶模式手动标记的「同行阵容」（最多 4 套）。
   * 可选字段：旧版本地存储与旧测试构造的 RecInput 不带该字段时按空数组处理。
   */
  contestedLineupIds?: string[];
  /** 进阶模式手动标记的「被争抢英雄」（最多 5 个），按空数组处理缺省值。 */
  contestedHeroIds?: string[];
}

export function hasHandInput(input: RecInput): boolean {
  const itemCount = Object.values(input.items).reduce((sum, n) => sum + (n > 0 ? n : 0), 0);
  return input.heroes.length > 0 || itemCount > 0 || input.augments.length > 0;
}

export type ItemPlanStatus = 'ready' | 'craft' | 'partial' | 'need';

export interface ItemPlanRow {
  itemId: string;
  heroId: string;
  status: ItemPlanStatus;
  have: string[];
  lack: string[];
}

export interface RollEvent {
  round: string;
  alt: string;
  level: number;
  roll: boolean;
}

export interface RoutePhase {
  key: string;
  label: string;
  sub: string;
  level: number;
  units: string[];
  goal: string;
  current: boolean;
  done: boolean;
}

export interface GrabItem {
  itemId: string;
  full?: boolean;
  heroId?: string;
  forItemId?: string;
}

export interface DontCraft {
  itemId: string;
  compId: string;
}

export interface BuyChip {
  heroId: string;
  why: string;
  reachable: boolean;
  owned: boolean;
}

export interface BattlePlan {
  where: string;
  action: string;
  tone: 'idle' | 'plan' | 'urgent';
  style: 'reroll' | 'eight' | 'nine' | 'standard';
  styleLabel: string;
  assumed: boolean;
  hint: string;
  events: RollEvent[];
  route: { round: string; level: number; roll: boolean; targets: string }[];
  phases: RoutePhase[];
  buy: {
    level: number;
    maxCost: number;
    must: BuyChip[];
    can: BuyChip[];
    transition: BuyChip[];
  };
  itemPlan: ItemPlanRow[];
  grab: GrabItem[];
  grabFull: boolean;
  dontCraft: DontCraft[];
  rawGuide: string;
}

export type ExclusiveGate = 'have' | 'miss' | 'gone';

export interface AugmentGateInfo {
  augmentId: string;
  gate: ExclusiveGate;
}

export type RecReasonKind = 'hero' | 'item' | 'augment' | 'meta' | 'plan' | 'stage' | 'rival';

export interface RecReason {
  kind: RecReasonKind;
  text: string;
}

/** 同行判断（手动标记）带来的竞争折扣。 */
export interface LineupCompetition {
  /** 总竞争折扣（0..0.5）：同行阵容 0.20 + 被争抢英雄每个 0.06（上限 0.30）。 */
  penalty: number;
  /** 本套阵容命中且被玩家标记为争抢的英雄 id。 */
  contestedHeroIds: string[];
  /** 本套阵容 id 是否被玩家标记为同行阵容。 */
  lineupContested: boolean;
  /**
   * 有手牌时：已含竞争折扣的真实 score（0..1）；
   * 无手牌时：官方评级分（TIER_RANK）减去竞争折扣，仅用于排序（effectiveRank）。
   */
  effectiveScore: number | null;
}

export interface RecommendationAnalysis {
  lineup: Lineup;
  /** 没有填入手牌信息时为 null，不做匹配百分比判断 */
  score: number | null;
  components: { hero?: number; item?: number; augment?: number };
  reasons: RecReason[];
  gaps: { heroIds: string[]; itemIds: string[]; componentIds: string[] };
  heroStats: { owned: number; total: number };
  augmentGate: AugmentGateInfo | null;
  items: {
    ready: ItemPlanRow[];
    craft: ItemPlanRow[];
    partial: ItemPlanRow[];
    need: ItemPlanRow[];
    rows: ItemPlanRow[];
  };
  battle: BattlePlan;
  competition: LineupCompetition;
}

/* -------------------------------------------------------------------------- */
/* 同行判断（玩家手动标记，不读客户端、不自动获取）                              */
/* -------------------------------------------------------------------------- */

/** 被标记为同行阵容的固定折扣。 */
export const COMPETITION_PENALTY_PLAN = 0.2;
/** 每个「被争抢英雄」命中时的折扣。 */
export const COMPETITION_PENALTY_HERO = 0.06;
/** 被争抢英雄部分的总折扣上限。 */
export const COMPETITION_PENALTY_HERO_CAP = 0.3;
/** 单套阵容的总折扣上限。 */
export const COMPETITION_PENALTY_MAX = 0.5;
/** 进阶模式最多标记的同行阵容数量。 */
export const MAX_CONTESTED_LINEUPS = 4;
/** 进阶模式最多标记的被争抢英雄数量。 */
export const MAX_CONTESTED_HEROES = 5;

function contestedLineupIds(input: RecInput): string[] {
  return Array.isArray(input.contestedLineupIds) ? input.contestedLineupIds : [];
}

function contestedHeroIds(input: RecInput): string[] {
  return Array.isArray(input.contestedHeroIds) ? input.contestedHeroIds : [];
}

/** 计算单套阵容的竞争折扣；未做任何标记时恒为 0。 */
export function competitionForLineup(
  lineup: Lineup,
  input: RecInput,
  season: RecSeason,
): LineupCompetition {
  const markedLineups = contestedLineupIds(input);
  const markedHeroes = new Set(contestedHeroIds(input));
  const lineupContested = markedLineups.includes(lineup.id);
  const hits: string[] = [];
  const seen = new Set<string>();
  for (const unit of lineup.board) {
    if (!unit.hero || seen.has(unit.hero)) continue;
    seen.add(unit.hero);
    if (markedHeroes.has(unit.hero) && season.heroes[unit.hero]) hits.push(unit.hero);
  }
  const heroPenalty = Math.min(COMPETITION_PENALTY_HERO_CAP, hits.length * COMPETITION_PENALTY_HERO);
  const penalty = Math.min(
    COMPETITION_PENALTY_MAX,
    (lineupContested ? COMPETITION_PENALTY_PLAN : 0) + heroPenalty,
  );
  return {
    penalty,
    contestedHeroIds: hits,
    lineupContested,
    effectiveScore: null,
  };
}

/** 竞争压力：高 = 同行 + 至少 1 个争抢英雄；中 = 同行或命中 2 个以上；低 = 命中 1 个。 */
export function competitionPressure(analysis: RecommendationAnalysis): 'high' | 'medium' | 'low' | 'none' {
  const { lineupContested, contestedHeroIds: hits } = analysis.competition;
  if (lineupContested && hits.length >= 1) return 'high';
  if (lineupContested || hits.length >= 2) return 'medium';
  if (hits.length === 1) return 'low';
  return 'none';
}

const CN_NUM: Record<string, number> = {
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
};

const ROLL_RE = /大\s*[dD]|[dD]牌|抽|启动|搜|[dD]出|[dD]到/;

function cnNumber(value: string): number {
  if (value === '十') return 10;
  if (value.length === 2 && value[0] === '十') return 10 + (CN_NUM[value[1]] || 0);
  return CN_NUM[value] || 0;
}

export function roundValue(round: string | undefined): number {
  const match = /^(\d)-(\d)$/.exec(String(round || '').trim());
  return match ? Number(match[1]) * 10 + Number(match[2]) : 0;
}

function estimateLevelValue(value: number): number {
  if (!value) return 0;
  if (value < 20) return 3;
  if (value < 25) return 4;
  if (value < 30) return 5;
  if (value < 35) return 6;
  if (value < 41) return 7;
  if (value < 51) return 8;
  if (value < 60) return 8;
  return 9;
}

export function estimateLevel(round: string, stage = 0): number {
  return estimateLevelValue(roundValue(round) || (stage ? stage * 10 + 1 : 0));
}

export function maxCostAtLevel(level: number): number {
  if (level <= 3) return 2;
  if (level <= 5) return 3;
  if (level <= 7) return 4;
  return 5;
}

function shortTxt(text: string, max = 40): string {
  const t = String(text || '').split(/[。；;！!]/)[0].trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

function normalizeStrategyText(text: string): string {
  return String(text || '')
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 65248))
    .replace(/[（(][^）)]*[）)]/g, '，')
    .replace(/杠|－|—|–|~/g, '-')
    .replace(/([一二三四五六七八九十]{1,2})(人口|级)/g, (_, num, suffix) => `${cnNumber(num)}${suffix}`)
    .replace(/(\d+)人口/g, '$1级');
}

export function parseRollEvents(input: RecInput, lineup: Lineup, season: RecSeason): {
  events: RollEvent[];
  assumed: boolean;
  style: BattlePlan['style'];
  styleLabel: string;
  noRollBefore: number;
  text: string;
} {
  void input;
  void season;
  const raw = String(lineup.guide.dTime || '');
  const text = normalizeStrategyText(raw);
  const events: RollEvent[] = [];

  const reA =
    /([1-7])-([1-7])(?:\s*[\/或]\s*([1-7])-([1-7]))?([^，。；,;！!]{0,8}?)(?:拉|上|升|在|到)\s*(10|[2-9])(?!\d)(?:级)?/g;
  let match: RegExpExecArray | null;
  while ((match = reA.exec(text))) {
    const after = text.slice(reA.lastIndex, reA.lastIndex + 14).split(/[。；;]/)[0];
    events.push({
      round: `${match[1]}-${match[2]}`,
      alt: match[3] ? `${match[3]}-${match[4]}` : '',
      level: Number(match[6]),
      roll: ROLL_RE.test(`${match[5]} ${after}`),
    });
  }
  const reB = /([1-7])-([1-7])\s*(大\s*[dD]|[dD]牌|启动|开始\s*[dD])/g;
  while ((match = reB.exec(text))) {
    const round = `${match[1]}-${match[2]}`;
    const existing = events.find((event) => event.round === round);
    if (existing) existing.roll = true;
    else events.push({ round, alt: '', level: 0, roll: true });
  }
  events.sort((a, b) => roundValue(a.round) - roundValue(b.round));
  let deduped = events.filter((event, index) => {
    return !events.slice(0, index).some((other) => other.round === event.round && other.level === event.level);
  });

  const assumed = deduped.length === 0;
  if (assumed) {
    deduped = [
      { round: '3-2', alt: '', level: 6, roll: false },
      { round: '4-1', alt: '', level: 8, roll: true },
      { round: '5-1', alt: '', level: 9, roll: false },
    ];
  }

  const noRollMatch = /([2-6])阶段(?:之前|前)不主动(?:[dD]|抽)/.exec(text);
  const noRollBefore = noRollMatch ? Number(noRollMatch[1]) : 0;
  const slow = /慢\s*[dD]|追三|追3/.test(text);
  const firstRoll = deduped.find((event) => event.roll && event.level);
  let style: BattlePlan['style'] = 'standard';
  if (slow && lineup.three.length && (!firstRoll || firstRoll.level <= 7)) style = 'reroll';
  else if (/95|九五/.test(text) || deduped.some((event) => event.level >= 9 && event.roll)) style = 'nine';
  else if (deduped.some((event) => event.level === 8 && event.roll) || /84|八四/.test(text)) style = 'eight';
  else if (firstRoll) style = firstRoll.level <= 7 ? 'reroll' : 'eight';
  const labels: Record<BattlePlan['style'], string> = {
    reroll: '慢 D 追三',
    eight: '速 8 大 D',
    nine: '上 9 搜五费',
    standard: '常规运营',
  };
  return { events: deduped, assumed, style, styleLabel: labels[style], noRollBefore, text };
}

function heroName(season: RecSeason, heroId: string): string {
  return season.heroes[heroId]?.name || '';
}

function shortHeroName(name: string): string {
  return name.replace(/\(.*\)/, '').split('·')[0];
}

/**
 * 识别「专属海克斯」阵容：标题带“专属”，首选 hexRec 中效果带“获得N个【…】”的海克斯，
 * 否则用标题里出现前缀的海克斯。全部基于官方数据，不做额外推断。
 */
export function findExclusiveAugment(lineup: Lineup, season: RecSeason): string | null {
  const title = String(lineup.title || lineup.name || '');
  if (!/专属/.test(title)) return null;
  for (const id of lineup.hexRec) {
    const augment = season.augments[id];
    if (augment && /获得\d*个【/.test(augment.desc || '')) return id;
  }
  const norm = (value: string) => value.replace(/[\s、，,·\-]/g, '');
  const normalizedTitle = norm(title);
  for (const id of lineup.hexRec) {
    const augment = season.augments[id];
    if (!augment) continue;
    const name = norm(augment.name);
    if (name.length >= 2 && normalizedTitle.includes(name.slice(0, 4))) return id;
  }
  return null;
}

function analyzeItems(
  lineup: Lineup,
  input: RecInput,
  season: RecSeason,
): { rows: ItemPlanRow[]; score?: number; ready: ItemPlanRow[]; craft: ItemPlanRow[]; partial: ItemPlanRow[]; need: ItemPlanRow[] } {
  const inputCount = Object.values(input.items).reduce((sum, n) => sum + (n > 0 ? n : 0), 0);


  const inventory: Record<string, number> = {};
  for (const [id, count] of Object.entries(input.items)) {
    if (season.items[id] && count > 0) inventory[id] = count;
  }

  // 保留每个棋子的实际装备槽。攻略主装只补空槽，备选装不计入缺口。
  const mainCarry = lineup.carries[0] || lineup.board[0]?.hero;
  const orderedUnits = [...lineup.board].sort((a,b) => Number(b.hero === mainCarry) - Number(a.hero === mainCarry));
  const targets = orderedUnits.flatMap(unit => {
    const ids = unit.items.filter(id => season.items[id]);
    if (unit.hero === mainCarry) {
      for (const id of lineup.carryMain) {
        if (ids.length < 3 && season.items[id] && !ids.includes(id)) ids.push(id);
      }
    }
    return ids.map(itemId => ({itemId, heroId: unit.hero}));
  });
  const rows: ItemPlanRow[] = [];

  const remaining = { ...inventory };
  // Each completed primary slot contributes twice a single component.
  const points = (index: number) => targets[index].heroId === mainCarry ? 1 : 0.35;
  let matchedPoints = 0;

  targets.forEach((target, index) => {
    const item = season.items[target.itemId];
    if ((remaining[target.itemId] || 0) > 0) {
      remaining[target.itemId] -= 1;
      rows[index] = { ...target, status: 'ready', have: [], lack: [] };
      matchedPoints += 2 * points(index);
      return;
    }
    const [a, b] = item.from;
    const canCraft = a === b ? (remaining[a] || 0) >= 2 : (remaining[a] || 0) >= 1 && (remaining[b] || 0) >= 1;
    if (canCraft && item.from.length === 2) {
      remaining[a] -= 1;
      remaining[b] -= 1;
      rows[index] = { ...target, status: 'craft', have: [], lack: [] };
      matchedPoints += 2 * points(index);
      return;
    }
    const temp = remaining;
    const have: string[] = [];
    const lack: string[] = [];
    for (const componentId of item.from) {
      if ((temp[componentId] || 0) > 0) {
        temp[componentId] -= 1;
        have.push(componentId);
      } else {
        lack.push(componentId);
      }
    }
    matchedPoints += have.length * points(index);
    rows[index] = {
      ...target,
      status: have.length ? 'partial' : 'need',
      have,
      lack,
    };
  });

  const alternative = lineup.carryBackup.find(id => remaining[id] > 0 && !targets.some(t => t.itemId === id));
  const score = inputCount ? Math.min(1, (matchedPoints + (alternative ? 0.6 : 0)) / 6) : undefined;
  return {
    rows: rows.filter(Boolean),
    score,
    ready: rows.filter((row) => row?.status === 'ready'),
    craft: rows.filter((row) => row?.status === 'craft'),
    partial: rows.filter((row) => row?.status === 'partial'),
    need: rows.filter((row) => row?.status === 'need'),
  };
}

function buildBattlePlan(
  lineup: Lineup,
  input: RecInput,
  season: RecSeason,
  itemRows: ItemPlanRow[],
): BattlePlan {
  const parsed = parseRollEvents(input, lineup, season);
  const cur = roundValue(input.round) || (input.stage ? input.stage * 10 + 1 : 0);
  const lv = input.level || estimateLevel(input.round, input.stage);
  const lvKnown = Boolean(input.level);
  const gold = input.gold || 0;
  const goldKnown = Boolean(input.gold);
  const lowHp = input.hp === '20-40' || input.hp === '<20';
  const events = parsed.events;
  const ownedNames = new Set(
    input.heroes.map((id) => heroName(season, id)).filter(Boolean),
  );
  const doneNames = new Set(input.threeDone);
  const threeNames = [...new Set(lineup.three.map((id) => heroName(season, id)).filter(Boolean))];
  const allThreeDone = threeNames.length > 0 && threeNames.every((name) => doneNames.has(name));
  const costOf = (id: string) => season.heroes[id]?.cost || 0;
  const threeCosts = lineup.three.map(costOf).filter((cost) => cost > 0);
  const minThreeCost = threeCosts.length ? Math.min(...threeCosts) : 5;
  const firstRoll = events.find((event) => event.roll && event.level);
  const firstRollRound = roundValue(events.find((event) => event.roll)?.round);
  let rollLv = 0;
  if (parsed.style === 'reroll') {
    rollLv = firstRoll?.level || (minThreeCost <= 1 ? 5 : minThreeCost <= 2 ? 6 : 7);
  } else if (firstRoll) {
    rollLv = firstRoll.level;
  }

  const rollTargets = (three: boolean) => {
    const base = three && lineup.three.length ? lineup.three : lineup.carries;
    const want = base.filter((id) => {
      const name = heroName(season, id);
      return three ? !doneNames.has(name) : !ownedNames.has(name);
    });
    const list = want.length ? want : lineup.carries;
    return [...new Set(list.map((id) => shortHeroName(heroName(season, id))).filter(Boolean))]
      .slice(0, 3)
      .join('、');
  };

  const next = events.find((event) => roundValue(event.round) > cur);
  const atNow = events.find((event) =>
    event.round === (input.round || (input.stage ? `${input.stage}-1` : '')) || (event.alt && event.alt === input.round),
  );
  const due = lvKnown
    ? events.filter((event) => roundValue(event.round) <= cur && event.level && event.level > lv).slice(-1)[0]
    : undefined;
  const blocked = parsed.noRollBefore > 0 && Math.floor(cur / 10) < parsed.noRollBefore;
  const saveWord = goldKnown && gold >= 50 ? '利息吃满了，继续存着' : '存钱吃利息';

  let action = '';
  let tone: BattlePlan['tone'] = 'plan';
  let hint = '';

  if (!cur) {
    const first = events.find((event) => event.roll) || events[0];
    action = first
      ? `这套的节奏：${first.round}${first.level ? ` 上 ${first.level} 级` : ''}${first.roll ? ' 开始 D' : ''}。先在输入区点一下当前阶段。`
      : '先在输入区选择当前阶段，作战卡会按官方攻略给出这一步该做什么。';
    tone = 'idle';
  } else if (lowHp && cur >= 30) {
    const targetLevel = next && next.level > lv ? next.level : lv;
    action = `血量告急，别等了：${targetLevel > lv ? `现在就上 ${targetLevel} 级，` : ''}D 牌稳血，先把 ${rollTargets(false) || '能打的牌'} 的二星找出来。`;
    tone = 'urgent';
  } else if (atNow && atNow.level > lv) {
    action = atNow.roll
      ? `就是现在：上 ${atNow.level} 级，大 D 找 ${rollTargets(false) || '阵容核心'} 的二星。`
      : `就是现在：上 ${atNow.level} 级，之后继续存钱。`;
    tone = 'urgent';
  } else if (due && due.level > lv) {
    const up = due.level - lv >= 2 ? lv + 1 : due.level;
    action = `攻略 ${due.round} 已经该到 ${due.level} 级了，你落后了：先上 ${up} 级${due.roll ? `，然后 D 找 ${rollTargets(false) || '核心牌'}` : ''}。`;
    tone = 'urgent';
  } else if (atNow && atNow.roll) {
    action = `节奏点到了：在 ${lv} 级大 D 找 ${rollTargets(false) || '核心牌'} 的二星${goldKnown && gold < 30 ? '（金币偏少，先存一点再启动更稳）' : ''}。`;
    tone = 'urgent';
  } else if (
    parsed.style === 'reroll' &&
    rollLv &&
    lv >= rollLv &&
    cur >= firstRollRound &&
    (allThreeDone || lv >= rollLv + 2)
  ) {
    const missingHigh = lineup.board
      .map((unit) => unit.hero)
      .filter((id) => !ownedNames.has(heroName(season, id)) && costOf(id) >= 4)
      .sort((a, b) => costOf(b) - costOf(a));
    const miss = [...new Set(missingHigh.map((id) => shortHeroName(heroName(season, id))))].slice(0, 3).join('、');
    const wantsNine = /上\s*9|拉\s*9|95|9级|九/.test(parsed.text);
    const tgt = lv < 8 ? 8 : lv < 9 && wantsNine ? 9 : 0;
    const left = threeNames.filter((name) => !doneNames.has(name)).map(shortHeroName);
    action = allThreeDone
      ? `三星齐了，停止慢 D：${tgt ? `存钱上 ${tgt} 级，` : ''}补 ${miss || '高费功能卡'}，有钱再把主坦 / 副 C 追到二星。`
      : `${lv} 级已经过了慢 D 的阶段：${tgt ? `先上 ${tgt} 级，` : ''}重点补 ${miss || '高费卡'}，多的钱再顺手刷 ${left.slice(0, 2).join('、') || rollTargets(true)} 三星。`;
    hint = allThreeDone ? '' : '追三英雄都三星后，在作战卡的「追三进度」里勾上。';
    tone = 'urgent';
  } else if (parsed.style === 'reroll' && rollLv && lv >= rollLv && cur >= firstRollRound) {
    const tg = rollTargets(true);
    action = goldKnown && gold < 50
      ? `${lv} 级慢 D：先攒回 50 金，再用多出来的钱刷新追 ${tg || '三星'} 三星。`
      : `${lv} 级慢 D：保持 50 金，多出来的钱拿来刷新，追 ${tg || '三星'} 三星。`;
    tone = 'urgent';
  } else if (blocked) {
    action = `${saveWord}，这套攻略提示 ${parsed.noRollBefore} 阶段前不主动 D 牌。`;
  } else if (next) {
    const gap = next.level > lv
      ? `，${next.round}${next.alt ? `（或 ${next.alt}）` : ''} 目标上 ${next.level} 级${next.roll ? '并启动 D 牌' : ''}`
      : next.roll
        ? `，${next.round} 是 D 牌节点`
        : `，${next.round} 继续按节奏走`;
    action = `现在${saveWord}${gap}。`;
    if (cur < 30 && lineup.guide.early) hint = `前期：${shortTxt(lineup.guide.early, 60)}`;
  } else if (events.length) {
    const missing = lineup.board
      .map((unit) => unit.hero)
      .filter((id) => !ownedNames.has(heroName(season, id)))
      .sort((a, b) => costOf(b) - costOf(a));
    const miss = [...new Set(missing.map((id) => shortHeroName(heroName(season, id))))].slice(0, 3).join('、');
    action = lv < 9 && /上\s*9|拉\s*9|95|9级/.test(parsed.text)
      ? `成型期：钱够就上 9 级，补 ${miss || '高费功能卡'}。`
      : `成型期：${miss ? `补齐 ${miss}，` : ''}有钱就 D 追二星 / 三星。`;
  } else {
    action = parsed.text ? shortTxt(parsed.text, 60) : '按常规节奏：3-2 上 6、4-1 上 8 再 D。';
  }

  /* ---------- 阶段路线（按官方 stages 展开） ---------- */
  const stages = lineup.stages || [];
  const finalSize = lineup.board.length;
  const phases: RoutePhase[] = stages.map((stage, index) => {
    let phaseLevel = stage.key === 'early'
      ? 4
      : stage.key === 'mid'
        ? 6
        : stage.key === 'final'
          ? Math.max(8, finalSize)
          : Number(stage.key.replace('lv', '')) || 7;
    if (stage.key !== 'final' && /^lv/.test(stage.key) && index === stages.length - 1) {
      phaseLevel = Number(stage.key.replace('lv', '')) || phaseLevel;
    }
    const last = stage.key === 'final' || index === stages.length - 1;
    return {
      key: stage.key,
      label: last ? '成型' : stage.label,
      sub: /^lv/.test(stage.key)
        ? stage.label.replace(/^成型\s*·\s*/, '')
        : stage.key === 'final'
          ? stage.label.replace(/^成型\s*·\s*/, '')
          : '',
      level: phaseLevel,
      units: [...new Set(stage.units.map((unit) => unit.hero).filter(Boolean))],
      goal: '',
      current: false,
      done: false,
    };
  });
  for (let i = 1; i < phases.length; i += 1) {
    if (phases[i].level <= phases[i - 1].level) phases[i].level = phases[i - 1].level + 1;
  }
  let curPhase = -1;
  if (lv) {
    phases.forEach((phase, index) => {
      if (lv >= phase.level || index === 0) curPhase = index;
    });
  }
  if (parsed.style === 'reroll' && rollLv && allThreeDone) {
    const nx = phases.findIndex((phase) => phase.level > Math.max(rollLv, lv || 0));
    if (nx > curPhase) curPhase = nx;
  }
  phases.forEach((phase, index) => {
    const lo = index ? phases[index - 1].level + 1 : 0;
    const evs = events.filter((event) => event.level >= lo && event.level <= phase.level);
    const stageData = stages[index];
    if (stageData?.key === 'early') {
      phase.goal = lineup.guide.early ? shortTxt(lineup.guide.early, 34) : '拿过渡牌，攒钱';
    } else if (evs.length) {
      phase.goal = evs.map((event) => `${event.round} 上 ${event.level}${event.roll ? ' 大 D' : ''}`).join('，');
    } else if (index === phases.length - 1) {
      const threeShort = [...new Set(lineup.three.map((id) => shortHeroName(heroName(season, id))).filter(Boolean))].slice(0, 2);
      phase.goal = `${phase.units.length} 张成型${threeShort.length ? `，追 ${threeShort.join('、')} 三星` : ''}`;
    } else {
      phase.goal = `${phase.units.length} 张站位过渡`;
    }
    phase.done = curPhase >= 0 && index < curPhase;
    phase.current = index === curPhase;
  });

  const targetNames = () => {
    const names = lineup.three.length
      ? lineup.three.map((id) => shortHeroName(heroName(season, id)))
      : lineup.carries.map((id) => shortHeroName(heroName(season, id)));
    return [...new Set(names)].slice(0, 3).join('、');
  };
  const route = events.map((event) => ({
    round: event.round,
    level: event.level,
    roll: event.roll,
    targets: event.roll || event.level ? targetNames() : '',
  }));

  const finalNames = new Set(lineup.board.map((unit) => heroName(season, unit.hero)));
  const maxCost = lv ? maxCostAtLevel(lv) : 5;
  const addUnique = (
    map: Map<string, BuyChip>,
    heroId: string,
    why: string,
  ) => {
    if (!heroId || !season.heroes[heroId]) return;
    const name = heroName(season, heroId);
    if (map.has(name)) return;
    map.set(name, {
      heroId,
      why,
      reachable: season.heroes[heroId].cost <= maxCost,
      owned: ownedNames.has(name),
    });
  };

  const must = new Map<string, BuyChip>();
  if (lineup.carries[0]) addUnique(must, lineup.carries[0], '主 C');
  const tankCandidates = lineup.board
    .filter((unit) => unit.r <= 2 && !lineup.carries.includes(unit.hero) && unit.items.length > 0)
    .sort(
      (a, b) =>
        b.items.length - a.items.length ||
        (season.heroes[b.hero]?.cost || 0) - (season.heroes[a.hero]?.cost || 0),
    );
  if (tankCandidates[0]) addUnique(must, tankCandidates[0].hero, '主坦');
  lineup.carries.slice(1).forEach((id) => addUnique(must, id, '核心'));
  lineup.three.forEach((id) => addUnique(must, id, '追三'));
  lineup.board.filter((unit) => unit.items.length >= 2).forEach((unit) => addUnique(must, unit.hero, '带装'));
  const can = new Map<string, BuyChip>();
  lineup.board.forEach((unit) => addUnique(can, unit.hero, ''));
  const transition = new Map<string, BuyChip>();
  lineup.stages
    .filter((stage) => stage.key !== 'final')
    .forEach((stage) =>
      stage.units.forEach((unit) => {
        if (!finalNames.has(heroName(season, unit.hero))) addUnique(transition, unit.hero, '过渡');
      }),
    );

  const sortedByCost = (map: Map<string, BuyChip>) =>
    [...map.values()].sort((a, b) => (season.heroes[a.heroId]?.cost || 0) - (season.heroes[b.heroId]?.cost || 0));

  const goldBand = GOLD_BANDS.find((band) => band.value === input.gold)?.label || '';
  const where = [
    input.round || (input.stage ? `${input.stage >= 6 ? '6+' : input.stage} 阶段` : ''),
    lvKnown ? `${input.level} 级` : lv ? `约 ${lv} 级（估算）` : '',
    goldBand ? `${goldBand} 金` : '',
    input.hp ? `血量 ${input.hp}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  /* ---------- 装备：选秀抢装 + 先别合 ---------- */
  const coreRows = itemRows.slice(0, 6);
  const isFullItem = (itemId: string) => {
    const item = season.items[itemId];
    return Boolean(item && item.type === '成型装备' && item.from.length === 2);
  };
  let grab: GrabItem[] = [];
  let grabFull = false;
  if (cur >= 51) {
    grabFull = true;
    let full = coreRows
      .filter((row) => (row.status === 'need' || row.status === 'partial') && isFullItem(row.itemId))
      .map((row) => ({ itemId: row.itemId, heroId: row.heroId, full: true }));
    if (!full.length) {
      const have = new Set(itemRows.map((row) => row.itemId));
      const mainCarryId = lineup.carries[0] || '';
      const extra = [
        ...itemRows.slice(6).map((row) => ({ itemId: row.itemId, heroId: row.heroId })),
        ...lineup.carryBackup.map((id) => ({ itemId: id, heroId: mainCarryId })),
      ];
      full = extra
        .filter((target) => !have.has(target.itemId) && isFullItem(target.itemId))
        .map((target) => ({ ...target, full: true }));
    }
    grab = full.slice(0, 3);
  } else {
    const orderIndex = (itemId: string) => {
      const idx = lineup.equipOrder.indexOf(itemId);
      return idx < 0 ? 999 : idx;
    };
    const componentNeeds = new Map<string, { itemId: string; n: number; first: number; forItemId: string }>();
    coreRows.forEach((row, rowIndex) => {
      for (const componentId of row.lack || []) {
        if (!season.items[componentId]) continue;
        const existing = componentNeeds.get(componentId);
        if (existing) existing.n += 1;
        else componentNeeds.set(componentId, { itemId: componentId, n: 1, first: rowIndex + 1, forItemId: row.itemId });
      }
    });
    let needs = [...componentNeeds.values()].sort(
      (a, b) => a.first - b.first || b.n - a.n || orderIndex(a.itemId) - orderIndex(b.itemId),
    );
    if (!needs.length) {
      needs = lineup.equipOrder
        .filter((id) => season.items[id])
        .slice(0, 2)
        .map((id, idx) => ({ itemId: id, n: 0, first: idx, forItemId: '' }));
    }
    grab = needs.slice(0, 3).map((need) => ({
      itemId: need.itemId,
      forItemId: need.forItemId || undefined,
    }));
  }

  const targetIds = new Set(itemRows.slice(0, 8).map((row) => row.itemId));
  const neededComponents = new Set<string>();
  itemRows.slice(0, 8).forEach((row) => (row.lack || []).forEach((id) => neededComponents.add(id)));
  const baseInventory: Record<string, number> = {};
  for (const [id, count] of Object.entries(input.items)) {
    const item = season.items[id];
    if (item && item.type === '基础装备' && count > 0) baseInventory[id] = count;
  }
  const dontCraft: DontCraft[] = [];
  for (const item of Object.values(season.items)) {
    if (item.type !== '成型装备' || item.from.length !== 2) continue;
    if (targetIds.has(item.id)) continue;
    const [a, b] = item.from;
    const canCraft = a === b ? (baseInventory[a] || 0) >= 2 : (baseInventory[a] || 0) >= 1 && (baseInventory[b] || 0) >= 1;
    if (!canCraft) continue;
    const comp = item.from.find((id) => neededComponents.has(id));
    if (comp) dontCraft.push({ itemId: item.id, compId: comp });
    if (dontCraft.length >= 2) break;
  }

  if (parsed.assumed) {
    hint = hint || '这套攻略没有写明 D 牌节奏，按常规运营给的建议。';
  }

  return {
    where,
    action,
    tone,
    style: parsed.style,
    styleLabel: parsed.styleLabel,
    assumed: parsed.assumed,
    hint,
    events,
    route,
    phases,
    buy: {
      level: lv,
      maxCost,
      must: sortedByCost(must),
      can: sortedByCost(can).filter((item) => !must.has(season.heroes[item.heroId].name)),
      transition: sortedByCost(transition),
    },
    itemPlan: itemRows.slice(0, 8),
    grab,
    grabFull,
    dontCraft,
    rawGuide: String(lineup.guide.dTime || ''),
  };
}

export function analyzeLineup(lineup: Lineup, input: RecInput, season: RecSeason): RecommendationAnalysis {
  const ownedNames = new Set(input.heroes.map((id) => season.heroes[id]?.name).filter(Boolean));
  const components: RecommendationAnalysis['components'] = {};
  const reasons: RecommendationAnalysis['reasons'] = [];
  const handFilled = hasHandInput(input);

  const names = new Map<string, { heroId: string; weight: number }>();
  for (const unit of lineup.board) {
    const hero = season.heroes[unit.hero];
    if (!hero || names.has(hero.name)) continue;
    const weight = (1 + hero.cost * 0.6) * (lineup.carries.includes(unit.hero) ? 2 : 1);
    names.set(hero.name, { heroId: unit.hero, weight });
  }
  const ownedHeroIds: string[] = [];
  const missingHeroIds: string[] = [];
  let totalWeight = 0;
  let gotWeight = 0;
  for (const [name, item] of names) {
    totalWeight += item.weight;
    if (ownedNames.has(name)) {
      gotWeight += item.weight;
      ownedHeroIds.push(item.heroId);
    } else {
      missingHeroIds.push(item.heroId);
    }
  }
  missingHeroIds.sort((a, b) => (season.heroes[a]?.cost || 0) - (season.heroes[b]?.cost || 0));
  if (input.heroes.length && totalWeight > 0) {
    components.hero = Math.min(1, (ownedHeroIds.includes(lineup.carries[0]) ? 0.45 : 0) + 0.55 * gotWeight / totalWeight);
    const ownedCarryNames = lineup.carries
      .filter((id) => ownedNames.has(heroName(season, id)))
      .map((id) => shortHeroName(heroName(season, id)));
    if (ownedCarryNames.length) {
      reasons.push({ kind: 'hero', text: `已有核心 ${[...new Set(ownedCarryNames)].join('、')}` });
    }
    if (ownedHeroIds.length) {
      reasons.push({ kind: 'hero', text: `成型阵容已有 ${ownedHeroIds.length}/${names.size} 个英雄` });
    }
  }

  const itemInfo = analyzeItems(lineup, input, season);
  if (itemInfo.score != null) {
    components.item = itemInfo.score;
    if (itemInfo.ready.length) {
      reasons.push({
        kind: 'item',
        text: `现成装备可用：${itemInfo.ready.slice(0, 3).map((row) => season.items[row.itemId]?.name).filter(Boolean).join('、')}`,
      });
    }
  }
  if (itemInfo.craft.length) {
    reasons.push({
      kind: 'item',
      text: `散件可直接合成：${itemInfo.craft.slice(0, 3).map((row) => season.items[row.itemId]?.name).filter(Boolean).join('、')}`,
    });
  }

  if (input.augments.length) {
    let total = 0;
    const hits: string[] = [];
    for (const augmentId of input.augments) {
      const augment = season.augments[augmentId];
      if (!augment) continue;
      if (lineup.hexRec.includes(augmentId)) {
        total += 1;
        hits.push(augment.name);
      } else if (lineup.hexAlt.includes(augmentId)) {
        total += 0.6;
        hits.push(augment.name);
      }
    }
    components.augment = Math.min(1, total / input.augments.length);
    if (hits.length) reasons.push({ kind: 'augment', text: `海克斯契合：${hits.slice(0, 3).join('、')}` });
  }

  const quality = lineup.quality;
  if (quality === 'S') reasons.push({ kind: 'meta', text: '官方阵容评级 S' });

  /* ---------- 专属海克斯门槛 ---------- */
  const exclusiveId = findExclusiveAugment(lineup, season);
  let augmentGate: AugmentGateInfo | null = null;
  if (exclusiveId) {
    const augment = season.augments[exclusiveId];
    if (input.augments.includes(exclusiveId)) {
      augmentGate = { augmentId: exclusiveId, gate: 'have' };
      reasons.unshift({
        kind: 'augment',
        text: `已拿到专属海克斯「${augment?.name || ''}」，这套就是为它准备的`,
      });
    } else {
      const r = roundValue(input.round) || (input.stage ? input.stage * 10 + 1 : 0);
      const gate: ExclusiveGate = input.augments.length >= 3 || r > 42 ? 'gone' : 'miss';
      augmentGate = { augmentId: exclusiveId, gate };
      reasons.unshift({
        kind: 'stage',
        text: gate === 'gone'
          ? `要专属海克斯「${augment?.name || ''}」，这局已经拿不到了`
          : `要先拿到专属海克斯「${augment?.name || ''}」才成立`,
      });
    }
  }

  const weights: { key: 'hero' | 'item' | 'augment'; weight: number }[] = [
    { key: 'hero', weight: 0.5 },
    { key: 'item', weight: 0.3 },
    { key: 'augment', weight: 0.14 },
  ];
  let weightSum = 0;
  let weighted = 0;
  for (const { key, weight } of weights) {
    const value = components[key];
    if (value == null) continue;
    weightSum += weight;
    weighted += weight * value;
  }
  let score: number | null = null;
  if (handFilled && weightSum > 0) {
    // 固定尺度，新输入不会稀释已有证据。成型进度由 heroStats 单独展示。
    score = weighted / weights.reduce((sum, entry) => sum + entry.weight, 0);
    if (augmentGate) {
      if (augmentGate.gate === 'have') score += 0.25;
      else if (augmentGate.gate === 'miss') score *= 0.5;
      else score *= 0.15;
    }
    score = Math.max(0, Math.min(1, score));
  }

  /* ---------- 同行判断折扣（仅在玩家手动标记时生效） ---------- */
  const competition = competitionForLineup(lineup, input, season);
  if (score != null && competition.penalty > 0) {
    // 有手牌：真实匹配分减去竞争折扣后 clamp 到 0..1；无手牌 score 保持 null。
    score = Math.max(0, Math.min(1, score - competition.penalty));
  }
  competition.effectiveScore = score != null
    ? score
    : (TIER_RANK[lineup.quality] || 0) - competition.penalty;

  const planned = input.plannedLineupIds.includes(lineup.id);
  if (planned) {
    reasons.unshift({ kind: 'plan', text: '你在本局预定了这套阵容' });
  }
  if (competition.penalty > 0) {
    const verb = handFilled ? '评分' : '排序';
    if (competition.lineupContested) {
      reasons.unshift({
        kind: 'rival',
        text: `已标记同行阵容：这套在同行阵容列表中，${verb}下调 ${Math.round(COMPETITION_PENALTY_PLAN * 100)} 分`,
      });
    }
    if (competition.contestedHeroIds.length) {
      const names = competition.contestedHeroIds
        .map((id) => shortHeroName(heroName(season, id)))
        .filter(Boolean);
      const heroPenalty = Math.min(
        COMPETITION_PENALTY_HERO_CAP,
        competition.contestedHeroIds.length * COMPETITION_PENALTY_HERO,
      );
      reasons.unshift({
        kind: 'rival',
        text: `标记被争抢英雄：${names.join('、')} 在这套阵容中，${verb}下调 ${Math.round(heroPenalty * 100)} 分`,
      });
    }
  }
  if (!reasons.length) {
    reasons.push({
      kind: 'meta',
      text: handFilled
        ? `官方评级 ${quality} 级 · 当前信息没有直接命中，可展开官方攻略继续判断`
        : `官方评级 ${quality} 级 · 填入英雄、装备或海克斯后开始匹配评分`,
    });
  }

  const lackingComponents: string[] = [];
  for (const row of itemInfo.rows.slice(0, 6)) {
    for (const componentId of row.lack) lackingComponents.push(componentId);
  }
  const missingItemIds = itemInfo.rows
    .filter((row) => row.status !== 'ready' && row.status !== 'craft' && row.status !== 'partial')
    .map((row) => row.itemId);

  const battle = buildBattlePlan(lineup, input, season, itemInfo.rows);

  return {
    lineup,
    score,
    components,
    reasons: reasons.slice(0, 5),
    gaps: {
      heroIds: missingHeroIds,
      itemIds: missingItemIds,
      componentIds: [...new Set(lackingComponents)],
    },
    heroStats: { owned: ownedHeroIds.length, total: names.size },
    augmentGate,
    items: {
      ready: itemInfo.ready,
      craft: itemInfo.craft,
      partial: itemInfo.partial,
      need: itemInfo.need,
      rows: itemInfo.rows,
    },
    battle,
    competition,
  };
}

/** 专属海克斯门槛分组：0 = 无门槛/已拿到；1 = 尚未拿到但本局还可能拿到；2 = 本局已拿不到 */
function augmentGateRank(analysis: RecommendationAnalysis): number {
  const gate = analysis.augmentGate?.gate;
  if (gate === 'miss') return 1;
  if (gate === 'gone') return 2;
  return 0;
}

export function rankLineups(input: RecInput, season: RecSeason): RecommendationAnalysis[] {
  return season.lineups
    .map((lineup) => analyzeLineup(lineup, input, season))
    .sort((a, b) => {
      // 推荐是辅助决策：未满足专属海克斯门槛的阵容仍保留在结果里，可手动查看并锁定，
      // 但不排在满足门槛的阵容前面（避免没拿到专属海克斯的专属阵容占据首位）。
      const gateDiff = augmentGateRank(a) - augmentGateRank(b);
      if (gateDiff !== 0) return gateDiff;
      // 有手牌时 score 已含竞争折扣；无手牌时 score 为 null，改用官方评级减折扣排序。
      const sa = a.score ?? a.competition.effectiveScore;
      const sb = b.score ?? b.competition.effectiveScore;
      if (sa != null && sb != null && sa !== sb) return sb - sa;
      return (
        (TIER_RANK[b.lineup.quality] || 0) - (TIER_RANK[a.lineup.quality] || 0) ||
        b.lineup.sortId - a.lineup.sortId
      );
    });
}

export function commonNeeds(ids: string[], input: RecInput, season: RecSeason) {
  const lineups = ids.map((id) => season.lineups.find((lineup) => lineup.id === id)).filter(Boolean) as Lineup[];
  const heroCount: Record<string, { heroId: string; n: number; carry: number }> = {};
  const componentCount: Record<string, { itemId: string; n: number; have: number }> = {};
  for (const lineup of lineups) {
    const seen = new Set<string>();
    for (const unit of lineup.board) {
      const hero = season.heroes[unit.hero];
      if (!hero || seen.has(hero.name)) continue;
      seen.add(hero.name);
      heroCount[hero.name] ||= { heroId: unit.hero, n: 0, carry: 0 };
      heroCount[hero.name].n += 1;
      if (lineup.carries.includes(unit.hero)) heroCount[hero.name].carry += 1;
    }
    const used = new Set<string>();
    const units = lineup.board.slice().sort((a, b) => Number(lineup.carries.includes(b.hero)) - Number(lineup.carries.includes(a.hero)));
    for (const unit of units) {
      for (const itemId of unit.items) {
        if (used.has(itemId) || !season.items[itemId]) continue;
        used.add(itemId);
        for (const componentId of season.items[itemId].from) {
          componentCount[componentId] ||= {
            itemId: componentId,
            n: 0,
            have: input.items[componentId] || 0,
          };
          componentCount[componentId].n += 1;
        }
      }
    }
  }
  const heroNeeds = Object.values(heroCount)
    .filter((item) => item.n >= 2)
    .map((item) => ({ ...item, name: season.heroes[item.heroId]?.name || '', owned: input.heroes.includes(item.heroId) }))
    .sort((a, b) => b.n - a.n || b.carry - a.carry || (season.heroes[a.heroId]?.cost || 0) - (season.heroes[b.heroId]?.cost || 0));
  const componentNeeds = Object.values(componentCount)
    .filter((item) => item.n >= 2)
    .map((item) => ({ ...item, name: season.items[item.itemId]?.name || '', enough: (input.items[item.itemId] || 0) >= item.n }))
    .sort((a, b) => b.n - a.n);
  return { lineups: lineups.length, heroNeeds, componentNeeds };
}

/* -------------------------------------------------------------------------- */
/* 同行判断：排序变化说明与转型建议（全部基于实际计算结果）                      */
/* -------------------------------------------------------------------------- */

/** 去掉同行/争抢英雄标记的输入副本，用于计算未加竞争折扣的基准排名。 */
export function withoutCompetition(input: RecInput): RecInput {
  return { ...input, contestedLineupIds: [], contestedHeroIds: [] };
}

export interface CompetitionMove {
  lineupId: string;
  name: string;
  from: number;
  to: number;
  penalty: number;
}

export interface CompetitionChange {
  changed: boolean;
  moves: CompetitionMove[];
  text: string;
}

/**
 * 比较「未加同行标记」与「加入同行标记」两次排名的实际名次变化。
 * 两个数组需为同一结果范围（例如都过滤到预定阵容内）。
 */
export function explainCompetitionChange(
  baseRanked: RecommendationAnalysis[],
  newRanked: RecommendationAnalysis[],
): CompetitionChange {
  const basePos = new Map(baseRanked.map((item, index) => [item.lineup.id, index + 1]));
  const moves: CompetitionMove[] = [];
  newRanked.forEach((item, index) => {
    const from = basePos.get(item.lineup.id);
    const to = index + 1;
    if (from == null || from === to) return;
    moves.push({
      lineupId: item.lineup.id,
      name: item.lineup.name || item.lineup.title,
      from,
      to,
      penalty: item.competition.penalty,
    });
  });
  if (!moves.length) {
    return { changed: false, moves: [], text: '加入同行/争抢英雄标记后排序未变。' };
  }
  const focused = moves
    .slice()
    .sort((a, b) => Math.abs(b.to - b.from) - Math.abs(a.to - a.from) || a.to - b.to);
  const shown = focused.slice(0, 4);
  const describe = (move: CompetitionMove) =>
    `「${move.name}」第 ${move.from} → 第 ${move.to}（${move.to < move.from ? '上升' : '下调'}）`;
  const rest = moves.length > shown.length ? `；另有 ${moves.length - shown.length} 套名次变化` : '';
  return {
    changed: true,
    moves,
    text: `加入同行/争抢英雄标记后，排序已按竞争折扣重排：${shown.map(describe).join('；')}${rest}。`,
  };
}

export interface TransitionSuggestion {
  analysis: RecommendationAnalysis;
  /** 与当前首选共有的英雄 id */
  sharedHeroIds: string[];
  /** 共有英雄数 / 当前首选英雄数（0..1），越低越适合转型 */
  overlapRatio: number;
  /** 未被标记为同行阵容，且未命中被争抢英雄 */
  clean: boolean;
}

/**
 * 从排名靠前的候选里挑与当前首选英雄重合度低、且没有竞争标记的转型方向。
 * 只在排名前 20 的候选内挑选，基于真实英雄 id 交集计算。
 */
export function suggestTransitionLineups(
  ranked: RecommendationAnalysis[],
  best: RecommendationAnalysis,
  limit = 3,
): TransitionSuggestion[] {
  const bestHeroes = new Set(best.lineup.board.map((unit) => unit.hero).filter(Boolean));
  const pool = ranked.slice(0, 20).filter((item) => item.lineup.id !== best.lineup.id);
  return pool
    .map((analysis, index) => {
      const heroes = [...new Set(analysis.lineup.board.map((unit) => unit.hero).filter(Boolean))];
      const sharedHeroIds = heroes.filter((id) => bestHeroes.has(id));
      return {
        analysis,
        sharedHeroIds,
        overlapRatio: bestHeroes.size ? sharedHeroIds.length / bestHeroes.size : 1,
        clean: !analysis.competition.lineupContested && analysis.competition.contestedHeroIds.length === 0,
        order: index,
      };
    })
    .sort(
      (a, b) =>
        Number(b.clean) - Number(a.clean) ||
        a.overlapRatio - b.overlapRatio ||
        a.sharedHeroIds.length - b.sharedHeroIds.length ||
        a.order - b.order,
    )
    .slice(0, limit)
    .map(({ order, ...rest }) => {
      void order;
      return rest;
    });
}
