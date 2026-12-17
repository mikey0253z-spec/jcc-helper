import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Lineup, NoticesData, SeasonData, SeasonMeta, SeasonsIndex } from './types';
import type { HeroUnlockData, HeroUnlockFile } from './hero-unlocks';

const DATA_DIR = path.join(process.cwd(), 'public', 'data');

async function readJson<T>(file: string): Promise<T> {
  const text = await fs.readFile(path.join(DATA_DIR, file), 'utf8');
  return JSON.parse(text) as T;
}

export async function getSeasonsIndex(): Promise<SeasonsIndex> {
  return readJson<SeasonsIndex>('seasons.json');
}

export function resolveSeasonMeta(index: SeasonsIndex, requested?: string | null): SeasonMeta {
  if (requested) {
    const match = index.seasons.find((season) => season.slug === requested);
    if (match) return match;
  }
  return index.seasons.find((season) => season.slug === index.currentSeasonId) || index.seasons[0];
}

export async function getSeason(requested?: string | null): Promise<SeasonData> {
  const index = await getSeasonsIndex();
  const meta = resolveSeasonMeta(index, requested);
  return readJson<SeasonData>(`${meta.slug}.json`);
}

export async function getSeasonBySlug(slug: string): Promise<SeasonData> {
  const index = await getSeasonsIndex();
  const meta = resolveSeasonMeta(index, slug);
  return readJson<SeasonData>(`${meta.slug}.json`);
}

export async function getAllSeasons(): Promise<SeasonData[]> {
  const index = await getSeasonsIndex();
  return Promise.all(index.seasons.map((meta) => readJson<SeasonData>(`${meta.slug}.json`)));
}

export async function getNotices(): Promise<NoticesData> {
  return readJson<NoticesData>('notices.json');
}

/**
 * 英雄解锁条件（非腾讯官方字段）：读取 public/data/hero-unlocks.json 中该赛季的映射。
 * 没有对应数据（例如旧赛季）时返回 null，英雄页保持原有的全部英雄视图。
 */
export async function getHeroUnlocks(seasonSlug: string): Promise<HeroUnlockData | null> {
  try {
    const file = await readJson<HeroUnlockFile>('hero-unlocks.json');
    const season = file?.seasons?.[seasonSlug];
    if (!file || !season || !season.heroes || !Object.keys(season.heroes).length) return null;
    return {
      updatedAt: file.updatedAt,
      source: file.source,
      heroes: season.heroes,
    };
  } catch {
    return null;
  }
}

export async function getSyncReport(): Promise<Record<string, unknown>> {
  return readJson<Record<string, unknown>>('sync-report.json');
}

export async function getAllLineupParams(): Promise<{ season: string; lineup: string }[]> {
  const index = await getSeasonsIndex();
  const params: { season: string; lineup: string }[] = [];
  for (const meta of index.seasons) {
    const season = await readJson<SeasonData>(`${meta.slug}.json`);
    for (const lineup of season.lineups) {
      params.push({ season: meta.slug, lineup: lineup.id });
    }
  }
  return params;
}

export async function getLineup(seasonSlug: string, lineupId: string): Promise<{
  season: SeasonData;
  lineup: Lineup;
} | null> {
  const index = await getSeasonsIndex();
  const meta = index.seasons.find((item) => item.slug === seasonSlug);
  if (!meta) return null;
  const season = await readJson<SeasonData>(`${meta.slug}.json`);
  const lineup = season.lineups.find((item) => item.id === lineupId);
  if (!lineup) return null;
  return { season, lineup };
}

export async function getOfficialCodes(): Promise<
  {
    seasonSlug: string;
    seasonName: string;
    seasonCode: string;
    lineup: Lineup;
  }[]
> {
  const index = await getSeasonsIndex();
  const rows: { seasonSlug: string; seasonName: string; seasonCode: string; lineup: Lineup }[] = [];
  for (const meta of index.seasons) {
    const season = await readJson<SeasonData>(`${meta.slug}.json`);
    for (const lineup of season.lineups) {
      if (!lineup.shareCode) continue;
      rows.push({
        seasonSlug: meta.slug,
        seasonName: meta.name,
        seasonCode: meta.seasonCode,
        lineup,
      });
    }
  }
  return rows;
}
