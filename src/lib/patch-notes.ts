import type { Hero, Item, Lineup, Notice, NoticesData, SeasonData, Trait, Augment } from './types';
import { lineupOrder } from './display';
import { computeTraits } from './lineup-search';

/**
 * 从官方版本/修复公告中保守提取「可确认的调整」。
 *
 * 口径：
 * - 只解析 category 为 ver / fix 的公告；
 * - 只在明确的「英雄调整 / 羁绊调整 / 强化符文调整 / 装备调整」分节内收集实体与数值行；
 * - 只在「优化与修复」等修复区域内收集同时包含「修复」与已知实体名的句子；
 * - 方向只按公告文本里的明确方向词判断，绝不从数值升降或游戏语义推测。
 */

export type PatchKind = 'hero' | 'item' | 'trait' | 'augment';
export type PatchDirection = 'buff' | 'nerf' | 'adjust' | 'fix';

export const PATCH_KIND_LABEL: Record<PatchKind, string> = {
  hero: '英雄',
  item: '装备',
  trait: '羁绊',
  augment: '强化符文',
};

export const PATCH_DIRECTION_LABEL: Record<PatchDirection, string> = {
  buff: '加强',
  nerf: '削弱',
  adjust: '调整',
  fix: '修复',
};

export interface PatchRelatedLineup {
  id: string;
  name: string;
  quality: string;
}

export interface PatchEntry {
  noticeId: string;
  noticeTitle: string;
  publishedAt: string | null;
  timeText: string;
  sourceUrl: string;
  kind: PatchKind;
  entityId: string;
  entityName: string;
  entityTypeLabel: string;
  icon: string;
  direction: PatchDirection;
  changeLines: string[];
  relatedLineups: PatchRelatedLineup[];
  context?: string;
}

export interface PatchStats {
  total: number;
  notices: number;
  byDirection: Record<PatchDirection, number>;
  byKind: Record<PatchKind, number>;
}

export interface PatchNoticeSummary {
  noticeId: string;
  noticeTitle: string;
  publishedAt: string | null;
  timeText: string;
  sourceUrl: string;
  count: number;
}

export interface PatchDigest {
  entries: PatchEntry[];
  notices: PatchNoticeSummary[];
  stats: PatchStats;
}

type SeasonSource = Pick<SeasonData, 'heroes' | 'items' | 'traits' | 'augments' | 'lineups'> & {
  /** 当前赛季可购买英雄池（唯一 id），用于在同名多形态英雄中选出唯一代表。 */
  pool?: string[];
};

type DirectionWord = { cat: PatchDirection; start: number; end: number };
type Mode = 'balance' | 'fix' | 'other';

const MAX_CHANGE_LINES = 6;
const MAX_RELATED_LINEUPS = 6;
const FIX_KIND_ORDER: PatchKind[] = ['hero', 'trait', 'augment', 'item'];

const DIRECTIONS: PatchDirection[] = ['buff', 'nerf', 'adjust', 'fix'];
const KINDS: PatchKind[] = ['hero', 'item', 'trait', 'augment'];

interface EntityRef {
  kind: PatchKind;
  id: string;
  name: string;
  icon: string;
}

interface EntityCatalog {
  byKind: Record<PatchKind, Map<string, EntityRef>>;
  /** 阵容 board 里的任意星级/形态 id → 该英雄在当前英雄池中的规范 id */
  heroCanonicalId: Map<string, string>;
}

interface LooseEntity {
  id: string;
  name: string;
  icon: string;
}

interface ParsedEntry {
  ref: EntityRef;
  lines: string[];
  context: string;
  direction: PatchDirection;
}

/* ------------------------------------------------------------------ */
/* 文本工具                                                            */
/* ------------------------------------------------------------------ */

function normalizeKey(value: string): string {
  return String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\s+/g, '')
    .trim();
}

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  ensp: ' ',
  emsp: ' ',
  thinsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  middot: '·',
  bull: '•',
  times: '×',
  divide: '÷',
  rarr: '→',
  rArr: '⇒',
  harr: '↔',
  hArr: '⇔',
  deg: '°',
};

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (match, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    })
    .replace(/&#(\d+);/g, (match, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match;
    })
    .replace(/&([a-zA-Z][a-zA-Z0-9]+);/g, (match, name: string) => NAMED_ENTITIES[name] ?? match);
}

function cleanLine(value: string): string {
  return value
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/** 把公告 HTML 按块拆成纯文本行：</p>、<br>、</li>、</tr> 等作为分块边界。 */
function htmlToBlocks(html: string): string[] {
  return String(html ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|tr|h[1-6]|blockquote|section|article)>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .split(/\r?\n/)
    .map((line) => cleanLine(decodeEntities(line)))
    .filter(Boolean);
}

/** 顶层章节标题：整行恰好是【…】。 */
function parseTopHeader(line: string): string | null {
  const match = /^【([^【】]+)】$/.exec(line);
  return match ? match[1].trim() : null;
}

/** 分节标题：——英雄调整 / ——羁绊调整 / ——强化符文调整 / ——装备调整 等。 */
function parseSectionHeader(line: string): string | null {
  const match = /^[—–\-]{2,}\s*(.+)$/.exec(line);
  return match ? match[1].trim() : null;
}

function sectionKindFromText(text: string): PatchKind | null {
  const t = text.replace(/\s+/g, '');
  if (/英雄调整|弈子调整/.test(t)) return 'hero';
  if (/羁绊调整/.test(t)) return 'trait';
  if (/(强化符文|海克斯).*调整/.test(t)) return 'augment';
  if (/装备调整/.test(t)) return 'item';
  return null;
}

function isProductHeader(text: string): boolean {
  return /商品|活动|商城|宝典|召唤|折扣|返场|礼包|预告|上新|福利|赛事|线下|社区|联名|周边|推荐|抽奖|特惠|礼盒|通行证|登录/.test(
    text,
  );
}

const ARROW_RE = /(?:⇒|→|->|=>|➡|➔|➜|⟶|➞)/;
const CHANGE_WORD_RE = /(?:降低|提升|提高|加强|增强|削弱|下调|上调|增加|减少|移除|新增|不再|改为|调整了?|改动|更新为|替换为)/;
const WORD_COUNT_RE = /\d+(?:\.\d+)?%?\s*(?:\/\s*\d+(?:\.\d+)?%?\s*)+/;

/** 数值变化行：箭头、比例变化、或明确改动表述。 */
function isChangeLine(line: string): boolean {
  return ARROW_RE.test(line) || CHANGE_WORD_RE.test(line) || WORD_COUNT_RE.test(line);
}

const DIRECTION_WORD_RE = /(加强|增强|提升|提高|上调|增加|下调|削弱|降低|减少|修复)/g;
const BUFF_WORDS = new Set(['加强', '增强', '提升', '提高', '上调', '增加']);
const NERF_WORDS = new Set(['下调', '削弱', '降低', '减少']);

/**
 * 收集文本里的方向词（含「修复」，用于阻断方向归属）。
 * 紧接「的」的方向词（如「增加的攻击速度」）是名词修饰，不算改动方向。
 */
function collectDirectionWords(text: string): DirectionWord[] {
  const out: DirectionWord[] = [];
  DIRECTION_WORD_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = DIRECTION_WORD_RE.exec(text))) {
    const word = match[1];
    const next = text[match.index + word.length];
    if (next === '的') continue;
    const cat: PatchDirection = BUFF_WORDS.has(word) ? 'buff' : NERF_WORDS.has(word) ? 'nerf' : 'fix';
    out.push({ cat, start: match.index, end: match.index + word.length });
  }
  return out;
}

type DirectionCounts = Record<PatchDirection, number>;

function emptyCounts(): DirectionCounts {
  return { buff: 0, nerf: 0, adjust: 0, fix: 0 };
}

/** 唯一最大项才算可确认；没有或并列则返回 null。 */
function pickDirection(counts: DirectionCounts): PatchDirection | null {
  const candidates: PatchDirection[] = ['buff', 'nerf', 'fix'];
  const max = Math.max(...candidates.map((key) => counts[key]));
  if (max <= 0) return null;
  const winners = candidates.filter((key) => counts[key] === max);
  return winners.length === 1 ? winners[0] : null;
}

/* ------------------------------------------------------------------ */
/* 实体索引                                                            */
/* ------------------------------------------------------------------ */

function groupByName(rows: LooseEntity[]): Map<string, LooseEntity[]> {
  const groups = new Map<string, LooseEntity[]>();
  for (const row of rows) {
    const key = normalizeKey(row.name);
    if (!key) continue;
    const list = groups.get(key);
    if (list) list.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}

/**
 * 名称精确匹配；同名有多个 id 时，只在官方阵容使用记录里唯一命中才采用，否则跳过。
 */
function buildSimpleRefs(
  kind: PatchKind,
  rows: LooseEntity[],
  usedIds: Set<string>,
): Map<string, EntityRef> {
  const refs = new Map<string, EntityRef>();
  for (const [key, list] of groupByName(rows)) {
    let pick: LooseEntity | null = null;
    if (list.length === 1) {
      pick = list[0];
    } else {
      const used = list.filter((row) => usedIds.has(row.id));
      if (used.length === 1) pick = used[0];
    }
    if (pick) refs.set(key, { kind, id: pick.id, name: pick.name, icon: pick.icon });
  }
  return refs;
}

function buildHeroRefs(season: SeasonSource): {
  refs: Map<string, EntityRef>;
  canonicalId: Map<string, string>;
} {
  const rows: LooseEntity[] = Object.values(season.heroes).map((hero: Hero) => ({
    id: hero.id,
    name: hero.name,
    icon: hero.pic,
  }));
  const pool = new Set<string>(Array.isArray(season.pool) ? season.pool : []);
  const heroById = new Map<string, Hero>();
  for (const hero of Object.values(season.heroes)) heroById.set(hero.id, hero);

  const refs = new Map<string, EntityRef>();
  const canonicalId = new Map<string, string>();

  for (const [key, list] of groupByName(rows)) {
    let pick: string | null = null;
    if (list.length === 1) {
      pick = list[0].id;
    } else {
      const inPool = list.filter((row) => pool.has(row.id));
      if (inPool.length === 1) {
        pick = inPool[0].id;
      } else {
        const buyable = list.filter((row) => Boolean(heroById.get(row.id)?.buyable));
        if (buyable.length === 1) pick = buyable[0].id;
      }
    }
    if (!pick) continue;
    const row = list.find((item) => item.id === pick);
    if (!row) continue;
    refs.set(key, { kind: 'hero', id: row.id, name: row.name, icon: row.icon });
    for (const item of list) canonicalId.set(item.id, row.id);
  }
  return { refs, canonicalId };
}

function buildCatalog(season: SeasonSource): EntityCatalog {
  const hero = buildHeroRefs(season);

  const traitUsed = new Set<string>();
  for (const lineup of season.lineups) {
    for (const row of computeTraits(lineup.board, season)) {
      if (row.activeIndex >= 0) traitUsed.add(row.trait.id);
    }
  }
  const traitRefs = buildSimpleRefs(
    'trait',
    Object.values(season.traits).map((trait: Trait) => ({ id: trait.id, name: trait.name, icon: trait.pic })),
    traitUsed,
  );

  const itemUsed = new Set<string>();
  const augmentUsed = new Set<string>();
  for (const lineup of season.lineups) {
    for (const unit of lineup.board) {
      for (const itemId of unit.items || []) itemUsed.add(itemId);
    }
    for (const itemId of lineup.carryMain || []) itemUsed.add(itemId);
    for (const itemId of lineup.carryBackup || []) itemUsed.add(itemId);
    for (const augmentId of lineup.hexRec || []) augmentUsed.add(augmentId);
    for (const augmentId of lineup.hexAlt || []) augmentUsed.add(augmentId);
  }
  const itemRefs = buildSimpleRefs(
    'item',
    Object.values(season.items).map((item: Item) => ({ id: item.id, name: item.name, icon: item.pic })),
    itemUsed,
  );
  const augmentRefs = buildSimpleRefs(
    'augment',
    Object.values(season.augments).map((augment: Augment) => ({
      id: augment.id,
      name: augment.name,
      icon: augment.icon,
    })),
    augmentUsed,
  );

  return {
    byKind: { hero: hero.refs, trait: traitRefs, item: itemRefs, augment: augmentRefs },
    heroCanonicalId: hero.canonicalId,
  };
}

/**
 * 判断某一行是否是「实体标题」：
 * - 与当前分节类型的实体名精确匹配（如「棱彩巡演：心之钢」）；
 * - 英雄标题带括号形态时先按完整名称匹配，匹配不到再尝试去掉尾部括号；
 * - 羁绊标题带层级前缀如「(7)祖安」时去掉前缀再匹配。
 */
function matchEntityHeading(line: string, kind: PatchKind, catalog: EntityCatalog): EntityRef | null {
  const map = catalog.byKind[kind];
  const direct = map.get(normalizeKey(line));
  if (direct) return direct;

  if (kind === 'hero') {
    const base = line.replace(/\s*[（(][^（）()]*[）)]\s*$/u, '').trim();
    if (base && base !== line) {
      const ref = map.get(normalizeKey(base));
      if (ref) return ref;
    }
  }
  if (kind === 'trait') {
    const stripped = line.replace(/^\s*[（(]\s*\d+\s*[)）]\s*/, '').trim();
    if (stripped && stripped !== line) {
      const ref = map.get(normalizeKey(stripped));
      if (ref) return ref;
    }
  }
  return null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 修复句里是否提及某实体；单字名称只认引号内的提及，避免误伤普通词语。 */
function mentionsEntity(line: string, ref: EntityRef): boolean {
  const key = normalizeKey(ref.name);
  if (!key) return false;
  if (key.length <= 1) {
    return new RegExp(`[“"『「【]\\s*${escapeRegExp(ref.name)}\\s*[”"』」】]`).test(line);
  }
  const normalizedLine = normalizeKey(line);
  if (normalizedLine.includes(key)) return true;
  if (ref.kind === 'augment' && key.endsWith('+')) {
    const base = key.slice(0, -1);
    if (base.length >= 2 && normalizedLine.includes(base)) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ */
/* 方向判定                                                            */
/* ------------------------------------------------------------------ */

/** 导语（第一个章节标题/分节标题之前的内容）拆成句子与逗号子句。 */
function buildIntroClauses(blocks: string[]): string[] {
  const preamble: string[] = [];
  for (const block of blocks) {
    if (parseTopHeader(block) !== null) break;
    if (parseSectionHeader(block) !== null) break;
    if (/紧急修复/.test(block)) break;
    preamble.push(block);
  }
  const clauses: string[] = [];
  for (const sentence of preamble.join(' ').split(/[。！？!?；;\n]+/)) {
    for (const clause of sentence.split(/[，,]/)) {
      const trimmed = clause.trim();
      if (trimmed) clauses.push(trimmed);
    }
  }
  return clauses;
}

/**
 * 导语里「包含实体名的子句」中的方向词：
 * 取实体名之前最近的方向词；前面没有则取子句内后面最近的方向词。
 * 只统计加/减方向词；最近的词若是「修复」则不提供方向证据。
 */
function introDirectionFor(names: string[], clauses: string[]): DirectionCounts {
  const counts = emptyCounts();
  for (const clause of clauses) {
    const words = collectDirectionWords(clause);
    if (!words.length) continue;
    for (const name of names) {
      if (!name) continue;
      let from = 0;
      while (from <= clause.length) {
        const index = clause.indexOf(name, from);
        if (index < 0) break;
        let hit: DirectionWord | null = null;
        for (const word of words) {
          if (word.end <= index) hit = word;
        }
        if (!hit) {
          hit = words.find((word) => word.start >= index + name.length) || null;
        }
        // 只把加/减方向词作为导语证据；最近的词是「修复」时仅作为阻断，不计入
        if (hit && (hit.cat === 'buff' || hit.cat === 'nerf')) counts[hit.cat] += 1;
        from = index + name.length;
      }
    }
  }
  return counts;
}

function introNamesFor(ref: EntityRef): string[] {
  const names = [ref.name];
  if (ref.kind === 'hero') {
    const base = ref.name.replace(/\s*[（(][^（）()]*[）)]\s*$/u, '').trim();
    if (base && base !== ref.name) names.push(base);
  }
  if (ref.kind === 'augment' && ref.name.endsWith('+')) {
    const base = ref.name.slice(0, -1).trim();
    if (base) names.push(base);
  }
  return names;
}

function resolveDirection(lines: string[], ref: EntityRef, introClauses: string[]): PatchDirection {
  const lineCounts = emptyCounts();
  for (const line of lines) {
    for (const word of collectDirectionWords(line)) {
      lineCounts[word.cat] += 1;
    }
  }
  const fromLines = pickDirection(lineCounts);
  if (fromLines) return fromLines;
  if (lineCounts.buff + lineCounts.nerf + lineCounts.fix > 0) {
    // 改动文本自身方向互相矛盾，标为「调整」
    return 'adjust';
  }

  // 逐个别名尝试；完整名称在导语里找不到任何方向线索时，才退回基础名称
  for (const name of introNamesFor(ref)) {
    const intro = introDirectionFor([name], introClauses);
    if (intro.buff + intro.nerf + intro.fix > 0) {
      return pickDirection(intro) || 'adjust';
    }
  }
  return 'adjust';
}

/* ------------------------------------------------------------------ */
/* 单条公告解析                                                        */
/* ------------------------------------------------------------------ */

interface WorkingEntry {
  ref: EntityRef;
  lines: string[];
  seen: Set<string>;
  context: string;
}

function addLine(target: WorkingEntry, line: string): void {
  if (target.lines.length >= MAX_CHANGE_LINES) return;
  const key = normalizeKey(line);
  if (!key || target.seen.has(key)) return;
  target.seen.add(key);
  target.lines.push(line);
}

function parseNotice(notice: Notice, catalog: EntityCatalog): ParsedEntry[] {
  const blocks = htmlToBlocks(notice.html || notice.summary || '');
  const introClauses = buildIntroClauses(blocks);

  const balance = new Map<string, WorkingEntry>();
  const fixEntries = new Map<string, WorkingEntry>();

  let mode: Mode = notice.category === 'fix' ? 'fix' : 'other';
  let kind: PatchKind | null = null;
  let chapter = '';
  let section = '';
  let current: WorkingEntry | null = null;

  const contextNow = (): string =>
    [chapter, section].filter(Boolean).join(' · ') || (notice.category === 'fix' ? '问题修复' : '');

  const flush = (): void => {
    if (!current) return;
    const entry = current;
    current = null;
    if (!entry.lines.length) return;
    const key = `${entry.ref.kind}:${entry.ref.id}`;
    const existing = balance.get(key);
    if (!existing) {
      balance.set(key, entry);
      return;
    }
    for (const line of entry.lines) addLine(existing, line);
    if (!existing.context && entry.context) existing.context = entry.context;
  };

  const recordFixLine = (line: string): void => {
    if (!line.includes('修复')) return;
    const context = contextNow();
    for (const fixKind of FIX_KIND_ORDER) {
      for (const ref of catalog.byKind[fixKind].values()) {
        if (!mentionsEntity(line, ref)) continue;
        const key = `${fixKind}:${ref.id}`;
        let entry = fixEntries.get(key);
        if (!entry) {
          entry = { ref, lines: [], seen: new Set<string>(), context };
          fixEntries.set(key, entry);
        }
        addLine(entry, line);
        if (!entry.context && context) entry.context = context;
      }
    }
  };

  for (const line of blocks) {
    const header = parseTopHeader(line);
    if (header !== null) {
      flush();
      const sectionKind = sectionKindFromText(header);
      if (/优化(与|和)修复/.test(header)) {
        mode = 'fix';
        kind = null;
        section = '';
        chapter = header;
      } else if (sectionKind) {
        mode = 'balance';
        kind = sectionKind;
        section = header;
      } else if (/平衡/.test(header)) {
        mode = 'balance';
        kind = null;
        section = '';
        chapter = header;
      } else if (isProductHeader(header)) {
        mode = 'other';
        kind = null;
        section = '';
        chapter = header;
      } else {
        // 作用域小标题（如【自然之力】【大橘大利】【其他】）：沿用当前区域类型
        chapter = header;
        if (mode === 'balance') {
          kind = null;
          section = '';
        }
      }
      continue;
    }

    // 「同时也针对以下问题完成紧急修复：」等转入修复区域
    if (!line.includes('修复了') && /紧急修复/.test(line)) {
      flush();
      mode = 'fix';
      kind = null;
      section = '';
      if (!chapter) chapter = '问题修复';
      continue;
    }

    const sectionHeader = parseSectionHeader(line);
    if (sectionHeader !== null) {
      flush();
      const sectionKind = sectionKindFromText(sectionHeader);
      if (sectionKind) {
        mode = 'balance';
        kind = sectionKind;
        section = sectionHeader;
      } else if (mode === 'balance') {
        kind = null;
        section = '';
      }
      continue;
    }

    if (mode === 'fix') {
      recordFixLine(line);
      continue;
    }

    if (mode !== 'balance' || !kind) continue;

    const ref = matchEntityHeading(line, kind, catalog);
    if (ref) {
      flush();
      current = { ref, lines: [], seen: new Set<string>(), context: contextNow() };
      continue;
    }

    if (current && isChangeLine(line)) {
      addLine(current, line);
    }
  }
  flush();

  const parsed: ParsedEntry[] = [];
  for (const entry of balance.values()) {
    parsed.push({
      ref: entry.ref,
      lines: entry.lines,
      context: entry.context,
      direction: resolveDirection(entry.lines, entry.ref, introClauses),
    });
  }
  for (const entry of fixEntries.values()) {
    parsed.push({
      ref: entry.ref,
      lines: entry.lines,
      context: entry.context,
      direction: 'fix',
    });
  }
  return parsed;
}

/* ------------------------------------------------------------------ */
/* 关联官方阵容                                                        */
/* ------------------------------------------------------------------ */

interface LineupHitData {
  lineup: Lineup;
  heroIds: Set<string>;
  itemIds: Set<string>;
  traitIds: Set<string>;
  augmentIds: Set<string>;
}

function buildLineupHits(season: SeasonSource, catalog: EntityCatalog): LineupHitData[] {
  return (season.lineups || []).map((lineup) => {
    const heroIds = new Set<string>();
    const itemIds = new Set<string>();
    const augmentIds = new Set<string>();
    for (const unit of lineup.board || []) {
      heroIds.add(catalog.heroCanonicalId.get(unit.hero) ?? unit.hero);
      for (const itemId of unit.items || []) itemIds.add(itemId);
    }
    for (const itemId of lineup.carryMain || []) itemIds.add(itemId);
    for (const itemId of lineup.carryBackup || []) itemIds.add(itemId);
    for (const augmentId of lineup.hexRec || []) augmentIds.add(augmentId);
    for (const augmentId of lineup.hexAlt || []) augmentIds.add(augmentId);
    const traitIds = new Set<string>();
    for (const row of computeTraits(lineup.board, season)) {
      if (row.activeIndex >= 0) traitIds.add(row.trait.id);
    }
    return { lineup, heroIds, itemIds, traitIds, augmentIds };
  });
}

function relatedLineupsFor(entry: EntityRef, hits: LineupHitData[]): PatchRelatedLineup[] {
  const matched = hits.filter((hit) => {
    if (entry.kind === 'hero') return hit.heroIds.has(entry.id);
    if (entry.kind === 'item') return hit.itemIds.has(entry.id);
    if (entry.kind === 'trait') return hit.traitIds.has(entry.id);
    return hit.augmentIds.has(entry.id);
  });
  matched.sort((a, b) => lineupOrder(a.lineup, b.lineup));
  return matched.slice(0, MAX_RELATED_LINEUPS).map((hit) => ({
    id: hit.lineup.id,
    name: hit.lineup.name || hit.lineup.title,
    quality: hit.lineup.quality,
  }));
}

/* ------------------------------------------------------------------ */
/* 对外入口                                                            */
/* ------------------------------------------------------------------ */

function noticeTimestamp(notice: Notice): number {
  const raw = notice.publishedAt || notice.timeText;
  if (!raw) return 0;
  const iso = String(raw).includes('T')
    ? String(raw)
    : `${String(raw).replace(' ', 'T')}+08:00`;
  const time = Date.parse(iso);
  return Number.isNaN(time) ? 0 : time;
}

export function extractPatchNotes(notices: NoticesData, season: SeasonSource): PatchDigest {
  const catalog = buildCatalog(season);
  const lineupHits = buildLineupHits(season, catalog);
  const sourceNotices = (notices?.items || [])
    .filter((notice) => notice.category === 'ver' || notice.category === 'fix')
    .map((notice, index) => ({ notice, index }))
    .sort((a, b) => noticeTimestamp(b.notice) - noticeTimestamp(a.notice) || a.index - b.index)
    .map((row) => row.notice);

  const entries: PatchEntry[] = [];
  for (const notice of sourceNotices) {
    const parsed = parseNotice(notice, catalog);
    for (const item of parsed) {
      const entry: PatchEntry = {
        noticeId: notice.id,
        noticeTitle: notice.title,
        publishedAt: notice.publishedAt,
        timeText: notice.timeText,
        sourceUrl: notice.sourceUrl,
        kind: item.ref.kind,
        entityId: item.ref.id,
        entityName: item.ref.name,
        entityTypeLabel: PATCH_KIND_LABEL[item.ref.kind],
        icon: item.ref.icon,
        direction: item.direction,
        changeLines: item.lines.slice(0, MAX_CHANGE_LINES),
        relatedLineups: relatedLineupsFor(item.ref, lineupHits),
      };
      if (item.context) entry.context = item.context;
      entries.push(entry);
    }
  }

  const byDirection = emptyCounts();
  const byKind: Record<PatchKind, number> = { hero: 0, item: 0, trait: 0, augment: 0 };
  const noticeSummaries = new Map<string, PatchNoticeSummary>();
  for (const entry of entries) {
    byDirection[entry.direction] += 1;
    byKind[entry.kind] += 1;
    const summary = noticeSummaries.get(entry.noticeId);
    if (summary) {
      summary.count += 1;
    } else {
      noticeSummaries.set(entry.noticeId, {
        noticeId: entry.noticeId,
        noticeTitle: entry.noticeTitle,
        publishedAt: entry.publishedAt,
        timeText: entry.timeText,
        sourceUrl: entry.sourceUrl,
        count: 1,
      });
    }
  }

  const stats: PatchStats = {
    total: entries.length,
    notices: noticeSummaries.size,
    byDirection,
    byKind,
  };

  return {
    entries,
    notices: [...noticeSummaries.values()],
    stats,
  };
}

/** 供 UI 校验使用的常量 */
export const PATCH_DIRECTION_ORDER = DIRECTIONS;
export const PATCH_KIND_ORDER = KINDS;
