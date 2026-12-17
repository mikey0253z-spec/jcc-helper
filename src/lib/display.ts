import type { Hero, SeasonData, Tier, Trait } from './types';

/** 统一的游戏版本文案：19.19.2 → 游戏版本 v19.19.2（避免与资料库同步时间混写） */
export function gameVersionText(version?: string | null): string {
  const value = String(version || '').trim();
  if (!value) return '';
  return `游戏版本 v${value.replace(/^v/i, '')}`;
}

/** 资料库同步日期（只保留日期，年月日可读） */
export function syncDateText(value?: string | null): string {
  return formatTimeText(value).slice(5);
}

export const TIER_RANK: Record<string, number> = { S: 5, A: 4, B: 3, C: 2, D: 1 };
export const TIER_LABEL: Record<string, string> = {
  S: 'S 级',
  A: 'A 级',
  B: 'B 级',
  C: 'C 级',
  D: 'D 级',
};

export const COST_LABEL: Record<number, string> = {
  1: '一费',
  2: '二费',
  3: '三费',
  4: '四费',
  5: '五费',
};

export const TRAIT_COLOR_LABEL: Record<number, string> = {
  1: '青铜',
  2: '白银',
  3: '黄金',
  4: '棱彩',
  5: '独特',
};

/** 官方 CDN 的原画地址规则：由官方 heroPaint 与赛季编号拼出。 */
export function splashUrl(
  season: Pick<SeasonData, 'mode' | 'seasonCode'>,
  hero: Hero | null | undefined,
): string {
  if (!hero?.paint) return '';
  const seasonNumber = String(season.seasonCode || '').replace(/^S/i, '');
  const dir = `mode${season.mode}s${seasonNumber}`.toLowerCase();
  return `https://game.gtimg.cn/images/jk/jkimg/${dir}/1624x750/${hero.paint}.jpg`;
}

export function cleanText(input: unknown): string {
  return String(input ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&mdash;/g, '—')
    .replace(/&middot;/g, '·')
    .replace(/&rArr;/g, '→')
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function traitLevelSummary(trait: Trait): string {
  if (!trait.levels.length) return '独特';
  return trait.levels.map((level) => level.num).join(' / ');
}

export function tierClass(tier?: string | null): string {
  const key = String(tier || 'C').toUpperCase();
  return `tier-${['S', 'A', 'B', 'C', 'D'].includes(key) ? key : 'C'}`;
}

export function costClass(cost: number): string {
  return `cost-${Math.min(5, Math.max(1, cost))}`;
}

export function formatTimeText(value?: string | null): string {
  if (!value) return '';
  const date = new Date(String(value).replace(' ', 'T') + (String(value).includes('T') ? '' : '+08:00'));
  if (Number.isNaN(date.getTime())) return String(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 相对时间：刚刚 / N 小时前 / N 天前，超过 7 天回落到日期 */
export function timeAgoText(value?: string | null): string {
  if (!value) return '';
  const date = new Date(String(value).replace(' ', 'T') + (String(value).includes('T') ? '' : '+08:00'));
  if (Number.isNaN(date.getTime())) return String(value);
  const diff = Date.now() - date.getTime();
  if (diff < 0) return formatTimeText(value);
  const hours = diff / 3_600_000;
  if (hours < 1) return '刚刚';
  if (hours < 24) return `${Math.floor(hours)} 小时前`;
  if (hours < 24 * 7) return `${Math.floor(hours / 24)} 天前`;
  return formatTimeText(value);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  const hour = date.getHours();
  const minute = pad(date.getMinutes());
  const period = hour < 6 ? '凌晨' : hour < 12 ? '上午' : hour < 18 ? '下午' : '晚上';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${date.getMonth() + 1}月${date.getDate()}日 ${period}${h12}:${minute}`;
}

export function lineupOrder(a: { quality: string; sortId: number }, b: { quality: string; sortId: number }) {
  return (TIER_RANK[b.quality] || 0) - (TIER_RANK[a.quality] || 0) || b.sortId - a.sortId;
}

export const TIER_ORDER: Tier[] = ['S', 'A', 'B', 'C', 'D'];
