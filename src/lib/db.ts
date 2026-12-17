import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { avatarForEmail } from './avatar';
import type { InboxMessage, SyncMap, User } from './types';

const DB_FILE = process.env.YICE_DB_PATH || path.join(process.cwd(), 'data', 'yice.db');

declare global {
  // eslint-disable-next-line no-var
  var __yiceDb: DatabaseSync | undefined;
}

export interface UserRow {
  id: string;
  email: string;
  nickname: string | null;
  avatar_url?: string | null;
  password_hash?: string | null;
  created_at: number;
}

export function getDb(): DatabaseSync {
  if (!globalThis.__yiceDb) {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    const db = new DatabaseSync(DB_FILE);
    db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        nickname TEXT,
        avatar_url TEXT,
        password_hash TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS otps (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL COLLATE NOCASE,
        code_hash TEXT NOT NULL,
        purpose TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        used INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS otps_email_idx ON otps (email, purpose, created_at DESC);
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);
      CREATE TABLE IF NOT EXISTS sync_items (
        user_id TEXT NOT NULL,
        map_key TEXT NOT NULL,
        item_id TEXT NOT NULL,
        state INTEGER NOT NULL,
        ts INTEGER NOT NULL,
        PRIMARY KEY (user_id, map_key, item_id)
      );
      CREATE TABLE IF NOT EXISTS votes (
        code_id TEXT NOT NULL,
        voter_key TEXT NOT NULL,
        value INTEGER NOT NULL CHECK (value BETWEEN 1 AND 5),
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (code_id, voter_key)
      );
      CREATE TABLE IF NOT EXISTS feedback (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT,
        text TEXT NOT NULL,
        contact TEXT,
        route TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS inbox (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        link TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS inbox_user_idx ON inbox (user_id, created_at DESC);
      CREATE TABLE IF NOT EXISTS inbox_reads (
        user_id TEXT NOT NULL,
        message_id INTEGER NOT NULL,
        PRIMARY KEY (user_id, message_id)
      );
    `);
    // 兼容早期创建的本地数据库：补上可选字段。
    const userColumns = db.prepare('PRAGMA table_info(users)').all() as unknown as { name: string }[];
    if (!userColumns.some((column) => column.name === 'password_hash')) {
      db.exec('ALTER TABLE users ADD COLUMN password_hash TEXT');
    }
    if (!userColumns.some((column) => column.name === 'avatar_url')) {
      db.exec('ALTER TABLE users ADD COLUMN avatar_url TEXT');
    }
    globalThis.__yiceDb = db;
  }
  return globalThis.__yiceDb;
}

export function setPasswordHash(userId: string, hash: string) {
  getDb().prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, userId);
}

export function clearPasswordHash(userId: string) {
  getDb().prepare('UPDATE users SET password_hash = NULL WHERE id = ?').run(userId);
}

export function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    nickname: row.nickname,
    avatar: row.avatar_url || avatarForEmail(row.email),
    createdAt: row.created_at,
  };
}

export function getUserByEmail(email: string): UserRow | undefined {
  return getDb().prepare('SELECT * FROM users WHERE email = ?').get(email) as unknown as UserRow | undefined;
}

export function getUserById(id: string): UserRow | undefined {
  return getDb().prepare('SELECT * FROM users WHERE id = ?').get(id) as unknown as UserRow | undefined;
}

export function getUserFromSessionToken(token: string | undefined | null): UserRow | null {
  if (!token) return null;
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token = ? AND s.expires_at > ?`,
    )
    .get(token, Date.now()) as unknown as UserRow | undefined;
  return row || null;
}

export function createUser(email: string): UserRow {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = Date.now();
  const avatarUrl = avatarForEmail(email);
  db.prepare('INSERT INTO users (id, email, nickname, avatar_url, created_at) VALUES (?, ?, NULL, ?, ?)').run(
    id,
    email,
    avatarUrl,
    now,
  );
  addInboxMessage(
    id,
    '欢迎来到铲奕局',
    '你已成功创建账号。收藏、预定和阵容码收藏会在这里跨设备同步；在「我的」页可以查看消息与反馈。所有游戏数据均来自腾讯官方资料库。',
    '/me',
  );
  return { id, email, nickname: null, avatar_url: avatarUrl, created_at: now };
}

export function createSession(userId: string): { token: string; expiresAt: number } {
  const db = getDb();
  const token = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const expiresAt = now + 30 * 24 * 60 * 60 * 1000;
  db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
    token,
    userId,
    now,
    expiresAt,
  );
  return { token, expiresAt };
}

export function deleteSession(token: string) {
  getDb().prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function getUserSyncMaps(userId: string): SyncMap {
  const rows = getDb()
    .prepare('SELECT map_key, item_id, state, ts FROM sync_items WHERE user_id = ?')
    .all(userId) as unknown as { map_key: string; item_id: string; state: number; ts: number }[];
  const maps: SyncMap = {};
  for (const row of rows) {
    (maps[row.map_key] ||= {})[row.item_id] = { on: Boolean(row.state), ts: row.ts };
  }
  return maps;
}

export function applySyncMaps(userId: string, incoming: SyncMap): SyncMap {
  const db = getDb();
  const upsert = db.prepare(`
    INSERT INTO sync_items (user_id, map_key, item_id, state, ts)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (user_id, map_key, item_id)
    DO UPDATE SET state = excluded.state, ts = excluded.ts
    WHERE excluded.ts >= sync_items.ts
  `);
  db.exec('BEGIN');
  try {
    for (const [key, entries] of Object.entries(incoming)) {
      if (!entries) continue;
      for (const [itemId, value] of Object.entries(entries)) {
        upsert.run(userId, key, itemId, value.on ? 1 : 0, value.ts);
      }
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
  return getUserSyncMaps(userId);
}

export function addInboxMessage(userId: string, title: string, body: string, link: string | null = null) {
  getDb()
    .prepare('INSERT INTO inbox (user_id, title, body, link, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(userId, title, body, link, Date.now());
}

export function getInbox(userId: string): { items: InboxMessage[]; unreadCount: number } {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT m.id, m.title, m.body, m.link, m.created_at,
              CASE WHEN r.message_id IS NULL THEN 0 ELSE 1 END AS is_read
       FROM inbox m LEFT JOIN inbox_reads r
         ON r.message_id = m.id AND r.user_id = m.user_id
       WHERE m.user_id = ? ORDER BY m.created_at DESC LIMIT 100`,
    )
    .all(userId) as unknown as {
    id: number;
    title: string;
    body: string;
    link: string | null;
    created_at: number;
    is_read: number;
  }[];
  const items = rows.map((row) => ({
    id: Number(row.id),
    title: row.title,
    body: row.body,
    link: row.link,
    createdAt: Number(row.created_at),
    read: Boolean(row.is_read),
  }));
  return { items, unreadCount: items.filter((item) => !item.read).length };
}

export function markInboxRead(userId: string, ids: number[] | 'all') {
  const db = getDb();
  if (ids === 'all') {
    db.prepare(
      'INSERT OR IGNORE INTO inbox_reads (user_id, message_id) SELECT user_id, id FROM inbox WHERE user_id = ?',
    ).run(userId);
    return;
  }
  const insert = db.prepare('INSERT OR IGNORE INTO inbox_reads (user_id, message_id) VALUES (?, ?)');
  db.exec('BEGIN');
  try {
    for (const id of ids) insert.run(userId, id);
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function getVoteSummary(codeId: string, voterKey: string | null) {
  const rows = getDb()
    .prepare('SELECT value, COUNT(*) AS count FROM votes WHERE code_id = ? GROUP BY value')
    .all(codeId) as unknown as { value: number; count: number }[];
  const counts = [0, 0, 0, 0, 0];
  let total = 0;
  for (const row of rows) {
    if (row.value >= 1 && row.value <= 5) {
      counts[row.value - 1] = Number(row.count);
      total += Number(row.count);
    }
  }
  let myVote: number | null = null;
  if (voterKey) {
    const row = getDb()
      .prepare('SELECT value FROM votes WHERE code_id = ? AND voter_key = ?')
      .get(codeId, voterKey) as unknown as { value: number } | undefined;
    myVote = row ? Number(row.value) : null;
  }
  return { counts, total, myVote };
}

export function migrateAnonymousVotes(anonKey: string, userKey: string) {
  const db = getDb();
  db.prepare(
    `INSERT INTO votes (code_id, voter_key, value, updated_at)
     SELECT code_id, ?, value, updated_at FROM votes WHERE voter_key = ?
     ON CONFLICT (code_id, voter_key)
     DO UPDATE SET value = excluded.value, updated_at = MAX(votes.updated_at, excluded.updated_at)`,
  ).run(userKey, anonKey);
  db.prepare('DELETE FROM votes WHERE voter_key = ?').run(anonKey);
}
