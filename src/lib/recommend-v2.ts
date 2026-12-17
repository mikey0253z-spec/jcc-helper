import {
  GOLD_BANDS,
  MAX_CONTESTED_HEROES,
  MAX_CONTESTED_LINEUPS,
  roundsForStage,
  type HpBand,
  type RecInput,
  type RecSeason,
} from './recommend';

/** 推荐页的两种输入模式；只影响界面，不参与评分。 */
export type RecUiMode = 'quick' | 'advanced';

/** UI 模式单独存储，不写进影响算法的 RecInput 对象。 */
export const REC_UI_MODE_KEY = 'yice:rec:ui:v1';

export function parseUiMode(raw: unknown): RecUiMode | null {
  return raw === 'quick' || raw === 'advanced' ? raw : null;
}

export const HP_BANDS: { value: HpBand; label: string }[] = [
  { value: '80+', label: '80+' },
  { value: '60-80', label: '60–80' },
  { value: '40-60', label: '40–60' },
  { value: '20-40', label: '20–40' },
  { value: '<20', label: '<20' },
];

export const LEVELS = [0, 3, 4, 5, 6, 7, 8, 9, 10];

/** 新的一局 / 初始状态：保留旧字段，并把同行判断字段补为空数组。 */
export function makeDefaultInput(initialPlanId: string): RecInput {
  const hasPlan = Boolean(initialPlanId);
  return {
    stage: 0,
    round: '',
    level: 0,
    gold: 0,
    hp: '',
    heroes: [],
    items: {},
    augments: [],
    plannedLineupIds: hasPlan ? [initialPlanId] : [],
    mode: hasPlan ? 'plan' : 'all',
    threeDone: [],
    contestedLineupIds: [],
    contestedHeroIds: [],
  };
}

function uniqueStrings(value: unknown[]): string[] {
  return [...new Set(value.filter((id): id is string => typeof id === 'string'))];
}

/**
 * 清洗本地存储中的 RecInput：旧字段规则不变，新字段（同行判断）缺省补空数组并校验 id。
 * 任何损坏数据回落到 prev，保证已有本地数据不被覆盖。
 */
export function sanitizeSavedInput(raw: unknown, season: RecSeason, prev: RecInput): RecInput {
  if (!raw || typeof raw !== 'object') return prev;
  const s = raw as Record<string, unknown>;
  const next: RecInput = { ...prev };
  let stage = typeof s.stage === 'number' && Number.isFinite(s.stage) ? Math.trunc(s.stage) : prev.stage;
  if (stage === 7) stage = 6;
  next.stage = [0, 1, 2, 3, 4, 5, 6].includes(stage) ? stage : prev.stage;
  next.round =
    typeof s.round === 'string' && next.stage && roundsForStage(next.stage).includes(s.round)
      ? s.round
      : '';
  next.level = typeof s.level === 'number' && LEVELS.includes(s.level) ? s.level : 0;
  next.gold =
    typeof s.gold === 'number' && GOLD_BANDS.some((band) => band.value === s.gold) ? s.gold : 0;
  next.hp = HP_BANDS.some((band) => band.value === s.hp) ? (s.hp as HpBand) : '';
  if (Array.isArray(s.heroes)) {
    next.heroes = [...new Set(s.heroes.filter((id): id is string => typeof id === 'string' && Boolean(season.heroes[id])))];
  }
  if (s.items && typeof s.items === 'object') {
    const items: Record<string, number> = {};
    for (const [id, count] of Object.entries(s.items as Record<string, unknown>)) {
      if (season.items[id] && typeof count === 'number' && count > 0) {
        items[id] = Math.min(9, Math.floor(count));
      }
    }
    next.items = items;
  }
  if (Array.isArray(s.augments)) {
    next.augments = [
      ...new Set(
        s.augments.filter((id): id is string => typeof id === 'string' && Boolean(season.augments[id])),
      ),
    ].slice(0, 3);
  }
  if (Array.isArray(s.plannedLineupIds)) {
    next.plannedLineupIds = [
      ...new Set(
        s.plannedLineupIds.filter(
          (id): id is string => typeof id === 'string' && season.lineups.some((lineup) => lineup.id === id),
        ),
      ),
    ].slice(0, 4);
  }
  if (Array.isArray(s.threeDone)) {
    next.threeDone = s.threeDone.filter((name): name is string => typeof name === 'string');
  }
  if (s.mode === 'plan' || s.mode === 'all') next.mode = s.mode;

  /* ---------- 同行判断（新增可选字段，缺省为空数组） ---------- */
  const lineupExists = (id: string) => season.lineups.some((lineup) => lineup.id === id);
  const heroExists = (id: string) =>
    Boolean(season.heroes[id]) && (!season.pool.length || season.pool.includes(id));
  const prevLineups = Array.isArray(prev.contestedLineupIds) ? prev.contestedLineupIds : [];
  const prevHeroes = Array.isArray(prev.contestedHeroIds) ? prev.contestedHeroIds : [];
  next.lockedId = typeof s.lockedId === 'string' && lineupExists(s.lockedId) ? s.lockedId : undefined;
  next.contestedLineupIds = Array.isArray(s.contestedLineupIds)
    ? uniqueStrings(s.contestedLineupIds).filter(lineupExists).slice(0, MAX_CONTESTED_LINEUPS)
    : uniqueStrings(prevLineups).filter(lineupExists).slice(0, MAX_CONTESTED_LINEUPS);
  next.contestedHeroIds = Array.isArray(s.contestedHeroIds)
    ? uniqueStrings(s.contestedHeroIds).filter(heroExists).slice(0, MAX_CONTESTED_HEROES)
    : uniqueStrings(prevHeroes).filter(heroExists).slice(0, MAX_CONTESTED_HEROES);

  if (!next.plannedLineupIds.length || next.mode !== 'plan') {
    next.mode = next.plannedLineupIds.length && next.mode === 'plan' ? 'plan' : 'all';
  }
  return next;
}
