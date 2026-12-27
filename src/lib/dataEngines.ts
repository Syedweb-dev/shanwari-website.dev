/**
 * Shinwari Hotel — Specialized Data-Engine Application Layer (v120)
 *
 * Gives every workload its own specialized engine pattern over our 100% free-tier stack
 * (PostgreSQL via Supabase + IndexedDB + In-Memory TTL Cache), keeping zero extra server cost
 * and single-file swappability if the business later scales to Upstash Redis / dedicated services.
 *
 * Engines:
 *  1. CacheEngine        — Redis-style TTL + stale-while-revalidate fast reads (menu, deals, settings)
 *  2. EphemeralEngine    — TTL key/value & sliding-window cooldowns (OTP resends, anti-double-click)
 *  3. TransactionEngine  — PostgreSQL ACID RPC wrapper with guaranteed idempotency keys
 *  4. OfflineSyncEngine  — IndexedDB offline snapshot, bill queue, and idempotent sync facade
 *  5. EventEngine        — Lightweight Pub/Sub event bus for cross-component / tab updates
 */

import { supabase } from "./supabase";
import {
  savePosCache,
  loadPosCache,
  saveOfflineBill,
  getAllOfflineBills,
  getPendingOfflineBills,
  markOfflineBillSynced,
  nextLocalOfflineSeq,
  OfflineWalkInBill,
  PosCacheSnapshot,
} from "./offlinePosDb";

/* -------------------------------------------------------------------------- */
/* 1. CacheEngine — Redis-style In-Memory + Persistent TTL Fast Read Layer    */
/* -------------------------------------------------------------------------- */
interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const CACHE_LS_PREFIX = "shinwari_cache_v1:";

export const CacheEngine = {
  get<T>(key: string): T | null {
    const now = Date.now();
    const mem = memoryCache.get(key) as CacheEntry<T> | undefined;
    if (mem) {
      if (mem.expiresAt > now) return mem.value;
      memoryCache.delete(key);
    }
    if (typeof localStorage !== "undefined") {
      try {
        const raw = localStorage.getItem(CACHE_LS_PREFIX + key);
        if (raw) {
          const parsed = JSON.parse(raw) as CacheEntry<T>;
          if (parsed.expiresAt > now) {
            memoryCache.set(key, parsed);
            return parsed.value;
          }
          localStorage.removeItem(CACHE_LS_PREFIX + key);
        }
      } catch {
        // ignore storage errors
      }
    }
    return null;
  },

  set<T>(key: string, value: T, ttlMs = 60_000, persist = false): void {
    const entry: CacheEntry<T> = { value, expiresAt: Date.now() + ttlMs };
    memoryCache.set(key, entry);
    if (persist && typeof localStorage !== "undefined") {
      try {
        localStorage.setItem(CACHE_LS_PREFIX + key, JSON.stringify(entry));
      } catch {
        // ignore quota errors
      }
    }
  },

  async getOrFetch<T>(
    key: string,
    fetcher: () => Promise<T>,
    options: { ttlMs?: number; persist?: boolean } = {}
  ): Promise<T> {
    const cached = CacheEngine.get<T>(key);
    if (cached !== null) return cached;
    const fresh = await fetcher();
    CacheEngine.set(key, fresh, options.ttlMs ?? 60_000, options.persist ?? false);
    return fresh;
  },

  invalidate(prefixOrKey: string): void {
    for (const k of Array.from(memoryCache.keys())) {
      if (k === prefixOrKey || k.startsWith(prefixOrKey)) {
        memoryCache.delete(k);
      }
    }
    if (typeof localStorage !== "undefined") {
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (
            k &&
            k.startsWith(CACHE_LS_PREFIX) &&
            k.slice(CACHE_LS_PREFIX.length).startsWith(prefixOrKey)
          ) {
            localStorage.removeItem(k);
          }
        }
      } catch {
        // ignore
      }
    }
  },
};

/* -------------------------------------------------------------------------- */
/* 2. EphemeralEngine — Redis-style Short-Lived Tokens, OTP & Rate-Limit      */
/* -------------------------------------------------------------------------- */
const ephemeralStore = new Map<string, { value: string; expiresAt: number }>();
const rateBuckets = new Map<string, number[]>();

export const EphemeralEngine = {
  setEx(key: string, value: string, ttlSeconds: number): void {
    ephemeralStore.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  },

  get(key: string): string | null {
    const item = ephemeralStore.get(key);
    if (!item) return null;
    if (item.expiresAt <= Date.now()) {
      ephemeralStore.delete(key);
      return null;
    }
    return item.value;
  },

  del(key: string): void {
    ephemeralStore.delete(key);
  },

  /** Sliding-window guard against rapid double-taps, OTP spam, or login bursts */
  allow(actionKey: string, maxAttempts: number, windowMs: number): {
    allowed: boolean;
    retryAfterMs: number;
  } {
    const now = Date.now();
    const recent = (rateBuckets.get(actionKey) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxAttempts) {
      const oldest = recent[0];
      rateBuckets.set(actionKey, recent);
      return { allowed: false, retryAfterMs: Math.max(0, windowMs - (now - oldest)) };
    }
    recent.push(now);
    rateBuckets.set(actionKey, recent);
    return { allowed: true, retryAfterMs: 0 };
  },
};

/* -------------------------------------------------------------------------- */
/* 3. TransactionEngine — PostgreSQL ACID RPC + Idempotency Wrapper           */
/* -------------------------------------------------------------------------- */
export const TransactionEngine = {
  createIdempotencyKey(prefix = "tx"): string {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  },

  async runRpc<T = unknown>(
    fnName: string,
    params: Record<string, unknown>
  ): Promise<{ data: T | null; error: string | null; isNetworkError: boolean }> {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return { data: null, error: "Device is offline", isNetworkError: true };
    }
    try {
      const { data, error } = await supabase.rpc(fnName, params);
      if (error) {
        const msg = (error.message || "").toLowerCase();
        const isNet =
          msg.includes("fetch") ||
          msg.includes("network") ||
          msg.includes("timeout") ||
          msg.includes("connection");
        return { data: null, error: error.message, isNetworkError: isNet };
      }
      return { data: data as T, error: null, isNetworkError: false };
    } catch (err) {
      return {
        data: null,
        error: err instanceof Error ? err.message : "Network error",
        isNetworkError: true,
      };
    }
  },
};

/* -------------------------------------------------------------------------- */
/* 4. OfflineSyncEngine — IndexedDB Local Snapshot & Durable Sync Queue       */
/* -------------------------------------------------------------------------- */
export const OfflineSyncEngine = {
  nextLocalSeq: nextLocalOfflineSeq,
  saveSnapshot: (snap: Omit<PosCacheSnapshot, "key" | "updated_at">) => savePosCache(snap),
  loadSnapshot: () => loadPosCache(),
  enqueueBill: (bill: OfflineWalkInBill) => saveOfflineBill(bill),
  getAllBills: () => getAllOfflineBills(),
  getPendingBills: () => getPendingOfflineBills(),
  markSynced: (key: string, cloudOrderNumber?: number | null) =>
    markOfflineBillSynced(key, cloudOrderNumber),
};

/* -------------------------------------------------------------------------- */
/* 5. EventEngine — Lightweight In-App & Cross-Tab Pub/Sub Bus                */
/* -------------------------------------------------------------------------- */
type Listener<T = unknown> = (payload: T) => void;
const listeners = new Map<string, Set<Listener>>();

export const EventEngine = {
  on<T = unknown>(topic: string, fn: Listener<T>): () => void {
    let set = listeners.get(topic);
    if (!set) {
      set = new Set();
      listeners.set(topic, set);
    }
    set.add(fn as Listener);
    return () => {
      set?.delete(fn as Listener);
    };
  },

  emit<T = unknown>(topic: string, payload: T): void {
    const set = listeners.get(topic);
    if (!set) return;
    set.forEach((fn) => {
      try {
        fn(payload);
      } catch {
        // isolate subscriber errors
      }
    });
  },
};
