export type Tier = 'S' | 'A' | 'B' | 'C' | 'D';

export interface HeroStats {
  hp: number;
  ad: number;
  as: number;
  armor: number;
  mr: number;
  range: number;
  mana: string;
}

export interface Hero {
  id: string;
  name: string;
  cost: number;
  pic: string;
  paint: string;
  traits: string[];
  skillName: string;
  skillDesc: string;
  skillIcon: string;
  skillValueDesc: string;
  stats: HeroStats;
  buyable: boolean;
}

export interface TraitLevel {
  num: number;
  color: number;
}

export interface Trait {
  id: string;
  name: string;
  kind: 'race' | 'job';
  pic: string;
  prefix: string;
  desc: string;
  levelsText: string;
  levels: TraitLevel[];
}

export interface Item {
  id: string;
  name: string;
  pic: string;
  type: string;
  basic: string;
  desc: string;
  from: string[];
  fetter: string | null;
}

export interface Augment {
  id: string;
  name: string;
  icon: string;
  desc: string;
  level: number;
}

export interface Unit {
  hero: string;
  items: string[];
  r: number;
  c: number;
  carry?: boolean;
}

export interface LineupStage {
  key: string;
  label: string;
  units: Unit[];
}

export interface LineupGuide {
  early: string;
  dTime: string;
  position: string;
  enemy: string;
  hex: string;
  equip: string;
  card: string;
  task: string;
}

export interface LineupAuthor {
  name: string;
  img: string;
}

export interface HeroReplacement {
  hero: string;
  alts: string[];
}

export interface Lineup {
  id: string;
  slug: string;
  seasonId: string;
  title: string;
  name: string;
  sub: string;
  quality: Tier | string;
  tag: string;
  tagName: string;
  author: LineupAuthor | null;
  time: string;
  version: string;
  sortId: number;
  shareCode: string;
  guide: LineupGuide;
  hexRec: string[];
  hexAlt: string[];
  equipOrder: string[];
  carryMain: string[];
  carryBackup: string[];
  board: Unit[];
  carries: string[];
  stages: LineupStage[];
  three: string[];
  replace: HeroReplacement[];
}

export interface SeasonMeta {
  slug: string;
  sourceId: string;
  name: string;
  mode: string;
  seasonCode: string;
  modeType: number;
  version: string;
  versionStart: string;
  isCurrent: boolean;
  fetchedAt: string;
  dataVersion: string;
  lineupTime: string;
  chessTime: string;
  sourceUrls: Record<string, string | null>;
  counts: {
    lineups: number;
    champions: number;
    pool: number;
    traits: number;
    items: number;
    augments: number;
  };
}

export interface SeasonsIndex {
  currentSeasonId: string;
  fetchedAt: string;
  source: {
    name: string;
    basicConfig: string;
    versionConfig: string;
    tagConfig: string;
    cdnBase: string;
    channel: string;
  };
  seasons: SeasonMeta[];
}

export interface SeasonData extends Omit<SeasonMeta, 'counts' | 'sourceUrls'> {
  sourceUrls: Record<string, string | null>;
  tags: Record<string, string>;
  heroes: Record<string, Hero>;
  pool: string[];
  traits: Record<string, Trait>;
  items: Record<string, Item>;
  augments: Record<string, Augment>;
  lineups: Lineup[];
}

export interface Notice {
  id: string;
  title: string;
  category: 'ver' | 'fix' | 'maint' | 'other';
  publishedAt: string | null;
  timeText: string;
  summary: string;
  html: string;
  sourceUrl: string;
  author: string;
}

export interface NoticesData {
  updatedAt: string;
  source: {
    name: string;
    listUrl: string;
    detailApi: string;
    officialBase: string;
  };
  items: Notice[];
}

export interface User {
  id: string;
  email: string;
  nickname: string | null;
  avatar: string | null;
  createdAt: number;
}

export interface InboxMessage {
  id: number;
  title: string;
  body: string;
  link: string | null;
  createdAt: number;
  read: boolean;
}

export type SyncMap = Record<string, Record<string, { on: boolean; ts: number }>>;
