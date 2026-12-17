'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import clsx from 'clsx';
import { Check, ChevronDown, Layers3 } from 'lucide-react';
import type { SeasonMeta } from '@/lib/types';

export function SeasonSwitcher({
  seasons,
  currentSeasonId,
}: {
  seasons: SeasonMeta[];
  currentSeasonId: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const segments = pathname.split('/').filter(Boolean);
  const pathSeason = segments[0] === 'lineups' && segments[1] ? segments[1] : null;
  const querySeason = searchParams.get('season');
  const selected =
    (pathSeason && seasons.some((season) => season.slug === pathSeason) && pathSeason) ||
    (querySeason && seasons.some((season) => season.slug === querySeason) && querySeason) ||
    currentSeasonId;
  const selectedMeta = seasons.find((season) => season.slug === selected) || seasons[0];

  useEffect(() => {
    setOpen(false);
  }, [pathname, querySeason]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  function change(slug: string) {
    setOpen(false);
    if (slug === selected) return;
    if (pathSeason) {
      // 详情页 /lineups/<season>/<lineup>：回到该赛季的官方阵容库。
      router.push(`/lineups?season=${encodeURIComponent(slug)}`);
      return;
    }
    // 列表页（/lineups）保留当前筛选 query，只替换 season；
    // 优先读取当前地址栏，确保拿到 replaceState 刚写入的最新筛选状态。
    const currentSearch =
      typeof window !== 'undefined' ? window.location.search : `?${searchParams.toString()}`;
    const params = new URLSearchParams(currentSearch);
    params.set('season', slug);
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <div className={clsx('season-switch-wrap', open && 'is-open')} ref={wrapRef}>
      <button
        type="button"
        className="season-switch"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title="切换赛季数据（全部来自腾讯官方资料库）"
      >
        <Layers3 size={15} aria-hidden="true" />
        <span className="season-switch-text">
          <span>{selectedMeta?.name || '选择赛季'}</span>
        </span>
        <ChevronDown size={14} aria-hidden="true" className="season-chevron" />
      </button>
      {open ? (
        <div className="season-menu" role="listbox" aria-label="选择赛季">
          {seasons.map((season) => {
            const active = season.slug === selected;
            return (
              <button
                key={season.slug}
                type="button"
                role="option"
                aria-selected={active}
                className={clsx('season-option', active && 'is-on')}
                onClick={() => change(season.slug)}
              >
                <span className="season-option-text">
                  <b>{season.name}</b>
                  <em>{season.isCurrent ? '当前赛季' : '历史赛季'} · v{season.version}</em>
                </span>
                {active ? <Check size={15} aria-hidden="true" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

export function SeasonSwitcherFallback() {
  return (
    <span className="season-switch season-switch-fallback">
      <Layers3 size={15} />
      <span className="season-switch-text"><span>赛季</span></span>
    </span>
  );
}
