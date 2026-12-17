'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

type TipData = {
  heroes: Record<string, any>;
  items: Record<string, any>;
  traits: Record<string, any>;
  augments: Record<string, any>;
};

function escapeHtml(value: unknown): string {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function plainText(value: unknown): string {
  return escapeHtml(
    String(value || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]*>/g, '')
      .replace(/\s*\|\s*(?=\()/g, '\n')
      .trim(),
  ).replace(/\n+/g, '<br>');
}

function img(src: string | undefined, cls: string, alt: string) {
  if (!src) return '';
  return `<img class="${cls}" src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`;
}

/** App 内通过 WebView UA 后缀识别；网页端不受影响。 */
function isChanyijuApp(): boolean {
  return typeof navigator !== 'undefined' && /ChanyijuApp\//.test(navigator.userAgent || '');
}

function isHeroTip(el: Element): boolean {
  return (el.getAttribute('data-tip') || '').startsWith('hero:');
}

function traitChip(data: TipData, id: string) {
  const trait = data.traits[id];
  if (!trait) return '';
  return `<span class="rt-trait">${img(trait.pic, 'rt-trait-icon', trait.name)}${escapeHtml(trait.name)}</span>`;
}

function buildTip(kind: string, id: string, data: TipData): string {
  if (kind === 'hero') {
    const hero = data.heroes[id];
    if (!hero) return '';
    const traits = (hero.traits || []).map((traitId: string) => traitChip(data, traitId)).join('');
    return `<div class="rt-head">
        ${img(hero.pic, 'rt-portrait', hero.name)}
        <div><b class="rt-title">${escapeHtml(hero.name)}</b><span class="rt-sub">${escapeHtml(hero.cost)} 费</span></div>
      </div>
      ${traits ? `<div class="rt-traits">${traits}</div>` : ''}
      ${hero.skillName ? `<div class="rt-skill">${img(hero.skillIcon, 'rt-skill-icon', hero.skillName)}<b>${escapeHtml(hero.skillName)}</b></div>` : ''}
      ${hero.skillDesc ? `<div class="rt-desc">${plainText(hero.skillDesc).slice(0, 900)}</div>` : ''}`;
  }
  if (kind === 'equip') {
    const item = data.items[id];
    if (!item) return '';
    const parts = Array.isArray(item.from) ? item.from : [];
    const recipe = parts.length === 2
      ? `<div class="rt-recipe"><span class="rt-recipe-label">合成</span>${parts
          .map((partId: string, index: number) => {
            const comp = data.items[partId];
            const icon = comp ? img(comp.pic, 'rt-recipe-icon', comp.name) : '';
            const plus = index > 0 ? '<span class="rt-recipe-plus">+</span>' : '';
            return `${plus}<span class="rt-recipe-part">${icon}<em>${escapeHtml(comp?.name || partId)}</em></span>`;
          })
          .join('')}</div>`
      : '';
    return `<div class="rt-head">
        ${img(item.pic, 'rt-portrait', item.name)}
        <div><b class="rt-title">${escapeHtml(item.name)}</b><span class="rt-sub">${escapeHtml(item.type)}</span></div>
      </div>
      ${item.basic ? `<div class="rt-stats">${escapeHtml(item.basic)}</div>` : ''}
      ${item.desc ? `<div class="rt-desc">${plainText(item.desc)}</div>` : ''}
      ${recipe}`;
  }
  if (kind === 'hex') {
    const augment = data.augments[id];
    if (!augment) return '';
    const tier = augment.level === 1 ? '白银' : augment.level === 2 ? '黄金' : augment.level === 3 ? '棱彩' : '';
    return `<div class="rt-head">
        ${img(augment.icon, 'rt-portrait', augment.name)}
        <div><b class="rt-title">${escapeHtml(augment.name)}</b><span class="rt-sub">${tier}海克斯</span></div>
      </div>
      ${augment.desc ? `<div class="rt-desc">${plainText(augment.desc)}</div>` : ''}`;
  }
  if (kind === 'trait') {
    const trait = data.traits[id];
    if (!trait) return '';
    const levels = (trait.levels || [])
      .map((level: { num: number; color: number }) => `<span class="rt-level">${escapeHtml(level.num)}</span>`)
      .join('');
    return `<div class="rt-head">
        ${img(trait.pic, 'rt-portrait', trait.name)}
        <div><b class="rt-title">${escapeHtml(trait.name)}</b><span class="rt-sub">${trait.kind === 'race' ? '特质' : '职业'}</span></div>
      </div>
      ${levels ? `<div class="rt-levels">${levels}</div>` : ''}
      ${trait.prefix ? `<div class="rt-desc">${plainText(trait.prefix)}</div>` : ''}
      ${trait.levelsText ? `<div class="rt-desc rt-muted">${plainText(String(trait.levelsText).replace(/\|/g, '\n'))}</div>` : ''}`;
  }
  return '';
}

/** 全站唯一悬停提示层：按 data-tip="hero:id" 这类属性按需加载官方数据；桌面悬停、移动端轻触。 */
export function TooltipLayer({ fallbackSeason }: { fallbackSeason: string }) {
  const pathname = usePathname();
  const tipRef = useRef<HTMLDivElement>(null);
  const currentRef = useRef<Element | null>(null);
  const dataRef = useRef<Record<string, TipData>>({});
  const pendingRef = useRef<Record<string, Promise<TipData | null>>>({});
  const fallbackRef = useRef(fallbackSeason);
  const lastTouchAtRef = useRef(0);
  fallbackRef.current = fallbackSeason;

  function seasonFromLocation(): string {
    try {
      const segments = window.location.pathname.split('/').filter(Boolean);
      if (segments[0] === 'lineups' && segments[1]) return decodeURIComponent(segments[1]);
      const query = new URLSearchParams(window.location.search).get('season');
      if (query) return query;
    } catch {
      /* 忽略 */
    }
    return fallbackRef.current;
  }

  async function loadData(slug: string): Promise<TipData | null> {
    if (dataRef.current[slug]) return dataRef.current[slug];
    if (!pendingRef.current[slug]) {
      // 英雄真实费用补充（官方 chess.js 把 4 位 7 费英雄记为 5）；没有该文件时保持官方值
      const unlockCosts = fetch('/data/hero-unlocks.json')
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null);
      pendingRef.current[slug] = Promise.all([
        fetch(`/data/${encodeURIComponent(slug)}.json`).then((response) =>
          response.ok ? response.json() : null,
        ),
        unlockCosts,
      ])
        .then(([json, unlockFile]) => {
          if (!json) return null;
          const heroes = json.heroes || {};
          const overrides = unlockFile?.seasons?.[slug]?.heroes || {};
          for (const [id, entry] of Object.entries(overrides as Record<string, { cost?: number }>)) {
            const cost = Number(entry?.cost);
            if (heroes[id] && Number.isFinite(cost) && cost >= 1) heroes[id].cost = cost;
          }
          const data: TipData = {
            heroes,
            items: json.items || {},
            traits: json.traits || {},
            augments: json.augments || {},
          };
          dataRef.current[slug] = data;
          return data;
        })
        .catch(() => null)
        .finally(() => {
          delete pendingRef.current[slug];
        });
    }
    return pendingRef.current[slug];
  }

  useEffect(() => {
    const tip = tipRef.current;
    if (!tip) return;
    let raf = 0;

    const place = (x: number, y: number) => {
      if (!tip.classList.contains('is-visible')) return;
      const rect = tip.getBoundingClientRect();
      const pad = 8;
      let left = x + 16;
      let top = y + 18;
      if (left + rect.width > window.innerWidth - pad) left = x - rect.width - 16;
      if (left < pad) left = pad;
      if (top + rect.height > window.innerHeight - pad) top = window.innerHeight - rect.height - pad;
      if (top < pad) top = pad;
      // 用左右/上下双重 clamp，极小屏也不会被视口裁切
      left = Math.min(Math.max(pad, left), Math.max(pad, window.innerWidth - rect.width - pad));
      top = Math.min(Math.max(pad, top), Math.max(pad, window.innerHeight - rect.height - pad));
      tip.style.transform = `translate(${left}px, ${top}px)`;
    };

    const hide = () => {
      currentRef.current = null;
      tip.classList.remove('is-visible');
      tip.setAttribute('aria-hidden', 'true');
    };

    const showFor = async (el: Element, x: number, y: number) => {
      const raw = el.getAttribute('data-tip');
      if (!raw) return;
      const [kind, id] = raw.split(':');
      if (!kind || !id) return;
      if (kind === 'hero' && isChanyijuApp()) return;
      const data = await loadData(seasonFromLocation());
      if (!data || currentRef.current !== el) return;
      const html = buildTip(kind, id, data);
      if (!html) return;
      tip.innerHTML = html;
      tip.classList.add('is-visible');
      tip.setAttribute('aria-hidden', 'false');
      tip.style.transform = 'translate(-9999px, -9999px)';
      raf = requestAnimationFrame(() => place(x, y));
    };

    const onOver = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      const el = (event.target as Element | null)?.closest?.('[data-tip]');
      if (!el) return;
      if (currentRef.current === el) return;
      if (isChanyijuApp() && isHeroTip(el)) {
        hide();
        return;
      }
      currentRef.current = el;
      void showFor(el, event.clientX, event.clientY);
    };
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !currentRef.current) return;
      place(event.clientX, event.clientY);
    };
    const onOut = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || !currentRef.current) return;
      const related = event.relatedTarget as Node | null;
      if (related && currentRef.current.contains(related)) return;
      hide();
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse') return;
      const el = (event.target as Element | null)?.closest?.('[data-tip]');
      if (!el) {
        hide();
        return;
      }
      if (isChanyijuApp() && isHeroTip(el)) {
        hide();
        return;
      }
      lastTouchAtRef.current = Date.now();
      if (currentRef.current === el && tip.classList.contains('is-visible')) {
        hide();
        return;
      }
      currentRef.current = el;
      const rect = el.getBoundingClientRect();
      void showFor(el, rect.left + rect.width / 2, rect.bottom + 8);
    };
    const onHide = () => hide();
    const onClick = () => {
      // 刚由轻触打开的提示，不要被随后的合成 click 立刻关闭
      if (Date.now() - lastTouchAtRef.current < 600) return;
      hide();
    };

    document.addEventListener('pointerover', onOver, true);
    document.addEventListener('pointermove', onMove, true);
    document.addEventListener('pointerout', onOut, true);
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('scroll', onHide, true);
    document.addEventListener('click', onClick, true);
    window.addEventListener('blur', onHide);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('pointerover', onOver, true);
      document.removeEventListener('pointermove', onMove, true);
      document.removeEventListener('pointerout', onOut, true);
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('scroll', onHide, true);
      document.removeEventListener('click', onClick, true);
      window.removeEventListener('blur', onHide);
    };
  }, [pathname]);

  return <div ref={tipRef} className="rich-tip" role="tooltip" aria-hidden="true" />;
}
