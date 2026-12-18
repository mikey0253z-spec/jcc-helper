'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { ChevronRight } from 'lucide-react';
import { GameImage } from './game-image';
import { TierBadge } from './tier-badge';
import { LineupCardActions } from './lineup-card-actions';

export interface HomeLineupRow {
  id: string;
  name: string;
  quality: string;
  tag: string;
  tagName: string;
  /** 官方阵容攻略更新时间（最近更新排序用） */
  time: string;
  href: string;
  traits: { id: string; name: string; count: number }[];
  units: { key: string; heroId: string; name: string; pic: string; cost: number; isCarry: boolean }[];
  items: { id: string; name: string; pic: string }[];
}

type LineupFilter = 'all' | 'beginner' | 'advanced' | 'recent';

const FILTERS: { key: LineupFilter; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'beginner', label: '新手推荐' },
  { key: 'advanced', label: '高手进阶' },
  { key: 'recent', label: '最近更新' },
];

const MAX_ROWS = 5;

export function HomeLineupTable({
  seasonSlug,
  rows,
  total,
}: {
  seasonSlug: string;
  rows: HomeLineupRow[];
  total: number;
}) {
  const [filter, setFilter] = useState<LineupFilter>('all');
  const lineupsUrl = `/lineups${seasonSlug ? `?season=${encodeURIComponent(seasonSlug)}` : ''}`;
  const shown = useMemo(() => {
    if (filter === 'recent') {
      return rows
        .slice()
        .sort((a, b) => String(b.time || '').localeCompare(String(a.time || '')))
        .slice(0, MAX_ROWS);
    }
    const list = rows.filter((row) => {
      if (filter === 'all') return true;
      if (filter === 'beginner') return row.tag === '1' || row.tagName === '新手推荐';
      return row.tag === '2' || row.tagName === '高手进阶';
    });
    return list.slice(0, MAX_ROWS);
  }, [filter, rows]);

  return (
    <section className="home-lineups" aria-label="精选阵容攻略">
      <div className="home-lineups-bar">
        <div className="home-lineups-heading">
          <h2>精选阵容攻略</h2>
          <div className="home-lineups-tabs" role="tablist" aria-label="按难度筛选阵容">
            {FILTERS.map((item) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={filter === item.key}
                className={clsx('home-lineups-tab', filter === item.key && 'is-on')}
                onClick={() => setFilter(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
        <Link href={lineupsUrl} className="home-lineups-all">
          查看全部 {total} 套 <ChevronRight size={15} aria-hidden="true" />
        </Link>
      </div>

      <div className="home-lineup-table">
        <div className="home-lineup-head" aria-hidden="true">
          <span>评级</span>
          <span>阵容名称 / 核心羁绊</span>
          <span>英雄组成</span>
          <span>主C装备</span>
          <span>操作</span>
        </div>

        {shown.length ? (
          shown.map((row) => (
            <article key={row.id} className="home-lineup-row" data-href={row.href} tabIndex={0}>
              <div className="hl-tier">
                <TierBadge tier={row.quality} />
              </div>
              <div className="hl-info">
                <Link href={row.href} className="hl-name">
                  {row.name}
                </Link>
                <p className="hl-traits">
                  {row.traits.length
                    ? row.traits.map((trait) => `${trait.count} ${trait.name}`).join(' · ')
                    : row.tagName || '官方攻略'}
                </p>
              </div>
              <div className="hl-units">
                {row.units.map((unit) => (
                  <span
                    key={unit.key}
                    className={clsx('hl-unit', `cost-edge-${Math.min(5, Math.max(1, unit.cost))}`, unit.isCarry && 'is-carry')}
                    data-tip={`hero:${unit.heroId}`}
                  >
                    <GameImage src={unit.pic} alt={unit.name} fallback={unit.name} />
                  </span>
                ))}
              </div>
              <div className="hl-items">
                {row.items.length ? (
                  row.items.map((item) => (
                    <span key={item.id} className="hl-item" data-tip={`equip:${item.id}`}>
                      <GameImage src={item.pic} alt={item.name} fallback={item.name} />
                    </span>
                  ))
                ) : (
                  <span className="hl-empty">—</span>
                )}
              </div>
              <div className="hl-actions">
                <LineupCardActions seasonSlug={seasonSlug} lineupId={row.id} title={row.name} />
                <Link href={row.href} className="hl-arrow" aria-label={`查看 ${row.name} 详情`} title="查看阵容详情">
                  <ChevronRight size={18} aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))
        ) : (
          <div className="home-lineup-empty">
            <p>这个赛季暂无「{filter === 'beginner' ? '新手推荐' : filter === 'advanced' ? '高手进阶' : filter === 'recent' ? '最近更新' : '全部'}」分类的阵容。</p>
            <Link href={lineupsUrl} className="home-lineups-all">
              查看全部 {total} 套 <ChevronRight size={15} aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
