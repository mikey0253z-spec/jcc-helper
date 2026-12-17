'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { ChevronLeft } from 'lucide-react';
import { lineupsLastSearchKey } from '@/lib/use-scroll-memory';

/**
 * 详情页返回官方阵容库的链接。
 * 初始渲染使用默认 href（避免 hydration mismatch），客户端挂载后若本标签页
 * 最近浏览过该赛季的筛选列表，则替换为带完整筛选 query 的地址。
 */
export function BackToLineups({
  seasonSlug,
  className,
}: {
  seasonSlug: string;
  className?: string;
}) {
  const defaultHref = `/lineups?season=${encodeURIComponent(seasonSlug)}`;
  const [href, setHref] = useState(defaultHref);

  useEffect(() => {
    setHref(defaultHref);
    try {
      const saved = window.sessionStorage.getItem(lineupsLastSearchKey(seasonSlug));
      if (!saved) return;
      const search = saved.startsWith('?') ? saved : `?${saved}`;
      const params = new URLSearchParams(search);
      if (params.get('season') !== seasonSlug) return;
      setHref(`/lineups${search}`);
    } catch {
      // sessionStorage 不可用时保留默认链接。
    }
  }, [defaultHref, seasonSlug]);

  return (
    <Link href={href} className={clsx('back-link', className)}>
      <ChevronLeft size={16} /> 官方阵容库
    </Link>
  );
}
