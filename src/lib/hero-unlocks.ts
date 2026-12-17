/** 英雄解锁条件（第三方整理，官方资料库未提供）：数据形状 */
export interface HeroUnlockEntry {
  name: string;
  unlock: string;
  /** 真实费用（官方 chess.js 把部分 7 费英雄记为 5；有值时英雄页以它为准） */
  cost?: number;
  /** 装备槽位数（仅部分特殊英雄与官方默认不同） */
  slots?: number;
}

export interface HeroUnlockSource {
  name: string;
  url: string;
  note: string;
}

export interface HeroUnlockData {
  updatedAt: string;
  source: HeroUnlockSource;
  /** 以官方赛季英雄池 id 为 key，只包含需要解锁的英雄 */
  heroes: Record<string, HeroUnlockEntry>;
}

export interface HeroUnlockFile {
  updatedAt: string;
  source: HeroUnlockSource;
  seasons: Record<
    string,
    {
      sourceSeasonId?: string;
      builtAt?: string;
      heroes: Record<string, HeroUnlockEntry>;
    }
  >;
}
