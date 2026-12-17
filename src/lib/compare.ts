'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '@/components/providers';

/** 同时可对比的阵容上限。 */
export const COMPARE_MAX = 3;

/** 同页多个组件之间同步选择变化的窗口自定义事件名。 */
const COMPARE_EVENT = 'yice:compare-change';

/** 每个赛季独立的对比选择存储键。 */
export function compareStorageKey(seasonSlug: string): string {
  return `yice:compare:v1:${seasonSlug}`;
}

/** 去重、过滤非字符串、截断到上限，保证写入与读取的数据形状一致。 */
function normalizeIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const id = item.trim();
    if (!id || out.includes(id)) continue;
    out.push(id);
    if (out.length >= COMPARE_MAX) break;
  }
  return out;
}

function sameIds(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/** 读取 localStorage；SSR、隐私模式、脏数据都安全回落到空数组。 */
function readCompareIds(key: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    return normalizeIds(JSON.parse(raw) as unknown);
  } catch {
    return [];
  }
}

export interface CompareSelection {
  ids: string[];
  count: number;
  isCompared(id: string): boolean;
  toggle(id: string): void;
  remove(id: string): void;
  replace(oldId: string, newId: string): void;
  clear(): void;
}

/**
 * 读取/修改某个赛季的对比阵容 id 数组（最多 3 套、去重）。
 * - 初始状态恒为空数组，挂载后才从 localStorage 读取，避免 SSR 水合不一致；
 * - 同页其他组件通过 window 自定义事件同步，其他标签页通过 storage 事件同步；
 * - 超过上限时通过全站 Toast 提示。
 */
export function useCompare(seasonSlug: string): CompareSelection {
  const key = compareStorageKey(seasonSlug);
  const { toast } = useToast();
  const [ids, setIds] = useState<string[]>([]);
  const idsRef = useRef<string[]>([]);

  const apply = useCallback((next: string[]) => {
    if (sameIds(idsRef.current, next)) return;
    idsRef.current = next;
    setIds(next);
  }, []);

  // 首次挂载（以及切换赛季）时读取本地存储，并注册同页 / 跨标签页同步。
  useEffect(() => {
    apply(readCompareIds(key));

    const onLocalChange = (event: Event) => {
      const detail = (event as CustomEvent<{ key?: string; ids?: string[] }>).detail;
      if (!detail || detail.key !== key) return;
      apply(normalizeIds(detail.ids));
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== key) return;
      apply(readCompareIds(key));
    };

    window.addEventListener(COMPARE_EVENT, onLocalChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(COMPARE_EVENT, onLocalChange);
      window.removeEventListener('storage', onStorage);
    };
  }, [apply, key]);

  const persist = useCallback(
    (next: string[]) => {
      const clean = normalizeIds(next);
      idsRef.current = clean;
      setIds(clean);
      try {
        window.localStorage.setItem(key, JSON.stringify(clean));
      } catch {
        /* 隐私模式或存储配额不足时仅保留内存态 */
      }
      try {
        window.dispatchEvent(new CustomEvent(COMPARE_EVENT, { detail: { key, ids: clean } }));
      } catch {
        /* 不支持自定义事件的旧环境里，本组件仍已更新 */
      }
    },
    [key],
  );

  const toggle = useCallback(
    (id: string) => {
      const value = String(id || '').trim();
      if (!value) return;
      const current = idsRef.current;
      if (current.includes(value)) {
        persist(current.filter((item) => item !== value));
        toast('已移出对比', 'info');
        return;
      }
      if (current.length >= COMPARE_MAX) {
        toast('最多对比 3 套阵容，先移除一套', 'error');
        return;
      }
      persist([...current, value]);
      toast('已加入对比', 'success');
    },
    [persist, toast],
  );

  const remove = useCallback(
    (id: string) => {
      const value = String(id || '').trim();
      const current = idsRef.current;
      if (!value || !current.includes(value)) return;
      persist(current.filter((item) => item !== value));
      toast('已移出对比', 'info');
    },
    [persist, toast],
  );

  const replace = useCallback(
    (oldId: string, newId: string) => {
      const from = String(oldId || '').trim();
      const to = String(newId || '').trim();
      if (!from || !to || from === to) return;
      const current = idsRef.current;
      const index = current.indexOf(from);
      if (index < 0) return;
      // 新阵容已在对比列表里时忽略，保持列顺序且不产生重复项。
      if (current.includes(to)) return;
      const next = current.slice();
      next[index] = to;
      persist(next);
      toast('已替换对比阵容', 'success');
    },
    [persist, toast],
  );

  const clear = useCallback(() => {
    if (!idsRef.current.length) return;
    persist([]);
    toast('已清空对比', 'info');
  }, [persist, toast]);

  const isCompared = useCallback((id: string) => ids.includes(id), [ids]);

  return useMemo<CompareSelection>(
    () => ({
      ids,
      count: ids.length,
      isCompared,
      toggle,
      remove,
      replace,
      clear,
    }),
    [clear, ids, isCompared, remove, replace, toggle],
  );
}
