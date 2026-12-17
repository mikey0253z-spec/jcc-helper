'use client';

import { Moon, Sun } from 'lucide-react';
import clsx from 'clsx';

/** 默认浅色；点击在暗色/白天之间切换，并记住选择。 */
export function ThemeToggle({ withLabel = false, className }: { withLabel?: boolean; className?: string }) {
  function toggle() {
    const root = document.documentElement;
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    root.dataset.theme = next;
    try {
      window.localStorage.setItem('yice-theme', next);
    } catch {
      /* 忽略隐私模式下的存储失败 */
    }
  }
  return (
    <button
      type="button"
      className={clsx('theme-toggle', withLabel && 'is-text', className)}
      onClick={toggle}
      title="切换白天 / 黑夜模式"
      aria-label="切换白天 / 黑夜模式"
    >
      <Sun size={15} className="theme-icon theme-icon-sun" aria-hidden="true" />
      <Moon size={15} className="theme-icon theme-icon-moon" aria-hidden="true" />
      {withLabel ? <span className="theme-toggle-label">显示模式</span> : null}
    </button>
  );
}
