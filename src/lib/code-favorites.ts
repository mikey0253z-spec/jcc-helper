import type { OfficialCodeCard } from './official-codes';

/** 收藏阵容码时的本机快照：排行里消失或换赛季后仍能展示名称并复制 */
export interface CodeFavSnapshot {
  id: string;
  seasonSlug: string;
  lineupId: string;
  seasonCode?: string;
  seasonName?: string;
  name: string;
  title: string;
  tier: string;
  tagName: string;
  authorName: string;
  shareCode: string;
  carryName: string;
  carryPic: string;
  updatedAt: string;
}

const CACHE_KEY = 'yice:code-cache:v1';

export function readCodeSnapshots(): Record<string, CodeFavSnapshot> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, CodeFavSnapshot> = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (value && typeof value === 'object' && typeof (value as CodeFavSnapshot).shareCode === 'string') {
        out[id] = value as CodeFavSnapshot;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function writeCodeSnapshots(map: Record<string, CodeFavSnapshot>) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(map));
  } catch {
    /* 隐私模式下忽略 */
  }
}

export function snapshotFromCode(code: OfficialCodeCard): CodeFavSnapshot {
  return {
    id: code.voteId,
    seasonSlug: code.seasonSlug,
    lineupId: code.lineupId,
    seasonCode: code.seasonCode,
    seasonName: code.seasonName,
    name: code.name,
    title: code.title,
    tier: code.tier,
    tagName: code.tagName,
    authorName: code.authorName,
    shareCode: code.shareCode,
    carryName: code.carryName,
    carryPic: code.carryPic,
    updatedAt: code.updatedAt,
  };
}

/** 收藏时写入；已收藏的码再次打开页面时也调用，刷新快照内容 */
export function rememberCodeSnapshots(codes: OfficialCodeCard[]) {
  if (!codes.length) return;
  const map = readCodeSnapshots();
  let changed = false;
  for (const code of codes) {
    map[code.voteId] = snapshotFromCode(code);
    changed = true;
  }
  if (changed) writeCodeSnapshots(map);
}
