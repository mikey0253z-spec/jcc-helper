'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import clsx from 'clsx';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { GameImage } from './game-image';

export interface HomeHeroTrait {
  id: string;
  name: string;
  pic: string;
  count: number;
  color: number;
}

export interface HeroSlide {
  id: string;
  href: string;
  name: string;
  quality: string;
  tagName: string;
  splash: string;
  portrait: string;
  traits: HomeHeroTrait[];
}

/** 自动播放用淡入淡出；左右箭头 / 方向键 / 圆点用位移过渡。 */
type HeroMotion = 'initial' | 'fade' | 'next' | 'prev';
const AUTOPLAY_MS = 5500;
const TRANSITION_MS = 520;

export function HomeHeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [index, setIndex] = useState(0);
  const [motion, setMotion] = useState<HeroMotion>('initial');
  const [transitionId, setTransitionId] = useState(0);
  const [leaving, setLeaving] = useState<{ index: number; motion: HeroMotion; id: number } | null>(null);
  const [hoverPaused, setHoverPaused] = useState(false);
  const [failedIds, setFailedIds] = useState<Set<string>>(() => new Set());
  const indexRef = useRef(0);
  const seqRef = useRef(0);
  const leaveTimerRef = useRef<number | null>(null);
  const count = slides.length;
  const safeIndex = count ? index % count : 0;
  const slide = slides[safeIndex];

  useEffect(
    () => () => {
      if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current);
    },
    [],
  );

  // 赛季切换导致 slides 数量变化时，保持索引与当前画面一致
  useEffect(() => {
    indexRef.current = safeIndex;
  }, [safeIndex]);

  const goTo = useCallback(
    (next: number, nextMotion: HeroMotion) => {
      if (!count) return;
      const normalized = ((next % count) + count) % count;
      const current = indexRef.current;
      if (normalized === current) return;
      if (leaveTimerRef.current !== null) window.clearTimeout(leaveTimerRef.current);
      const token = seqRef.current + 1;
      seqRef.current = token;
      // 旧画面保留到过渡结束，避免切换瞬间露底；自动切换淡出，手动切换按方向滑出
      setLeaving({ index: current, motion: nextMotion, id: token });
      indexRef.current = normalized;
      setIndex(normalized);
      setMotion(nextMotion);
      setTransitionId(token);
      leaveTimerRef.current = window.setTimeout(() => {
        leaveTimerRef.current = null;
        setLeaving((currentLeave) => (currentLeave && currentLeave.id === token ? null : currentLeave));
      }, TRANSITION_MS);
    },
    [count],
  );

  useEffect(() => {
    if (count < 2 || hoverPaused) return;
    const timer = window.setTimeout(() => {
      goTo(indexRef.current + 1, 'fade');
    }, AUTOPLAY_MS);
    return () => window.clearTimeout(timer);
  }, [count, hoverPaused, safeIndex, goTo]);

  function go(delta: number) {
    if (!count) return;
    goTo(indexRef.current + delta, delta > 0 ? 'next' : 'prev');
  }

  function goDot(target: number) {
    if (!count || target === safeIndex) return;
    goTo(target, target > safeIndex ? 'next' : 'prev');
  }

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (count < 2) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      go(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      go(1);
    }
  }

  if (!slide) {
    return (
      <section className="home-feature home-feature-empty" aria-label="本期精选阵容">
        <div className="home-feature-empty-inner">
          <span className="home-feature-pick">本期精选</span>
          <h1>这个赛季的官方阵容还在整理中</h1>
          <p>可以先看看官方阵容库或其他赛季。</p>
          <Link href="/lineups" className="home-feature-cta">查看阵容库 <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
      </section>
    );
  }

  const outgoing = leaving && slides[leaving.index] ? slides[leaving.index] : null;

  function renderSlide(item: HeroSlide, isOutgoing: boolean) {
    const splashFailed = failedIds.has(item.id);
    const TitleTag = isOutgoing ? 'div' : 'h1';
    return (
      <>
        <div className="home-feature-media" aria-hidden="true">
          {!splashFailed && item.splash ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.splash}
              alt=""
              className="home-feature-img"
              referrerPolicy="no-referrer"
              draggable={false}
              loading={isOutgoing || safeIndex !== 0 ? 'lazy' : 'eager'}
              onError={() => setFailedIds((current) => new Set(current).add(item.id))}
            />
          ) : (
            <div className="home-feature-fallback">
              <GameImage src={item.portrait} alt={item.name} fallback={item.name} className="home-feature-fallback-portrait" />
            </div>
          )}
          <div className="home-feature-shade" />
        </div>

        <div className="home-feature-copy">
          <div className="home-feature-badges">
            <span className="home-feature-pick">本期精选</span>
            <span>官方攻略</span>
            <span className="home-feature-badge-sep" aria-hidden="true">/</span>
            <span>{item.tagName || '官方阵容'}</span>
          </div>
          <TitleTag className="home-feature-title">{item.name}</TitleTag>
          <div className="home-feature-traits">
            {item.traits.map((trait) => (
              <span className="home-feature-trait" key={trait.id}>
                <GameImage src={trait.pic} alt={trait.name} fallback={trait.name} className="home-feature-trait-icon" />
                <span>{trait.count} {trait.name}</span>
              </span>
            ))}
          </div>
          <Link
            href={item.href}
            className="home-feature-cta"
            tabIndex={isOutgoing ? -1 : undefined}
          >
            查看攻略 <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </>
    );
  }

  return (
    <section
      className={clsx('home-feature', `hero-motion-${motion}`)}
      aria-roledescription="carousel"
      aria-label="本期精选阵容，支持左右方向键切换"
      tabIndex={0}
      onKeyDown={onKeyDown}
      onMouseEnter={() => setHoverPaused(true)}
      onMouseLeave={() => setHoverPaused(false)}
      onFocusCapture={() => setHoverPaused(true)}
      onBlurCapture={() => setHoverPaused(false)}
    >
      {outgoing && leaving ? (
        <div
          key={`leave-${leaving.id}`}
          className={clsx('home-feature-layer', 'is-leaving', `is-${leaving.motion}`)}
          aria-hidden="true"
        >
          {renderSlide(outgoing, true)}
        </div>
      ) : null}
      <div
        key={`enter-${transitionId}-${slide.id}`}
        className={clsx(
          'home-feature-layer',
          'is-entering',
          motion === 'initial' ? 'is-initial' : `is-${motion}`,
        )}
      >
        {renderSlide(slide, false)}
      </div>

      {count > 1 ? (
        <>
          <button type="button" className="home-feature-nav is-prev" onClick={() => go(-1)} aria-label="上一套精选阵容">
            <ChevronLeft size={18} />
          </button>
          <button type="button" className="home-feature-nav is-next" onClick={() => go(1)} aria-label="下一套精选阵容">
            <ChevronRight size={18} />
          </button>
          <div className="home-feature-dots" role="tablist" aria-label="切换精选阵容">
            {slides.map((item, i) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={i === safeIndex}
                aria-label={`第 ${i + 1} 套：${item.name}`}
                className={clsx('home-feature-dot', i === safeIndex && 'is-on')}
                onClick={() => goDot(i)}
              />
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
