/**
 * Native IndexedDB Offline Database for Shinwari Hotel Desk (/control PWA)
 * - Zero external dependencies
 * - Stores full POS menu/settings/SLA cache + persistent Walk-In offline bills queue & history
 * - Survives browser restarts, reloads, and power cuts (far safer than 5MB localStorage)
 * - Mirrors critical pending queue into localStorage as a double safety net
 */

export interface OfflineBillItem {
  product_id: string;
  name: string;
  variation_label: string;
  unit_price: number;
  quantity: number;
}

export interface OfflineWalkInBill {
  idempotency_key: string;
  local_bill_no: string;
  seq_number: number;
  created_at: string;
  customer_name: string;
  customer_phone: string;
  cooking_notes: string;
  discount: number;
  subtotal: number;
  tax_amount: number;
  grand_total: number;
  paid: boolean;
  items: OfflineBillItem[];
  synced: boolean;
  synced_at?: string | null;
  cloud_order_number?: number | null;
  last_error?: string | null;
}

export interface PosCacheSnapshot {
  key: string;
  products: unknown[];
  categories?: unknown[];
  settings?: unknown;
  sla?: unknown;
  riders?: unknown[];
  orders?: unknown[];
  complaints?: unknown[];
  updated_at: string;
}

const DB_NAME = "shinwari_desk_offline_db";
const DB_VERSION = 1;
const STORE_BILLS = "offline_bills";
const STORE_CACHE = "pos_cache";
const LS_MIRROR_KEY = "shinwari_offline_walkin_queue_v1";
const LS_SEQ_KEY = "shinwari_offline_bill_seq_v1";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_BILLS)) {
        const s = db.createObjectStore(STORE_BILLS, { keyPath: "idempotency_key" });
        s.createIndex("synced", "synced", { unique: false });
        s.createIndex("created_at", "created_at", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_CACHE)) {
        db.createObjectStore(STORE_CACHE, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB open failed"));
  });
}

export function nextLocalOfflineSeq(): number {
  try {
    const cur = parseInt(localStorage.getItem(LS_SEQ_KEY) || "9000", 10);
    const next = Number.isFinite(cur) && cur >= 9000 ? cur + 1 : 9001;
    localStorage.setItem(LS_SEQ_KEY, String(next));
    return next;
  } catch {
    return 9000 + Math.floor((Date.now() / 1000) % 9000);
  }
}

function mirrorPendingToLocalStorage(bills: OfflineWalkInBill[]) {
  try {
    const pending = bills.filter((b) => !b.synced);
    localStorage.setItem(LS_MIRROR_KEY, JSON.stringify(pending));
  } catch {
    // ignore storage quota errors
  }
}

export async function savePosCache(data: Omit<PosCacheSnapshot, "key" | "updated_at">): Promise<void> {
  const payload: PosCacheSnapshot = {
    key: "main",
    products: data.products || [],
    settings: data.settings,
    sla: data.sla,
    categories: data.categories,
    riders: data.riders,
    orders: data.orders,
    complaints: data.complaints,
    updated_at: new Date().toISOString(),
  };
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, "readwrite");
      tx.objectStore(STORE_CACHE).put(payload);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // fallback silently
  }
}

export async function loadPosCache(): Promise<PosCacheSnapshot | null> {
  try {
    const db = await openDb();
    const res = await new Promise<PosCacheSnapshot | null>((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, "readonly");
      const req = tx.objectStore(STORE_CACHE).get("main");
      req.onsuccess = () => resolve((req.result as PosCacheSnapshot) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return res;
  } catch {
    return null;
  }
}

export async function saveOfflineBill(bill: OfflineWalkInBill): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_BILLS, "readwrite");
      tx.objectStore(STORE_BILLS).put(bill);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // still mirrored to localStorage below
  }
  const all = await getAllOfflineBills();
  if (!all.some((b) => b.idempotency_key === bill.idempotency_key)) {
    all.push(bill);
  }
  mirrorPendingToLocalStorage(all);
}

export async function getAllOfflineBills(): Promise<OfflineWalkInBill[]> {
  try {
    const db = await openDb();
    const res = await new Promise<OfflineWalkInBill[]>((resolve, reject) => {
      const tx = db.transaction(STORE_BILLS, "readonly");
      const req = tx.objectStore(STORE_BILLS).getAll();
      req.onsuccess = () => resolve((req.result as OfflineWalkInBill[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return res.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  } catch {
    try {
      const raw = localStorage.getItem(LS_MIRROR_KEY);
      const parsed = raw ? (JSON.parse(raw) as OfflineWalkInBill[]) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
}

export async function getPendingOfflineBills(): Promise<OfflineWalkInBill[]> {
  const all = await getAllOfflineBills();
  return all.filter((b) => !b.synced);
}

export async function markOfflineBillSynced(
  idempotencyKey: string,
  cloudOrderNumber?: number | null
): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_BILLS, "readwrite");
      const store = tx.objectStore(STORE_BILLS);
      const getReq = store.get(idempotencyKey);
      getReq.onsuccess = () => {
        const rec = getReq.result as OfflineWalkInBill | undefined;
        if (rec) {
          rec.synced = true;
          rec.synced_at = new Date().toISOString();
          rec.cloud_order_number = cloudOrderNumber ?? null;
          rec.last_error = null;
          store.put(rec);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
  const all = await getAllOfflineBills();
  mirrorPendingToLocalStorage(all);
}
