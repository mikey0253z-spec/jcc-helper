'use client';

import type { MouseEvent } from 'react';
import clsx from 'clsx';
import { GitCompare } from 'lucide-react';
import { useCompare } from '@/lib/compare';

const COMPARE_HINT = '最多 3 套，本地保存，按赛季隔离';

/** 阵容对比入口按钮：可放在列表行、详情页或推荐卡片里，阻止冒泡避免触发整行跳转。 */
export function CompareButton({
  seasonSlug,
  lineupId,
  title,
  variant = 'icon',
  className,
}: {
  seasonSlug: string;
  lineupId: string;
  title: string;
  variant?: 'icon' | 'button';
  className?: string;
}) {
  const { isCompared, toggle } = useCompare(seasonSlug);
  const active = isCompared(lineupId);
  const ariaLabel = active ? `移出对比 ${title}` : `加入对比 ${title}`;
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    toggle(lineupId);
  };

  if (variant === 'button') {
    return (
      <button
        type="button"
        className={clsx('btn btn-sm compare-btn compare-btn-text', active && 'is-on', className)}
        aria-label={ariaLabel}
        aria-pressed={active}
        title={`${active ? '移出对比' : '加入阵容对比'}（${COMPARE_HINT}）`}
        onClick={handleClick}
      >
        <GitCompare size={15} aria-hidden="true" />
        <span>{active ? '已对比' : '对比'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={clsx('icon-action compare-btn compare-btn-icon', active && 'is-on', className)}
      aria-label={ariaLabel}
      aria-pressed={active}
      title={`${active ? '移出对比' : '加入对比'}（${COMPARE_HINT}）`}
      onClick={handleClick}
    >
      <GitCompare size={18} aria-hidden="true" />
    </button>
  );
}
