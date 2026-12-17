'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { SyncMap, User } from '@/lib/types';

/* -------------------------------------------------------------------------- */
/* Toast                                                                       */
/* -------------------------------------------------------------------------- */

type ToastTone = 'info' | 'success' | 'error';
interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

const ToastContext = createContext<{ toast: (message: string, tone?: ToastTone) => void } | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast 必须在 ToastProvider 内使用');
  return ctx;
}

function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const toast = useCallback((message: string, tone: ToastTone = 'info') => {
    const id = Date.now() + Math.random();
    setItems([{ id, message, tone }]);
    window.setTimeout(() => {
      setItems((current) => current.filter((item) => item.id !== id));
    }, 2200);
  }, []);
  const value = useMemo(() => ({ toast }), [toast]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-stack" aria-live="polite" aria-atomic="true">
        {items.map((item) => (
          <div key={item.id} className={`toast toast-${item.tone}`}>
            {item.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/* -------------------------------------------------------------------------- */
/* 用户与同步数据                                                              */
/* -------------------------------------------------------------------------- */

const STORAGE_KEY = 'yice:userdata:v1';

interface UserDataContextValue {
  user: User | null;
  isAdmin: boolean;
  /** 是否已设置登录密码（来自 /api/me） */
  hasPassword: boolean;
  authLoading: boolean;
  unreadCount: number;
  syncing: boolean;
  /** 最近一次同步是否失败；成功后清除 */
  syncError: boolean;
  lastSyncAt: number | null;
  refreshUser: () => Promise<void>;
  refreshInbox: () => Promise<void>;
  /** 手动同步：把本机收藏/预定合并到账号并取回服务端结果，返回是否成功 */
  syncNow: () => Promise<boolean>;
  logout: () => Promise<void>;
  isFav: (season: string, id: string) => boolean;
  isPlanned: (season: string, id: string) => boolean;
  isCodeFav: (id: string) => boolean;
  activePlanIds: (season: string) => string[];
  /** 收藏阵容的 id 与收藏时间（最近收藏在前） */
  favEntries: (season: string) => { id: string; ts: number }[];
  /** 收藏阵容码的 id 与收藏时间（最近收藏在前） */
  codeFavEntries: () => { id: string; ts: number }[];
  favoriteCount: () => number;
  toggleFav: (season: string, id: string, label?: string) => boolean;
  togglePlan: (season: string, id: string, label?: string) => boolean;
  toggleCodeFav: (id: string) => boolean;
}

const UserDataContext = createContext<UserDataContextValue | null>(null);

export function useUserData() {
  const ctx = useContext(UserDataContext);
  if (!ctx) throw new Error('useUserData 必须在 UserDataProvider 内使用');
  return ctx;
}

function readLocalMaps(): SyncMap {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as SyncMap) : {};
  } catch {
    return {};
  }
}

function writeLocalMaps(maps: SyncMap) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(maps));
  } catch {
    /* 隐私模式下忽略本地持久化失败 */
  }
}

function mergeMaps(a: SyncMap, b: SyncMap): SyncMap {
  const out: SyncMap = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const entries: Record<string, { on: boolean; ts: number }> = {};
    for (const [id, value] of Object.entries(a[key] || {})) entries[id] = value;
    for (const [id, value] of Object.entries(b[key] || {})) {
      if (!entries[id] || value.ts >= entries[id].ts) entries[id] = value;
    }
    out[key] = entries;
  }
  return out;
}

function isActive(map: SyncMap, key: string, id: string): boolean {
  return Boolean(map[key]?.[id]?.on);
}

function UserDataProvider({ children }: { children: ReactNode }) {
  const { toast } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [hasPassword, setHasPassword] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const [maps, setMaps] = useState<SyncMap>({});
  const mapsRef = useRef<SyncMap>({});
  const timerRef = useRef<number | null>(null);
  const bootedRef = useRef(false);
  const manualSyncRef = useRef(false);

  const persist = useCallback((next: SyncMap) => {
    mapsRef.current = next;
    setMaps(next);
    writeLocalMaps(next);
  }, []);

  const pushMaps = useCallback(
    async (next: SyncMap) => {
      setSyncing(true);
      setSyncError(false);
      try {
        const res = await fetch('/api/sync', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ maps: next }),
          credentials: 'same-origin',
        });
        if (res.status === 401) {
          setUser(null);
          setIsAdmin(false);
          setHasPassword(false);
          return;
        }
        const data = await res.json().catch(() => null);
        if (res.ok && data?.ok && data.maps) {
          const merged = mergeMaps(next, data.maps);
          persist(merged);
          setLastSyncAt(Date.now());
        } else if (res.ok) {
          setSyncError(true);
        } else {
          setSyncError(true);
        }
      } catch {
        /* 离线时本地数据继续保留，下次登录或手动同步时再补 */
        setSyncError(true);
      } finally {
        setSyncing(false);
      }
    },
    [persist],
  );

  const queuePush = useCallback(
    (next: SyncMap) => {
      if (!user) return;
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        void pushMaps(next);
      }, 650);
    },
    [pushMaps, user],
  );

  const refreshUser = useCallback(async () => {
    setSyncing(true);
    setSyncError(false);
    try {
      const res = await fetch('/api/me', { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) {
        setUser(null);
        setIsAdmin(false);
        setHasPassword(false);
        setUnreadCount(0);
        return;
      }
      const data = await res.json();
      if (!data.ok) {
        setIsAdmin(false);
        return;
      }
      setUser(data.user);
      setIsAdmin(Boolean(data.isAdmin));
      setHasPassword(Boolean(data.hasPassword));
      setUnreadCount(data.unreadCount || 0);
      const merged = mergeMaps(mapsRef.current, data.maps || {});
      persist(merged);
      // 让服务端拿到本机新数据，再把结果合并回来。
      // 这段单独捕获：同步失败只标记失败，不影响已经登录的用户状态。
      try {
        const synced = await fetch('/api/sync', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ maps: merged }),
          credentials: 'same-origin',
        });
        if (synced.ok) {
          const syncData = await synced.json().catch(() => null);
          if (syncData?.ok && syncData.maps) {
            const finalMaps = mergeMaps(merged, syncData.maps);
            persist(finalMaps);
            setLastSyncAt(Date.now());
          } else {
            setSyncError(true);
          }
        } else if (synced.status !== 401) {
          setSyncError(true);
        }
      } catch {
        setSyncError(true);
      }
    } catch {
      setUser(null);
      setIsAdmin(false);
      setHasPassword(false);
      setUnreadCount(0);
    } finally {
      setAuthLoading(false);
      setSyncing(false);
    }
  }, [persist]);

  const syncNow = useCallback(async () => {
    if (!user || manualSyncRef.current) return false;
    manualSyncRef.current = true;
    setSyncing(true);
    setSyncError(false);
    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ maps: mapsRef.current }),
        credentials: 'same-origin',
      });
      if (res.status === 401) {
        setUser(null);
        setIsAdmin(false);
        setHasPassword(false);
        setUnreadCount(0);
        return false;
      }
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !data.maps) {
        setSyncError(true);
        return false;
      }
      const merged = mergeMaps(mapsRef.current, data.maps);
      persist(merged);
      setLastSyncAt(Date.now());
      return true;
    } catch {
      setSyncError(true);
      return false;
    } finally {
      manualSyncRef.current = false;
      setSyncing(false);
    }
  }, [persist, user]);

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    const local = readLocalMaps();
    mapsRef.current = local;
    setMaps(local);
    void refreshUser();
  }, [refreshUser]);

  const refreshInbox = useCallback(async () => {
    try {
      const res = await fetch('/api/inbox', { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data.ok) setUnreadCount(data.unreadCount || 0);
    } catch {
      /* 忽略 */
    }
  }, []);

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => null);
    setUser(null);
    setIsAdmin(false);
    setHasPassword(false);
    setUnreadCount(0);
    setLastSyncAt(null);
    setSyncError(false);
  }, []);

  const updateEntry = useCallback(
    (key: string, id: string, on: boolean) => {
      const current = mapsRef.current;
      const next: SyncMap = {
        ...current,
        [key]: {
          ...(current[key] || {}),
          [id]: { on, ts: Date.now() },
        },
      };
      persist(next);
      queuePush(next);
    },
    [persist, queuePush],
  );

  const value = useMemo<UserDataContextValue>(() => {
    const toggleActive = (season: string, key: string, id: string, label?: string) => {
      const current = isActive(mapsRef.current, key, id);
      updateEntry(key, id, !current);
      if (label) toast(`${current ? '已取消' : '已'}${label}`, 'success');
      return !current;
    };
    const activeEntries = (key: string) =>
      Object.entries(maps[key] || {})
        .filter(([, value]) => value.on)
        .sort((a, b) => b[1].ts - a[1].ts)
        .map(([id, value]) => ({ id, ts: value.ts }));
    return {
      user,
      isAdmin,
      hasPassword,
      authLoading,
      unreadCount,
      syncing,
      syncError,
      lastSyncAt,
      refreshUser,
      refreshInbox,
      syncNow,
      logout,
      isFav: (season, id) => isActive(maps, `fav:${season}`, id),
      isPlanned: (season, id) => isActive(maps, `plan:${season}`, id),
      isCodeFav: (id) => isActive(maps, 'fav:code', id),
      activePlanIds: (season) => activeEntries(`plan:${season}`).map((entry) => entry.id),
      favEntries: (season) => activeEntries(`fav:${season}`),
      codeFavEntries: () => activeEntries('fav:code'),
      favoriteCount: () =>
        Object.entries(maps)
          .filter(([key]) => key.startsWith('fav:'))
          .reduce((sum, [, entries]) => sum + Object.values(entries).filter((value) => value.on).length, 0),
      toggleFav: (season, id, label) => toggleActive(season, `fav:${season}`, id, label),
      togglePlan: (season, id, label) => {
        const current = isActive(mapsRef.current, `plan:${season}`, id);
        const activeCount = Object.values(mapsRef.current[`plan:${season}`] || {}).filter((value) => value.on).length;
        if (!current && activeCount >= 4) {
          toast('本局最多预定 4 套阵容，先取消一套再添加', 'error');
          return false;
        }
        updateEntry(`plan:${season}`, id, !current);
        if (label) toast(`${current ? '已取消' : '已'}${label}`, 'success');
        return !current;
      },
      toggleCodeFav: (id) => toggleActive('', 'fav:code', id, '收藏阵容码'),
    };
  }, [authLoading, hasPassword, isAdmin, lastSyncAt, logout, maps, refreshInbox, refreshUser, syncError, syncing, syncNow, toast, unreadCount, updateEntry, user]);

  return <UserDataContext.Provider value={value}>{children}</UserDataContext.Provider>;
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <UserDataProvider>{children}</UserDataProvider>
    </ToastProvider>
  );
}
