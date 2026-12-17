'use client';

/**
 * 记录每个浏览历史项对应的筛选 query。
 *
 * 背景：项目用原生 history.replaceState 更新筛选 URL（不新增历史、不触发 RSC）。
 * Next 16 的 history state 里保留了 renderedSearch，后退时可能按旧的 renderedSearch
 * 重写地址栏，导致刚写入的筛选参数丢失。Navigation API 的 entry.key 在同一条历史项
 * 上稳定不变，因此用 sessionStorage 以 key 为索引记住每条历史项的 query。
 */
const PREFIX = 'yice:history-search:';
const MAX_ENTRIES = 60;

function currentEntryKey(): string {
  try {
    const nav = (window as unknown as { navigation?: { currentEntry?: { key?: unknown } } }).navigation;
    const key = nav?.currentEntry?.key;
    return typeof key === 'string' ? key : '';
  } catch {
    return '';
  }
}

function readMap(scope: string): Record<string, string> {
  try {
    const raw = window.sessionStorage.getItem(PREFIX + scope);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'string') out[key] = value;
    }
    return out;
  } catch {
    return {};
  }
}

/** 记住当前历史项的规范化 query（不含开头的 ?）。 */
export function rememberHistorySearch(scope: string, search: string) {
  if (typeof window === 'undefined') return;
  const key = currentEntryKey();
  if (!key) return;
  try {
    const map = readMap(scope);
    map[key] = String(search || '').replace(/^\?/, '');
    const keys = Object.keys(map);
    if (keys.length > MAX_ENTRIES) {
      for (const old of keys.slice(0, keys.length - MAX_ENTRIES)) delete map[old];
    }
    window.sessionStorage.setItem(PREFIX + scope, JSON.stringify(map));
  } catch {
    // 隐私模式或存储空间不足时忽略。
  }
}

/** 取当前历史项记住的 query；没有记录或环境不支持时返回 null。 */
export function recallHistorySearch(scope: string): string | null {
  if (typeof window === 'undefined') return null;
  const key = currentEntryKey();
  if (!key) return null;
  const map = readMap(scope);
  return typeof map[key] === 'string' ? map[key] : null;
}
