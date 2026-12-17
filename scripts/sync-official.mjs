#!/usr/bin/env node
/**
 * 铲奕局 · 腾讯官方数据同步
 *
 * 全部游戏内容来自腾讯金铲铲之战官方公开资料：
 *   - jcc.qq.com/data-js/basicConfig.js          赛季与官方资料入口
 *   - game.gtimg.cn/.../versiondataconfig.js     赛季数据版本
 *   - game.gtimg.cn/.../{chess,trait,race,job,equip,hex}.js
 *   - game.gtimg.cn/.../lineup_detail_total.json 官方阵容库
 *   - apps.game.qq.com/cmc/*                     官方公告
 *
 * 运行：npm run sync:data
 * 产物：public/data/seasons.json、public/data/<seasonSlug>.json、notices.json、sync-report.json
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import sanitizeHtml from 'sanitize-html';

process.env.NODE_TLS_REJECT_UNAUTHORIZED ||= '0';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'data');
const SOURCE = {
  basic: 'https://jcc.qq.com/data-js/basicConfig.js',
  versions: 'https://game.gtimg.cn/images/lol/act/jkzlk/js/config/versiondataconfig.js',
  gameBase: 'https://game.gtimg.cn/images/lol/act/jkzlk/js',
  tags: 'https://game.gtimg.cn/images/lol/act/jkzlkauto/json/tagJson/tag.json',
  newsList: 'https://apps.game.qq.com/cmc/cross',
  newsDetail: 'https://apps.game.qq.com/cmc/complexDetail',
  newsTag: '116054',
  officialNewsBase: 'https://jcc.qq.com/#/news/',
};
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 ChanyijuOfficialSync/1.0';

const nowIso = () => new Date().toISOString();
const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');

function unique(list) {
  return [...new Set(list)];
}

function asText(value) {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function splitIds(value) {
  if (Array.isArray(value)) return unique(value.flatMap((item) => splitIds(item)));
  return unique(
    String(value ?? '')
      .split(/[,|]/)
      .map((item) => item.trim())
      .filter((item) => item && item !== '-1' && item !== '0'),
  );
}

function httpsUrl(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (raw.startsWith('//')) return `https:${raw}`;
  if (raw.startsWith('http://')) return `https://${raw.slice(7)}`;
  return raw;
}

function absUrl(value, base) {
  const raw = httpsUrl(value);
  if (!raw) return '';
  if (/^https?:\/\//.test(raw)) return raw;
  return new URL(raw, base).toString();
}

function versionCmp(a, b) {
  const pa = String(a || '')
    .split(/[.\-]/)
    .map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '')
    .split(/[.\-]/)
    .map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff) return diff;
  }
  return 0;
}

async function fetchText(url, { timeout = 30000, retries = 2, headers = {} } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'user-agent': USER_AGENT,
          accept: '*/*',
          ...headers,
        },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
      return await res.text();
    } catch (error) {
      lastError = error;
      if (attempt < retries) await new Promise((resolve) => setTimeout(resolve, 700 * (attempt + 1)));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

async function fetchJson(url, opts) {
  const text = await fetchText(url, opts);
  try {
    return { json: JSON.parse(text), text };
  } catch (error) {
    throw new Error(`JSON 解析失败 ${url}: ${error.message}`);
  }
}

function parseBasicConfig(text) {
  const pick = (re) => (text.match(re) || [])[1];
  const channel = pick(/var\s+channel\s*=\s*'(\d+)'/) || '11';
  const currentId = pick(/var\s+id\s*=\s*'([^']+)'/) || '';

  const seasonAt = text.indexOf('season_tabs');
  const open = text.indexOf('[', seasonAt);
  let depth = 0;
  let close = open;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === '[') depth += 1;
    else if (text[i] === ']') {
      depth -= 1;
      if (depth === 0) {
        close = i;
        break;
      }
    }
  }
  const seasons = [];
  const block = text.slice(open + 1, close);
  for (const rawLine of block.split('\n')) {
    const line = rawLine.trim();
    if (!line.startsWith('{') || line.startsWith('//')) continue;
    const field = (key) =>
      (line.match(new RegExp(`[{,\\s]${key}:\\s*"([^"]*)"`)) || [])[1] || '';
    const id = field('id');
    if (!id) continue;
    seasons.push({
      sourceId: id,
      mode: field('mode'),
      seasonCode: field('season'),
      name: (field('name') || id).replace(/\\n/g, ' · '),
      modeType: Number((line.match(/mode_type:\s*(\d)/) || [])[1] || 1),
    });
  }

  const lineupUrls = {};
  const luAt = text.indexOf('lineup_url:{');
  if (luAt >= 0) {
    const luBlock = text.slice(luAt, luAt + 12000);
    for (const match of luBlock.matchAll(/'([^']+)'\s*:\s*`([^`]*lineup_detail_total\.json)`/g)) {
      lineupUrls[match[1]] = match[2].replace(/\$\{channel\}/g, channel);
    }
  }
  return { channel, currentId, seasons: uniqueBy(seasons, (s) => s.sourceId), lineupUrls };
}

function uniqueBy(items, keyFn) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const key = keyFn(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function arrOfData(raw) {
  const obj = raw && raw.data !== undefined ? raw.data : raw;
  if (Array.isArray(obj)) return obj;
  if (obj && typeof obj === 'object') return Object.values(obj);
  return [];
}

/* -------------------------------------------------------------------------- */
/* 内容模型：只做官方字段的规范化与关联，不补造游戏数据                          */
/* -------------------------------------------------------------------------- */

function buildTraits(traitRaw, raceRaw, jobRaw) {
  const rows = arrOfData(traitRaw);
  const levelsByCheckId = {};
  for (const row of rows) {
    if (!row || row.checkId == null) continue;
    const key = String(row.checkId);
    (levelsByCheckId[key] ||= []).push({ num: Number(row.num) || 0, color: Number(row.color) || 0 });
  }

  const traits = {};
  const addTrait = (raw, kind) => {
    if (!raw || raw.id == null) return;
    const id = String(raw.id);
    let levels = (levelsByCheckId[id] || []).slice().sort((a, b) => a.num - b.num);
    if (!levels.length) {
      const nums = String(raw.numList || '')
        .split('|')
        .map(Number)
        .filter(Boolean);
      levels = nums.map((num, index) => ({
        num,
        color: nums.length === 1 ? 5 : Math.min(index + 1, 4),
      }));
    }
    levels = levels.filter((level, index) => index === 0 || level.num !== levels[index - 1].num);
    traits[id] = {
      id,
      name: String(raw.name || ''),
      kind,
      pic: absUrl(raw.picture, SOURCE.gameBase),
      prefix: String(raw.prefix || ''),
      desc: String(raw.desc2 || raw.realDesc || raw.desc || ''),
      levelsText: String(raw.desc2 || raw.desc || ''),
      levels,
    };
  };

  for (const row of arrOfData(raceRaw)) addTrait(row, 'race');
  for (const row of arrOfData(jobRaw)) addTrait(row, 'job');
  return traits;
}

function buildHeroes(chessRaw, traits) {
  const heroes = {};
  const buyable = [];
  for (const raw of arrOfData(chessRaw)) {
    if (!raw || raw.id == null) continue;
    const id = String(raw.id);
    const cost = Number(raw.price) || 0;
    const traitIds = unique([...splitIds(raw.species), ...splitIds(raw.class)]).filter((tid) => traits[tid]);
    const hero = {
      id,
      name: String(raw.name || ''),
      cost,
      pic: absUrl(raw.picture, SOURCE.gameBase),
      paint: String(raw.heroPaint || ''),
      traits: traitIds,
      skillName: String(raw.skillName || ''),
      skillDesc: String(raw.skillDesc || ''),
      skillIcon: absUrl(raw.skillIcon, SOURCE.gameBase),
      skillValueDesc: String(raw.skillValueDesc || ''),
      stats: {
        hp: Number(raw.initHP) || 0,
        ad: Number(raw.initAttackDamage) || 0,
        as: Number(raw.attackSpeed) || 0,
        armor: Number(raw.armor) || 0,
        mr: Number(raw.magicResist) || 0,
        range: Number(raw.attackRange) || 0,
        mana: `${Number(raw.initMP) || 0}/${Number(raw.maxMP) || 0}`,
      },
      buyable:
        String(raw.heroType) === '0' &&
        String(raw.showHeroTag) === '1' &&
        cost >= 1 &&
        cost <= 5,
    };
    heroes[id] = hero;
  }

  // 可购买英雄池：同名只保留编号最小的条目（与官方资料展示口径一致）
  const poolByName = {};
  Object.values(heroes)
    .filter((hero) => hero.buyable)
    .sort((a, b) => Number(a.id) - Number(b.id))
    .forEach((hero) => {
      if (!poolByName[hero.name]) poolByName[hero.name] = hero.id;
    });
  const pool = Object.values(poolByName)
    .map((id) => heroes[id])
    .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name, 'zh'))
    .map((hero) => hero.id);

  return { heroes, pool };
}

function buildItems(equipRaw, traits) {
  const items = {};
  for (const raw of arrOfData(equipRaw)) {
    if (!raw || raw.id == null) continue;
    const id = String(raw.id);
    const from = [raw.synthesis1, raw.synthesis2]
      .map((x) => String(x || ''))
      .filter((x) => x && x !== '0');
    items[id] = {
      id,
      name: String(raw.name || ''),
      pic: absUrl(raw.picture, SOURCE.gameBase),
      type: String(raw.type || ''),
      basic: String(raw.basicDesc || '').trim(),
      desc: String(raw.desc || ''),
      from: from.length === 2 ? from : [],
      fetter: raw.fetterID && traits[String(raw.fetterID)] ? String(raw.fetterID) : null,
    };
  }
  return items;
}

function buildAugments(hexRaw) {
  const augments = {};
  for (const raw of arrOfData(hexRaw)) {
    if (!raw || raw.id == null) continue;
    const id = String(raw.id);
    augments[id] = {
      id,
      name: String(raw.name || ''),
      icon: absUrl(raw.icon, SOURCE.gameBase),
      desc: String(raw.desc || ''),
      level: Number(raw.level) || 1,
    };
  }
  return augments;
}

/* -------------------------------------------------------------------------- */
/* 官方阵容                                                                     */
/* -------------------------------------------------------------------------- */

function autoPlace(units) {
  const used = new Set(units.filter((u) => u.r && u.c).map((u) => `${u.r},${u.c}`));
  const free = (row, order) => order.map((col) => `${row},${col}`).find((key) => !used.has(key));
  for (const unit of units.filter((u) => !(u.r && u.c))) {
    const key = unit.carry
      ? free(4, [7, 6, 5, 1, 2, 3, 4]) || free(3, [7, 6, 5, 4, 3, 2, 1])
      : free(1, [3, 4, 5, 2, 6, 1, 7]) || free(2, [3, 4, 5, 2, 6, 1, 7]);
    if (!key) continue;
    used.add(key);
    [unit.r, unit.c] = key.split(',').map(Number);
  }
}

function buildLineups(lineupRaw, ctx) {
  const { heroes, items, augments, traits, tags, version, seasonMeta } = ctx;
  const rawList = Array.isArray(lineupRaw?.lineup_list) ? lineupRaw.lineup_list : [];
  const out = [];

  const toUnits = (list) =>
    (Array.isArray(list) ? list : [])
      .filter((u) => u && heroes[String(u.hero_id)])
      .map((u) => {
        const [r, c] = String(u.location || '')
          .split(',')
          .map(Number);
        return {
          hero: String(u.hero_id),
          items: splitIds(u.equipment_id).filter((id) => items[id]),
          r: r || 0,
          c: c || 0,
          carry: Boolean(u.is_carry_hero),
        };
      })
      .filter((u) => u.r >= 1 && u.r <= 4 && u.c >= 1 && u.c <= 7);

  for (const raw of rawList) {
    let detail;
    try {
      detail = typeof raw.detail === 'string' ? JSON.parse(raw.detail) : raw.detail;
    } catch {
      continue;
    }
    if (!detail) continue;

    const board = toUnits(detail.hero_location);
    if (!board.length) continue;
    autoPlace(board);

    const title = String(detail.line_name || '未命名阵容').trim();
    const bracket = (title.match(/【([^】]+)】/) || [])[1] || '';
    const shortName = bracket || title.split(/\s+/)[0] || title;
    const subtitle = bracket ? title.replace(/【[^】]+】/, '').trim() : '';

    const heroName = (id) => (heroes[id] ? heroes[id].name : '');
    let carryNames = unique(board.map((u) => heroName(u.hero))).filter((name) =>
      bracket.includes(name.replace(/\(.*\)/, '').split('·')[0]),
    );
    carryNames = carryNames.filter(
      (name) => !carryNames.some((other) => other !== name && other.includes(name)),
    );
    let carries = board.filter((u) => carryNames.includes(heroName(u.hero))).map((u) => u.hero);
    if (!carries.length) {
      const flagged = unique(board.filter((u) => u.carry).map((u) => u.hero));
      if (flagged.length) carries = flagged;
    }
    if (!carries.length) {
      const most = Math.max(...board.map((u) => u.items.length), 0);
      carries = most > 0 ? board.filter((u) => u.items.length === most).map((u) => u.hero) : [];
    }

    const stages = [];
    const pushStage = (key, label, units) => {
      if (!units.length) return;
      const signature = units
        .map((u) => `${u.hero}@${u.r},${u.c}`)
        .sort()
        .join('|');
      if (stages.some((stage) => stage.signature === signature)) return;
      stages.push({ key, label, units, signature });
    };
    pushStage('early', '前期', toUnits(detail.y21_early_heros));
    pushStage('mid', '中期', toUnits(detail.y21_metaphase_heros));
    Object.keys(detail.levelMap || {})
      .sort((a, b) => Number(a) - Number(b))
      .forEach((level) => pushStage(`lv${level}`, `${level}级`, toUnits(detail.levelMap[level])));
    const finalSignature = board
      .map((u) => `${u.hero}@${u.r},${u.c}`)
      .sort()
      .join('|');
    if (!stages.some((stage) => stage.signature === finalSignature)) {
      stages.push({ key: 'final', label: '成型', units: board, signature: finalSignature });
    } else {
      const existing = stages.find((stage) => stage.signature === finalSignature);
      existing.key = 'final';
      existing.label = existing.label.startsWith('成型') ? existing.label : `成型 · ${existing.label}`;
    }

    const hexbuff = detail.hexbuff || {};
    const replaceMain = detail.carry_hero_equip_replace || {};
    const tagId = String(detail.line_tag || '');
    const lineupId = String(raw.id || '');
    const lineup = {
      id: lineupId,
      slug: `${seasonMeta.slug}--${lineupId}`,
      seasonId: seasonMeta.slug,
      title,
      name: shortName,
      sub: subtitle,
      quality: String(raw.quality || 'A'),
      tag: tagId,
      tagName: tags[tagId] || '',
      author: raw.lineupauthor_data
        ? {
            name: String(raw.lineupauthor_data.name || ''),
            img: httpsUrl(raw.lineupauthor_data.imgUrl || ''),
          }
        : null,
      time: String(raw.rel_time || raw.sub_time || ''),
      version: String(raw.simulator_edition || version || ''),
      sortId: Number(raw.sortID) || 0,
      shareCode: String(detail.shareCode || ''),
      guide: {
        early: asText(detail.early_info),
        dTime: asText(detail.d_time),
        position: asText(detail.location_info),
        enemy: asText(detail.enemy_info),
        hex: asText(detail.hex_info),
        equip: asText(detail.equipment_info),
        card: asText(detail.card_list_info),
        task: asText(detail.task_info),
      },
      hexRec: splitIds(hexbuff.recomm).filter((id) => augments[id]),
      hexAlt: splitIds(hexbuff.replace).filter((id) => augments[id]),
      equipOrder: splitIds(detail.equipment_order).filter((id) => items[id]),
      carryMain: splitIds(replaceMain.main).filter((id) => items[id]),
      carryBackup: splitIds(replaceMain.backup).filter((id) => items[id]),
      board,
      carries: unique(carries),
      stages: stages.map(({ signature, ...stage }) => stage),
      three: splitIds(detail.level_3_heros).filter((id) => heroes[id]),
      replace: (Array.isArray(detail.hero_replace) ? detail.hero_replace : [])
        .filter((row) => row && heroes[String(row.hero_id)])
        .map((row) => ({
          hero: String(row.hero_id),
          alts: splitIds(row.replace_heros).filter((id) => heroes[id]),
        }))
        .filter((row) => row.alts.length),
    };
    out.push(lineup);
  }

  const rank = { S: 5, A: 4, B: 3, C: 2, D: 1 };
  out.sort(
    (a, b) =>
      (rank[b.quality] || 0) - (rank[a.quality] || 0) ||
      b.sortId - a.sortId ||
      String(b.time).localeCompare(String(a.time)),
  );
  return out;
}

/* -------------------------------------------------------------------------- */
/* 官方公告                                                                     */
/* -------------------------------------------------------------------------- */

function classifyNotice(title) {
  const t = String(title || '');
  if (/问题修复|热修|平衡性?调整|修复公告/.test(t)) return 'fix';
  if (/停服|维护|预下载/.test(t)) return 'maint';
  if (/版本/.test(t) && /更新|公告/.test(t)) return 'ver';
  if (/更新公告|版本更新/.test(t)) return 'ver';
  return 'other';
}

function sanitizeNewsHtml(html) {
  return sanitizeHtml(String(html || ''), {
    allowedTags: [
      'p',
      'br',
      'strong',
      'b',
      'em',
      'i',
      'u',
      'span',
      'img',
      'ul',
      'ol',
      'li',
      'h1',
      'h2',
      'h3',
      'h4',
      'table',
      'thead',
      'tbody',
      'tr',
      'td',
      'th',
      'a',
      'blockquote',
      'sub',
      'sup',
      'div',
    ],
    allowedAttributes: {
      a: ['href', 'target', 'rel'],
      img: ['src', 'alt', 'loading', 'referrerpolicy'],
      p: ['style'],
      div: ['style'],
      span: ['style'],
      td: ['style'],
      th: ['style'],
    },
    allowedStyles: {
      '*': {
        'text-align': [/^left$|^right$|^center$/],
      },
    },
    allowedSchemes: ['https'],
    allowProtocolRelative: false,
    transformTags: {
      img: (tagName, attribs) => ({
        tagName,
        attribs: {
          src: httpsUrl(attribs.src || ''),
          alt: attribs.alt || '',
          loading: 'lazy',
          referrerpolicy: 'no-referrer',
        },
      }),
      a: (tagName, attribs) => {
        const href = httpsUrl(attribs.href || '');
        return {
          tagName,
          attribs: /^https:\/\//.test(href)
            ? { href, target: '_blank', rel: 'noopener noreferrer' }
            : {},
        };
      },
    },
    exclusiveFilter: (frame) => {
      if (frame.tag === 'img') return !frame.attribs.src;
      if (frame.tag === 'a') return !frame.attribs.href;
    },
  }).replace(/\n{3,}/g, '\n\n');
}

function stripHtml(html) {
  return String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&ldquo;|&rdquo;/g, '"')
    .replace(/&mdash;/g, '—')
    .replace(/&middot;/g, '·')
    .replace(/&rArr;/g, '→')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

function qs(params) {
  return new URLSearchParams(params).toString();
}

async function fetchNotices(fetchedAt) {
  const listUrl = `${SOURCE.newsList}?${qs({
    serviceId: '283',
    source: 'JK_gw',
    tagids: SOURCE.newsTag,
    typeids: '1,2',
    logic: 'and',
    start: '0',
    limit: '60',
  })}`;
  const { json: listJson } = await fetchJson(listUrl, {
    headers: { referer: 'https://jcc.qq.com/', origin: 'https://jcc.qq.com' },
  });
  const rawItems = Array.isArray(listJson?.data?.items) ? listJson.data.items : [];
  const items = uniqueBy(rawItems, (item) => String(item.iDocID || '')).slice(0, 48);

  const details = await mapLimit(items, 5, async (item) => {
    const id = String(item.iDocID || '');
    if (!id) return null;
    try {
      const sourceFlag = 'JK_gw';
      const timestamp = Math.floor(Date.now() / 1000);
      const sign = crypto
        .createHash('md5')
        .update(`${sourceFlag}${sourceFlag}283${timestamp}`)
        .digest('hex')
        .toLowerCase();
      const detailUrl = `${SOURCE.newsDetail}?${qs({
        sign,
        ibiz: '283',
        source: sourceFlag,
        subBiz: '0',
        t: String(timestamp),
        id,
        detailFlag: '1',
      })}`;
      const { json } = await fetchJson(detailUrl, {
        headers: { referer: 'https://jcc.qq.com/', origin: 'https://jcc.qq.com' },
      });
      const detail = Array.isArray(json?.data) ? json.data[0] : null;
      if (!detail) return null;
      const rawHtml = String(detail.sContent || '');
      const html = sanitizeNewsHtml(rawHtml);
      const publishedAt = new Date(`${String(detail.sIdxTime || item.sIdxTime || '').replace(' ', 'T')}+08:00`);
      const summary = String(detail.sDesc || '').trim() || stripHtml(rawHtml).slice(0, 130);
      return {
        id,
        title: String(detail.sTitle || item.sTitle || ''),
        category: classifyNotice(detail.sTitle || item.sTitle || ''),
        publishedAt: Number.isNaN(publishedAt.getTime()) ? null : publishedAt.toISOString(),
        timeText: String(detail.sIdxTime || item.sIdxTime || ''),
        summary,
        html,
        sourceUrl: `${SOURCE.officialNewsBase}${id}`,
        author: String(detail.sAuthor || ''),
      };
    } catch (error) {
      console.warn(`公告正文抓取失败 ${id}: ${error.message}`);
      return null;
    }
  });

  return {
    updatedAt: fetchedAt,
    source: {
      name: '腾讯金铲铲之战官网公告',
      listUrl,
      detailApi: SOURCE.newsDetail,
      officialBase: 'https://jcc.qq.com/',
    },
    items: details.filter(Boolean),
  };
}

/* -------------------------------------------------------------------------- */
/* 主流程                                                                       */
/* -------------------------------------------------------------------------- */

export async function main() {
  const startedAt = nowIso();
  await fs.mkdir(OUT_DIR, { recursive: true });

  const [basicText, versionsText, tagsText] = await Promise.all([
    fetchText(SOURCE.basic),
    fetchText(SOURCE.versions),
    fetchText(SOURCE.tags),
  ]);
  const basic = parseBasicConfig(basicText);
  const versions = JSON.parse(versionsText);
  const tagsRaw = JSON.parse(tagsText);
  const tags = {};
  for (const tag of Object.values(tagsRaw || {})) {
    if (tag && tag.id != null) tags[String(tag.id)] = String(tag.title || '');
  }

  const metaSeasons = [];
  const report = {
    startedAt,
    finishedAt: null,
    sources: SOURCE,
    channel: basic.channel,
    currentSourceId: basic.currentId,
    seasons: {},
    notices: {},
  };
  const seasonPayloads = [];
  let failed = 0;

  for (const tab of basic.seasons) {
    const candidates = versions.filter(
      (v) => String(v.mode) === String(tab.mode) && v.season === tab.seasonCode,
    );
    const newest = candidates.filter((v) => Number(v.is_newest_version) === 1);
    const version = (newest.length ? newest : candidates)
      .slice()
      .sort((a, b) => versionCmp(b.version, a.version))[0];
    if (!version) {
      console.warn(`跳过 ${tab.sourceId}：没有找到版本数据`);
      continue;
    }
    const lineupUrl =
      basic.lineupUrls[tab.sourceId] ||
      `https://game.gtimg.cn/images/lol/act/jkzlkauto/json/lineupJson/m${String(tab.seasonCode).replace(/^S/i, '')}/${basic.channel}/${tab.mode}/lineup_detail_total.json`;
    const fileUrl = (key) => {
      const raw = String(version[key] || '');
      if (!raw) return '';
      if (/^(https?:)?\/\//.test(raw)) return httpsUrl(raw);
      return `${SOURCE.gameBase}${raw.startsWith('/') ? '' : '/'}${raw}`;
    };
    const urls = {
      chess: fileUrl('herourl'),
      trait: fileUrl('traiturl'),
      race: fileUrl('raceurl'),
      job: fileUrl('joburl'),
      equip: fileUrl('equipurl'),
      hex: fileUrl('hexurl'),
      lineup: lineupUrl,
      tags: SOURCE.tags,
    };
    if (!urls.chess || !urls.equip || !urls.lineup) {
      console.warn(`跳过 ${tab.sourceId}：关键数据地址缺失`);
      continue;
    }

    try {
      const entries = await Promise.all(
        Object.entries(urls).map(async ([key, url]) => {
          if (!url) return [key, null];
          try {
            return [key, await fetchJson(url, { timeout: 45000 })];
          } catch (error) {
            if (['race', 'job', 'hex', 'trait', 'tags'].includes(key)) {
              console.warn(`${tab.sourceId} ${key} 抓取失败：${error.message}`);
              return [key, null];
            }
            throw error;
          }
        }),
      );
      const raw = Object.fromEntries(entries);
      const seasonSlug = slugify(tab.sourceId);
      const traits = buildTraits(
        raw.trait?.json || null,
        raw.race?.json || null,
        raw.job?.json || null,
      );
      const { heroes, pool } = buildHeroes(raw.chess?.json || null, traits);
      const items = buildItems(raw.equip?.json || null, traits);
      const augments = buildAugments(raw.hex?.json || null);
      const seasonMeta = {
        slug: seasonSlug,
        sourceId: tab.sourceId,
        name: tab.name,
        mode: tab.mode,
        seasonCode: tab.seasonCode,
        modeType: tab.modeType,
        version: String(version.version || ''),
        versionStart: String(version.version_start_time || ''),
        isCurrent: tab.sourceId === basic.currentId,
      };
      const lineups = buildLineups(raw.lineup?.json || null, {
        heroes,
        items,
        augments,
        traits,
        tags,
        version: version.version,
        seasonMeta,
      });
      if (!lineups.length) throw new Error('官方阵容列表为空');

      const fetchedAt = nowIso();
      const dataVersion = [version.version, raw.lineup?.json?.time || '', raw.chess?.json?.time || '']
        .filter(Boolean)
        .join(' | ');
      const season = {
        ...seasonMeta,
        fetchedAt,
        dataVersion,
        lineupTime: String(raw.lineup?.json?.time || ''),
        chessTime: String(raw.chess?.json?.time || ''),
        sourceUrls: urls,
        tags,
        heroes,
        pool,
        traits,
        items,
        augments,
        lineups,
      };
      seasonPayloads.push({ slug: seasonSlug, season });
      const meta = {
        ...seasonMeta,
        fetchedAt,
        dataVersion,
        lineupTime: season.lineupTime,
        chessTime: season.chessTime,
        sourceUrls: urls,
        counts: {
          lineups: lineups.length,
          champions: Object.keys(heroes).length,
          pool: pool.length,
          traits: Object.keys(traits).length,
          items: Object.keys(items).length,
          augments: Object.keys(augments).length,
        },
      };
      metaSeasons.push(meta);
      report.seasons[seasonSlug] = {
        status: 'ok',
        sourceId: tab.sourceId,
        version: season.version,
        dataVersion,
        counts: meta.counts,
        urls,
      };
      console.log(
        `✓ ${tab.name} (${tab.sourceId}) v${version.version}：阵容 ${lineups.length}，英雄池 ${pool.length}，装备 ${Object.keys(items).length}，羁绊 ${Object.keys(traits).length}，海克斯 ${Object.keys(augments).length}`,
      );
    } catch (error) {
      failed += 1;
      console.error(`✗ ${tab.name} (${tab.sourceId}) 抓取失败：${error.message}`);
      report.seasons[slugify(tab.sourceId)] = {
        status: 'failed',
        sourceId: tab.sourceId,
        error: error.message,
        urls,
      };
    }
  }

  if (!seasonPayloads.length) throw new Error('没有任何官方赛季数据生成成功');

  const current = metaSeasons.find((s) => s.isCurrent) || metaSeasons[0];
  const seasonsIndex = {
    currentSeasonId: current.slug,
    fetchedAt: nowIso(),
    source: {
      name: '腾讯《金铲铲之战》官方资料库',
      basicConfig: SOURCE.basic,
      versionConfig: SOURCE.versions,
      tagConfig: SOURCE.tags,
      cdnBase: SOURCE.gameBase,
      channel: basic.channel,
    },
    seasons: metaSeasons,
  };

  for (const { slug, season } of seasonPayloads) {
    const text = JSON.stringify(season);
    await fs.writeFile(path.join(OUT_DIR, `${slug}.json`), text, 'utf8');
    report.seasons[slug].bytes = Buffer.byteLength(text);
    report.seasons[slug].sha256 = sha256(text);
  }
  await fs.writeFile(
    path.join(OUT_DIR, 'seasons.json'),
    JSON.stringify(seasonsIndex),
    'utf8',
  );

  try {
    const notices = await fetchNotices(nowIso());
    const noticesText = JSON.stringify(notices);
    await fs.writeFile(path.join(OUT_DIR, 'notices.json'), noticesText, 'utf8');
    report.notices = {
      status: 'ok',
      count: notices.items.length,
      bytes: Buffer.byteLength(noticesText),
      sha256: sha256(noticesText),
      source: notices.source,
    };
    console.log(`✓ 官方公告：${notices.items.length} 条`);
  } catch (error) {
    failed += 1;
    console.error(`✗ 官方公告抓取失败：${error.message}`);
    report.notices = { status: 'failed', error: error.message };
  }

  report.finishedAt = nowIso();
  report.failed = failed;
  await fs.writeFile(path.join(OUT_DIR, 'sync-report.json'), JSON.stringify(report, null, 2), 'utf8');

  console.log(`\n数据已写入 ${path.relative(ROOT, OUT_DIR)}，当前赛季：${current.name}（${current.slug}）`);
  if (!current.isCurrent) {
    console.warn('提示：未匹配到 basicConfig 当前赛季，已使用第一个可用赛季。');
  }
  return failed;
}

const isDirectRun =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  main()
    .then((failed) => {
      if (failed) process.exitCode = 1;
    })
    .catch((error) => {
      console.error(error);
      process.exit(1);
    });
}
