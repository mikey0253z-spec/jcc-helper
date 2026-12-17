#!/usr/bin/env node
/**
 * 铲奕局 · 官方数据轻量变更检测
 *
 * 每 20 分钟由 cron 运行：
 *   1. 检查 basicConfig / 版本配置 / 标签配置的完整内容（哈希比对）
 *   2. 检查各赛季 lineup_detail_total.json（ETag / Last-Modified 条件请求 + 哈希兜底）
 *   3. 检查公告列表最新 5 条（ID、标题、时间指纹）
 * 只有检测到变化（或首次运行、状态文件不存在）时，才 POST 本机
 * /api/official/refresh（携带 .env.local 中的 SYNC_INTERNAL_TOKEN），
 * 由 Next 接口完成全量同步并 revalidatePath 刷新全站页面缓存。
 *
 * 状态文件：data/sync-watch-state.json（不提交 Git）
 * 锁文件：data/sync-check.lock（同一时间只允许一个检测进程）
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const DATA_DIR = path.join(ROOT, 'data');
const STATE_FILE = path.join(DATA_DIR, 'sync-watch-state.json');
const LOCK_FILE = path.join(DATA_DIR, 'sync-check.lock');
const REFRESH_URL = process.env.CHANYIJU_REFRESH_URL || 'http://127.0.0.1:3100/api/official/refresh';
const REFRESH_TIMEOUT_MS = Number(process.env.CHANYIJU_REFRESH_TIMEOUT_MS || 300000);
const CHECK_TIMEOUT_MS = 30000;
const LOCK_STALE_MS = 15 * 60 * 1000;
const USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 ChanyijuOfficialWatcher/1.0';

// 与 scripts/sync-official.mjs 的 SOURCE 保持一致；官方地址变化时两边一起改。
const WATCH = {
  basic: 'https://jcc.qq.com/data-js/basicConfig.js',
  versions: 'https://game.gtimg.cn/images/lol/act/jkzlk/js/config/versiondataconfig.js',
  tags: 'https://game.gtimg.cn/images/lol/act/jkzlkauto/json/tagJson/tag.json',
  newsList: 'https://apps.game.qq.com/cmc/cross',
  newsTag: '116054',
};

const log = (...args) => console.log(`[sync-watch ${new Date().toISOString()}]`, ...args);
const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');
const nowIso = () => new Date().toISOString();
const qs = (params) => new URLSearchParams(params).toString();
let internalSyncToken = '';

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

// 以下两个函数与 scripts/sync-official.mjs 的解析规则保持一致。
function parseBasicConfig(text) {
  const pick = (re) => (text.match(re) || [])[1];
  const channel = pick(/var\s+channel\s*=\s*'(\d+)'/) || '11';
  const currentId = pick(/var\s+id\s*=\s*'([^']+)'/) || '';

  const seasonAt = text.indexOf('season_tabs');
  const open = text.indexOf('[', seasonAt);
  if (open < 0) throw new Error('basicConfig 缺少 season_tabs');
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

function deriveLineupSources(basic, versions) {
  const out = [];
  for (const tab of basic.seasons) {
    const candidates = versions.filter(
      (v) => String(v.mode) === String(tab.mode) && v.season === tab.seasonCode,
    );
    const newest = candidates.filter((v) => Number(v.is_newest_version) === 1);
    const version = (newest.length ? newest : candidates)
      .slice()
      .sort((a, b) => versionCmp(b.version, a.version))[0];
    if (!version) continue;
    const lineupUrl =
      basic.lineupUrls[tab.sourceId] ||
      `https://game.gtimg.cn/images/lol/act/jkzlkauto/json/lineupJson/m${String(tab.seasonCode).replace(/^S/i, '')}/${basic.channel}/${tab.mode}/lineup_detail_total.json`;
    out.push({ sourceId: tab.sourceId, label: `lineup:${tab.sourceId}`, url: lineupUrl });
  }
  return out;
}

async function fetchWithTimeout(url, init = {}, timeoutMs = CHECK_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchConfigText(url) {
  const res = await fetchWithTimeout(url, {
    headers: { 'user-agent': USER_AGENT, accept: '*/*' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  return {
    text,
    hash: sha256(text),
    etag: res.headers.get('etag') || null,
    lastModified: res.headers.get('last-modified') || null,
  };
}

async function probeConditional(label, url, state) {
  const prev = state.sources[label];
  const headers = { 'user-agent': USER_AGENT, accept: '*/*' };
  if (prev?.etag) headers['if-none-match'] = prev.etag;
  if (prev?.lastModified) headers['if-modified-since'] = prev.lastModified;

  const res = await fetchWithTimeout(url, { headers });
  if (res.status === 304) {
    if (!prev) throw new Error('收到 304 但本地没有基准状态');
    return { label, changed: false, entry: prev };
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  const hash = sha256(buf);
  const changed = !prev?.hash || prev.hash !== hash;
  return {
    label,
    changed,
    entry: {
      etag: res.headers.get('etag') || prev?.etag || null,
      lastModified: res.headers.get('last-modified') || prev?.lastModified || null,
      hash,
      checkedAt: nowIso(),
    },
  };
}

async function fetchNoticeFingerprint() {
  const listUrl = `${WATCH.newsList}?${qs({
    serviceId: '283',
    source: 'JK_gw',
    tagids: WATCH.newsTag,
    typeids: '1,2',
    logic: 'and',
    start: '0',
    limit: '5',
  })}`;
  const res = await fetchWithTimeout(listUrl, {
    headers: {
      'user-agent': USER_AGENT,
      accept: 'application/json, text/plain, */*',
      referer: 'https://jcc.qq.com/',
      origin: 'https://jcc.qq.com',
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const items = Array.isArray(json?.data?.items) ? json.data.items : [];
  if (!items.length) throw new Error('公告列表为空');
  const rows = items.slice(0, 5).map((item) => ({
    id: String(item.iDocID || ''),
    title: String(item.sTitle || ''),
    time: String(item.sIdxTime || ''),
  }));
  return sha256(JSON.stringify(rows));
}

async function readInternalSyncToken() {
  if (process.env.SYNC_INTERNAL_TOKEN) return process.env.SYNC_INTERNAL_TOKEN.trim();
  try {
    const raw = await fs.readFile(path.join(ROOT, '.env.local'), 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
      const index = trimmed.indexOf('=');
      if (trimmed.slice(0, index).trim() !== 'SYNC_INTERNAL_TOKEN') continue;
      let value = trimmed.slice(index + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      return value;
    }
  } catch {
    // .env.local 不存在时保持空令牌，刷新接口会返回未授权，下一轮继续重试
  }
  return '';
}

async function triggerRefresh() {
  const headers = { accept: 'application/json' };
  if (internalSyncToken) headers['x-chanyiju-internal-token'] = internalSyncToken;
  const res = await fetchWithTimeout(
    REFRESH_URL,
    { method: 'POST', headers },
    REFRESH_TIMEOUT_MS,
  );
  const body = await res.text().catch(() => '');
  if (!res.ok) {
    log(`刷新接口返回 HTTP ${res.status}: ${body.slice(0, 300)}`);
    return false;
  }
  try {
    const json = JSON.parse(body);
    if (json?.ok === true) return true;
    log(`刷新接口返回失败: ${body.slice(0, 300)}`);
    return false;
  } catch {
    log(`刷新接口返回非 JSON: ${body.slice(0, 200)}`);
    return false;
  }
}

async function acquireLock() {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const fh = await fs.open(LOCK_FILE, 'wx');
      await fh.writeFile(String(process.pid));
      await fh.close();
      return async () => {
        try {
          await fs.unlink(LOCK_FILE);
        } catch {
          // 已不存在时忽略
        }
      };
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const stat = await fs.stat(LOCK_FILE).catch(() => null);
      if (stat && Date.now() - stat.mtimeMs > LOCK_STALE_MS) {
        await fs.unlink(LOCK_FILE).catch(() => {});
        continue;
      }
      log('已有检测任务在运行，跳过本轮');
      return null;
    }
  }
  log('获取检测锁失败，跳过本轮');
  return null;
}

async function saveState(state) {
  const tmp = `${STATE_FILE}.${process.pid}.tmp`;
  await fs.writeFile(tmp, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
  await fs.rename(tmp, STATE_FILE);
}

async function main() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const release = await acquireLock();
  if (!release) return;

  try {
    internalSyncToken = await readInternalSyncToken();
    let state = { version: 1, sources: {} };
    try {
      const raw = await fs.readFile(STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.sources) state = parsed;
    } catch (error) {
      if (error.code !== 'ENOENT') {
        log('状态文件读取失败，将重新建立状态:', error.message);
      }
    }

    const entries = { ...state.sources };
    const changedLabels = [];
    const errors = [];
    const changed = (label, isChanged) => {
      if (isChanged) changedLabels.push(label);
    };

    // 基础配置每次完整获取，用于解析赛季列表和阵容地址；哈希对比判断是否变化。
    const basicFetch = await fetchConfigText(WATCH.basic);
    const versionsFetch = await fetchConfigText(WATCH.versions);
    changed(
      'basicConfig',
      !state.sources.basicConfig?.hash || state.sources.basicConfig.hash !== basicFetch.hash,
    );
    changed(
      'versionConfig',
      !state.sources.versionConfig?.hash ||
        state.sources.versionConfig.hash !== versionsFetch.hash,
    );
    entries.basicConfig = {
      etag: basicFetch.etag,
      lastModified: basicFetch.lastModified,
      hash: basicFetch.hash,
      checkedAt: nowIso(),
    };
    entries.versionConfig = {
      etag: versionsFetch.etag,
      lastModified: versionsFetch.lastModified,
      hash: versionsFetch.hash,
      checkedAt: nowIso(),
    };

    const basic = parseBasicConfig(basicFetch.text);
    const versions = JSON.parse(versionsFetch.text);
    if (!Array.isArray(versions)) throw new Error('versionConfig 不是数组');

    try {
      const result = await probeConditional('tags', WATCH.tags, state);
      changed(result.label, result.changed);
      entries[result.label] = result.entry;
    } catch (error) {
      errors.push(`tags: ${error.message}`);
    }

    for (const source of deriveLineupSources(basic, versions)) {
      try {
        const result = await probeConditional(source.label, source.url, state);
        changed(result.label, result.changed);
        entries[result.label] = result.entry;
      } catch (error) {
        errors.push(`${source.label}: ${error.message}`);
      }
    }

    try {
      const hash = await fetchNoticeFingerprint();
      const prev = state.sources.noticesLatest;
      changed('noticesLatest', !prev?.hash || prev.hash !== hash);
      entries.noticesLatest = { hash, checkedAt: nowIso() };
    } catch (error) {
      errors.push(`noticesLatest: ${error.message}`);
    }

    if (errors.length) log('检查警告:', errors.join(' | '));

    if (changedLabels.length) {
      log('检测到变化:', changedLabels.join(', '));
      if (!internalSyncToken) {
        log('提示：未找到 SYNC_INTERNAL_TOKEN，内部刷新接口可能返回 401');
      }
      const ok = await triggerRefresh();
      if (!ok) {
        log('刷新失败，状态不更新，等待下一轮重试');
        process.exitCode = 1;
        return;
      }
      log('刷新成功（全量同步 + 页面缓存刷新）');
    } else {
      log('没有变化，跳过同步和页面刷新');
    }

    await saveState({ version: 1, updatedAt: nowIso(), sources: entries });
    if (errors.length) process.exitCode = 1;
  } finally {
    await release();
  }
}

main().catch((error) => {
  console.error(`[sync-watch ${new Date().toISOString()}] fatal:`, error?.stack || error);
  process.exitCode = 1;
});
