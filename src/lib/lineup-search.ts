import { pinyin } from 'pinyin-pro';
import type { Lineup, SeasonData, Trait, Unit } from './types';

export interface ComputedTrait {
  trait: Trait;
  count: number;
  activeIndex: number;
  color: number;
}

export function normalizeText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s·・\-_#【】、，,.。:：|/()（）]+/g, '');
}

function pinyinForms(text: string): { full: string; initials: string } {
  const raw = String(text || '');
  if (!raw) return { full: '', initials: '' };
  try {
    const full = pinyin(raw, { toneType: 'none', type: 'array' }).join('').toLowerCase();
    const initials = pinyin(raw, { pattern: 'first', toneType: 'none', type: 'array' })
      .join('')
      .toLowerCase();
    return { full: normalizeText(full), initials: normalizeText(initials) };
  } catch {
    return { full: '', initials: '' };
  }
}

export function textMatches(text: string | null | undefined, query: string): boolean {
  if (!query) return true;
  if (!text) return false;
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return true;
  const normalizedText = normalizeText(text);
  if (normalizedText.includes(normalizedQuery)) return true;
  const { full, initials } = pinyinForms(text);
  return full.includes(normalizedQuery) || initials.includes(normalizedQuery);
}

export function computeTraits(units: Unit[], season: Pick<SeasonData, 'heroes' | 'traits' | 'items'>): ComputedTrait[] {
  const count: Record<string, number> = {};
  const seen = new Set<string>();
  for (const unit of units) {
    const hero = season.heroes[unit.hero];
    if (!hero || seen.has(hero.name)) continue;
    seen.add(hero.name);
    const own = new Set(hero.traits);
    for (const traitId of hero.traits) {
      if (season.traits[traitId]) count[traitId] = (count[traitId] || 0) + 1;
    }
    for (const itemId of unit.items || []) {
      const item = season.items[itemId];
      if (item?.fetter && season.traits[item.fetter] && !own.has(item.fetter)) {
        own.add(item.fetter);
        count[item.fetter] = (count[item.fetter] || 0) + 1;
      }
    }
  }

  return Object.keys(count)
    .map((traitId) => {
      const trait = season.traits[traitId];
      if (!trait) return null;
      const n = count[traitId];
      let activeIndex = -1;
      trait.levels.forEach((level, index) => {
        if (n >= level.num) activeIndex = index;
      });
      return {
        trait,
        count: n,
        activeIndex,
        color: activeIndex >= 0 ? trait.levels[activeIndex].color : 0,
      };
    })
    .filter((row): row is ComputedTrait => Boolean(row))
    .sort(
      (a, b) =>
        Number(b.activeIndex >= 0) - Number(a.activeIndex >= 0) ||
        b.count - a.count ||
        b.color - a.color,
    );
}

export function keyTraits(
  lineup: Lineup,
  season: Pick<SeasonData, 'heroes' | 'traits' | 'items'>,
): ComputedTrait[] {
  const active = computeTraits(lineup.board, season).filter((row) => row.activeIndex >= 0);
  return active.sort((a, b) => {
    const aNamed = lineup.title.includes(a.trait.name) ? 1 : 0;
    const bNamed = lineup.title.includes(b.trait.name) ? 1 : 0;
    return bNamed - aNamed || b.count - a.count || b.color - a.color;
  });
}

export function lineupMatchesQuery(lineup: Lineup, season: SeasonData, query: string): boolean {
  const q = String(query || '').trim();
  if (!q) return true;
  if (textMatches(lineup.title, q) || textMatches(lineup.name, q) || textMatches(lineup.tagName, q)) {
    return true;
  }
  const heroNames = new Set(lineup.board.map((unit) => season.heroes[unit.hero]?.name).filter(Boolean));
  for (const name of heroNames) {
    if (textMatches(name, q)) return true;
  }
  const activeTraits = computeTraits(lineup.board, season).filter((row) => row.activeIndex >= 0);
  for (const row of activeTraits) {
    if (textMatches(row.trait.name, q)) return true;
  }
  return false;
}
