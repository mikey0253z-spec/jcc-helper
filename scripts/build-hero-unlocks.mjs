/**
 * 生成英雄解锁条件补充数据（public/data/hero-unlocks.json）。
 *
 * 腾讯官方资料库（chess.js）只提供是否能购买，不含解锁条件。
 * 参考“铲铲参谋”英雄页的信息结构（全部 / 需要解锁 + 条件卡），
 * 解锁条件取自其公开补充数据（原始来源：金铲铲大数据 jcc.datatft.com）。
 * 本脚本只做“官方英雄池 ID ← 条件文本”的映射，不改动官方赛季数据。
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, 'public', 'data');
const OUT_FILE = path.join(DATA_DIR, 'hero-unlocks.json');
const EXTRA_BASE = 'https://jcc.suishou.icu/data/extra-';
const SOURCE = {
  name: '金铲铲大数据（jcc.datatft.com）',
  url: 'https://jcc.datatft.com',
  note: '解锁条件为第三方整理，非腾讯官方资料，以游戏内为准。',
};

function normalizeName(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s·・\-_#【】、，,.。:：|/()（）]+/g, '');
}

async function readJson(file, fallback = null) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}

async function fetchJson(url) {
  const response = await fetch(url, { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function mapExtraToSeason(extra, season) {
  const pool = (season.pool || []).map((id) => season.heroes[id]).filter(Boolean);
  const byName = new Map(pool.map((hero) => [normalizeName(hero.name), hero]));
  const byAlias = new Map();
  for (const hero of pool) {
    byAlias.set(normalizeName(hero.name), hero.id);
    if (byAlias.has(normalizeName(hero.name))) byAlias.set(normalizeName(hero.name), hero.id);
  }
  // 官方名与第三方名个别字不同（如 塔莉娅/塔莉垭），用第三方 alias 兜底
  const extraHeroes = extra.heroes || {};
  const aliases = new Map();
  for (const [name, info] of Object.entries(extraHeroes)) {
    for (const alias of [name, ...(Array.isArray(info.alias) ? info.alias : [])]) {
      const key = normalizeName(alias);
      if (key) aliases.set(key, name);
    }
  }
  const heroes = {};
  let mapped = 0;
  for (const [name, info] of Object.entries(extraHeroes)) {
    const unlock = String(info.unlock || '').trim();
    if (!unlock) continue;
    let hero = byName.get(normalizeName(name));
    if (!hero) {
      const officialKey = aliases.get(normalizeName(name));
      if (officialKey && byName.get(normalizeName(officialKey))) hero = byName.get(normalizeName(officialKey));
    }
    if (!hero) {
      // 反向：用第三方 alias 在官方池里找名字
      for (const alias of [name, ...(Array.isArray(info.alias) ? info.alias : [])]) {
        const hit = byName.get(normalizeName(alias));
        if (hit) {
          hero = hit;
          break;
        }
      }
    }
    if (!hero) continue;
    const entry = { name: hero.name, unlock };
    const realCost = Number(info.cost);
    if (Number.isFinite(realCost) && realCost >= 1) entry.cost = realCost;
    const slots = Number(info.slots);
    if (Number.isFinite(slots) && slots >= 1) entry.slots = slots;
    heroes[hero.id] = entry;
    mapped += 1;
  }
  return { heroes, mapped, total: Object.values(extraHeroes).filter((info) => String(info.unlock || '').trim()).length };
}

const index = await readJson(path.join(DATA_DIR, 'seasons.json'));
if (!index) throw new Error('缺少 public/data/seasons.json');
const existing = (await readJson(OUT_FILE)) || {};
const output = {
  updatedAt: new Date().toISOString().slice(0, 10),
  source: SOURCE,
  seasons: { ...(existing.seasons || {}) },
};

for (const meta of index.seasons) {
  const season = await readJson(path.join(DATA_DIR, `${meta.slug}.json`));
  if (!season || !meta.sourceId) continue;
  try {
    const extra = await fetchJson(`${EXTRA_BASE}${encodeURIComponent(meta.sourceId)}.json`);
    const mapped = mapExtraToSeason(extra, season);
    if (mapped.mapped > 0) {
      output.seasons[meta.slug] = {
        sourceSeasonId: meta.sourceId,
        builtAt: String(extra.builtAt || ''),
        heroes: mapped.heroes,
      };
      console.log(`${meta.slug}: ${mapped.mapped}/${mapped.total} 个解锁条件已映射`);
    } else {
      console.log(`${meta.slug}: 无可用解锁数据`);
    }
  } catch (error) {
    console.log(`${meta.slug}: 跳过（${error.message}）`);
  }
}

await fs.writeFile(OUT_FILE, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
console.log(`已写入 ${path.relative(ROOT, OUT_FILE)}`);
