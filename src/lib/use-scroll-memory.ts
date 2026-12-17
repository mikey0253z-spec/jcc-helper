'use client';

import { useEffect, useRef, type RefObject } from 'react';

/** 全站主滚动容器（不是 window） */
export const SCROLL_CONTAINER_SELECTOR = '.app-main';
const SCROLL_STORAGE_PREFIX = 'yice:scroll:';
const SAVE_THROTTLE_MS = 150;

export function scrollStorageKey(urlKey: string): string {
  return `${SCROLL_STORAGE_PREFIX}${urlKey}`;
}

/** 最近一次该赛季官方阵容库的 query（以 ? 开头），供详情页 BackToLineups 恢复筛选 */
export function lineupsLastSearchKey(seasonSlug: string): string {
  return `yice:lineups:last-search:${seasonSlug}`;
}

function readScrollPosition(urlKey: string): number | null {
  try {
    const raw = window.sessionStorage.getItem(scrollStorageKey(urlKey));
    if (!raw) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value >= 0 ? value : null;
  } catch {
    return null;
  }
}

function writeScrollPosition(urlKey: string, top: number) {
  try {
    window.sessionStorage.setItem(scrollStorageKey(urlKey), String(Math.max(0, Math.round(top))));
  } catch {
    // 隐私模式或存储空间不足时忽略，不影响浏览。
  }
}

/** 在离开列表前同步记录当前 `.app-main` 滚动位置（避免路由切换时的滚动归位覆盖）。 */
export function saveScrollNow(urlKey: string, top: number) {
  writeScrollPosition(urlKey, top);
}

/**
 * 记住 / 恢复 `.app-main` 的滚动位置。
 *
 * - 挂载且 enabled 后，在 requestAnimationFrame 中恢复 storageKey 对应的 scrollTop；
 * - 滚动时节流写入 sessionStorage；卸载前冲刷尚未写入的位置；
 * - resetKey 变化（结果集合因筛选/搜索变化）时，若已滚过 resetAnchorRef 顶部，
 *   将 `.app-main` 滚回列表开头。
 */
export function useScrollMemory({
  storageKey,
  enabled = true,
  resetKey,
  resetAnchorRef,
  pausedRef,
}: {
  storageKey: string | null;
  enabled?: boolean;
  resetKey?: string;
  resetAnchorRef?: RefObject<HTMLElement | null>;
  /** 已点击列表项准备跳转时置 true：不再写入路由切换造成的临时滚动位置 */
  pausedRef?: RefObject<boolean>;
}) {
  const keyRef = useRef(storageKey);
  keyRef.current = storageKey;
  const lastResetRef = useRef(resetKey);

  useEffect(() => {
    if (!enabled) return;
    const main = document.querySelector<HTMLElement>(SCROLL_CONTAINER_SELECTOR);
    if (!main) return;

    let restoreRaf = 0;
    const restoreTimers: number[] = [];
    const initialKey = keyRef.current;
    if (initialKey) {
      const saved = readScrollPosition(initialKey);
      if (saved !== null && saved > 0) {
        // 路由库可能在首帧之后把内容区滚回顶部：在短暂窗口内多次校正，
        // 但用户一旦手动滚动/触摸就立即停止，避免抢用户的滚动。
        let cancelled = false;
        const cancel = () => {
          cancelled = true;
        };
        main.addEventListener('wheel', cancel, { passive: true, once: true });
        main.addEventListener('touchmove', cancel, { passive: true, once: true });
        main.addEventListener('pointerdown', cancel, { once: true });
        const applyRestore = () => {
          if (cancelled) return;
          const max = Math.max(0, main.scrollHeight - main.clientHeight);
          if (max < saved) return;
          if (Math.abs(main.scrollTop - saved) > 1) main.scrollTop = saved;
        };
        restoreRaf = window.requestAnimationFrame(applyRestore);
        for (const delay of [80, 220, 450]) {
          restoreTimers.push(window.setTimeout(applyRestore, delay));
        }
        restoreTimers.push(
          window.setTimeout(() => {
            main.removeEventListener('wheel', cancel);
            main.removeEventListener('touchmove', cancel);
            main.removeEventListener('pointerdown', cancel);
          }, 520),
        );
      }
    }

    let timer: number | null = null;
    let lastSavedAt = 0;
    let dirty = false;
    let latestTop = 0;

    const write = () => {
      const key = keyRef.current;
      if (key) writeScrollPosition(key, latestTop);
      dirty = false;
      lastSavedAt = Date.now();
    };

    const scheduleSave = () => {
      if (pausedRef?.current) return;
      latestTop = main.scrollTop;
      dirty = true;
      if (timer !== null) return;
      const wait = Math.max(0, SAVE_THROTTLE_MS - (Date.now() - lastSavedAt));
      if (wait === 0) {
        write();
        return;
      }
      timer = window.setTimeout(() => {
        timer = null;
        write();
      }, wait);
    };

    const flush = () => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      if (dirty && !pausedRef?.current) write();
    };

    main.addEventListener('scroll', scheduleSave, { passive: true });
    window.addEventListener('pagehide', flush);

    return () => {
      if (restoreRaf) window.cancelAnimationFrame(restoreRaf);
      restoreTimers.forEach((id) => window.clearTimeout(id));
      main.removeEventListener('scroll', scheduleSave);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [enabled, pausedRef]);

  useEffect(() => {
    const previous = lastResetRef.current;
    lastResetRef.current = resetKey;
    if (!enabled || previous === resetKey) return;
    const anchor = resetAnchorRef?.current;
    const main = document.querySelector<HTMLElement>(SCROLL_CONTAINER_SELECTOR);
    if (!main || !anchor) return;
    const target =
      anchor.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop;
    if (main.scrollTop > target) {
      main.scrollTo({ top: Math.max(0, target), behavior: 'auto' });
    }
  }, [enabled, resetKey, resetAnchorRef]);
}
