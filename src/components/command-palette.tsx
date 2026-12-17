'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { BookOpen, Layers3, Search, Shield, Sparkles, Swords, X } from 'lucide-react';
import type { SeasonData, SeasonsIndex } from '@/lib/types';
import { textMatches } from '@/lib/lineup-search';
import { COST_LABEL } from '@/lib/display';

interface Group {
  title: string;
  icon: React.ReactNode;
  items: { href: string; label: string; meta?: string; sub?: string }[];
}

export function CommandPalette({
  open,
  onClose,
  initialSeasonId,
  seasons,
}: {
  open: boolean;
  onClose: () => void;
  initialSeasonId: string;
  seasons: { slug: string; seasonCode: string; name: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [season, setSeason] = useState<SeasonData | null>(null);
  const [loading, setLoading] = useState(false);
  const activeSlug = useMemo(() => {
    const segments = pathname.split('/').filter(Boolean);
    const pathSeason = segments[0] === 'lineups' && segments[1] ? segments[1] : null;
    return pathSeason || searchParams.get('season') || initialSeasonId;
  }, [initialSeasonId, pathname, searchParams]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setLoading(true);
    let cancelled = false;
    const run = async () => {
      try {
        const indexRes = await fetch('/data/seasons.json');
        const index = (await indexRes.json()) as SeasonsIndex;
        const slug = index.seasons.some((item) => item.slug === activeSlug)
          ? activeSlug
          : index.currentSeasonId;
        const res = await fetch(`/data/${slug}.json`);
        const data = (await res.json()) as SeasonData;
        if (!cancelled) setSeason(data);
      } catch {
        if (!cancelled) setSeason(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeSlug, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    const original = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = original;
    };
  }, [onClose, open]);

  const groups = useMemo<Group[]>(() => {
    if (!season) return [];
    const q = query.trim();
    const slug = season.slug;
    const lineupItems = season.lineups
      .filter((lineup) => !q || textMatches(lineup.title, q) || textMatches(lineup.name, q))
      .slice(0, 5)
      .map((lineup) => ({
        href: `/lineups/${slug}/${lineup.id}`,
        label: lineup.name || lineup.title,
        meta: `${lineup.quality} 级`,
        sub: lineup.title,
      }));
    const heroItems = season.pool
      .map((id) => season.heroes[id])
      .filter((hero) => hero && (!q || textMatches(hero.name, q)))
      .slice(0, 6)
      .map((hero) => ({
        href: `/codex/heroes?season=${slug}&focus=${hero.id}`,
        label: hero.name,
        meta: COST_LABEL[hero.cost] || `${hero.cost} 费`,
      }));
    const itemItems = Object.values(season.items)
      .filter((item) => item.type && item.type !== '-1' && (!q || textMatches(item.name, q)))
      .slice(0, 6)
      .map((item) => ({
        href: `/codex/items?season=${slug}&focus=${item.id}`,
        label: item.name,
        meta: item.type,
      }));
    const traitItems = Object.values(season.traits)
      .filter((trait) => !q || textMatches(trait.name, q))
      .slice(0, 5)
      .map((trait) => ({
        href: `/codex/traits?season=${slug}&focus=${trait.id}`,
        label: trait.name,
        meta: trait.kind === 'race' ? '特质' : '职业',
      }));
    const augmentItems = Object.values(season.augments)
      .filter((augment) => !q || textMatches(augment.name, q))
      .slice(0, 5)
      .map((augment) => ({
        href: `/codex/hexes?season=${slug}&focus=${augment.id}`,
        label: augment.name,
        meta: augment.level === 1 ? '白银' : augment.level === 2 ? '黄金' : '棱彩',
      }));
    const all: Group[] = [
      { title: '官方阵容', icon: <Layers3 size={15} />, items: lineupItems },
      { title: '英雄', icon: <Swords size={15} />, items: heroItems },
      { title: '装备', icon: <Shield size={15} />, items: itemItems },
      { title: '羁绊', icon: <Sparkles size={15} />, items: traitItems },
      { title: '海克斯', icon: <BookOpen size={15} />, items: augmentItems },
    ];
    return all.filter((group) => group.items.length > 0);
  }, [query, season]);

  if (!open) return null;

  const go = (href: string) => {
    onClose();
    router.push(href);
  };

  return (
    <div className="palette-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="palette"
        role="dialog"
        aria-modal="true"
        aria-label="全站搜索"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className="palette-head">
          <Search size={19} aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={season ? `在 ${season.seasonCode} ${season.name} 中搜索阵容、英雄、装备…` : '搜索阵容、英雄、装备…'}
            aria-label="搜索内容"
            autoComplete="off"
          />
          <button type="button" className="palette-close" onClick={onClose} aria-label="关闭搜索">
            <X size={17} />
          </button>
        </header>
        <div className="palette-body">
          {loading ? <p className="palette-empty">正在加载官方资料库…</p> : null}
          {!loading && groups.length === 0 ? (
            <div className="palette-empty">
              <p>{query.trim() ? `没有找到「${query.trim()}」` : '输入关键词，搜索官方阵容、英雄、装备、羁绊与海克斯。'}</p>
            </div>
          ) : null}
          {!loading &&
            groups.map((group) => (
              <div className="palette-group" key={group.title}>
                <div className="palette-group-title">
                  {group.icon}
                  <span>{group.title}</span>
                </div>
                {group.items.map((item) => (
                  <button
                    type="button"
                    key={`${group.title}-${item.href}`}
                    className="palette-row"
                    onClick={() => go(item.href)}
                  >
                    <span className="palette-row-main">
                      <b>{item.label}</b>
                      {item.sub && item.sub !== item.label ? <em>{item.sub}</em> : null}
                    </span>
                    {item.meta ? <span className="palette-row-meta">{item.meta}</span> : null}
                  </button>
                ))}
              </div>
            ))}
        </div>
        <footer className="palette-foot">
          <span>
            <kbd>Esc</kbd> 关闭
          </span>
          <span>数据来自腾讯官方资料库</span>
        </footer>
      </section>
    </div>
  );
}
