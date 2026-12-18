export interface OfficialCodeHero {
  key: string;
  heroId: string;
  name: string;
  pic: string;
  cost: number;
  isCarry: boolean;
}

export interface OfficialCodeItem {
  id: string;
  name: string;
  pic: string;
}

export interface OfficialCodeCard {
  voteId: string;
  rank: number;
  seasonSlug: string;
  seasonCode?: string;
  seasonName?: string;
  lineupId: string;
  name: string;
  title: string;
  tier: string;
  tagName: string;
  authorName: string;
  shareCode: string;
  carryName: string;
  carryPic: string;
  updatedAt: string;
  counts: number[];
  total: number;
  myVote: number | null;
  /** 官方阵容完整英雄组成（按费用升序、保留主 C 标记） */
  heroes: OfficialCodeHero[];
  /** 主 C 推荐装备（官方棋盘装备 + 主 C 出装，最多 3 件） */
  items: OfficialCodeItem[];
}

export const VOTE_OPTIONS = [
  { value: 1, label: '夯爆了', tone: 'v1' },
  { value: 2, label: '顶级', tone: 'v2' },
  { value: 3, label: '人上人', tone: 'v3' },
  { value: 4, label: 'NPC', tone: 'v4' },
  { value: 5, label: '拉完了', tone: 'v5' },
];

/** 官方 6 位码是掌上英雄联盟口令码，复制格式为【金铲铲】+短码，不带阵容名。 */
export function formatCodeText(shareCode: string): string {
  return `【金铲铲】${shareCode}`;
}

export const CODE_COPY_SUCCESS = '已复制掌盟阵容码，打开掌上英雄联盟 App 查看并应用阵容';
export const CODE_COPY_FAILURE = '复制没有成功，请手动选择阵容码复制';

export function verdictFor(counts: number[]) {
  const total = counts.reduce((sum, value) => sum + value, 0);
  if (!total) return null;
  const weighted = counts.reduce((sum, value, index) => sum + value * (5 - index), 0) / total;
  if (weighted >= 4.5) return VOTE_OPTIONS[0];
  if (weighted >= 3.5) return VOTE_OPTIONS[1];
  if (weighted >= 2.5) return VOTE_OPTIONS[2];
  if (weighted >= 1.5) return VOTE_OPTIONS[3];
  return VOTE_OPTIONS[4];
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 回退到隐藏 textarea */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
