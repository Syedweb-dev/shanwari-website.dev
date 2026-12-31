"use client";

import {
  savePosCache,
  loadPosCache,
  saveOfflineBill,
  getAllOfflineBills,
  getPendingOfflineBills,
  markOfflineBillSynced,
  nextLocalOfflineSeq,
  OfflineWalkInBill,
} from "@/lib/offlinePosDb";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  UtensilsCrossed,
  ShieldCheck,
  Bike,
  LogOut,
  Upload,
  Video,
  Plus,
  Trash2,
  Save,
  Download,
  Calendar,
  MapPin,
  Sliders,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  X,
  Flame,
  Clock,
  Tag,
  CupSoda,
  Search,
  Minus,
  KeyRound,
  Image as ImageIcon,
  UserCheck,
  BellRing,
  ClipboardList,
  Lock,
  Unlock,
  Printer,
  QrCode,
  Receipt,
  Store,
  Volume2,
  VolumeX,
  AlertCircle,
  MessageCircle,
  Eye,
  EyeOff,
  Pencil,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { sanitizeDbError } from "@/lib/errorSanitizer";
import { broadcastOrderPulse, subscribeOrderPulse } from "@/lib/realtimePulse";
import LocalQrCode from "@/components/LocalQrCode";
import { DEFAULT_STATS_STRIP } from "@/components/StatsStrip";
import {
  Category,
  ComplaintRecord,
  LiveDealSchedule,
  OrderRecord,
  Product,
  ProductOption,
  Rider,
  SiteSettings,
  SlaSettings,
} from "@/lib/types";
import {
  DEFAULT_SITE_SETTINGS,
  DEFAULT_SLA_SETTINGS,
  formatRs,
} from "@/lib/utils";
import { uploadToCloudinary, uploadVideoToCloudinary } from "@/lib/cloudinary";
import RiderPortalView, { RiderSession } from "@/components/RiderPortalView";

type SidebarTab =
  | "live_orders"
  | "walkin_pos"
  | "paid_bills"
  | "kitchen_status"
  | "sla"
  | "menu"
  | "deals"
  | "live_deals"
  | "dashboard"
  | "media"
  | "footer"
  | "riders"
  | "complaints";

function playOrderChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(1174, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  } catch {
    // ignore
  }
}

function getOrderIdentityCode(order: OrderRecord): string {
  if (order.delivery_otp && order.delivery_otp.trim().length > 0) {
    return order.delivery_otp;
  }
  const num = Number(order.order_number) || 1000;
  return String(((num * 7919 + 104729) % 90000) + 10000);
}

type MenuSubTab = "dishes" | "cold_drinks" | "categories";
type DealsSubTab = "builder" | "existing";

interface DealBundleItem {
  productId: string;
  name: string;
  variation: string;
  unitPrice: number;
  quantity: number;
}

const PAKISTANI_DRINK_SIZES: Array<{ label: string; price: number; checked: boolean }> = [
  { label: "300ml Can", price: 130, checked: true },
  { label: "345ml Regular PET", price: 100, checked: true },
  { label: "500ml PET", price: 150, checked: true },
  { label: "1 Litre", price: 220, checked: true },
  { label: "1.5 Litre", price: 280, checked: true },
  { label: "2.25 Litre Jumbo", price: 360, checked: true },
];

function todayIsoDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function UnifiedCommandCenter({
  mode = "admin",
}: {
  mode?: "admin" | "reception";
}) {
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [riderSession, setRiderSession] = useState<RiderSession | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [pendingOtp, setPendingOtp] = useState<{
    role: "staff" | "rider";
    email: string;
    expiresAt: number;
    verificationToken: string;
    sessionPayload: Record<string, unknown>;
  } | null>(null);
  const [otpCodeInput, setOtpCodeInput] = useState("");
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [pendingTotp, setPendingTotp] = useState<{
    mode: "setup" | "verify";
    loginId: string;
    password: string;
    secret?: string;
    otpauthUri?: string;
    label: string;
  } | null>(null);
  const [totpCodeInput, setTotpCodeInput] = useState("");
  const [totpVerifying, setTotpVerifying] = useState(false);
  const [totpCopied, setTotpCopied] = useState(false);
  const [resetModal, setResetModal] = useState<{
    role: "staff" | "rider";
    riderId?: string;
    label: string;
    email: string;
    expiresAt: number;
    verificationToken: string;
  } | null>(null);
  const [resetOtp, setResetOtp] = useState("");
  const [resetNewPw, setResetNewPw] = useState("");
  const [showResetPw, setShowResetPw] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetSuccess, setResetSuccess] = useState("");
  const [authError, setAuthError] = useState("");
  const [isAdminUnlocked, setIsAdminUnlocked] = useState<boolean>(true);
  const [adminUnlockPin, setAdminUnlockPin] = useState("");
  const [adminUnlockError, setAdminUnlockError] = useState("");

  const [tab, setTab] = useState<SidebarTab>("live_orders");
  const [brandSubTab, setBrandSubTab] = useState<"hero" | "story" | "exterior" | "videos" | "reviews" | "faq" | "mission">("hero");

  // Reception Live Orders / POS / Paid Bills State
  const [activeOrderTab, setActiveOrderTab] = useState<string>("pending");
  const [selectedRiders, setSelectedRiders] = useState<Record<string, string>>({});
  const [takeawayOtpInputs, setTakeawayOtpInputs] = useState<Record<string, string>>({});
  const [takeawayOtpErrors, setTakeawayOtpErrors] = useState<Record<string, string>>({});
  const [soundEnabled, setSoundEnabled] = useState(false);
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const [checkInQuery, setCheckInQuery] = useState("");
  const [verifiedOrder, setVerifiedOrder] = useState<OrderRecord | null>(null);
  const [checkInMsg, setCheckInMsg] = useState("");
  const [printData, setPrintData] = useState<{
    mode: "kot" | "bill";
    order: OrderRecord;
  } | null>(null);
  const [posName, setPosName] = useState("Walk-In Customer");
  const [posPhone, setPosPhone] = useState("03000000000");
  const [posProductId, setPosProductId] = useState("");
  const [posVariationLabel, setPosVariationLabel] = useState("Standard");
  const [posQty, setPosQty] = useState(1);
  const [posSearch, setPosSearch] = useState("");
  const [posNotes, setPosNotes] = useState("");
  const [posDiscount, setPosDiscount] = useState(0);
  const [posSubmitting, setPosSubmitting] = useState(false);
  const [posCart, setPosCart] = useState<
    Array<{
      key: string;
      product: Product;
      variationLabel: string;
      unitPrice: number;
      quantity: number;
    }>
  >([]);
  const [posPaid, setPosPaid] = useState(true);
  const [posToast, setPosToast] = useState("");
  const [lastWalkInOrder, setLastWalkInOrder] = useState<OrderRecord | null>(null);
  const [isPosOnline, setIsPosOnline] = useState<boolean>(true);
  const [offlineQueue, setOfflineQueue] = useState<Array<{
    idempotency_key: string;
    local_bill_no: string;
    created_at: string;
    customer_name: string;
    customer_phone: string;
    cooking_notes: string;
    discount: number;
    subtotal: number;
    tax_amount: number;
    grand_total: number;
    paid: boolean;
    items: Array<{
      product_id: string;
      name: string;
      variation_label: string;
      unit_price: number;
      quantity: number;
    }>;
  }>>([]);
  const [syncingOffline, setSyncingOffline] = useState<boolean>(false);
  const [offlineHistory, setOfflineHistory] = useState<OfflineWalkInBill[]>([]);
  const [installPromptEvent, setInstallPromptEvent] = useState<{
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
  } | null>(null);
  const [isPwaInstalled, setIsPwaInstalled] = useState<boolean>(false);
  const [swReady, setSwReady] = useState<boolean>(false);
  const [savingOfflinePack, setSavingOfflinePack] = useState<boolean>(false);
  const [offlinePackSavedAt, setOfflinePackSavedAt] = useState<string>("");
  const EXPENSES_KEY = "shinwari_daily_expenses_v1";
  const [expenses, setExpenses] = useState<Array<{
    id: string;
    date: string;
    category: string;
    amount: number;
    note: string;
    created_at: string;
  }>>([]);
  const [expCategory, setExpCategory] = useState<string>("Meat / Mutton");
  const [expAmount, setExpAmount] = useState<string>("");
  const [expNote, setExpNote] = useState<string>("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(EXPENSES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setExpenses(parsed);
      }
    } catch {
      // ignore
    }
  }, []);

  const addExpense = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    const today = new Date().toISOString().slice(0, 10);
    const entry = {
      id: `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: today,
      category: expCategory,
      amount: amt,
      note: expNote.trim(),
      created_at: new Date().toISOString(),
    };
    const next = [entry, ...expenses];
    setExpenses(next);
    try { localStorage.setItem(EXPENSES_KEY, JSON.stringify(next)); } catch {}
    setExpAmount("");
    setExpNote("");
    setPosToast(`Expense added: ${entry.category} (${formatRs(amt)})`);
    setTimeout(() => setPosToast(""), 3000);
  };

  const removeExpense = (id: string) => {
    const next = expenses.filter((x) => x.id !== id);
    setExpenses(next);
    try { localStorage.setItem(EXPENSES_KEY, JSON.stringify(next)); } catch {}
  };

  // Automatic background sync: every 20s while online with pending offline bills
  useEffect(() => {
    const iv = setInterval(() => {
      if (typeof navigator !== "undefined" && navigator.onLine && offlineQueue.length > 0 && !syncingOffline) {
        syncOfflineWalkInBills();
      }
    }, 20000);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offlineQueue.length, syncingOffline]);

  const OFFLINE_QUEUE_KEY = "shinwari_offline_walkin_queue_v1";
  const POS_CACHE_KEY = "shinwari_pos_menu_cache_v1";

  const readOfflineQueue = () => {
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  };

  const writeOfflineQueue = (q: typeof offlineQueue) => {
    setOfflineQueue(q);
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(q));
    } catch {
      // ignore storage quota errors
    }
  };

  const refreshOfflineBills = async () => {
    const all = await getAllOfflineBills();
    setOfflineHistory(all.slice(0, 20));
    setOfflineQueue(all.filter((b) => !b.synced));
  };

  const syncOfflineWalkInBills = async () => {
    const queue = await getPendingOfflineBills();
    if (!queue.length || !navigator.onLine || syncingOffline) return;
    setSyncingOffline(true);
    let syncedCount = 0;

    for (const bill of queue) {
      try {
        const { data, error } = await supabase.rpc("create_order", {
          p_idempotency_key: bill.idempotency_key,
          p_order_type: "walk_in",
          p_customer_name: bill.customer_name,
          p_customer_phone: bill.customer_phone,
          p_delivery_address: "Walk-In Counter",
          p_delivery_lat: null,
          p_delivery_lng: null,
          p_cooking_notes: bill.cooking_notes
            ? `${bill.cooking_notes} [${bill.local_bill_no}]`
            : `[Offline Sync ${bill.local_bill_no}]`,
          p_items: bill.items.map((item) => ({
            product_id: item.product_id,
            variation_label: item.variation_label,
            addons: [],
            quantity: item.quantity,
          })),
        });
        if (error) continue;
        const createdId = data?.order_id || data?.id;
        if (createdId) {
          if (bill.discount > 0) {
            await supabase.rpc("staff_upsert_invoice", {
              p_staff_token: getStaffToken(),
              p_invoice_id: null,
              p_order_id: createdId,
              p_patch: { discount_amount: bill.discount, grand_total: bill.grand_total },
            });
          }
          if (bill.paid) {
            await supabase.rpc("staff_update_order", {
              p_staff_token: getStaffToken(),
              p_order_id: createdId,
              p_patch: { status: "delivered", delivered_at: bill.created_at },
            });
            await supabase.rpc("staff_upsert_invoice", {
              p_staff_token: getStaffToken(),
              p_invoice_id: null,
              p_order_id: createdId,
              p_patch: { billing_status: "paid" },
            });
          }
          await markOfflineBillSynced(bill.idempotency_key, data?.order_number ?? null);
          broadcastOrderPulse("new_order", { order_id: createdId });
          syncedCount += 1;
        }
      } catch {
        // leave in IndexedDB for next retry
      }
    }

    await refreshOfflineBills();
    setSyncingOffline(false);
    if (syncedCount > 0) {
      setPosToast(`${syncedCount} offline bill(s) cloud database par sync ho gaye!`);
      setTimeout(() => setPosToast(""), 4500);
      loadAll();
    }
  };

  useEffect(() => {
    setIsPosOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    refreshOfflineBills();
    const checkInstalled = () => {
      if (typeof window === "undefined") return false;
      const modes = ["standalone", "window-controls-overlay", "minimal-ui"];
      const byMedia = modes.some((m) => window.matchMedia(`(display-mode: ${m})`).matches);
      const byIos = (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      const byFlag = localStorage.getItem("shinwari_desk_pwa_installed") === "1";
      return Boolean(byMedia || byIos || byFlag);
    };
    setIsPwaInstalled(checkInstalled());
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.ready
        .then((reg) => {
          setSwReady(true);
          if (navigator.onLine) {
            const domAssets: string[] = [];
            document.querySelectorAll('link[rel="stylesheet"]').forEach((el) => {
              const href = (el as HTMLLinkElement).getAttribute("href");
              if (href && href.startsWith("/")) domAssets.push(href);
            });
            document.querySelectorAll('script[src]').forEach((el) => {
              const src = (el as HTMLScriptElement).getAttribute("src");
              if (src && src.startsWith("/")) domAssets.push(src);
            });
            reg.active?.postMessage({ type: "CACHE_CONTROL_SHELL", urls: domAssets });
          }
        })
        .catch(() => {});
    }
    const onBeforeInstall = (ev: Event) => {
      ev.preventDefault();
      setInstallPromptEvent(
        ev as unknown as {
          prompt: () => Promise<void>;
          userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
        }
      );
    };
    const onAppInstalled = () => {
      try { localStorage.setItem("shinwari_desk_pwa_installed", "1"); } catch {}
      setIsPwaInstalled(true);
      setInstallPromptEvent(null);
      setPosToast("Shinwari Desk app successfully install ho gaya! Ab yeh offline bhi khulega.");
      setTimeout(() => setPosToast(""), 5000);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);
    const onOnline = () => {
      setIsPosOnline(true);
      syncOfflineWalkInBills();
    };
    const onOffline = () => setIsPosOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [complaints, setComplaints] = useState<ComplaintRecord[]>([]);
  const [complaintsTableMissing, setComplaintsTableMissing] = useState(false);
  const [menuSubTab, setMenuSubTab] = useState<MenuSubTab>("dishes");
  const [dealsSubTab, setDealsSubTab] = useState<DealsSubTab>("builder");

  const [statusMsg, setStatusMsg] = useState("");
  const [toastModal, setToastModal] = useState<{
    kind: "success" | "error" | "info";
    title: string;
    message: string;
    details?: string[];
  } | null>(null);
  const [uploadingVideo, setUploadingVideo] = useState(false);

  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [sla, setSla] = useState<SlaSettings>(DEFAULT_SLA_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  // Cache menu items locally so Walk-In POS still works offline after page reload
  useEffect(() => {
    if (products.length > 0) {
      savePosCache({ products, settings, sla }).catch(() => {});
      try {
        localStorage.setItem(POS_CACHE_KEY, JSON.stringify(products));
      } catch {
        // ignore quota
      }
    } else {
      loadPosCache().then((snap) => {
        if (snap && Array.isArray(snap.products) && snap.products.length > 0) {
          setProducts(snap.products as Product[]);
          return;
        }
        try {
          const cached = localStorage.getItem(POS_CACHE_KEY);
          if (cached) {
            const parsed = JSON.parse(cached);
            if (Array.isArray(parsed) && parsed.length > 0) {
              setProducts(parsed);
            }
          }
        } catch {
          // ignore
        }
      });
    }
  }, [products]);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);

  // Menu & Categories State
  const [newCatName, setNewCatName] = useState("");
  const [dishSearch, setDishSearch] = useState("");
  const [dishCatFilter, setDishCatFilter] = useState("all");
  const [newHeroImgUrl, setNewHeroImgUrl] = useState("");
  const [prodForm, setProdForm] = useState({
    name: "",
    description: "",
    category_id: "",
    base_price: 1200,
    image_url: "",
    is_special: false,
    is_deal: false,
    deal_badge: "COMBO DEAL",
  });
  const [enableVariations, setEnableVariations] = useState(false);
  const [variationsList, setVariationsList] = useState<ProductOption[]>([
    { label: "Half (500g)", price: 1200 },
    { label: "Full (1kg)", price: 2200 },
  ]);
  const [enableAddons, setEnableAddons] = useState(false);
  const [addonsList, setAddonsList] = useState<ProductOption[]>([
    { label: "Roghni Naan", price: 80 },
  ]);

  // Cold Drinks Dedicated Builder State
  const [drinkBrand, setDrinkBrand] = useState("Pepsi");
  const [drinkImageUrl, setDrinkImageUrl] = useState("");
  const [drinkSizes, setDrinkSizes] = useState(PAKISTANI_DRINK_SIZES);

  // Combo Deal Builder State (Pick from existing dishes/drinks + quantities)
  const [dealProductSearch, setDealProductSearch] = useState("");
  const [dealBundle, setDealBundle] = useState<DealBundleItem[]>([]);
  const [dealName, setDealName] = useState("");
  const [dealPrice, setDealPrice] = useState(1999);
  const [dealBadge, setDealBadge] = useState("COMBO DEAL");
  const [dealImageUrl, setDealImageUrl] = useState("");
  const [dealCategoryId, setDealCategoryId] = useState("");

  // Today's Live Deals Scheduler State
  const [selDishId, setSelDishId] = useState("");
  const [selDishVar, setSelDishVar] = useState("");
  const [selDishQty, setSelDishQty] = useState(1);
  const [selDrinkId, setSelDrinkId] = useState("");
  const [selDrinkVar, setSelDrinkVar] = useState("");
  const [selDrinkQty, setSelDrinkQty] = useState(1);
  const [extraName, setExtraName] = useState("");
  const [extraPrice, setExtraPrice] = useState(80);
  const [extraQty, setExtraQty] = useState(1);

  const [liveDealProductId, setLiveDealProductId] = useState("");
  const [liveDealVar, setLiveDealVar] = useState("");
  const [liveDealDays, setLiveDealDays] = useState(1);
  const [liveDealQty, setLiveDealQty] = useState(1);
  const [liveDealPrice, setLiveDealPrice] = useState<string>("");
  const [liveDealTitle, setLiveDealTitle] = useState("");
  const [liveDealBundle, setLiveDealBundle] = useState<DealBundleItem[]>([]);
  const [uploadingHeroImg, setUploadingHeroImg] = useState(false);
  const [uploadingOwnerImg, setUploadingOwnerImg] = useState(false);
  const [uploadingExteriorImg, setUploadingExteriorImg] = useState(false);
  const [uploadingReelVideo, setUploadingReelVideo] = useState(false);
  const [uploadingWidescreenVideo, setUploadingWidescreenVideo] = useState(false);
  const [newReelLabel, setNewReelLabel] = useState("VLOG");
  const [newReelCaption, setNewReelCaption] = useState("");
  const [newReelUrl, setNewReelUrl] = useState("");
  const [newReviewAuthor, setNewReviewAuthor] = useState("");
  const [newReviewRating, setNewReviewRating] = useState(5);
  const [newReviewText, setNewReviewText] = useState("");
  const [newFaqQ, setNewFaqQ] = useState("");
  const [newFaqA, setNewFaqA] = useState("");
  const [editingPinId, setEditingPinId] = useState<string | null>(null);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editingDrinkId, setEditingDrinkId] = useState<string | null>(null);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState("");
  const [editingDealId, setEditingDealId] = useState<string | null>(null);
  const [editingDealForm, setEditingDealForm] = useState({
    name: "",
    base_price: 0,
    deal_badge: "COMBO DEAL",
    description: "",
    image_url: "",
  });
  const [editingLiveDealId, setEditingLiveDealId] = useState<string | null>(null);
  const [editingLiveDealPrice, setEditingLiveDealPrice] = useState("");
  const [editingLiveDealQty, setEditingLiveDealQty] = useState(1);
  const [editingLiveDealDays, setEditingLiveDealDays] = useState(1);
  const [editingPinVal, setEditingPinVal] = useState("");

  // Riders & Reports State
  const [riderForm, setRiderForm] = useState({
    name: "",
    phone: "",
    login_id: "",
    email: "",
    pin_code: "",
  });
  const [viewOrderModal, setViewOrderModal] = useState<OrderRecord | null>(null);
  const [assignDrawerOrder, setAssignDrawerOrder] = useState<OrderRecord | null>(null);
  const [editingRiderModal, setEditingRiderModal] = useState<{
    id: string;
    name: string;
    phone: string;
    login_id: string;
    email: string;
    pin_code: string;
  } | null>(null);
  const [showAdminUnlockPw, setShowAdminUnlockPw] = useState(false);
  const [showCredRecPw, setShowCredRecPw] = useState(false);
  const [showCredAdminPw, setShowCredAdminPw] = useState(false);
  const [showRiderPinInput, setShowRiderPinInput] = useState(false);
  const [otpResendCooldown, setOtpResendCooldown] = useState(0);

  useEffect(() => {
    if (otpResendCooldown <= 0) return;
    const t = setInterval(() => {
      setOtpResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [otpResendCooldown]);
  const [selectedDate, setSelectedDate] = useState<string>(todayIsoDate());

  const getStaffToken = (): string | null => {
    try {
      return localStorage.getItem("shinwari_staff_token") || null;
    } catch {
      return null;
    }
  };

  const [staffCreds, setStaffCreds] = useState({
    reception_login_id: "",
    reception_email: "",
    reception_passcode: "",
    admin_passcode: "",
  });

  const showToast = (msg: string, opts?: { kind?: "success" | "error" | "info"; title?: string; details?: string[] }) => {
    const lower = (msg || "").toLowerCase();
    const isErr =
      opts?.kind === "error" ||
      /duplicate|unique|constraint|violat|error|fail|ghalat|integrity|already|invalid|cannot|nahi|forbidden|missing|required/.test(
        lower
      );
    const kind = opts?.kind || (isErr ? "error" : "success");
    const title =
      opts?.title ||
      (kind === "error"
        ? "Action Blocked — Check Details"
        : kind === "info"
        ? "Notice"
        : "Saved Successfully");

    setStatusMsg(msg);
    setToastModal({ kind, title, message: msg, details: opts?.details });

    // Errors stay up longer so staff can read matched details clearly
    const ttl = kind === "error" ? 9000 : 4000;
    setTimeout(() => {
      setStatusMsg("");
      setToastModal((curr) => (curr && curr.message === msg ? null : curr));
    }, ttl);
  };

  const loadAll = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const [sRes, slaRes, cRes, pRes, dashRes] = await Promise.all([
      supabase.from("site_settings").select("*").eq("id", 1).maybeSingle(),
      supabase.from("sla_settings").select("*").eq("id", 1).maybeSingle(),
      supabase.from("categories").select("*").order("sort_order"),
      supabase.from("products").select("*").order("sort_order"),
      supabase.rpc("staff_get_dashboard_data", { p_staff_token: getStaffToken() }),
    ]);
    if (sRes.data) setSettings(sRes.data as SiteSettings);
    if (slaRes.data) setSla(slaRes.data as SlaSettings);
    if (cRes.data) setCategories(cRes.data as Category[]);
    if (pRes.data) setProducts(pRes.data as Product[]);
    let gotFresh = false;
    if (sRes.data || pRes.data || cRes.data) gotFresh = true;
    const dObj = (!dashRes.error && dashRes.data
      ? (dashRes.data as { riders?: Rider[]; orders?: OrderRecord[]; complaints?: ComplaintRecord[] })
      : null);

    if (dObj) {
      gotFresh = true;
      if (Array.isArray(dObj.riders)) setRiders(dObj.riders);
      if (Array.isArray(dObj.orders)) setOrders(dObj.orders);
      if (Array.isArray(dObj.complaints)) {
        setComplaintsTableMissing(false);
        setComplaints(dObj.complaints);
      }
    } else if (dashRes.error && dashRes.error.message.toLowerCase().includes("unauthorized")) {
      localStorage.removeItem("shinwari_reception_unlocked");
      localStorage.removeItem("shinwari_staff_token");
      localStorage.removeItem("shinwari_staff_label");
      setUserEmail(null);
      setIsAdminUnlocked(true);
      return;
    }

    if (gotFresh) {
      // Automatically persist full DB snapshot into IndexedDB for offline use
      savePosCache({
        products: (pRes.data as Product[]) || [],
        categories: (cRes.data as Category[]) || [],
        settings: (sRes.data as SiteSettings) || undefined,
        sla: (slaRes.data as SlaSettings) || undefined,
        riders: dObj?.riders || [],
        orders: dObj?.orders || [],
        complaints: dObj?.complaints || [],
      })
        .then(() => setOfflinePackSavedAt(new Date().toLocaleTimeString("en-PK", { hour: "2-digit", minute: "2-digit" })))
        .catch(() => {});
    } else {
      // Offline / network error: hydrate EVERYTHING from IndexedDB so full Admin & POS work offline!
      const snap = await loadPosCache();
      if (snap) {
        if (snap.settings) setSettings(snap.settings as SiteSettings);
        if (snap.sla) setSla(snap.sla as SlaSettings);
        if (Array.isArray(snap.categories) && snap.categories.length) setCategories(snap.categories as Category[]);
        if (Array.isArray(snap.products) && snap.products.length) setProducts(snap.products as Product[]);
        if (Array.isArray(snap.riders) && snap.riders.length) setRiders(snap.riders as Rider[]);
        if (Array.isArray(snap.orders) && snap.orders.length) setOrders(snap.orders as OrderRecord[]);
        if (Array.isArray(snap.complaints)) setComplaints(snap.complaints as ComplaintRecord[]);
        if (snap.updated_at) {
          setOfflinePackSavedAt(new Date(snap.updated_at).toLocaleTimeString("en-PK", { hour: "2-digit", minute: "2-digit" }));
        }
      }
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    // Security: Admin Controls ALWAYS lock on page refresh (never stored in localStorage/sessionStorage)
    sessionStorage.removeItem("shinwari_admin_unlocked");
    localStorage.removeItem("shinwari_admin_unlocked");
    setIsAdminUnlocked(true);

    try {
      const savedRider = localStorage.getItem("shinwari_rider_session");
      if (savedRider) {
        setRiderSession(JSON.parse(savedRider));
        return;
      }
    } catch {
      // ignore
    }

    const savedRec =
      localStorage.getItem("shinwari_reception_unlocked") === "true" &&
      Boolean(localStorage.getItem("shinwari_staff_token"));

    // Instant offline-safe login restore: NEVER kick receptionist back to login when Wi-Fi is off!
    if (savedRec) {
      setUserEmail(localStorage.getItem("shinwari_staff_label") || "Reception Desk");
      loadAll();
    } else if (typeof navigator !== "undefined" && navigator.onLine) {
      supabase.auth
        .getUser()
        .then(({ data }) => {
          if (data.user?.email) {
            setUserEmail(data.user.email);
            loadAll();
          }
        })
        .catch(() => {
          // ignore network error
        });
    }
  }, [loadAll]);

  useEffect(() => {
    if (!userEmail || !isSupabaseConfigured) return;
    const ch = supabase
      .channel("unified-orders-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        (payload) => {
          if (payload.eventType === "INSERT" && soundRef.current) {
            playOrderChime();
          }
          loadAll();
        }
      )
      .subscribe();
    const forceSingleDeviceLogout = () => {
      localStorage.removeItem("shinwari_reception_unlocked");
      localStorage.removeItem("shinwari_staff_token");
      localStorage.removeItem("shinwari_staff_label");
      setIsAdminUnlocked(true);
      setUserEmail(null);
      setAuthError("Account kisi doosre device par login ho gaya hai. Yahan se auto-logout kar diya gaya.");
    };

    const verifyActiveSession = async () => {
      const token = getStaffToken();
      if (!token) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      const { data, error } = await supabase.rpc("check_staff_session", { p_staff_token: token });
      if (!error && data && data.valid === false) {
        forceSingleDeviceLogout();
      }
    };

    const unsubPulse = subscribeOrderPulse((payload) => {
      if (payload?.type === "new_order" && soundRef.current) {
        playOrderChime();
      }
      loadAll();
    });

    const onFocus = () => {
      verifyActiveSession();
    };
    window.addEventListener("focus", onFocus);

    const poll = setInterval(loadAll, 60000);
    return () => {
      window.removeEventListener("focus", onFocus);
      supabase.removeChannel(ch);
      unsubPulse();
      clearInterval(poll);
    };
  }, [userEmail, loadAll]);

  const pendingOrdersCount = useMemo(
    () => orders.filter((o) => o.status === "pending").length,
    [orders]
  );

  useEffect(() => {
    if (!soundEnabled || pendingOrdersCount === 0) return;
    const chime = setInterval(playOrderChime, 10000);
    return () => clearInterval(chime);
  }, [soundEnabled, pendingOrdersCount]);

  useEffect(() => {
    if (!posProductId && products.length > 0) {
      const firstAvail = products.find((p) => p.is_available && !p.is_deal) || products[0];
      if (firstAvail) setPosProductId(firstAvail.id);
    }
  }, [products, posProductId]);

  useEffect(() => {
    const prod = products.find((p) => p.id === posProductId);
    if (prod) {
      if (prod.variations && prod.variations.length > 0) {
        setPosVariationLabel(prod.variations[0].label);
      } else {
        setPosVariationLabel("Standard");
      }
    }
  }, [posProductId, products]);

  const maskEmail = (em: string) => {
    const [u, d] = em.split("@");
    if (!d) return em;
    return `${u.slice(0, 2)}***@${d}`;
  };

  const triggerEmailOtp = async (
    role: "staff" | "rider",
    otpEmail: string,
    sessionPayload: Record<string, unknown>
  ): Promise<boolean> => {
    try {
      const res = await fetch("/api/send-device-otp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: otpEmail, role }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        expiresAt?: number;
        verificationToken?: string;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.verificationToken || !json.expiresAt) {
        setAuthError(json.error || "Could not send verification OTP.");
        return false;
      }
      setPendingOtp({
        role,
        email: otpEmail,
        expiresAt: json.expiresAt,
        verificationToken: json.verificationToken,
        sessionPayload,
      });
      setOtpCodeInput("");
      setOtpResendCooldown(30);
      return true;
    } catch {
      setAuthError("OTP service unavailable.");
      return false;
    }
  };

  const handleVerifyEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingOtp) return;
    setAuthError("");
    setOtpVerifying(true);
    try {
      if (pendingOtp.role === "rider") {
        const res = await fetch("/api/verify-device-otp", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            email: pendingOtp.email,
            otp: otpCodeInput.trim(),
            expiresAt: pendingOtp.expiresAt,
            verificationToken: pendingOtp.verificationToken,
          }),
        });
        const json = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !json.ok) {
          setAuthError(json.error || "Incorrect OTP code.");
          setOtpVerifying(false);
          return;
        }
        const nextRider = pendingOtp.sessionPayload as unknown as RiderSession;
        localStorage.setItem("shinwari_rider_session", JSON.stringify({ ...nextRider, pin: "" }));
        setRiderSession(nextRider);
      } else {
        const sp = pendingOtp.sessionPayload as {
          staff_token?: string;
          loginId?: string;
          password?: string;
          label: string;
        };
        let finalToken = sp.staff_token || "";
        let finalLabel = sp.label || "Reception Desk";
        if (!finalToken && sp.loginId && sp.password) {
          const res = await fetch("/api/verify-staff-otp", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              email: pendingOtp.email,
              otp: otpCodeInput.trim(),
              expiresAt: pendingOtp.expiresAt,
              verificationToken: pendingOtp.verificationToken,
              loginId: sp.loginId,
              password: sp.password,
            }),
          });
          const sessData = (await res.json()) as {
            ok?: boolean;
            staff_token?: string;
            label?: string;
            error?: string;
          };
          if (!res.ok || !sessData?.ok || !sessData?.staff_token) {
            setAuthError(sanitizeDbError(sessData?.error, "Session create nahi ho saki. Dobara try karein."));
            setOtpVerifying(false);
            return;
          }
          finalToken = sessData.staff_token;
          finalLabel = sessData.label || finalLabel;
        } else {
          const res = await fetch("/api/verify-device-otp", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              email: pendingOtp.email,
              otp: otpCodeInput.trim(),
              expiresAt: pendingOtp.expiresAt,
              verificationToken: pendingOtp.verificationToken,
            }),
          });
          const json = (await res.json()) as { ok?: boolean; error?: string };
          if (!res.ok || !json.ok) {
            setAuthError(json.error || "Incorrect OTP code.");
            setOtpVerifying(false);
            return;
          }
        }
        localStorage.setItem("shinwari_reception_unlocked", "true");
        localStorage.setItem("shinwari_staff_token", finalToken);
        localStorage.setItem("shinwari_staff_label", finalLabel);
        setIsAdminUnlocked(true);
        setTab("live_orders");
        setUserEmail(finalLabel);
        loadAll();
      }
      setPendingOtp(null);
      setOtpCodeInput("");
    } catch {
      setAuthError("Verification failed.");
    }
    setOtpVerifying(false);
  };

  const handleVerifyTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingTotp) return;
    const code = totpCodeInput.replace(/\D/g, "").slice(0, 6);
    if (code.length !== 6) {
      setAuthError("Google Authenticator ka 6-digit code daalein.");
      return;
    }
    setTotpVerifying(true);
    setAuthError("");
    try {
      const { data, error } = await supabase.rpc("confirm_staff_totp_login", {
        p_login_id: pendingTotp.loginId,
        p_password: pendingTotp.password,
        p_code: code,
      });
      if (error) {
        setAuthError(`Authenticator API error: ${error.message}`);
        return;
      }
      if (!data?.ok || !data?.staff_token) {
        setAuthError(data?.locked ? "Too many attempts. 15 min baad try karein." : (data?.error || "Ghalat 6-digit code."));
        return;
      }
      const label = data.label || pendingTotp.label || "Reception Desk";
      localStorage.setItem("shinwari_reception_unlocked", "true");
      localStorage.setItem("shinwari_staff_token", data.staff_token);
      localStorage.setItem("shinwari_staff_label", label);
      setPendingTotp(null);
      setTotpCodeInput("");
      setIsAdminUnlocked(true);
      setTab("live_orders");
      setUserEmail(label);
      loadAll();
    } catch {
      setAuthError("Code verify karne mein masla aaya.");
    } finally {
      setTotpVerifying(false);
    }
  };

  const handleStartForgotPassword = async () => {
    setAuthError("");
    setResetSuccess("");
    setResetBusy(true);
    try {
      const { data: recData, error: recErr } = await supabase.rpc("get_account_recovery_email", {
        p_login_id: email.trim(),
      });
      if (recErr || !recData?.ok || !recData?.email) {
        setAuthError(recErr?.message || recData?.error || "Recovery Gmail configured nahi hai.");
        return;
      }
      const res = await fetch("/api/send-device-otp", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: recData.email, role: "reset" }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        expiresAt?: number;
        verificationToken?: string;
      };
      if (!res.ok || !json.ok || !json.verificationToken || !json.expiresAt) {
        setAuthError(json.error || "Reset OTP send nahi ho saka.");
        return;
      }
      setResetOtp("");
      setResetNewPw("");
      setResetModal({
        role: recData.role === "rider" ? "rider" : "staff",
        riderId: recData.rider_id || undefined,
        label: recData.label || "Reception Desk",
        email: recData.email,
        expiresAt: json.expiresAt,
        verificationToken: json.verificationToken,
      });
    } catch {
      setAuthError("Reset OTP service unavailable.");
    } finally {
      setResetBusy(false);
    }
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetModal) return;
    const minLen = resetModal.role === "rider" ? 6 : 10;
    if (resetNewPw.trim().length < minLen) {
      setAuthError(
        resetModal.role === "rider"
          ? "Naya Rider PIN kam az kam 6 characters ka hona chahiye."
          : "Naya password kam az kam 10 characters ka hona chahiye."
      );
      return;
    }
    setResetBusy(true);
    setAuthError("");
    try {
      const rRes = await fetch("/api/reset-password", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          role: resetModal.role,
          riderId: resetModal.role === "rider" ? resetModal.riderId || null : null,
          email: resetModal.email,
          otp: resetOtp.trim(),
          expiresAt: resetModal.expiresAt,
          verificationToken: resetModal.verificationToken,
          newPassword: resetNewPw.trim(),
        }),
      });
      const rJson = (await rRes.json()) as { ok?: boolean; error?: string };
      if (!rRes.ok || !rJson.ok) {
        setAuthError(sanitizeDbError(rJson.error, "Password reset nahi ho saka."));
        return;
      }
      setPassword(resetNewPw.trim());
      setResetModal(null);
      setResetOtp("");
      setResetNewPw("");
      setResetSuccess("Password update ho gaya! Ab naye password se Sign In karein.");
    } catch {
      setAuthError("Password reset karne mein masla aaya.");
    } finally {
      setResetBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    const id = email.trim();
    const pw = password.trim();
    if (!id || !pw) {
      setAuthError("User ID aur Password/PIN dono darj karein.");
      return;
    }
    setLoginLoading(true);
    try {
      // 1. Check Rider Login (Phone + PIN)
      const { data: riderData, error: riderErr } = await supabase.rpc("rider_login", {
        p_phone: id,
        p_pin: pw,
      });
      if (!riderErr && riderData) {
        const nextRider: RiderSession = {
          id: riderData.id,
          name: riderData.name,
          phone: riderData.phone,
          pin: pw,
          session_token: riderData.session_token,
        };
        const riderOtpEmail = String(riderData.otp_email || "").trim().toLowerCase();
        if (riderOtpEmail && riderOtpEmail.includes("@")) {
          await triggerEmailOtp("rider", riderOtpEmail, nextRider as unknown as Record<string, unknown>);
          setLoginLoading(false);
          return;
        }
        localStorage.setItem("shinwari_rider_session", JSON.stringify({ ...nextRider, pin: "" }));
        setRiderSession(nextRider);
        setLoginLoading(false);
        return;
      }

      // 2. Check Receptionist Staff via server-side SECURITY DEFINER RPC
      const { data: staffAuth, error: staffErr } = await supabase.rpc("verify_staff_login", {
        p_login_id: id,
        p_password: pw,
      });
      if (staffErr) {
        setAuthError(sanitizeDbError(staffErr.message, "Login service temporarily unavailable. Please try again."));
        setLoginLoading(false);
        return;
      }
      if (staffAuth?.locked) {
        setAuthError("Too many failed attempts. 15 minute baad dobara try karein.");
        setLoginLoading(false);
        return;
      }
      if (staffAuth?.ok && staffAuth?.requires_email_otp && staffAuth?.otp_email) {
        await triggerEmailOtp("staff", String(staffAuth.otp_email).trim().toLowerCase(), {
          loginId: id,
          password: pw,
          label: staffAuth.label || "Reception Desk",
        });
        setLoginLoading(false);
        return;
      }
      if (staffAuth?.ok && staffAuth?.requires_totp_setup && staffAuth?.otpauth_uri) {
        setPendingTotp({
          mode: "setup",
          loginId: id,
          password: pw,
          secret: staffAuth.totp_secret || "",
          otpauthUri: staffAuth.otpauth_uri,
          label: staffAuth.label || "Reception Desk",
        });
        setTotpCodeInput("");
        setAuthError("");
        setLoginLoading(false);
        return;
      }
      if (staffAuth?.ok && staffAuth?.requires_totp) {
        setPendingTotp({
          mode: "verify",
          loginId: id,
          password: pw,
          label: staffAuth.label || "Reception Desk",
        });
        setTotpCodeInput("");
        setAuthError("");
        setLoginLoading(false);
        return;
      }
      if (staffAuth?.ok && !staffAuth?.staff_token) {
        setAuthError("Login succeeded but staff_token missing from verify_staff_login RPC.");
        setLoginLoading(false);
        return;
      }
      if (staffAuth?.ok && staffAuth?.staff_token) {
        const label = staffAuth.label || "Reception Desk";
        const staffOtpEmail = String(staffAuth.otp_email || "").trim().toLowerCase();
        if (staffOtpEmail && staffOtpEmail.includes("@")) {
          await triggerEmailOtp("staff", staffOtpEmail, {
            staff_token: staffAuth.staff_token,
            label,
          });
          setLoginLoading(false);
          return;
        }
        localStorage.setItem("shinwari_reception_unlocked", "true");
        localStorage.setItem("shinwari_staff_token", staffAuth.staff_token);
        localStorage.setItem("shinwari_staff_label", label);
        setIsAdminUnlocked(true);
        setTab("live_orders");
        setUserEmail(label);
        loadAll();
        setLoginLoading(false);
        return;
      }

      // 3. Check Supabase Email + Password (Opens Receptionist Desk ONLY — Admin stays locked)
      if (id.includes("@")) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: id,
          password: pw,
        });
        if (!error && data.user) {
          localStorage.setItem("shinwari_reception_unlocked", "true");
          localStorage.setItem("shinwari_staff_label", data.user.email || id);
          setIsAdminUnlocked(true);
          setTab("live_orders");
          setUserEmail(data.user.email || id);
          loadAll();
          setLoginLoading(false);
          return;
        }
      }

      setAuthError("Ghalat User ID ya Password / PIN.");
    } catch {
      setAuthError("Login check mein masla aaya, dobara koshish karein.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleRiderLogout = async () => {
    if (riderSession) {
      await supabase.rpc("rider_logout", {
        p_rider_id: riderSession.id,
        p_pin: riderSession.pin,
      });
    }
    localStorage.removeItem("shinwari_rider_session");
    setRiderSession(null);
  };

  const handleUnlockAdminSidebar = async () => {
    setAdminUnlockError("");
    const token = getStaffToken();
    const { data, error } = await supabase.rpc("verify_admin_passcode", {
      p_staff_token: token,
      p_passcode: adminUnlockPin.trim(),
    });
    if (error || !data?.ok) {
      setAdminUnlockError("Ghalat Admin Passcode!");
      return;
    }
    setIsAdminUnlocked(true);
    setAdminUnlockPin("");
    const { data: creds } = await supabase.rpc("staff_get_credentials", {
      p_staff_token: token,
    });
    if (creds) {
      setStaffCreds({
        reception_login_id: creds.reception_login_id || "",
        reception_email: creds.reception_email || "",
        reception_passcode: "",
        admin_passcode: "",
      });
    }
    showToast("Admin Controls unlocked (Session only — locks on refresh)!");
  };

  const handleLogout = async () => {
    const token = getStaffToken();
    if (token) {
      await supabase.rpc("staff_logout", { p_staff_token: token });
    }
    localStorage.removeItem("shinwari_reception_unlocked");
    localStorage.removeItem("shinwari_staff_token");
    localStorage.removeItem("shinwari_staff_label");
    sessionStorage.removeItem("shinwari_reception_unlocked");
    sessionStorage.removeItem("shinwari_admin_unlocked");
    await supabase.auth.signOut();
    setUserEmail(null);
    setIsAdminUnlocked(true);
  };

  const updateOrderStatus = async (
    orderId: string,
    status: OrderRecord["status"],
    extra: Record<string, unknown> = {}
  ) => {
    const { error } = await supabase.rpc("staff_update_order", {
      p_staff_token: getStaffToken(),
      p_order_id: orderId,
      p_patch: { status, ...extra },
    });
    if (error) {
      showToast(`Order update failed: ${error.message}`);
      return;
    }
    broadcastOrderPulse("order_updated", { order_id: orderId, status, ...extra });
    await loadAll();
  };

  const handleVerifyCheckIn = (e: React.FormEvent) => {
    e.preventDefault();
    setCheckInMsg("");
    const q = checkInQuery.trim().toLowerCase();
    if (!q) return;

    const match = orders.find((o) => {
      const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
      const code = getOrderIdentityCode(o).toLowerCase();
      const ordNum = String(o.order_number).toLowerCase();
      const invNum = (inv?.invoice_number || "").toLowerCase();
      const phone = (o.customer_phone || "").toLowerCase();
      return (
        q === ordNum ||
        q === `#${ordNum}` ||
        q === code ||
        q === invNum ||
        q === phone ||
        q.includes(`ord:${ordNum}`) ||
        q.includes(`code:${code}`)
      );
    });

    if (!match) {
      setVerifiedOrder(null);
      setCheckInMsg("Koi matching order ya OTP nahi mila. Dobara check karein.");
      return;
    }

    setVerifiedOrder(match);
    if (match.status === "pending") setActiveOrderTab("pending");
    else if (match.status === "cooking" || match.status === "ready") setActiveOrderTab("takeaway");
    else if (match.status === "out_for_delivery" || match.status === "arrived")
      setActiveOrderTab("out_for_delivery");
    else setActiveOrderTab("delivered");
  };

  const addPosItem = (prod: Product, varLabel?: string, qtyToAdd = 1) => {
    const chosenVar =
      varLabel ||
      (prod.variations && prod.variations.length > 0 ? prod.variations[0].label : "Standard");
    const matchedVar = prod.variations?.find((v) => v.label === chosenVar);
    const unitPrice = matchedVar ? matchedVar.price : prod.base_price;
    const key = `${prod.id}::${chosenVar}`;
    setPosCart((prev) => {
      const existing = prev.find((item) => item.key === key);
      if (existing) {
        return prev.map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + qtyToAdd } : item
        );
      }
      return [
        ...prev,
        {
          key,
          product: prod,
          variationLabel: chosenVar,
          unitPrice,
          quantity: qtyToAdd,
        },
      ];
    });
  };

  const updatePosCartQty = (key: string, delta: number) => {
    setPosCart((prev) =>
      prev
        .map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const posSubtotal = useMemo(
    () => posCart.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0),
    [posCart]
  );
  const posTaxAmount = useMemo(
    () => Math.round((posSubtotal * (settings.gst_percent || 0)) / 100),
    [posSubtotal, settings.gst_percent]
  );
  const posGrandTotal = Math.max(0, posSubtotal + posTaxAmount - (posDiscount || 0));

  const handleWalkInPos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (posCart.length === 0) {
      setPosToast("Pehle kam az kam ek dish ya cold drink bill mein add karein.");
      setTimeout(() => setPosToast(""), 3000);
      return;
    }
    setPosSubmitting(true);
    const idempKey = `walkin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const nowIso = new Date().toISOString();
    const custName = posName.trim() || "Walk-In Customer";
    const custPhone = posPhone.trim() || "03000000000";
    const notes = posNotes.trim();
    const cartSnapshot = posCart.map((it) => ({
      product_id: it.product.id,
      name: it.product.name,
      variation_label: it.variationLabel,
      unit_price: it.unitPrice,
      quantity: it.quantity,
    }));

    const saveOfflineAndPrint = async (reasonMsg: string) => {
      const seq = nextLocalOfflineSeq();
      const localBillNo = `OFF-${seq}`;
      const offlineEntry: OfflineWalkInBill = {
        idempotency_key: idempKey,
        local_bill_no: localBillNo,
        seq_number: seq,
        created_at: nowIso,
        customer_name: custName,
        customer_phone: custPhone,
        cooking_notes: notes,
        discount: posDiscount || 0,
        subtotal: posSubtotal,
        tax_amount: posTaxAmount,
        grand_total: posGrandTotal,
        paid: posPaid,
        items: cartSnapshot,
        synced: false,
        synced_at: null,
      };
      await saveOfflineBill(offlineEntry);
      await refreshOfflineBills();

      const builtOffline: OrderRecord = {
        id: idempKey,
        order_number: seq,
        order_type: "walk_in",
        status: posPaid ? "delivered" : "cooking",
        customer_name: custName,
        customer_phone: custPhone,
        delivery_address: "Walk-In Counter (Offline)",
        cooking_notes: notes,
        sla_eligible: false,
        sla_promised_minutes: sla.promised_minutes,
        late_guarantee_triggered: false,
        ordered_at: nowIso,
        invoices: {
          invoice_number: localBillNo,
          items_snapshot: cartSnapshot.map((it) => ({
            name: it.name,
            variation: it.variation_label,
            addons: [],
            unit_price: it.unit_price,
            quantity: it.quantity,
            line_total: it.unit_price * it.quantity,
          })),
          subtotal: posSubtotal,
          delivery_fee: 0,
          tax_amount: posTaxAmount,
          discount_amount: posDiscount || 0,
          grand_total: posGrandTotal,
          billing_status: posPaid ? "paid" : "unpaid",
          created_at: nowIso,
        },
      };
      setLastWalkInOrder(builtOffline);
      setPosCart([]);
      setPosNotes("");
      setPosDiscount(0);
      setPosSubmitting(false);
      setPosToast(`${localBillNo} (${formatRs(posGrandTotal)}) offline save ho gaya — Print ready! ${reasonMsg}`);
      setTimeout(() => setPosToast(""), 6000);
    };

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      saveOfflineAndPrint("Internet wapas aate hi auto-sync hoga.");
      return;
    }

    try {
      const { data, error } = await supabase.rpc("create_order", {
        p_idempotency_key: idempKey,
        p_order_type: "walk_in",
        p_customer_name: custName,
        p_customer_phone: custPhone,
        p_delivery_address: "Walk-In Counter",
        p_delivery_lat: null,
        p_delivery_lng: null,
        p_cooking_notes: notes,
        p_items: cartSnapshot.map((item) => ({
          product_id: item.product_id,
          variation_label: item.variation_label,
          addons: [],
          quantity: item.quantity,
        })),
      });
      if (error) {
        const msg = (error.message || "").toLowerCase();
        if (msg.includes("fetch") || msg.includes("network") || msg.includes("timeout") || msg.includes("connection")) {
          saveOfflineAndPrint("Network issue ki wajah se offline queue mein rakha hai.");
          return;
        }
        setPosToast(`Error: ${error.message}`);
        setPosSubmitting(false);
        return;
      }
      const createdId = data?.order_id || data?.id;
      if (createdId) {
        if (posDiscount > 0) {
          await supabase.rpc("staff_upsert_invoice", {
            p_staff_token: getStaffToken(),
            p_invoice_id: null,
            p_order_id: createdId,
            p_patch: { discount_amount: posDiscount, grand_total: posGrandTotal },
          });
        }
        broadcastOrderPulse("new_order", { order_id: createdId });
        if (posPaid) {
          await supabase.rpc("staff_update_order", {
            p_staff_token: getStaffToken(),
            p_order_id: createdId,
            p_patch: { status: "delivered", delivered_at: nowIso },
          });
          await supabase.rpc("staff_upsert_invoice", {
            p_staff_token: getStaffToken(),
            p_invoice_id: null,
            p_order_id: createdId,
            p_patch: { billing_status: "paid" },
          });
        }
        const builtOrder: OrderRecord = {
          id: String(createdId),
          order_number: Number(data?.order_number || 0),
          order_type: "walk_in",
          status: posPaid ? "delivered" : "cooking",
          customer_name: custName,
          customer_phone: custPhone,
          delivery_address: "Walk-In Counter",
          cooking_notes: notes,
          sla_eligible: false,
          sla_promised_minutes: sla.promised_minutes,
          late_guarantee_triggered: false,
          ordered_at: nowIso,
          invoices: {
            invoice_number: String(data?.invoice_number || `INV-${data?.order_number || ""}`),
            items_snapshot: cartSnapshot.map((it) => ({
              name: it.name,
              variation: it.variation_label,
              addons: [],
              unit_price: it.unit_price,
              quantity: it.quantity,
              line_total: it.unit_price * it.quantity,
            })),
            subtotal: posSubtotal,
            delivery_fee: 0,
            tax_amount: posTaxAmount,
            discount_amount: posDiscount || 0,
            grand_total: posGrandTotal,
            billing_status: posPaid ? "paid" : "unpaid",
            created_at: nowIso,
          },
        };
        setLastWalkInOrder(builtOrder);
      }
      setPosCart([]);
      setPosNotes("");
      setPosDiscount(0);
      setPosSubmitting(false);
      setPosToast(`Walk-In Order #${data?.order_number || ""} (${formatRs(posGrandTotal)}) ban gaya!`);
      setTimeout(() => setPosToast(""), 4000);
      loadAll();
    } catch {
      saveOfflineAndPrint("Server reachable nahi tha — offline save & print ready hai.");
    }
  };

  const saveCmsSettings = async (overrideSettings?: SiteSettings) => {
    const target = overrideSettings || settings;
    const token = getStaffToken();
    const { error } = await supabase.rpc("staff_save_site_settings", {
      p_staff_token: token,
      p_payload: target,
    });
    if (!error && isAdminUnlocked && (staffCreds.reception_login_id || staffCreds.reception_email || staffCreds.reception_passcode || staffCreds.admin_passcode)) {
      await supabase.rpc("staff_save_credentials", {
        p_staff_token: token,
        p_reception_login_id: staffCreds.reception_login_id,
        p_reception_passcode: staffCreds.reception_passcode,
        p_admin_passcode: staffCreds.admin_passcode,
        p_reception_email: staffCreds.reception_email,
      });
    }
    if (error) showToast(`Error: ${error.message}`);
    else {
      broadcastOrderPulse("config_updated");
      showToast("Saved successfully!");
    }
  };

  const saveSlaSettings = async (overrideSla?: SlaSettings) => {
    const payload = overrideSla || sla;
    const { error } = await supabase.rpc("staff_save_sla_settings", {
      p_staff_token: getStaffToken(),
      p_payload: payload,
    });
    if (error) showToast(`Error: ${error.message}`);
    else {
      broadcastOrderPulse("config_updated", {
        sla: {
          guarantee_enabled: payload.guarantee_enabled,
          promised_minutes: payload.promised_minutes,
          off_banner_message: payload.off_banner_message,
        },
      });
      showToast("On-Time Guarantee SLA rules updated!");
    }
  };

  const handleHeroVideoUpload = async (file: File) => {
    try {
      setUploadingVideo(true);
      const url = await uploadVideoToCloudinary(file);
      setSettings((s) => ({
        ...s,
        sections: {
          ...s.sections,
          hero: { ...s.sections.hero, media_mode: "video", video_url: url },
        },
      }));
      showToast("Video uploaded! Click Save Changes.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Video upload failed");
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleImageUpload = async (
    file: File,
    onDone: (url: string) => void
  ) => {
    try {
      const url = await uploadToCloudinary(file);
      onDone(url);
      showToast("Image uploaded!");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Upload failed");
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    const slug = newCatName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    await supabase.rpc("staff_manage_category", { p_staff_token: getStaffToken(), p_action: "insert", p_id: null, p_payload: { name: newCatName.trim(), slug, is_active: true } });
    setNewCatName("");
    broadcastOrderPulse("catalog_updated");
    showToast("Category added!");
    loadAll();
  };

  const ensureColdDrinksCategory = async (): Promise<string | null> => {
    const existing = categories.find(
      (c) =>
        c.slug.includes("cold") ||
        c.slug.includes("drink") ||
        c.slug.includes("beverage") ||
        c.name.toLowerCase().includes("cold drink")
    );
    if (existing) return existing.id;

    const { data, error } = await supabase.rpc("staff_manage_category", {
      p_staff_token: getStaffToken(),
      p_action: "insert",
      p_id: null,
      p_payload: {
        name: "Cold Drinks & Beverages",
        slug: "cold-drinks-beverages",
        is_active: true,
        sort_order: categories.length + 1,
      },
    });
    if (!error && data?.id) {
      await loadAll();
      return String(data.id);
    }
    return null;
  };

  const handleSeedDefaultCategories = async () => {
    const defaults = [
      { name: "Karahi Specials", slug: "karahi-specials" },
      { name: "BBQ & Tikka", slug: "bbq-tikka" },
      { name: "Naan & Tandoor", slug: "naan-tandoor" },
      { name: "Cold Drinks & Beverages", slug: "cold-drinks-beverages" },
      { name: "Deals & Combos", slug: "deals-combos" },
    ];
    for (const d of defaults) {
      if (!categories.some((c) => c.slug === d.slug)) {
        await supabase.rpc("staff_manage_category", { p_staff_token: getStaffToken(), p_action: "insert", p_id: null, p_payload: { ...d, is_active: true } });
      }
    }
    showToast("Pakistani restaurant categories ready!");
    loadAll();
  };

  const handleAddColdDrink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drinkBrand.trim()) return;
    const selectedSizes = drinkSizes.filter((s) => s.checked);
    if (selectedSizes.length === 0) {
      showToast("Kam az kam ek size select karein!");
      return;
    }
    const catId = await ensureColdDrinksCategory();
    const variations: ProductOption[] = selectedSizes.map((s) => ({
      label: s.label,
      price: Number(s.price) || 100,
    }));
    const payload = {
      name: drinkBrand.trim(),
      description: `Chilled ${drinkBrand.trim()} (${selectedSizes.map((s) => s.label).join(", ")})`,
      category_id: catId,
      base_price: variations[0].price,
      image_url:
        drinkImageUrl.trim() ||
        "https://images.unsplash.com/photo-1622483767028-3f66f32aef97?auto=format&fit=crop&w=800&q=80",
      variations,
    };
    const { error } = editingDrinkId
      ? await supabase.rpc("staff_manage_product", { p_staff_token: getStaffToken(), p_action: "update", p_id: editingDrinkId, p_payload: payload })
      : await supabase.rpc("staff_manage_product", {
          p_staff_token: getStaffToken(),
          p_action: "insert",
          p_id: null,
          p_payload: { ...payload, addons: [], is_special: false, is_deal: false, is_available: true },
        });
    if (error) showToast(error.message);
    else {
      showToast(
        editingDrinkId
          ? `${drinkBrand.trim()} updated!`
          : `${drinkBrand.trim()} Cold Drink added with ${variations.length} Pakistani sizes!`
      );
      setEditingDrinkId(null);
      setDrinkImageUrl("");
      setDrinkSizes(PAKISTANI_DRINK_SIZES.map((s) => ({ ...s })));
      loadAll();
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      ...prodForm,
      category_id: prodForm.category_id || null,
      variations: enableVariations ? variationsList : [],
      addons: enableAddons ? addonsList : [],
    };
    const { error } = editingProductId
      ? await supabase.rpc("staff_manage_product", { p_staff_token: getStaffToken(), p_action: "update", p_id: editingProductId, p_payload: payload })
      : await supabase.rpc("staff_manage_product", { p_staff_token: getStaffToken(), p_action: "insert", p_id: null, p_payload: { ...payload, is_available: true } });

    if (error) showToast(error.message);
    else {
      broadcastOrderPulse("catalog_updated");
      showToast(editingProductId ? "Dish updated!" : "Dish added!");
      setEditingProductId(null);
      setProdForm({
        name: "",
        description: "",
        category_id: "",
        base_price: 1200,
        image_url: "",
        is_special: false,
        is_deal: false,
        deal_badge: "COMBO DEAL",
      });
      setEnableVariations(false);
      setEnableAddons(false);
      loadAll();
    }
  };

  const addProductToDealBundle = (p: Product, variation?: ProductOption) => {
    const varLabel = variation ? variation.label : "Standard";
    const price = variation ? Number(variation.price) : Number(p.base_price);
    setDealBundle((prev) => {
      const idx = prev.findIndex(
        (b) => b.productId === p.id && b.variation === varLabel
      );
      if (idx >= 0) {
        return prev.map((b, i) =>
          i === idx ? { ...b, quantity: b.quantity + 1 } : b
        );
      }
      return [
        ...prev,
        {
          productId: p.id,
          name: p.name,
          variation: varLabel,
          unitPrice: price,
          quantity: 1,
        },
      ];
    });
  };

  const dealOriginalTotal = useMemo(
    () => dealBundle.reduce((s, b) => s + b.unitPrice * b.quantity, 0),
    [dealBundle]
  );

  const handleCreateComboDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dealName.trim()) {
      showToast("Deal ka naam likhein!");
      return;
    }
    if (dealBundle.length === 0) {
      showToast("Deal mein kam az kam ek dish ya cold drink add karein!");
      return;
    }
    const itemsDesc = dealBundle
      .map(
        (b) =>
          `${b.quantity}x ${b.name}${
            b.variation !== "Standard" ? ` (${b.variation})` : ""
          }`
      )
      .join(" + ");

    const { error } = await supabase.rpc("staff_manage_product", { p_staff_token: getStaffToken(), p_action: "insert", p_id: null, p_payload: {
      name: dealName.trim(),
      description: `Includes: ${itemsDesc}`,
      category_id: dealCategoryId || null,
      base_price: Number(dealPrice) || dealOriginalTotal,
      image_url:
        dealImageUrl.trim() ||
        products.find((p) => p.id === dealBundle[0]?.productId)?.image_url ||
        "",
      variations: [],
      addons: [],
      is_special: false,
      is_deal: true,
      deal_badge: dealBadge.trim() || "COMBO DEAL",
      is_available: true,
    } });

    if (error) showToast(error.message);
    else {
      showToast("Combo Deal created & published to All Deals!");
      setDealName("");
      setDealBundle([]);
      setDealImageUrl("");
      setDealsSubTab("existing");
      loadAll();
    }
  };

  const addToLiveDealBundle = () => {
    const prod = products.find((x) => x.id === liveDealProductId);
    if (!prod) return;
    const chosenVar = prod.variations?.find((v) => v.label === liveDealVar) || prod.variations?.[0];
    const varLabel = chosenVar ? chosenVar.label : "Standard";
    const unitPrice = chosenVar ? chosenVar.price : prod.base_price;
    const qty = Math.max(1, liveDealQty || 1);
    setLiveDealBundle((prev) => {
      const existing = prev.find((b) => b.productId === prod.id && b.variation === varLabel);
      if (existing) {
        return prev.map((b) =>
          b.productId === prod.id && b.variation === varLabel
            ? { ...b, quantity: b.quantity + qty }
            : b
        );
      }
      return [...prev, { productId: prod.id, name: prod.name, variation: varLabel, unitPrice, quantity: qty }];
    });
    setLiveDealQty(1);
  };

  const handleActivateLiveDeal = async () => {
    const bundleToUse = liveDealBundle;
    let targetProductId = liveDealProductId;
    let targetQty = liveDealQty > 0 ? liveDealQty : 1;

    if (bundleToUse.length === 0 && !targetProductId) {
      showToast("Pehle kam az kam ek item select ya add karein!");
      return;
    }

    const now = new Date();
    const exp = new Date(now.getTime() + liveDealDays * 24 * 60 * 60 * 1000);
    const customPrice = Number(liveDealPrice);

    if (bundleToUse.length > 1 || (bundleToUse.length === 1 && liveDealTitle.trim())) {
      const combinedVal = bundleToUse.reduce((s, b) => s + b.unitPrice * b.quantity, 0);
      const itemsDesc = bundleToUse
        .map((b) => `${b.quantity}x ${b.name}${b.variation !== "Standard" ? ` (${b.variation})` : ""}`)
        .join(" + ");
      const firstTwoNames = bundleToUse.slice(0, 2).map((b) => b.name);
      const autoTitle =
        liveDealTitle.trim() ||
        (bundleToUse.length === 2
          ? `${firstTwoNames[0]} & ${firstTwoNames[1]} Deal`
          : bundleToUse.length > 2
          ? `${firstTwoNames[0]} & ${firstTwoNames[1]} Combo`
          : firstTwoNames[0]
          ? `${firstTwoNames[0]} Special Deal`
          : "Today's Special Combo");
      const finalPrice = customPrice > 0 ? customPrice : combinedVal;

      const { data: inserted, error } = await supabase.rpc("staff_manage_product", {
        p_staff_token: getStaffToken(),
        p_action: "insert",
        p_id: null,
        p_payload: {
          name: autoTitle,
          description: `Includes: ${itemsDesc}`,
          category_id: null,
          base_price: finalPrice,
          image_url: products.find((p) => p.id === bundleToUse[0]?.productId)?.image_url || "",
          variations: [],
          addons: [],
          is_special: false,
          is_deal: true,
          deal_badge: "TODAY'S LIVE DEAL",
          is_available: true,
        },
      });

      if (error || !inserted) {
        showToast(error?.message || "Could not create live deal bundle");
        return;
      }
      targetProductId = inserted.id;
      targetQty = 1;
      await loadAll();
    } else if (bundleToUse.length === 1) {
      targetProductId = bundleToUse[0].productId;
      targetQty = bundleToUse[0].quantity;
    }

    const existing = (settings.sections.live_deals || []).filter(
      (d) => d.product_id !== targetProductId
    );
    const nextLiveDeals: LiveDealSchedule[] = [
      ...existing,
      {
        product_id: targetProductId,
        duration_days: liveDealDays,
        starts_at: now.toISOString(),
        expires_at: exp.toISOString(),
        quantity: targetQty,
        ...(customPrice > 0 ? { deal_price: customPrice } : {}),
      },
    ];
    const updated: SiteSettings = {
      ...settings,
      sections: { ...settings.sections, live_deals: nextLiveDeals },
    };
    setSettings(updated);
    await saveCmsSettings(updated);
    setLiveDealBundle([]);
    setLiveDealTitle("");
    setLiveDealPrice("");
    setLiveDealProductId("");
  };

  const handleRemoveLiveDeal = async (productId: string) => {
    const nextLiveDeals = (settings.sections.live_deals || []).filter(
      (d) => d.product_id !== productId
    );
    const updated: SiteSettings = {
      ...settings,
      sections: { ...settings.sections, live_deals: nextLiveDeals },
    };
    setSettings(updated);
    await saveCmsSettings(updated);
  };

  const handleAddRider = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = (riderForm.phone || "").trim();
    const dupPhone = riders.find(
      (r) => (r.phone || "").replace(/\s+/g, "") === cleanPhone.replace(/\s+/g, "") && cleanPhone.length > 0
    );
    const dupName = riders.find(
      (r) => (r.name || "").trim().toLowerCase() === (riderForm.name || "").trim().toLowerCase() && (riderForm.name || "").trim().length > 0
    );
    if (dupPhone) {
      showToast("This phone number is already registered with another rider.", {
        kind: "error",
        title: "Duplicate Phone Number",
        details: [
          `Matched Rider: ${dupPhone.name}`,
          `Matched Phone: ${dupPhone.phone}`,
          "Please use a unique phone number for this rider.",
        ],
      });
      return;
    }
    const { error } = await supabase.rpc("staff_manage_rider", { p_staff_token: getStaffToken(), p_action: "insert", p_id: null, p_payload: { ...riderForm, is_active: true } });
    if (error) {
      const matched: string[] = [];
      if (dupName) matched.push(`Matching Name: ${dupName.name}`);
      if (cleanPhone) matched.push(`Entered Phone: ${cleanPhone}`);
      showToast(error.message, {
        kind: "error",
        title: "Could Not Add Rider",
        details: matched.length > 0 ? matched : undefined,
      });
    }
    else {
      broadcastOrderPulse("order_updated");
      showToast("Rider added!");
      setRiderForm({ name: "", phone: "", login_id: "", email: "", pin_code: "" });
      loadAll();
    }
  };

  const dayOrders = useMemo(() => {
    if (!selectedDate) return orders;
    return orders.filter((o) => {
      const d = new Date(o.ordered_at);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(d.getDate()).padStart(2, "0")}`;
      return iso === selectedDate;
    });
  }, [orders, selectedDate]);

  const isOrderPastSlaDeadline = useCallback((o: OrderRecord) => {
    if (o.late_guarantee_triggered) return true;
    if (o.status === "delivered" && o.sla_eligible && o.deadline_at) {
      const checkMs = new Date(o.arrived_at || o.delivered_at || o.ordered_at).getTime();
      if (checkMs > new Date(o.deadline_at).getTime()) return true;
    }
    return false;
  }, []);

  const isOrderLateFree = useCallback(
    (o: OrderRecord, inv?: { billing_status?: string } | null) => {
      if (inv?.billing_status === "paid") return false;
      if (inv?.billing_status === "free_late_guarantee") return true;
      if (!sla.guarantee_enabled) return false;
      if (isOrderPastSlaDeadline(o) && (sla.reward_type || "free_order") === "free_order") {
        return true;
      }
      return false;
    },
    [isOrderPastSlaDeadline, sla.guarantee_enabled, sla.reward_type]
  );

  const isOrderLateButPaid = useCallback(
    (o: OrderRecord, inv?: { billing_status?: string } | null) => {
      return inv?.billing_status === "paid" && isOrderPastSlaDeadline(o);
    },
    [isOrderPastSlaDeadline]
  );

  const reportMetrics = useMemo(() => {
    let sales = 0;
    let pendingSales = 0;
    let delivered = 0;
    let paidCount = 0;
    let lateFree = 0;
    let lateFreeAmount = 0;
    let lateButPaid = 0;
    let lateButPaidAmount = 0;
    dayOrders.forEach((o) => {
      const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
      const amt = Number(inv?.grand_total || 0);
      const lateFreeFlag = isOrderLateFree(o, inv);
      const latePaidFlag = isOrderLateButPaid(o, inv);
      if (o.status === "delivered") delivered++;
      if (lateFreeFlag) {
        lateFree++;
        lateFreeAmount += amt;
      } else if (o.status !== "cancelled" && inv?.billing_status !== "void") {
        if (inv?.billing_status === "paid" || o.status === "delivered") {
          sales += amt;
          paidCount++;
          if (latePaidFlag) {
            lateButPaid++;
            lateButPaidAmount += amt;
          }
        } else {
          pendingSales += amt;
        }
      }
    });
    return {
      sales,
      pendingSales,
      delivered,
      paidCount,
      lateFree,
      lateFreeAmount,
      lateButPaid,
      lateButPaidAmount,
      total: dayOrders.length,
    };
  }, [dayOrders, isOrderLateFree, isOrderLateButPaid]);

  const exportCsv = () => {
    const rows = [
      ["Date", "Order#", "Customer", "Type", "Status", "Total", "Billing"].join(","),
      ...dayOrders.map((o) => {
        const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
        return [
          new Date(o.ordered_at).toLocaleString(),
          o.order_number,
          `"${o.customer_name}"`,
          o.order_type,
          o.status,
          inv?.grand_total || 0,
          inv?.billing_status || "unpaid",
        ].join(",");
      }),
    ].join("\n");
    const blob = new Blob([rows], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `shinwari-z-report-${selectedDate || "all"}.csv`;
    a.click();
  };

  if (riderSession) {
    return (
      <RiderPortalView
        session={riderSession}
        onLogout={handleRiderLogout}
        onSessionExpired={() => {
          localStorage.removeItem("shinwari_rider_session");
          setRiderSession(null);
        }}
      />
    );
  }

  if (!userEmail) {
    return (
      <div className="min-h-screen bg-[#0a0c10] text-white flex items-center justify-center p-4 relative overflow-hidden">
        <div
          className="fixed inset-0 bg-cover bg-center opacity-35"
          style={{ backgroundImage: "url('/images/dashboard-bg.jpg')" }}
        />
        <form
          onSubmit={handleLogin}
          className="relative z-10 glass-panel rounded-3xl p-7 sm:p-8 max-w-md w-full space-y-5"
        >
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-goldSoft">
              Shinwari Staff &amp; Rider Portal
            </span>
            <h1 className="font-display text-3xl font-bold mt-1">Control Login</h1>
            <p className="text-xs text-zinc-400 mt-1">
              Receptionist aur Rider apni User ID aur Password / PIN se login karein.
            </p>
          </div>
          {authError && (
            <div className="rounded-xl bg-red-500/20 border border-red-400/40 p-3 text-xs text-red-200">
              {authError}
            </div>
          )}
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                User ID (Phone Number / Email / Staff Name)
              </label>
              <input
                type="text"
                required
                placeholder="e.g. 03001234567 or staff@shanwari.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl bg-white/10 border border-white/15 px-4 py-3 text-sm text-white placeholder-zinc-400"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-300 mb-1">
                Password / PIN
              </label>
              <div className="relative">
                <input
                  type={showLoginPassword ? "text" : "password"}
                  required
                  placeholder="Enter Password or PIN"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl bg-white/10 border border-white/15 px-4 py-3 pr-11 text-sm text-white placeholder-zinc-400"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((prev) => !prev)}
                  aria-label={showLoginPassword ? "Hide password" : "Show password"}
                  title={showLoginPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition"
                >
                  {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
          {resetSuccess && (
            <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/40 p-3 text-xs text-emerald-200">
              {resetSuccess}
            </div>
          )}
          <button
            type="submit"
            disabled={loginLoading}
            className="w-full rounded-xl bg-gold hover:bg-amber-300 disabled:opacity-60 py-3 text-sm font-extrabold text-zinc-950 transition"
          >
            {loginLoading ? "Verifying..." : "Sign In"}
          </button>
          <div className="text-center">
            <button
              type="button"
              disabled={resetBusy}
              onClick={handleStartForgotPassword}
              className="text-xs text-zinc-400 hover:text-goldSoft underline underline-offset-4 transition disabled:opacity-60"
            >
              {resetBusy ? "Sending reset code..." : "Forgot Password / Rider PIN?"}
            </button>
          </div>
        </form>
        {pendingTotp && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
            <form
              onSubmit={handleVerifyTotp}
              className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#12161d] p-6 space-y-4 text-white shadow-2xl"
            >
              <div className="space-y-1">
                <h3 className="text-lg font-bold">
                  {pendingTotp.mode === "setup"
                    ? "Setup Google Authenticator"
                    : "Google Authenticator Code"}
                </h3>
                <p className="text-xs text-slate-400">
                  {pendingTotp.mode === "setup"
                    ? "Apne phone mein Google Authenticator app khol kar yeh QR code scan karein, phir 6-digit code daalein."
                    : "Apni Google Authenticator app se 6-digit code daalein. Login karte hi purana device auto-logout ho jayega."}
                </p>
              </div>
              {pendingTotp.mode === "setup" && pendingTotp.otpauthUri && (
                <div className="flex flex-col items-center gap-2.5 rounded-xl bg-white/5 border border-white/10 p-3">
                  <div className="rounded-lg bg-white p-2">
                    <LocalQrCode value={pendingTotp.otpauthUri} size={150} alt="Google Authenticator QR" />
                  </div>
                  {pendingTotp.secret && (
                    <div className="w-full flex items-center justify-between gap-2 rounded-lg bg-[#0d1015] border border-white/10 px-2.5 py-1.5">
                      <span className="font-mono text-[11px] text-zinc-300 truncate">{pendingTotp.secret}</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(pendingTotp.secret || "");
                          setTotpCopied(true);
                          setTimeout(() => setTotpCopied(false), 1800);
                        }}
                        className="shrink-0 text-[10px] font-semibold text-goldSoft hover:text-white"
                      >
                        {totpCopied ? "Copied" : "Copy"}
                      </button>
                    </div>
                  )}
                </div>
              )}
              <input
                type="text"
                inputMode="numeric"
                required
                autoFocus
                maxLength={6}
                value={totpCodeInput}
                onChange={(e) => setTotpCodeInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                className="w-full rounded-lg bg-[#0d1015] border border-white/15 px-4 py-3 text-center font-mono text-2xl tracking-[0.35em] text-white focus:outline-none focus:border-white/40"
              />
              {authError && <div className="text-xs text-red-400">{authError}</div>}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingTotp(null);
                    setTotpCodeInput("");
                    setAuthError("");
                  }}
                  className="flex-1 rounded-lg border border-white/15 py-2.5 text-xs font-medium text-slate-300 hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={totpVerifying || totpCodeInput.length !== 6}
                  className="flex-1 rounded-lg bg-gold text-zinc-950 disabled:opacity-50 py-2.5 text-xs font-bold hover:bg-amber-300"
                >
                  {totpVerifying ? "Verifying..." : "Verify & Sign In"}
                </button>
              </div>
            </form>
          </div>
        )}
        {resetModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
            <form
              onSubmit={handleConfirmResetPassword}
              className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#12161d] p-6 space-y-4 text-white shadow-2xl"
            >
              <div className="space-y-1">
                <h3 className="text-lg font-bold">Reset Password</h3>
                <p className="text-xs text-slate-400">
                  6-digit reset code bhej diya gaya hai{" "}
                  <span className="font-mono text-white">{maskEmail(resetModal.email)}</span> par.
                </p>
              </div>
              <input
                type="text"
                inputMode="numeric"
                required
                autoFocus
                maxLength={6}
                value={resetOtp}
                onChange={(e) => setResetOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                className="w-full rounded-lg bg-[#0d1015] border border-white/15 px-4 py-3 text-center font-mono text-2xl tracking-[0.35em] text-white focus:outline-none focus:border-white/40"
              />
              <div className="relative">
                <input
                  type={showResetPw ? "text" : "password"}
                  required
                  minLength={6}
                  value={resetNewPw}
                  onChange={(e) => setResetNewPw(e.target.value)}
                  placeholder="New Password (min 6 chars)"
                  className="w-full rounded-lg bg-[#0d1015] border border-white/15 px-4 py-3 pr-11 text-sm text-white placeholder-zinc-400 focus:outline-none focus:border-white/40"
                />
                <button
                  type="button"
                  onClick={() => setShowResetPw((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-zinc-400 hover:text-white"
                  aria-label="Toggle password visibility"
                >
                  {showResetPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {authError && <div className="text-xs text-red-400">{authError}</div>}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setResetModal(null);
                    setResetOtp("");
                    setResetNewPw("");
                    setAuthError("");
                  }}
                  className="flex-1 rounded-lg border border-white/15 py-2.5 text-xs font-medium text-slate-300 hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetBusy || resetOtp.length !== 6 || resetNewPw.trim().length < 6}
                  className="flex-1 rounded-lg bg-gold text-zinc-950 disabled:opacity-50 py-2.5 text-xs font-bold hover:bg-amber-300"
                >
                  {resetBusy ? "Saving..." : "Reset Password"}
                </button>
              </div>
            </form>
          </div>
        )}
        {pendingOtp && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
            <form
              onSubmit={handleVerifyEmailOtp}
              className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#12161d] p-6 space-y-4 text-white shadow-2xl"
            >
              <div className="space-y-1">
                <h3 className="text-lg font-bold">Verify Device</h3>
                <p className="text-xs text-slate-400">
                  Enter the 6-digit code sent to{" "}
                  <span className="font-mono text-white">{maskEmail(pendingOtp.email)}</span>
                </p>
              </div>
              <input
                type="text"
                inputMode="numeric"
                required
                maxLength={6}
                value={otpCodeInput}
                onChange={(e) => setOtpCodeInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="000000"
                className="w-full rounded-lg bg-[#0d1015] border border-white/15 px-4 py-3 text-center font-mono text-2xl tracking-[0.35em] text-white focus:outline-none focus:border-white/40"
              />
              {authError && <div className="text-xs text-red-400">{authError}</div>}
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Code nahi mila? Spam check karein ya:</span>
                <button
                  type="button"
                  disabled={otpResendCooldown > 0 || otpVerifying}
                  onClick={() =>
                    pendingOtp &&
                    triggerEmailOtp(
                      pendingOtp.role,
                      pendingOtp.email,
                      pendingOtp.sessionPayload
                    )
                  }
                  className="font-semibold text-goldSoft hover:text-white disabled:opacity-50"
                >
                  {otpResendCooldown > 0 ? `Resend (${otpResendCooldown}s)` : "Resend Code"}
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingOtp(null);
                    setOtpCodeInput("");
                    setAuthError("");
                  }}
                  className="flex-1 rounded-lg border border-white/15 py-2.5 text-xs font-medium text-slate-300 hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={otpVerifying || otpCodeInput.length !== 6}
                  className="flex-1 rounded-lg bg-white text-zinc-950 disabled:opacity-50 py-2.5 text-xs font-bold hover:bg-slate-200"
                >
                  {otpVerifying ? "Verifying..." : "Verify & Sign In"}
                </button>
              </div>
            </form>
          </div>
        )}

      </div>
    );
  }

  const navCfg = settings.sections.navbar || {};
  const footerCfg = settings.sections.footer;
  const activeLiveDeals = settings.sections.live_deals || [];

  const coldDrinkCategories = categories.filter(
    (c) =>
      c.slug.includes("cold") ||
      c.slug.includes("drink") ||
      c.slug.includes("beverage") ||
      c.name.toLowerCase().includes("cold drink")
  );
  const coldDrinkCatIds = new Set(coldDrinkCategories.map((c) => c.id));
  const coldDrinkProducts = products.filter(
    (p) =>
      !p.is_deal &&
      ((p.category_id && coldDrinkCatIds.has(p.category_id)) ||
        /pepsi|coke|coca|sprite|7up|fanta|dew|sting|water/i.test(p.name))
  );
  const coldDrinksList = coldDrinkProducts;
  const coldDrinkIdsSet = new Set(coldDrinkProducts.map((d) => d.id));
  const dishesList = products.filter((p) => !p.is_deal && !coldDrinkIdsSet.has(p.id));
  const allDealsProducts = products.filter((p) => p.is_deal);
  const filteredDishes = products.filter((p) => {
    if (p.is_deal) return false;
    const matchQ =
      !dishSearch.trim() ||
      p.name.toLowerCase().includes(dishSearch.toLowerCase());
    const matchCat =
      dishCatFilter === "all" || p.category_id === dishCatFilter;
    return matchQ && matchCat;
  });

  const dealSearchMatches = products.filter(
    (p) =>
      !p.is_deal &&
      (!dealProductSearch.trim() ||
        p.name.toLowerCase().includes(dealProductSearch.toLowerCase()))
  );

  const operationsItems: Array<{
    id: SidebarTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string | number;
  }> = [
    {
      id: "live_orders",
      label: "Live Orders",
      icon: BellRing,
      badge: pendingOrdersCount,
    },
    { id: "walkin_pos", label: "Walk-In POS", icon: Plus },
    { id: "paid_bills", label: "Paid Bills", icon: Receipt },
    {
      id: "kitchen_status",
      label: "Kitchen Status",
      icon: Store,
      badge: settings.is_store_open ? "OPEN" : "OFF",
    },
    { id: "sla", label: "35m SLA & Fees", icon: ShieldCheck },
    {
      id: "menu",
      label: "Menu & Cold Drinks",
      icon: UtensilsCrossed,
      badge: products.length,
    },
    {
      id: "deals",
      label: "All Deals Builder",
      icon: Tag,
      badge: allDealsProducts.length,
    },
    {
      id: "live_deals",
      label: "Today's Live Deals",
      icon: Flame,
      badge: activeLiveDeals.length,
    },
  ];

  const adminOnlyItems: Array<{
    id: SidebarTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string | number;
  }> = [
    { id: "dashboard", label: "Dashboard & Reports", icon: LayoutDashboard },
    {
      id: "complaints",
      label: "Complaints & Feedback",
      icon: AlertCircle,
      badge: complaints.filter((c) => c.status !== "resolved").length || undefined,
    },
    { id: "media", label: "Story, Owner & Brand", icon: Video },
    { id: "footer", label: "Location & Footer", icon: MapPin },
    { id: "riders", label: "Staff, Passwords & Riders", icon: KeyRound, badge: riders.length },
  ];

  const orderTabs = [
    { key: "pending", label: "Pending", count: orders.filter((o) => o.status === "pending").length },
    {
      key: "accepted",
      label: "Accepted (Assign Rider)",
      count: orders.filter(
        (o) =>
          o.order_type !== "takeaway" &&
          (o.status === "cooking" || o.status === "ready")
      ).length,
    },
    {
      key: "takeaway",
      label: "Takeaway",
      count: orders.filter(
        (o) =>
          o.order_type === "takeaway" &&
          (o.status === "cooking" || o.status === "ready")
      ).length,
    },
    {
      key: "out_for_delivery",
      label: "Out for Delivery",
      count: orders.filter((o) => o.status === "out_for_delivery" || o.status === "arrived").length,
    },
    { key: "delivered", label: "Completed", count: orders.filter((o) => o.status === "delivered").length },
  ];

  const filteredLiveOrders = orders.filter((o) => {
    if (activeOrderTab === "accepted") {
      return o.order_type !== "takeaway" && (o.status === "cooking" || o.status === "ready");
    }
    if (activeOrderTab === "takeaway") {
      return o.order_type === "takeaway" && (o.status === "cooking" || o.status === "ready");
    }
    if (activeOrderTab === "out_for_delivery") {
      return o.status === "out_for_delivery" || o.status === "arrived";
    }
    return o.status === activeOrderTab;
  });

  const paidBillsList = orders.filter((o) => {
    const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
    if (isOrderLateFree(o, inv)) return false;
    return inv?.billing_status === "paid" || o.status === "delivered";
  });
  const paidBillsTotal = paidBillsList.reduce((sum, o) => {
    const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
    return sum + Number(inv?.grand_total || 0);
  }, 0);

  return (
    <div className="wp-admin-shell min-h-screen bg-[#f0f0f1] text-[#1d2327] font-sans">
      <style jsx global>{`
        .wp-admin-shell .glass-panel {
          background: #ffffff !important;
          border: 1px solid #c3c4c7 !important;
          border-radius: 4px !important;
          box-shadow: 0 1px 1px rgba(0, 0, 0, 0.04) !important;
          backdrop-filter: none !important;
          color: #1d2327 !important;
        }
        .wp-admin-shell main input:not([type="checkbox"]):not([type="radio"]),
        .wp-admin-shell main select,
        .wp-admin-shell main textarea {
          background-color: #ffffff !important;
          color: #1d2327 !important;
          border: 1px solid #8c8f94 !important;
          border-radius: 4px !important;
        }
        .wp-admin-shell main input:focus,
        .wp-admin-shell main select:focus,
        .wp-admin-shell main textarea:focus {
          outline: none !important;
          border-color: #2271b1 !important;
          box-shadow: 0 0 0 1px #2271b1 !important;
        }
        .wp-admin-shell main .bg-gold {
          background-color: #2271b1 !important;
          color: #ffffff !important;
          border-radius: 4px !important;
        }
        .wp-admin-shell main .bg-gold:hover {
          background-color: #135e96 !important;
        }
        .wp-admin-shell main .text-white {
          color: #1d2327 !important;
        }
        .wp-admin-shell main .text-slate-300,
        .wp-admin-shell main .text-slate-400,
        .wp-admin-shell main .text-slate-200 {
          color: #50575e !important;
        }
        .wp-admin-shell main .text-goldSoft,
        .wp-admin-shell main .text-amber-200,
        .wp-admin-shell main .text-amber-300 {
          color: #2271b1 !important;
        }
        .wp-admin-shell main .bg-white\/\[0\.04\],
        .wp-admin-shell main .bg-white\/\[0\.05\],
        .wp-admin-shell main .bg-white\/5,
        .wp-admin-shell main .bg-white\/10 {
          background-color: #f6f7f7 !important;
          border-color: #dcdcde !important;
          color: #1d2327 !important;
        }
        .wp-admin-shell main .text-red-300,
        .wp-admin-shell main .text-red-200 {
          color: #b32d2e !important;
        }
        .wp-admin-shell main .text-emerald-300 {
          color: #007017 !important;
        }
        /* Cohesive light WP modal surfaces (prevents dark box + dark text bug) */
        .wp-admin-shell main .fixed .bg-\[\#12161d\],
        .wp-admin-shell main .fixed .bg-\[\#0f1218\],
        .wp-admin-shell main .fixed .bg-\[\#0d1015\],
        .wp-admin-shell main .fixed .bg-zinc-950,
        .wp-admin-shell main .fixed .bg-slate-900 {
          background-color: #ffffff !important;
          border-color: #dcdcde !important;
          color: #1d2327 !important;
        }
        .wp-admin-shell main .fixed .bg-zinc-900 {
          background-color: #f6f7f7 !important;
          border-color: #c3c4c7 !important;
          color: #1d2327 !important;
        }
        /* Preserve crisp white text on solid dark/colored action buttons & badges */
        .wp-admin-shell main button.bg-gold,
        .wp-admin-shell main a.bg-gold,
        .wp-admin-shell main button.bg-sky-600,
        .wp-admin-shell main button.bg-emerald-600,
        .wp-admin-shell main button.bg-red-600,
        .wp-admin-shell main button.bg-slate-800,
        .wp-admin-shell main button.bg-zinc-800,
        .wp-admin-shell main button.bg-amber-600,
        .wp-admin-shell main button.\!bg-sky-600,
        .wp-admin-shell main button.\!bg-emerald-600,
        .wp-admin-shell main button.\!bg-slate-800,
        .wp-admin-shell main button.\!bg-zinc-800,
        .wp-admin-shell main button.\!bg-red-600 {
          color: #ffffff !important;
        }
        .wp-admin-shell main button.\!bg-amber-400,
        .wp-admin-shell main button.bg-amber-400 {
          color: #1d2327 !important;
        }
      `}</style>

      {/* WordPress Top Admin Bar */}
      <header className="sticky top-0 z-40 h-10 bg-[#1d2327] text-[#f0f0f1] border-b border-[#2c3338] px-3 sm:px-4 flex items-center justify-between text-xs">
        <div className="flex items-center gap-3 min-w-0">
          <Link href="/" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 font-semibold text-white hover:text-[#72aee6] truncate">
            <img
              src={settings.logo_url && settings.logo_url !== "/images/shinwari-logo.jpg" ? settings.logo_url : "/images/shinwari-logo.png"}
              alt="Logo"
              className="h-5 w-5 rounded object-cover shrink-0"
            />
            <span className="truncate">{settings.hotel_name}</span>
            <ExternalLink className="h-3 w-3 opacity-75 shrink-0" />
          </Link>
          <button
            type="button"
            onClick={() => {
              setTab("menu");
              setMenuSubTab("dishes");
            }}
            className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-[#2c3338] text-[#c3c4c7] hover:text-[#72aee6]"
          >
            <Plus className="h-3 w-3" /> New Dish
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("deals");
              setDealsSubTab("builder");
            }}
            className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-[#2c3338] text-[#c3c4c7] hover:text-[#72aee6]"
          >
            <Plus className="h-3 w-3" /> New Deal
          </button>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <span
            className={`hidden sm:inline-flex items-center gap-1.5 rounded px-2 py-1 text-[11px] font-semibold ${
              isPosOnline
                ? "bg-[#007017]/80 text-white"
                : "bg-amber-600 text-white"
            }`}
            title={swReady ? "Offline Service Worker active" : "Online"}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isPosOnline ? "bg-emerald-200" : "bg-white animate-pulse"
              }`}
            />
            {isPosOnline ? "Online" : "Offline"}
          </span>
          <button
            type="button"
            disabled={!isPosOnline || savingOfflinePack}
            onClick={async () => {
              setSavingOfflinePack(true);
              try {
                // 1. Fresh full DB snapshot into IndexedDB
                await loadAll();
                // 2. Collect ALL currently loaded CSS & JS URLs from DOM so SW caches 100% of styling!
                const domAssets: string[] = [];
                document.querySelectorAll('link[rel="stylesheet"]').forEach((el) => {
                  const href = (el as HTMLLinkElement).getAttribute("href");
                  if (href && href.startsWith("/")) domAssets.push(href);
                });
                document.querySelectorAll('script[src]').forEach((el) => {
                  const src = (el as HTMLScriptElement).getAttribute("src");
                  if (src && src.startsWith("/")) domAssets.push(src);
                });
                if ("serviceWorker" in navigator) {
                  const reg = await navigator.serviceWorker.ready;
                  reg.active?.postMessage({ type: "CACHE_CONTROL_SHELL", urls: domAssets });
                }
                const snap = await loadPosCache();
                setToastModal({
                  kind: "success",
                  title: "Offline Data Saved ✓",
                  message: `Is device par poora offline pack save ho gaya hai! Dishes: ${(snap?.products || []).length}, Orders: ${(snap?.orders || []).length}, Riders: ${(snap?.riders || []).length}, plus saari CSS & JS files. Ab Wi-Fi band kar ke bhi bilkul clean khulega.`,
                });
              } catch {
                setToastModal({
                  kind: "error",
                  title: "Offline Pack Failed",
                  message: "Internet check karein aur dobara Save Offline Data click karein.",
                });
              } finally {
                setSavingOfflinePack(false);
              }
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#2c3338] hover:bg-[#3c434a] disabled:opacity-50 text-[#f0f0f1] text-[11px] font-semibold transition border border-white/10"
            title={offlinePackSavedAt ? `Last saved: ${offlinePackSavedAt}` : "Download full database & UI for offline use"}
          >
            <Save className="h-3 w-3" />
            <span className="hidden md:inline">
              {savingOfflinePack
                ? "Saving..."
                : offlinePackSavedAt
                ? `Offline Saved (${offlinePackSavedAt})`
                : "Save Offline Data"}
            </span>
          </button>
          {!isPwaInstalled && Boolean(installPromptEvent) && (
            <button
              type="button"
              onClick={async () => {
                if (!installPromptEvent) return;
                await installPromptEvent.prompt();
                const choice = await installPromptEvent.userChoice;
                if (choice.outcome === "accepted") {
                  try { localStorage.setItem("shinwari_desk_pwa_installed", "1"); } catch {}
                  setInstallPromptEvent(null);
                  setIsPwaInstalled(true);
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#2271b1] hover:bg-[#135e96] text-white text-[11px] font-bold transition"
            >
              <Download className="h-3 w-3" />
              <span className="hidden sm:inline">Install Desk App</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold ${
              soundEnabled
                ? "bg-[#007017] text-white"
                : "bg-[#2c3338] text-[#c3c4c7] hover:text-white"
            }`}
          >
            {soundEnabled ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
            <span className="hidden sm:inline">{soundEnabled ? "Sound ON" : "Alerts"}</span>
          </button>
          <span className="hidden md:inline text-[#c3c4c7] truncate max-w-[180px]">{userEmail}</span>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-[#2c3338] text-[#f0f0f1] hover:text-[#ff8085] font-semibold"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Log Out</span>
          </button>
        </div>
      </header>

      <div className="flex flex-col lg:flex-row min-h-[calc(100vh-40px)]">
        {/* Classic WordPress Left Sidebar */}
        <aside className="lg:w-60 shrink-0 bg-[#1d2327] text-[#f0f0f1] py-2 lg:py-3 px-2 lg:px-0 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="hidden lg:block px-3.5 pt-1 text-[10px] font-bold uppercase tracking-wider text-[#8c8f94]">
              Daily Operations
            </div>
            <nav className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-1 gap-0.5">
              {operationsItems.map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex items-center justify-between gap-2 px-3.5 py-2.5 text-[13px] transition text-left ${
                      active
                        ? "bg-[#2271b1] text-white font-semibold"
                        : "text-[#c3c4c7] hover:bg-[#2c3338] hover:text-[#72aee6] font-normal"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5 truncate">
                      <Icon className={`h-4 w-4 shrink-0 ${active ? "text-white" : "text-[#a7aaad]"}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                          active
                            ? "bg-white text-[#2271b1]"
                            : "bg-[#2c3338] text-[#c3c4c7]"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Bottom Admin Controls Section (Always Unlocked) */}
            <div className="pt-3 border-t border-[#2c3338]">
              <div className="px-3.5 pb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#8c8f94]">
                <span>Admin Controls</span>
              </div>
              <nav className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-1 gap-0.5">
                {adminOnlyItems.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`flex items-center justify-between gap-2 px-3.5 py-2.5 text-[13px] transition text-left ${
                        active
                          ? "bg-[#2271b1] text-white font-semibold"
                          : "text-[#c3c4c7] hover:bg-[#2c3338] hover:text-[#72aee6] font-normal"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5 truncate">
                        <Icon className={`h-4 w-4 shrink-0 ${active ? "text-white" : "text-[#a7aaad]"}`} />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.badge !== undefined && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                            active
                              ? "bg-white text-[#2271b1]"
                              : "bg-[#2c3338] text-[#c3c4c7]"
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>

          <div className="hidden lg:block px-3.5 py-2.5 border-t border-[#2c3338] text-[11px] text-[#a7aaad]">
            Shinwari CMS • Unified WP Desk
          </div>
        </aside>

        {/* Main WordPress Content Canvas */}
        <main className="flex-1 p-4 sm:p-6 max-w-6xl w-full space-y-5">
          {/* Elevated Floating Popup Card Notification (Success / Error / Conflict Details) */}
          {toastModal && (
            <div className="fixed inset-x-0 top-5 z-[140] flex justify-center px-4 pointer-events-none">
              <div
                role="alert"
                className={`pointer-events-auto w-full max-w-md rounded-2xl border shadow-[0_26px_70px_rgba(0,0,0,0.45)] overflow-hidden bg-white text-[#1d2327] transition-all animate-[shinwariPopupRise_240ms_cubic-bezier(0.22,1,0.36,1)] ${
                  toastModal.kind === "error"
                    ? "border-red-300"
                    : toastModal.kind === "info"
                    ? "border-blue-300"
                    : "border-emerald-300"
                }`}
              >
                <div
                  className={`h-1.5 w-full ${
                    toastModal.kind === "error"
                      ? "bg-red-500"
                      : toastModal.kind === "info"
                      ? "bg-blue-500"
                      : "bg-emerald-500"
                  }`}
                />
                <div className="p-4 flex items-start gap-3">
                  <span
                    className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      toastModal.kind === "error"
                        ? "bg-red-50 text-red-600"
                        : toastModal.kind === "info"
                        ? "bg-blue-50 text-blue-600"
                        : "bg-emerald-50 text-emerald-600"
                    }`}
                  >
                    {toastModal.kind === "error" ? (
                      <AlertTriangle className="h-5 w-5" />
                    ) : (
                      <CheckCircle2 className="h-5 w-5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="text-sm font-extrabold text-[#1d2327]">
                      {toastModal.title}
                    </div>
                    <p className="text-xs text-[#50575e] leading-relaxed break-words">
                      {toastModal.message}
                    </p>
                    {toastModal.details && toastModal.details.length > 0 && (
                      <ul className="mt-2 rounded-lg bg-[#f6f7f7] border border-[#dcdcde] px-3 py-2 space-y-1 text-[11px] font-semibold text-[#1d2327]">
                        {toastModal.details.map((d, i) => (
                          <li key={i}>• {d}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setToastModal(null);
                      setStatusMsg("");
                    }}
                    aria-label="Dismiss notification"
                    className="shrink-0 rounded-lg p-1 text-[#646970] hover:bg-[#f0f0f1] hover:text-[#1d2327]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 0A. LIVE ORDERS & DISPATCH */}
          {tab === "live_orders" && (
            <div className="space-y-5">
              {/* Takeaway OTP / QR Check-In Bar */}
              <div className="glass-panel rounded-3xl p-4 sm:p-5 space-y-3">
                <form
                  onSubmit={handleVerifyCheckIn}
                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-goldSoft shrink-0">
                    <QrCode className="h-4 w-4" />
                    <span>Takeaway OTP / QR Check-In:</span>
                  </div>
                  <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      value={checkInQuery}
                      onChange={(e) => setCheckInQuery(e.target.value)}
                      placeholder="Enter 5-Digit OTP, Order # (e.g. 1005), Phone, or scan QR..."
                      className="w-full rounded-xl bg-white/10 border border-white/15 pl-10 pr-4 py-2.5 text-xs text-white placeholder:text-slate-400"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-gold hover:bg-amber-300 px-5 py-2.5 text-xs font-extrabold text-zinc-950"
                  >
                    Verify &amp; Find
                  </button>
                </form>

                {checkInMsg && <div className="text-xs text-red-300 font-semibold">{checkInMsg}</div>}
                {verifiedOrder && (
                  <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <span className="font-extrabold text-emerald-300">
                        VERIFIED #{verifiedOrder.order_number}
                      </span>{" "}
                      — {verifiedOrder.customer_name} ({verifiedOrder.customer_phone}) •{" "}
                      <span className="uppercase font-bold text-white">
                        {verifiedOrder.order_type}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVerifiedOrder(null)}
                      className="text-slate-300 hover:text-white underline"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              {/* Status Tabs */}
              <div className="flex flex-wrap gap-2">
                {orderTabs.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setActiveOrderTab(t.key)}
                    className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                      activeOrderTab === t.key
                        ? "bg-gold text-zinc-950"
                        : "glass-panel text-slate-200 hover:bg-white/10"
                    }`}
                  >
                    {t.label} ({t.count})
                  </button>
                ))}
              </div>

              {/* Clean Data Table for Live Orders */}
              <div className="overflow-x-auto rounded-xl border border-[#dcdcde] bg-white shadow-sm">
                <table className="w-full text-left text-xs border-collapse min-w-[680px]">
                  <thead className="bg-[#f6f7f7] border-b border-[#dcdcde] text-[11px] uppercase tracking-wider text-[#50575e]">
                    <tr>
                      <th className="py-3 px-4 font-bold">Bill #</th>
                      <th className="py-3 px-3 font-bold">Customer</th>
                      <th className="py-3 px-3 font-bold">Phone</th>
                      <th className="py-3 px-3 font-bold">Type</th>
                      <th className="py-3 px-3 font-bold text-right">Total</th>
                      <th className="py-3 px-3 font-bold">Status / Rider</th>
                      <th className="py-3 px-4 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#eef0f1]">
                    {filteredLiveOrders.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-sm text-[#646970]">
                          Is section mein abhi koi order nahi hai.
                        </td>
                      </tr>
                    ) : (
                      filteredLiveOrders.map((o) => {
                        const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
                        const isVerified = verifiedOrder?.id === o.id;
                        const assignedRider = riders.find((r) => r.id === o.rider_id);
                        return (
                          <tr
                            key={o.id}
                            className={`transition-colors hover:bg-[#f9fafb] ${
                              isVerified ? "bg-emerald-50 ring-1 ring-inset ring-emerald-400" : ""
                            }`}
                          >
                            <td className="py-3 px-4 font-mono font-extrabold text-[#2271b1] whitespace-nowrap">
                              #{o.order_number}
                            </td>
                            <td className="py-3 px-3 font-bold text-[#1d2327] max-w-[160px] truncate">
                              {o.customer_name}
                              {o.cooking_notes && (
                                <span className="ml-1.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                  Note
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 font-mono text-[#50575e] whitespace-nowrap">
                              {o.customer_phone}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span className="rounded-full bg-[#f0f0f1] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#2c3338]">
                                {o.order_type}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right font-mono font-extrabold text-[#1d2327] whitespace-nowrap">
                              {formatRs(inv?.grand_total || 0)}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              {assignedRider ? (
                                <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                                  Rider: {assignedRider.name}
                                </span>
                              ) : (
                                <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                                  {o.status.replace(/_/g, " ")}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setViewOrderModal(o)}
                                  className="inline-flex items-center gap-1 rounded-lg !bg-slate-800 hover:!bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold !text-white"
                                >
                                  <Eye className="h-3 w-3" />
                                  View
                                </button>
                                {o.order_type === "delivery" &&
                                  o.status !== "delivered" &&
                                  o.status !== "cancelled" && (
                                    <button
                                      type="button"
                                      onClick={() => setAssignDrawerOrder(o)}
                                      className="inline-flex items-center gap-1 rounded-lg !bg-sky-600 hover:!bg-sky-700 px-2.5 py-1.5 text-[11px] font-bold !text-white"
                                    >
                                      <Bike className="h-3 w-3" />
                                      {assignedRider ? "Change Rider" : "Assign Rider"}
                                    </button>
                                  )}
                                {o.status === "pending" && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateOrderStatus(o.id, "cooking", {
                                        accepted_at: new Date().toISOString(),
                                      })
                                    }
                                    className="rounded-lg !bg-emerald-600 hover:!bg-emerald-700 px-3 py-1.5 text-[11px] font-extrabold !text-white"
                                  >
                                    Accept
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              {viewOrderModal && (() => {
                const vo = viewOrderModal;
                const vInv = Array.isArray(vo.invoices) ? vo.invoices[0] : vo.invoices;
                const vRider = riders.find((r) => r.id === vo.rider_id);
                return (
                  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
                    <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#12161d] p-6 space-y-4 text-white shadow-2xl max-h-[90vh] overflow-y-auto">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold uppercase tracking-wider text-goldSoft">
                            Order Details
                          </div>
                          <h3 className="font-display text-2xl font-extrabold">
                            #{vo.order_number}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => setViewOrderModal(null)}
                          className="rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-xs font-bold"
                        >
                          Close
                        </button>
                      </div>
                      <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 text-xs space-y-1">
                        <div className="font-bold text-sm text-white">{vo.customer_name}</div>
                        <div className="text-slate-300">{vo.customer_phone}</div>
                        {vo.delivery_address && (
                          <div className="text-slate-400">{vo.delivery_address}</div>
                        )}
                        <div className="pt-1 flex flex-wrap gap-2 text-[11px]">
                          <span className="rounded-full bg-white/10 px-2 py-0.5 uppercase font-bold">
                            {vo.order_type}
                          </span>
                          <span className="rounded-full bg-white/10 px-2 py-0.5 uppercase font-bold">
                            {vo.status}
                          </span>
                          {vRider && (
                            <span className="rounded-full bg-emerald-500/20 text-emerald-300 px-2 py-0.5 font-bold">
                              Rider: {vRider.name}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="space-y-1.5 text-xs border-t border-white/10 pt-3">
                        {vInv?.items_snapshot?.map((it, i) => (
                          <div key={i} className="flex justify-between">
                            <span>{it.quantity}x {it.name}</span>
                            <span className="font-bold">{formatRs(it.line_total)}</span>
                          </div>
                        ))}
                        <div className="flex justify-between pt-2 border-t border-white/10 font-extrabold text-goldSoft text-sm">
                          <span>Grand Total</span>
                          <span>{formatRs(vInv?.grand_total || 0)}</span>
                        </div>
                      </div>
                      {vo.cooking_notes && (
                        <div className="rounded-xl bg-amber-500/15 border border-amber-400/30 p-2.5 text-xs text-amber-200">
                          Note: {vo.cooking_notes}
                        </div>
                      )}
                      <div className="flex gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPrintData({ mode: "kot", order: vo });
                            setTimeout(() => window.print(), 150);
                          }}
                          className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 py-2.5 text-xs font-bold"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Print KOT
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPrintData({ mode: "bill", order: vo });
                            setTimeout(() => window.print(), 150);
                          }}
                          className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-gold py-2.5 text-xs font-extrabold text-zinc-950"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Print Bill
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
              {assignDrawerOrder && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
                  <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#12161d] p-6 space-y-4 text-white shadow-2xl">
                    <div>
                      <h3 className="text-base font-bold">
                        Assign Rider — #{assignDrawerOrder.order_number}
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Select karte hi order seedha rider ke panel par live chala jayega.
                      </p>
                    </div>
                    <select
                      value={selectedRiders[assignDrawerOrder.id] || assignDrawerOrder.rider_id || ""}
                      onChange={(e) =>
                        setSelectedRiders({
                          ...selectedRiders,
                          [assignDrawerOrder.id]: e.target.value,
                        })
                      }
                      className="w-full rounded-xl bg-zinc-900 border border-white/15 px-3 py-2.5 text-xs text-white"
                    >
                      <option value="">Select Rider...</option>
                      {riders
                        .filter((r) => r.is_active)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} ({r.phone})
                          </option>
                        ))}
                    </select>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setAssignDrawerOrder(null)}
                        className="flex-1 rounded-xl border border-white/15 py-2.5 text-xs text-slate-300"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!(selectedRiders[assignDrawerOrder.id] || assignDrawerOrder.rider_id)}
                        onClick={async () => {
                          const rid =
                            selectedRiders[assignDrawerOrder.id] || assignDrawerOrder.rider_id;
                          if (!rid) return;
                          await updateOrderStatus(assignDrawerOrder.id, "out_for_delivery", {
                            rider_id: rid,
                            accepted_at: assignDrawerOrder.accepted_at || new Date().toISOString(),
                          });
                          setAssignDrawerOrder(null);
                          showToast("Rider assigned & synced live!");
                        }}
                        className="flex-1 rounded-xl bg-gold disabled:opacity-40 py-2.5 text-xs font-extrabold text-zinc-950"
                      >
                        Assign &amp; Send
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 0B. WALK-IN COUNTER POS (MULTI-ITEM BILL CALCULATOR) */}
          {tab === "walkin_pos" && (() => {
            const selectedPosProd = products.find((p) => p.id === posProductId);
            const availPosProducts = products.filter((p) => p.is_available);
            const quickPosList = availPosProducts.filter(
              (p) =>
                !posSearch.trim() ||
                p.name.toLowerCase().includes(posSearch.toLowerCase())
            );
            return (
              <div className="space-y-4">
                <div className="glass-panel rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-extrabold">
                      Walk-In Counter POS &amp; Bill Calculator
                    </h2>
                    <p className="text-xs text-slate-400">
                      Dishes, cold drinks aur deals multiple quantities mein bill mein add karein — live total khud calculate hoga.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold border ${
                        isPosOnline
                          ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-300"
                          : "bg-amber-500/20 border-amber-400/45 text-amber-200"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          isPosOnline ? "bg-emerald-400" : "bg-amber-400 animate-pulse"
                        }`}
                      />
                      {isPosOnline ? "Online" : "Offline Billing Active"}
                    </span>
                    {offlineQueue.length > 0 && (
                      <button
                        type="button"
                        disabled={!isPosOnline || syncingOffline}
                        onClick={syncOfflineWalkInBills}
                        className="rounded-full bg-white hover:bg-zinc-200 disabled:opacity-50 px-3 py-1 text-[11px] font-extrabold text-zinc-950 transition"
                      >
                        {syncingOffline
                          ? "Syncing..."
                          : `Sync Now (${offlineQueue.length})`}
                      </button>
                    )}
                    {posCart.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setPosCart([])}
                        className="rounded-xl bg-red-500/15 border border-red-400/30 px-3 py-1.5 text-xs font-bold text-red-300 hover:bg-red-500/25"
                      >
                        Clear Bill ({posCart.reduce((s, i) => s + i.quantity, 0)} items)
                      </button>
                    )}
                  </div>
                </div>

                {posToast && (
                  <div className="rounded-2xl bg-emerald-500/20 border border-emerald-400/40 p-3.5 text-xs font-bold text-emerald-300">
                    {posToast}
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* Left: Item Picker & Quick-Tap Menu */}
                  <div className="lg:col-span-7 glass-panel rounded-3xl p-5 space-y-4">
                    <div className="text-xs font-bold uppercase tracking-wider text-goldSoft">
                      1. Select Item, Size &amp; Quantity
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <select
                        value={posProductId}
                        onChange={(e) => setPosProductId(e.target.value)}
                        className="sm:col-span-6 rounded-xl bg-zinc-900 border border-white/15 px-3 py-2.5 text-xs font-semibold"
                      >
                        {availPosProducts.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.is_deal ? "[DEAL] " : ""}
                            {p.name} ({formatRs(p.base_price)})
                          </option>
                        ))}
                      </select>

                      <select
                        value={posVariationLabel}
                        onChange={(e) => setPosVariationLabel(e.target.value)}
                        className="sm:col-span-3 rounded-xl bg-zinc-900 border border-white/15 px-3 py-2.5 text-xs"
                      >
                        {selectedPosProd?.variations && selectedPosProd.variations.length > 0 ? (
                          selectedPosProd.variations.map((v) => (
                            <option key={v.label} value={v.label}>
                              {v.label} ({formatRs(v.price)})
                            </option>
                          ))
                        ) : (
                          <option value="Standard">
                            Standard ({formatRs(selectedPosProd?.base_price || 0)})
                          </option>
                        )}
                      </select>

                      <input
                        type="number"
                        min={1}
                        value={posQty}
                        onChange={(e) => setPosQty(Math.max(1, Number(e.target.value) || 1))}
                        className="sm:col-span-3 rounded-xl bg-white/10 border border-white/15 px-3 py-2.5 text-xs text-center font-bold"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (selectedPosProd) {
                          addPosItem(selectedPosProd, posVariationLabel, posQty);
                          setPosQty(1);
                        }
                      }}
                      className="w-full rounded-xl bg-amber-500/20 border border-amber-400/40 hover:bg-amber-500/30 py-2.5 text-xs font-extrabold text-amber-200 flex items-center justify-center gap-1.5"
                    >
                      <Plus className="h-4 w-4" />
                      Add Selected Item to Bill
                    </button>

                    <div className="pt-2 border-t border-white/10 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                          Quick-Tap Menu
                        </span>
                        <div className="relative w-48">
                          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                          <input
                            value={posSearch}
                            onChange={(e) => setPosSearch(e.target.value)}
                            placeholder="Search item..."
                            className="w-full rounded-lg bg-white/10 border border-white/15 pl-8 pr-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-80 overflow-y-auto pr-1">
                        {quickPosList.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => addPosItem(p)}
                            className="flex items-center justify-between gap-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 px-3 py-2 text-left transition"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{p.name}</div>
                              <div className="text-[11px] text-goldSoft font-semibold">
                                {p.variations && p.variations.length > 0
                                  ? `${p.variations[0].label}: ${formatRs(p.variations[0].price)}`
                                  : formatRs(p.base_price)}
                              </div>
                            </div>
                            <span className="shrink-0 h-7 w-7 rounded-lg bg-gold text-zinc-950 flex items-center justify-center font-extrabold">
                              <Plus className="h-3.5 w-3.5" />
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Right: Live Bill Calculator */}
                  <form
                    onSubmit={handleWalkInPos}
                    className="lg:col-span-5 glass-panel rounded-3xl p-5 space-y-4"
                  >
                    <div className="text-xs font-bold uppercase tracking-wider text-goldSoft">
                      2. Current Walk-In Bill
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        value={posName}
                        onChange={(e) => setPosName(e.target.value)}
                        placeholder="Customer Name"
                        className="rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                      />
                      <input
                        value={posPhone}
                        onChange={(e) => setPosPhone(e.target.value)}
                        placeholder="Phone"
                        className="rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                      />
                    </div>
                    <input
                      value={posNotes}
                      onChange={(e) => setPosNotes(e.target.value)}
                      placeholder="Table # / Cooking Notes (optional)"
                      className="w-full rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                    />

                    <div className="rounded-2xl bg-black/25 border border-white/10 p-3 space-y-2 max-h-64 overflow-y-auto">
                      {posCart.length === 0 ? (
                        <div className="text-center py-6 text-xs text-slate-400">
                          Bill abhi khali hai. Left side se dishes ya bottles add karein.
                        </div>
                      ) : (
                        posCart.map((item) => (
                          <div
                            key={item.key}
                            className="flex items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2 text-xs"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="font-bold truncate">{item.product.name}</div>
                              <div className="text-[11px] text-slate-400">
                                {item.variationLabel} • {formatRs(item.unitPrice)} each
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => updatePosCartQty(item.key, -1)}
                                className="h-6 w-6 rounded-md bg-white/10 hover:bg-white/20 flex items-center justify-center"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="w-6 text-center font-extrabold">{item.quantity}</span>
                              <button
                                type="button"
                                onClick={() => updatePosCartQty(item.key, 1)}
                                className="h-6 w-6 rounded-md bg-white/10 hover:bg-white/20 flex items-center justify-center"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                            <div className="w-20 text-right font-extrabold text-goldSoft shrink-0">
                              {formatRs(item.unitPrice * item.quantity)}
                            </div>
                            <button
                              type="button"
                              onClick={() => updatePosCartQty(item.key, -item.quantity)}
                              className="p-1 text-red-400 hover:text-red-300 shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-white/10 text-xs">
                      <div className="flex justify-between text-slate-300">
                        <span>Subtotal</span>
                        <span className="font-bold">{formatRs(posSubtotal)}</span>
                      </div>
                      {posTaxAmount > 0 && (
                        <div className="flex justify-between text-slate-300">
                          <span>GST ({settings.gst_percent}%)</span>
                          <span className="font-bold">{formatRs(posTaxAmount)}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between text-slate-300">
                        <span>Discount (Rs.)</span>
                        <input
                          type="number"
                          min={0}
                          value={posDiscount}
                          onChange={(e) => setPosDiscount(Math.max(0, Number(e.target.value) || 0))}
                          className="w-24 rounded-lg bg-white/10 border border-white/15 px-2 py-1 text-right text-xs font-bold"
                        />
                      </div>
                      <div className="flex justify-between items-center pt-2 border-t border-white/10 text-sm font-extrabold">
                        <span>Grand Total</span>
                        <span className="text-lg text-goldSoft">{formatRs(posGrandTotal)}</span>
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={posPaid}
                        onChange={(e) => setPosPaid(e.target.checked)}
                      />
                      Mark Paid Immediately
                    </label>
                    <button
                      type="submit"
                      disabled={posCart.length === 0 || posSubmitting}
                      className="w-full rounded-xl bg-gold hover:bg-amber-300 disabled:opacity-50 py-3 text-xs font-extrabold text-zinc-950"
                    >
                      {posSubmitting
                        ? "Creating Bill..."
                        : `Generate Walk-In Bill • ${formatRs(posGrandTotal)}`}
                    </button>

                    {lastWalkInOrder && (
                      <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 p-3 space-y-2">
                        <div className="text-[11px] font-bold text-emerald-300">
                          Last Walk-In Bill Ready: #{lastWalkInOrder.order_number}
                        </div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setPrintData({ mode: "bill", order: lastWalkInOrder });
                              setTimeout(() => window.print(), 220);
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-gold hover:bg-amber-300 py-2 text-xs font-extrabold text-zinc-950"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Print Bill
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPrintData({ mode: "kot", order: lastWalkInOrder });
                              setTimeout(() => window.print(), 220);
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 py-2 text-xs font-bold"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Print KOT
                          </button>
                        </div>
                      </div>
                    )}
                  </form>
                </div>

                {/* Live Offline Bills & Auto-Sync Tracker Table */}
                {offlineHistory.length > 0 && (
                  <div className="glass-panel rounded-3xl p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-white">
                          Offline Bills &amp; Auto-Sync Tracker
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          Har offline bill yahan save hota hai aur internet aate hi automatically cloud DB mein sync hota hai.
                        </p>
                      </div>
                      <span className="rounded-full bg-white/10 border border-white/15 px-3 py-1 text-[11px] font-bold text-white">
                        Pending: {offlineQueue.length} / Total: {offlineHistory.length}
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-400">
                            <th className="py-2 pr-3">Bill #</th>
                            <th className="py-2 pr-3">Customer</th>
                            <th className="py-2 pr-3">Items</th>
                            <th className="py-2 pr-3">Total</th>
                            <th className="py-2 pr-3">Sync Status</th>
                            <th className="py-2 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {offlineHistory.map((bill) => {
                            const asOrder: OrderRecord = {
                              id: bill.idempotency_key,
                              order_number: bill.seq_number,
                              order_type: "walk_in",
                              status: bill.paid ? "delivered" : "cooking",
                              customer_name: bill.customer_name,
                              customer_phone: bill.customer_phone,
                              delivery_address: "Walk-In Counter",
                              cooking_notes: bill.cooking_notes,
                              sla_eligible: false,
                              sla_promised_minutes: sla.promised_minutes,
                              late_guarantee_triggered: false,
                              ordered_at: bill.created_at,
                              invoices: {
                                invoice_number: bill.local_bill_no,
                                items_snapshot: bill.items.map((it) => ({
                                  name: it.name,
                                  variation: it.variation_label,
                                  addons: [],
                                  unit_price: it.unit_price,
                                  quantity: it.quantity,
                                  line_total: it.unit_price * it.quantity,
                                })),
                                subtotal: bill.subtotal,
                                delivery_fee: 0,
                                tax_amount: bill.tax_amount,
                                discount_amount: bill.discount,
                                grand_total: bill.grand_total,
                                billing_status: bill.paid ? "paid" : "unpaid",
                                created_at: bill.created_at,
                              },
                            };
                            return (
                              <tr key={bill.idempotency_key} className="hover:bg-white/[0.03]">
                                <td className="py-2.5 pr-3 font-mono font-bold text-white whitespace-nowrap">
                                  {bill.local_bill_no}
                                </td>
                                <td className="py-2.5 pr-3 text-slate-200 whitespace-nowrap">
                                  {bill.customer_name}
                                </td>
                                <td className="py-2.5 pr-3 text-slate-400">
                                  {bill.items.reduce((s, i) => s + i.quantity, 0)}
                                </td>
                                <td className="py-2.5 pr-3 font-mono font-bold text-white whitespace-nowrap">
                                  {formatRs(bill.grand_total)}
                                </td>
                                <td className="py-2.5 pr-3 whitespace-nowrap">
                                  {bill.synced ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                      Synced ✓ {bill.cloud_order_number ? `#${bill.cloud_order_number}` : ""}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                                      Pending Sync
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 text-right whitespace-nowrap space-x-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPrintData({ mode: "bill", order: asOrder });
                                      setTimeout(() => window.print(), 200);
                                    }}
                                    className="rounded-lg bg-white hover:bg-zinc-200 px-2.5 py-1 text-[10px] font-extrabold text-zinc-950"
                                  >
                                    Bill
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPrintData({ mode: "kot", order: asOrder });
                                      setTimeout(() => window.print(), 200);
                                    }}
                                    className="rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[10px] font-bold text-white"
                                  >
                                    KOT
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Daily Expenses & Net Cash Drawer (100% Offline-Ready) */}
                {(() => {
                  const todayIso = new Date().toISOString().slice(0, 10);
                  const todayExpenses = expenses.filter((x) => x.date === todayIso);
                  const totalExpToday = todayExpenses.reduce((s, x) => s + x.amount, 0);
                  const onlineSalesToday = orders
                    .filter((o) => (o.ordered_at || "").slice(0, 10) === todayIso)
                    .reduce((s, o) => { const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices; return s + Number(inv?.grand_total || 0); }, 0);
                  const pendingOfflineSalesToday = offlineQueue
                    .filter((b) => (b.created_at || "").slice(0, 10) === todayIso)
                    .reduce((s, b) => s + Number(b.grand_total || 0), 0);
                  const totalSalesToday = onlineSalesToday + pendingOfflineSalesToday;
                  const netCash = totalSalesToday - totalExpToday;

                  return (
                    <div className="glass-panel rounded-3xl p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-extrabold text-white">
                            Today&apos;s Expenses &amp; Cash Drawer (Offline-Ready)
                          </h3>
                          <p className="text-[11px] text-slate-400">
                            Rozana kharchay aur net cash in drawer — offline ho ya online, hisaab hamesha exact rehta hai.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="rounded-full bg-white/10 border border-white/15 px-3 py-1 font-mono font-bold text-white">
                            Sales: {formatRs(totalSalesToday)}
                          </span>
                          <span className="rounded-full bg-red-500/15 border border-red-400/35 px-3 py-1 font-mono font-bold text-red-300">
                            Expenses: {formatRs(totalExpToday)}
                          </span>
                          <span className="rounded-full bg-emerald-500/15 border border-emerald-400/35 px-3 py-1 font-mono font-extrabold text-emerald-300">
                            Net Cash: {formatRs(netCash)}
                          </span>
                        </div>
                      </div>

                      <form onSubmit={addExpense} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <select
                          value={expCategory}
                          onChange={(e) => setExpCategory(e.target.value)}
                          className="sm:col-span-3 rounded-xl bg-zinc-900 border border-white/15 px-3 py-2 text-xs font-semibold text-white"
                        >
                          <option>Meat / Mutton</option>
                          <option>Chicken / BBQ</option>
                          <option>Vegetables / Spices</option>
                          <option>Gas / Charcoal</option>
                          <option>Staff / Tea</option>
                          <option>Rider Fuel</option>
                          <option>Other</option>
                        </select>
                        <input
                          type="number"
                          min="1"
                          required
                          value={expAmount}
                          onChange={(e) => setExpAmount(e.target.value)}
                          placeholder="Amount (Rs.)"
                          className="sm:col-span-3 rounded-xl bg-zinc-900 border border-white/15 px-3 py-2 text-xs font-mono text-white placeholder-slate-400"
                        />
                        <input
                          type="text"
                          value={expNote}
                          onChange={(e) => setExpNote(e.target.value)}
                          placeholder="Short note (optional)"
                          className="sm:col-span-4 rounded-xl bg-zinc-900 border border-white/15 px-3 py-2 text-xs text-white placeholder-slate-400"
                        />
                        <button
                          type="submit"
                          className="sm:col-span-2 rounded-xl bg-white hover:bg-zinc-200 py-2 text-xs font-extrabold text-zinc-950 transition"
                        >
                          + Add Expense
                        </button>
                      </form>

                      {todayExpenses.length > 0 && (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead>
                              <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-400">
                                <th className="py-2 pr-3">Category</th>
                                <th className="py-2 pr-3">Note</th>
                                <th className="py-2 pr-3">Amount</th>
                                <th className="py-2 text-right">Remove</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                              {todayExpenses.map((ex) => (
                                <tr key={ex.id} className="hover:bg-white/[0.03]">
                                  <td className="py-2 pr-3 font-semibold text-white whitespace-nowrap">{ex.category}</td>
                                  <td className="py-2 pr-3 text-slate-400">{ex.note || "—"}</td>
                                  <td className="py-2 pr-3 font-mono font-bold text-red-300 whitespace-nowrap">{formatRs(ex.amount)}</td>
                                  <td className="py-2 text-right">
                                    <button
                                      type="button"
                                      onClick={() => removeExpense(ex.id)}
                                      className="text-[11px] font-bold text-slate-400 hover:text-red-300"
                                    >
                                      Delete
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            );
          })()}

          {/* 0C. PAID BILLS */}
          {tab === "paid_bills" && (
            <div className="space-y-4">
              <div className="glass-panel rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-extrabold">Paid &amp; Completed Bills</h2>
                  <p className="text-xs text-slate-400">
                    Total {paidBillsList.length} settled orders
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-widest text-slate-400">
                    Total Settled
                  </div>
                  <div className="font-display text-2xl font-extrabold text-goldSoft">
                    {formatRs(paidBillsTotal)}
                  </div>
                </div>
              </div>

              <div className="glass-panel rounded-3xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-white/5 text-slate-400 uppercase">
                      <tr>
                        <th className="px-4 py-3">Order #</th>
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3">Total</th>
                        <th className="px-4 py-3">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {paidBillsList.map((o) => {
                        const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
                        return (
                          <tr key={o.id} className="hover:bg-white/[0.03]">
                            <td className="px-4 py-3 font-bold text-goldSoft">#{o.order_number}</td>
                            <td className="px-4 py-3">{o.customer_name}</td>
                            <td className="px-4 py-3 uppercase">{o.order_type}</td>
                            <td className="px-4 py-3 font-bold">{formatRs(inv?.grand_total || 0)}</td>
                            <td className="px-4 py-3">
                              <button
                                type="button"
                                onClick={() => {
                                  setPrintData({ mode: "bill", order: o });
                                  setTimeout(() => window.print(), 150);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] font-bold"
                              >
                                <Printer className="h-3 w-3" />
                                Print
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
              {editingRiderModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const { error: uErr } = await supabase.rpc("staff_manage_rider", {
                        p_staff_token: getStaffToken(),
                        p_action: "update",
                        p_id: editingRiderModal.id,
                        p_payload: {
                          name: editingRiderModal.name,
                          phone: editingRiderModal.phone,
                          login_id: editingRiderModal.login_id,
                          email: editingRiderModal.email,
                          pin_code: editingRiderModal.pin_code,
                        },
                      });
                      if (uErr) {
                        showToast(uErr.message);
                      } else {
                        showToast("Rider updated!");
                        setEditingRiderModal(null);
                        loadAll();
                      }
                    }}
                    className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#12161d] p-6 space-y-3 text-white shadow-2xl"
                  >
                    <h3 className="text-base font-bold">Edit Rider</h3>
                    <input
                      required
                      value={editingRiderModal.name}
                      onChange={(e) => setEditingRiderModal({ ...editingRiderModal, name: e.target.value })}
                      placeholder="Rider Name"
                      className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                    />
                    <input
                      required
                      value={editingRiderModal.phone}
                      onChange={(e) => setEditingRiderModal({ ...editingRiderModal, phone: e.target.value })}
                      placeholder="Phone Number"
                      className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                    />
                    <input
                      value={editingRiderModal.login_id}
                      onChange={(e) => setEditingRiderModal({ ...editingRiderModal, login_id: e.target.value })}
                      placeholder="Rider Login ID (optional)"
                      className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                    />
                    <input
                      type="email"
                      value={editingRiderModal.email}
                      onChange={(e) => setEditingRiderModal({ ...editingRiderModal, email: e.target.value })}
                      placeholder="Rider Gmail (for OTP)"
                      className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                    />
                    <input
                      required
                      value={editingRiderModal.pin_code}
                      onChange={(e) => setEditingRiderModal({ ...editingRiderModal, pin_code: e.target.value })}
                      placeholder="4-Digit PIN"
                      className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                    />
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setEditingRiderModal(null)}
                        className="flex-1 rounded-xl border border-white/15 py-2 text-xs text-slate-300"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="flex-1 rounded-xl bg-gold py-2 text-xs font-extrabold text-zinc-950"
                      >
                        Save Changes
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* 0D. KITCHEN STATUS (STRUCTURED TABLE VIEW) */}
          {tab === "kitchen_status" && (
            <div className="space-y-6 max-w-4xl">
              <div className="bg-white border border-[#c3c4c7] rounded-sm shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#dcdcde] flex flex-wrap items-center justify-between gap-3 bg-[#f6f7f7]">
                  <div>
                    <h2 className="text-base font-bold text-[#1d2327]">Kitchen Status Control</h2>
                    <p className="text-xs text-[#646970]">
                      Turn online ordering ON or OFF and manage the public closed notice banner.
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      settings.is_store_open
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-red-50 text-red-700 border border-red-200"
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${settings.is_store_open ? "bg-emerald-500" : "bg-red-500 animate-pulse"}`} />
                    {settings.is_store_open ? "OPEN" : "CLOSED"}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#f6f7f7] border-b border-[#dcdcde] text-[#1d2327]">
                        <th className="px-5 py-2.5 font-semibold w-52">Setting</th>
                        <th className="px-5 py-2.5 font-semibold">Control</th>
                        <th className="px-5 py-2.5 font-semibold w-44 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#dcdcde] text-[#1d2327]">
                      <tr className="hover:bg-[#f9f9f9]">
                        <td className="px-5 py-3.5 font-semibold align-middle">
                          Kitchen Ordering
                          <div className="text-[11px] font-normal text-[#646970] mt-0.5">
                            Accept or pause live orders
                          </div>
                        </td>
                        <td className="px-5 py-3.5 align-middle">
                          <span className={`font-semibold ${settings.is_store_open ? "text-emerald-700" : "text-red-700"}`}>
                            {settings.is_store_open ? "Accepting online orders" : "Orders paused on website"}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right align-middle">
                          <button
                            type="button"
                            onClick={() => {
                              const updated = { ...settings, is_store_open: !settings.is_store_open };
                              setSettings(updated);
                              saveCmsSettings(updated);
                            }}
                            className={`rounded px-3.5 py-1.5 text-xs font-bold transition ${
                              settings.is_store_open
                                ? "bg-[#b32d2e] text-white hover:bg-[#8a2424]"
                                : "bg-[#007017] text-white hover:bg-[#005a12]"
                            }`}
                          >
                            {settings.is_store_open ? "Turn OFF" : "Turn ON"}
                          </button>
                        </td>
                      </tr>
                      <tr className="hover:bg-[#f9f9f9]">
                        <td className="px-5 py-3.5 font-semibold align-middle">
                          Closed Notice Reason
                          <div className="text-[11px] font-normal text-[#646970] mt-0.5">
                            Shown when kitchen is OFF
                          </div>
                        </td>
                        <td className="px-5 py-3.5 align-middle">
                          <input
                            value={settings.sections.store_closed_reason || ""}
                            onChange={(e) =>
                              setSettings({
                                ...settings,
                                sections: { ...settings.sections, store_closed_reason: e.target.value },
                              })
                            }
                            placeholder="e.g. Jummah Break 1:00 PM - 2:30 PM, or Maintenance"
                            className="w-full rounded border border-[#c3c4c7] bg-white px-3 py-1.5 text-xs text-[#1d2327] focus:outline-none focus:border-[#2271b1]"
                          />
                        </td>
                        <td className="px-5 py-3.5 text-right align-middle">
                          <button
                            type="button"
                            onClick={() => saveCmsSettings()}
                            className="rounded bg-[#2271b1] hover:bg-[#135e96] px-3.5 py-1.5 text-xs font-bold text-white"
                          >
                            Save Reason
                          </button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white border border-[#c3c4c7] rounded-sm shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#dcdcde] flex flex-wrap items-center justify-between gap-3 bg-[#f6f7f7]">
                  <div>
                    <h3 className="text-sm font-bold text-[#1d2327]">Homepage Live Stats Strip</h3>
                    <p className="text-[11px] text-[#646970]">
                      Stat #1 auto-syncs with SLA Minutes ({sla.promised_minutes} MIN).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => saveCmsSettings()}
                    className="rounded bg-[#2271b1] hover:bg-[#135e96] px-3.5 py-1.5 text-xs font-bold text-white"
                  >
                    Save Stats
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#f6f7f7] border-b border-[#dcdcde] text-[#1d2327]">
                        <th className="px-4 py-2.5 font-semibold w-14">#</th>
                        <th className="px-4 py-2.5 font-semibold w-28">Value</th>
                        <th className="px-4 py-2.5 font-semibold w-24">Suffix</th>
                        <th className="px-4 py-2.5 font-semibold">Title</th>
                        <th className="px-4 py-2.5 font-semibold">Subtitle</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#dcdcde] text-[#1d2327]">
                      {(settings.sections.stats_strip && settings.sections.stats_strip.length > 0
                        ? settings.sections.stats_strip
                        : DEFAULT_STATS_STRIP
                      ).map((st, idx) => {
                        const currentList =
                          settings.sections.stats_strip && settings.sections.stats_strip.length > 0
                            ? settings.sections.stats_strip
                            : DEFAULT_STATS_STRIP;
                        const updateItem = (patch: Partial<typeof st>) => {
                          const next = currentList.map((item, i) =>
                            i === idx ? { ...item, ...patch } : item
                          );
                          setSettings({
                            ...settings,
                            sections: { ...settings.sections, stats_strip: next },
                          });
                        };
                        const isSla = Boolean(st.use_sla_minutes || idx === 0);
                        return (
                          <tr key={st.id || idx} className="hover:bg-[#f9f9f9]">
                            <td className="px-4 py-2.5 font-bold text-[#646970]">
                              {idx + 1}
                              {isSla && <span className="block text-[9px] font-normal text-[#2271b1]">SLA</span>}
                            </td>
                            <td className="px-4 py-2.5">
                              <input
                                type="number"
                                step="any"
                                disabled={isSla}
                                value={isSla ? sla.promised_minutes : st.value}
                                onChange={(e) =>
                                  updateItem({ value: Number(e.target.value) || 0 })
                                }
                                className="w-full rounded border border-[#c3c4c7] bg-white px-2.5 py-1 text-xs font-bold disabled:bg-[#f0f0f1] disabled:text-[#646970]"
                              />
                            </td>
                            <td className="px-4 py-2.5">
                              <input
                                value={st.suffix || ""}
                                onChange={(e) => updateItem({ suffix: e.target.value })}
                                placeholder="+, %"
                                className="w-full rounded border border-[#c3c4c7] bg-white px-2.5 py-1 text-xs"
                              />
                            </td>
                            <td className="px-4 py-2.5">
                              <input
                                value={st.label}
                                onChange={(e) => updateItem({ label: e.target.value })}
                                placeholder="Title"
                                className="w-full rounded border border-[#c3c4c7] bg-white px-2.5 py-1 text-xs font-semibold"
                              />
                            </td>
                            <td className="px-4 py-2.5">
                              <input
                                value={st.sublabel || ""}
                                onChange={(e) => updateItem({ sublabel: e.target.value })}
                                placeholder="Short subtitle"
                                className="w-full rounded border border-[#c3c4c7] bg-white px-2.5 py-1 text-xs"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 1. MAIN DASHBOARD (DAY-WISE SALE REPORTS) */}
          {tab === "dashboard" && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-2xl font-extrabold">
                    Day-Wise Sale Reports &amp; Z-Report
                  </h1>
                  <p className="text-xs text-slate-400">
                    Rozana ki sales, paid bills, aur SLA metrics ek jagah dekhein.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex items-center gap-2 rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs">
                    <Calendar className="h-3.5 w-3.5 text-goldSoft" />
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="bg-transparent text-white text-xs focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDate("")}
                    className="rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold"
                  >
                    All Dates
                  </button>
                  <button
                    type="button"
                    onClick={exportCsv}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gold hover:bg-amber-300 px-4 py-2 text-xs font-extrabold text-zinc-950"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="glass-panel rounded-2xl p-5">
                  <div className="text-xs text-slate-400">Collected Day Sales</div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-goldSoft">
                    {formatRs(reportMetrics.sales)}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    Pending / Active: {formatRs(reportMetrics.pendingSales)}
                  </div>
                </div>
                <div className="glass-panel rounded-2xl p-5">
                  <div className="text-xs text-slate-400">Total Orders</div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-white">
                    {reportMetrics.total}
                  </div>
                </div>
                <div className="glass-panel rounded-2xl p-5">
                  <div className="text-xs text-slate-400">Delivered / Paid</div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-emerald-300">
                    {reportMetrics.delivered}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    Paid Orders: {reportMetrics.paidCount}
                  </div>
                </div>
                <div className="glass-panel rounded-2xl p-5">
                  <div className="text-xs text-slate-400">SLA Late Free</div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-amber-300">
                    {reportMetrics.lateFree}
                  </div>
                  <div className="mt-1 text-[11px] text-red-400 font-semibold">
                    Waived: {formatRs(reportMetrics.lateFreeAmount)}
                  </div>
                </div>
                <div className="glass-panel rounded-2xl p-5 col-span-2 lg:col-span-1">
                  <div className="text-xs text-slate-400">Late But Paid</div>
                  <div className="mt-1 font-display text-2xl font-extrabold text-emerald-300">
                    {reportMetrics.lateButPaid}
                  </div>
                  <div className="mt-1 text-[11px] text-emerald-400 font-semibold">
                    Collected: {formatRs(reportMetrics.lateButPaidAmount)}
                  </div>
                </div>
              </div>

              <div className="glass-panel rounded-3xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-white/5 text-slate-400 uppercase">
                      <tr>
                        <th className="px-4 py-3">Order #</th>
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">Type</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Total</th>
                        <th className="px-4 py-3">Billing</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {dayOrders.map((o) => {
                        const inv = Array.isArray(o.invoices)
                          ? o.invoices[0]
                          : o.invoices;
                        return (
                          <tr key={o.id} className="hover:bg-white/[0.03]">
                            <td className="px-4 py-3 font-bold text-goldSoft">
                              #{o.order_number}
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-white">
                                {o.customer_name}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {o.customer_phone}
                              </div>
                            </td>
                            <td className="px-4 py-3 uppercase">{o.order_type}</td>
                            <td className="px-4 py-3 capitalize">{o.status.replace(/_/g, " ")}</td>
                            <td className="px-4 py-3 font-bold">
                              {formatRs(inv?.grand_total || 0)}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                  isOrderLateFree(o, inv)
                                    ? "bg-red-500/20 text-red-300"
                                    : inv?.billing_status === "paid"
                                    ? "bg-emerald-500/20 text-emerald-300"
                                    : "bg-amber-500/20 text-amber-300"
                                }`}
                              >
                                {isOrderLateFree(o, inv)
                                  ? "free_late_guarantee"
                                  : isOrderLateButPaid(o, inv)
                                  ? "paid (late)"
                                  : inv?.billing_status || "unpaid"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                      {dayOrders.length === 0 && (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                            Is date par koi order record nahi mila.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 2. MENU, COLD DRINKS & CATEGORIES */}
          {tab === "menu" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-2xl font-extrabold">
                  Menu, Cold Drinks &amp; Categories
                </h1>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: "dishes", label: "All Dishes", icon: UtensilsCrossed },
                    { id: "cold_drinks", label: "Cold Drinks (PK Sizes)", icon: CupSoda },
                    { id: "categories", label: "Categories", icon: Sliders },
                  ].map((st) => {
                    const Icon = st.icon;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setMenuSubTab(st.id as MenuSubTab)}
                        className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
                          menuSubTab === st.id
                            ? "bg-gold text-zinc-950"
                            : "bg-white/10 text-slate-200 hover:bg-white/20"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {menuSubTab === "dishes" && (
                <div className="grid grid-cols-1 xl:grid-cols-[380px_1fr] gap-6 items-start">
                  <form
                    onSubmit={handleAddProduct}
                    className="glass-panel rounded-3xl p-5 space-y-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="font-display text-base font-bold">
                        {editingProductId ? "Edit Dish" : "Add New Dish"}
                      </h2>
                      {editingProductId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingProductId(null);
                            setProdForm({
                              name: "",
                              description: "",
                              category_id: "",
                              base_price: 1200,
                              image_url: "",
                              is_special: false,
                              is_deal: false,
                              deal_badge: "COMBO DEAL",
                            });
                            setEnableVariations(false);
                            setEnableAddons(false);
                          }}
                          className="text-xs font-bold text-slate-300 hover:text-white"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                    <input
                      required
                      value={prodForm.name}
                      onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                      placeholder="Dish Name (e.g. Peshawari Mutton Karahi)"
                      className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                    />
                    <textarea
                      rows={2}
                      value={prodForm.description}
                      onChange={(e) =>
                        setProdForm({ ...prodForm, description: e.target.value })
                      }
                      placeholder="Short description"
                      className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2.5">
                      <select
                        value={prodForm.category_id}
                        onChange={(e) =>
                          setProdForm({ ...prodForm, category_id: e.target.value })
                        }
                        className="rounded-xl bg-zinc-900 border border-white/15 px-3 py-2.5 text-xs"
                      >
                        <option value="">Select Category</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        required
                        value={prodForm.base_price}
                        onChange={(e) =>
                          setProdForm({
                            ...prodForm,
                            base_price: Number(e.target.value),
                          })
                        }
                        placeholder="Base Price"
                        className="rounded-xl bg-white/10 border border-white/15 px-3 py-2.5 text-xs"
                      />
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={prodForm.image_url}
                        onChange={(e) =>
                          setProdForm({ ...prodForm, image_url: e.target.value })
                        }
                        placeholder="Image URL"
                        className="flex-1 rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                      />
                      <label className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold cursor-pointer">
                        <Upload className="h-3.5 w-3.5" />
                        Upload
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f)
                              handleImageUpload(f, (url) =>
                                setProdForm((p) => ({ ...p, image_url: url }))
                              );
                          }}
                        />
                      </label>
                    </div>

                    <div className="flex flex-wrap gap-3 text-xs pt-1">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={prodForm.is_special}
                          onChange={(e) =>
                            setProdForm({ ...prodForm, is_special: e.target.checked })
                          }
                        />
                        Signature Special
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={enableVariations}
                          onChange={(e) => setEnableVariations(e.target.checked)}
                        />
                        Sizes / Variations
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={enableAddons}
                          onChange={(e) => setEnableAddons(e.target.checked)}
                        />
                        Add-ons
                      </label>
                    </div>

                    {enableVariations && (
                      <div className="space-y-2 rounded-2xl bg-white/5 p-3">
                        {variationsList.map((v, i) => (
                          <div key={i} className="flex gap-2">
                            <input
                              value={v.label}
                              onChange={(e) => {
                                const next = [...variationsList];
                                next[i] = { ...v, label: e.target.value };
                                setVariationsList(next);
                              }}
                              className="flex-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="number"
                              value={v.price}
                              onChange={(e) => {
                                const next = [...variationsList];
                                next[i] = { ...v, price: Number(e.target.value) };
                                setVariationsList(next);
                              }}
                              className="w-24 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs"
                            />
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            setVariationsList([
                              ...variationsList,
                              { label: "New Size", price: 1500 },
                            ])
                          }
                          className="text-[11px] font-bold text-goldSoft"
                        >
                          + Add Size
                        </button>
                      </div>
                    )}

                    {enableAddons && (
                      <div className="space-y-2 rounded-2xl bg-white/5 p-3">
                        {addonsList.map((a, i) => (
                          <div key={i} className="flex gap-2">
                            <input
                              value={a.label}
                              onChange={(e) => {
                                const next = [...addonsList];
                                next[i] = { ...a, label: e.target.value };
                                setAddonsList(next);
                              }}
                              className="flex-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="number"
                              value={a.price}
                              onChange={(e) => {
                                const next = [...addonsList];
                                next[i] = { ...a, price: Number(e.target.value) };
                                setAddonsList(next);
                              }}
                              className="w-24 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs"
                            />
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            setAddonsList([
                              ...addonsList,
                              { label: "Extra Item", price: 100 },
                            ])
                          }
                          className="text-[11px] font-bold text-goldSoft"
                        >
                          + Add Add-on
                        </button>
                      </div>
                    )}

                    <button
                      type="submit"
                      className="w-full rounded-xl bg-gold hover:bg-amber-300 py-2.5 text-xs font-extrabold text-zinc-950"
                    >
                      {editingProductId ? "Update Dish" : "Save Dish to Menu"}
                    </button>
                  </form>

                  <div className="glass-panel rounded-3xl p-5 space-y-4">
                    <div className="flex flex-wrap gap-2">
                      <div className="relative flex-1 min-w-[180px]">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                        <input
                          value={dishSearch}
                          onChange={(e) => setDishSearch(e.target.value)}
                          placeholder="Search dishes..."
                          className="w-full rounded-xl bg-white/10 border border-white/15 pl-9 pr-3 py-2 text-xs"
                        />
                      </div>
                      <select
                        value={dishCatFilter}
                        onChange={(e) => setDishCatFilter(e.target.value)}
                        className="rounded-xl bg-zinc-900 border border-white/15 px-3 py-2 text-xs"
                      >
                        <option value="all">All Categories</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[540px] overflow-y-auto pr-1">
                      {filteredDishes.map((p) => (
                        <div
                          key={p.id}
                          className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={p.image_url || "/images/shinwari-logo.jpg"}
                              alt={p.name}
                              className="h-12 w-12 rounded-xl object-cover shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">
                                {p.name}
                              </div>
                              <div className="text-[11px] text-goldSoft font-semibold">
                                {formatRs(p.base_price)}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProductId(p.id);
                                setProdForm({
                                  name: p.name,
                                  description: p.description || "",
                                  category_id: p.category_id || "",
                                  base_price: p.base_price,
                                  image_url: p.image_url || "",
                                  is_special: p.is_special,
                                  is_deal: p.is_deal,
                                  deal_badge: p.deal_badge || "COMBO DEAL",
                                });
                                const hasVars = p.variations && p.variations.length > 0;
                                setEnableVariations(Boolean(hasVars));
                                if (hasVars) setVariationsList(p.variations);
                                const hasAddons = p.addons && p.addons.length > 0;
                                setEnableAddons(Boolean(hasAddons));
                                if (hasAddons) setAddonsList(p.addons);
                              }}
                              className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-white/10 hover:bg-white/20 text-amber-200"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await supabase.rpc("staff_manage_product", {
                                  p_staff_token: getStaffToken(),
                                  p_action: "update",
                                  p_id: p.id,
                                  p_payload: { is_available: !p.is_available },
                                });
                                loadAll();
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${
                                p.is_available
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : "bg-red-500/20 text-red-300"
                              }`}
                            >
                              {p.is_available ? "Active" : "Off"}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await supabase.rpc("staff_manage_product", { p_staff_token: getStaffToken(), p_action: "delete", p_id: p.id });
                                loadAll();
                              }}
                              className="p-1.5 rounded-lg bg-red-500/15 text-red-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {menuSubTab === "cold_drinks" && (
                <div className="grid grid-cols-1 xl:grid-cols-[420px_1fr] gap-6 items-start">
                  <form
                    onSubmit={handleAddColdDrink}
                    className="glass-panel rounded-3xl p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-goldSoft font-bold text-sm">
                        <CupSoda className="h-4 w-4" />
                        <span>{editingDrinkId ? "Edit Cold Drink" : "Pakistani Cold Drinks Builder"}</span>
                      </div>
                      {editingDrinkId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDrinkId(null);
                            setDrinkBrand("Pepsi");
                            setDrinkImageUrl("");
                            setDrinkSizes(PAKISTANI_DRINK_SIZES.map((s) => ({ ...s })));
                          }}
                          className="text-xs font-bold text-slate-300"
                        >
                          Cancel
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {["Pepsi", "Coca-Cola", "Sprite", "7Up", "Mountain Dew", "Sting", "Mineral Water"].map(
                        (brand) => (
                          <button
                            key={brand}
                            type="button"
                            onClick={() => setDrinkBrand(brand)}
                            className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                              drinkBrand === brand
                                ? "bg-gold text-zinc-950 border-gold"
                                : "bg-white/5 text-slate-300 border-white/10"
                            }`}
                          >
                            {brand}
                          </button>
                        )
                      )}
                    </div>

                    <input
                      required
                      value={drinkBrand}
                      onChange={(e) => setDrinkBrand(e.target.value)}
                      placeholder="Cold Drink Name (e.g. Pepsi, Coca-Cola)"
                      className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                    />

                    <div className="space-y-2 rounded-2xl bg-white/[0.04] border border-white/10 p-3">
                      <div className="text-[11px] font-bold uppercase text-slate-400">
                        Pakistani Bottle &amp; Can Sizes
                      </div>
                      {drinkSizes.map((sz, idx) => (
                        <div key={sz.label} className="flex items-center justify-between gap-2 text-xs">
                          <label className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={sz.checked}
                              onChange={(e) => {
                                const next = [...drinkSizes];
                                next[idx] = { ...sz, checked: e.target.checked };
                                setDrinkSizes(next);
                              }}
                            />
                            <span>{sz.label}</span>
                          </label>
                          <input
                            type="number"
                            value={sz.price}
                            onChange={(e) => {
                              const next = [...drinkSizes];
                              next[idx] = { ...sz, price: Number(e.target.value) };
                              setDrinkSizes(next);
                            }}
                            className="w-24 rounded-lg bg-white/10 border border-white/15 px-2.5 py-1 text-xs"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="flex gap-2">
                      <input
                        value={drinkImageUrl}
                        onChange={(e) => setDrinkImageUrl(e.target.value)}
                        placeholder="Drink Image URL (Optional)"
                        className="flex-1 rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                      />
                      <label className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold cursor-pointer">
                        <Upload className="h-3.5 w-3.5" />
                        Upload
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleImageUpload(f, (url) => setDrinkImageUrl(url));
                          }}
                        />
                      </label>
                    </div>

                    <button
                      type="submit"
                      className="w-full rounded-xl bg-gold hover:bg-amber-300 py-2.5 text-xs font-extrabold text-zinc-950"
                    >
                      {editingDrinkId ? "Update Cold Drink & Prices" : "Add Cold Drink with Selected Sizes"}
                    </button>
                  </form>

                  <div className="glass-panel rounded-3xl p-5 space-y-3">
                    <h3 className="font-display text-base font-bold">
                      Active Cold Drinks &amp; Beverages ({coldDrinkProducts.length})
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {coldDrinkProducts.map((p) => (
                        <div
                          key={p.id}
                          className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {p.name}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {p.variations?.map((v) => `${v.label}: ${formatRs(v.price)}`).join(" • ") ||
                                formatRs(p.base_price)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingDrinkId(p.id);
                                setDrinkBrand(p.name);
                                setDrinkImageUrl(p.image_url || "");
                                const varMap = new Map(
                                  (p.variations || []).map((v) => [v.label, v.price])
                                );
                                setDrinkSizes(
                                  PAKISTANI_DRINK_SIZES.map((s) => ({
                                    label: s.label,
                                    price: varMap.has(s.label) ? Number(varMap.get(s.label)) : s.price,
                                    checked: varMap.has(s.label),
                                  }))
                                );
                              }}
                              className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-white/10 text-amber-200"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await supabase.rpc("staff_manage_product", { p_staff_token: getStaffToken(), p_action: "delete", p_id: p.id });
                                loadAll();
                              }}
                              className="p-1.5 rounded-lg bg-red-500/15 text-red-300 shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                      {coldDrinkProducts.length === 0 && (
                        <p className="text-xs text-slate-400 col-span-full py-6 text-center">
                          Abhi koi cold drink add nahi hai — left form se Pepsi, Coke, Sprite waghera add karein.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {menuSubTab === "categories" && (
                <div className="glass-panel rounded-3xl p-6 space-y-5 max-w-2xl">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-lg font-bold">Menu Categories</h2>
                    <button
                      type="button"
                      onClick={handleSeedDefaultCategories}
                      className="rounded-xl bg-amber-400/20 border border-amber-400/40 px-3.5 py-2 text-xs font-bold text-amber-300"
                    >
                      + Auto-Add Pakistani Categories
                    </button>
                  </div>

                  <form onSubmit={handleAddCategory} className="flex gap-2">
                    <input
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="New Category Name"
                      className="flex-1 rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-gold px-4 py-2.5 text-xs font-extrabold text-zinc-950"
                    >
                      Add
                    </button>
                  </form>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {categories.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl bg-white/[0.04] border border-white/10 px-4 py-3 flex items-center justify-between gap-2 text-xs"
                      >
                        {editingCatId === c.id ? (
                          <div className="flex items-center gap-1.5 flex-1">
                            <input
                              value={editingCatName}
                              onChange={(e) => setEditingCatName(e.target.value)}
                              className="flex-1 rounded px-2 py-1 text-xs"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                if (!editingCatName.trim()) return;
                                await supabase.rpc("staff_manage_category", {
                                  p_staff_token: getStaffToken(),
                                  p_action: "update",
                                  p_id: c.id,
                                  p_payload: { name: editingCatName.trim() },
                                });
                                setEditingCatId(null);
                                broadcastOrderPulse("catalog_updated");
                                showToast("Category updated!");
                                loadAll();
                              }}
                              className="px-2.5 py-1 rounded bg-gold text-zinc-950 font-bold text-[10px]"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <>
                            <span className="font-bold">{c.name}</span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCatId(c.id);
                                  setEditingCatName(c.name);
                                }}
                                className="text-[11px] font-bold text-goldSoft"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await supabase.rpc("staff_manage_category", { p_staff_token: getStaffToken(), p_action: "delete", p_id: c.id });
                                  loadAll();
                                }}
                                className="text-red-300 hover:text-red-200"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3. ALL DEALS BUILDER (SELECT ANY DISHES & DRINKS + QUANTITIES) */}
          {tab === "deals" && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-extrabold">
                    All Deals &amp; Combo Package Builder
                  </h1>
                  <p className="text-xs text-slate-400">
                    Apni kisi bhi dish aur cold drink ko select kar ke quantity set karein aur combo deal banayein.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setDealsSubTab("builder")}
                    className={`rounded-full px-4 py-2 text-xs font-bold ${
                      dealsSubTab === "builder"
                        ? "bg-gold text-zinc-950"
                        : "bg-white/10 text-slate-200"
                    }`}
                  >
                    + Create Combo Deal
                  </button>
                  <button
                    type="button"
                    onClick={() => setDealsSubTab("existing")}
                    className={`rounded-full px-4 py-2 text-xs font-bold ${
                      dealsSubTab === "existing"
                        ? "bg-gold text-zinc-950"
                        : "bg-white/10 text-slate-200"
                    }`}
                  >
                    All Deals ({allDealsProducts.length})
                  </button>
                </div>
              </div>

              {dealsSubTab === "builder" && (
                <div className="grid grid-cols-1 xl:grid-cols-[1fr_420px] gap-6 items-start">
                  {/* Left: Dropdown Selectors (Dishes by Category + Cold Drinks + Add-Ons) */}
                  <div className="glass-panel rounded-3xl p-5 space-y-5">
                    {/* 1. Dish Dropdown by Category */}
                    <div className="space-y-2.5">
                      <div className="text-xs font-extrabold uppercase tracking-wider text-goldSoft flex items-center gap-1.5">
                        <UtensilsCrossed className="h-3.5 w-3.5" />
                        1. Select Dish (Category-wise) &amp; Quantity
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <select
                          value={selDishId}
                          onChange={(e) => {
                            const id = e.target.value;
                            setSelDishId(id);
                            const found = dishesList.find((d) => d.id === id);
                            setSelDishVar(found?.variations?.[0]?.label || "");
                          }}
                          className="flex-1 min-w-[200px] rounded-xl bg-zinc-900 border border-white/15 px-3.5 py-2.5 text-xs text-white"
                        >
                          <option value="">-- Select Dish from Menu --</option>
                          {categories.map((cat) => {
                            const catDishes = dishesList.filter((d) => d.category_id === cat.id);
                            if (catDishes.length === 0) return null;
                            return (
                              <optgroup key={cat.id} label={cat.name}>
                                {catDishes.map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.name} ({formatRs(d.base_price)})
                                  </option>
                                ))}
                              </optgroup>
                            );
                          })}
                          {dishesList.filter((d) => !d.category_id || !categories.some((c) => c.id === d.category_id)).length > 0 && (
                            <optgroup label="Other Dishes">
                              {dishesList
                                .filter((d) => !d.category_id || !categories.some((c) => c.id === d.category_id))
                                .map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.name} ({formatRs(d.base_price)})
                                  </option>
                                ))}
                            </optgroup>
                          )}
                        </select>

                        {(() => {
                          const d = dishesList.find((x) => x.id === selDishId);
                          if (!d?.variations?.length) return null;
                          return (
                            <select
                              value={selDishVar}
                              onChange={(e) => setSelDishVar(e.target.value)}
                              className="rounded-xl bg-zinc-900 border border-white/15 px-3 py-2.5 text-xs text-white"
                            >
                              {d.variations.map((v) => (
                                <option key={v.label} value={v.label}>
                                  {v.label} ({formatRs(v.price)})
                                </option>
                              ))}
                            </select>
                          );
                        })()}

                        <input
                          type="number"
                          min={1}
                          value={selDishQty}
                          onChange={(e) => setSelDishQty(Math.max(1, Number(e.target.value) || 1))}
                          className="w-20 rounded-xl bg-white/10 border border-white/15 px-3 py-2.5 text-xs font-bold text-center"
                          title="Dish Quantity"
                        />

                        <button
                          type="button"
                          onClick={() => {
                            const d = dishesList.find((x) => x.id === selDishId);
                            if (!d) {
                              showToast("Pehle dish select karein!");
                              return;
                            }
                            const chosenVar = d.variations?.find((v) => v.label === selDishVar) || d.variations?.[0];
                            const varLabel = chosenVar ? chosenVar.label : "Standard";
                            const unitPrice = chosenVar ? chosenVar.price : d.base_price;
                            const qty = Math.max(1, selDishQty || 1);
                            setDealBundle((prev) => {
                              const existing = prev.find((b) => b.productId === d.id && b.variation === varLabel);
                              if (existing) {
                                return prev.map((b) =>
                                  b.productId === d.id && b.variation === varLabel
                                    ? { ...b, quantity: b.quantity + qty }
                                    : b
                                );
                              }
                              return [...prev, { productId: d.id, name: d.name, variation: varLabel, unitPrice, quantity: qty }];
                            });
                            setSelDishQty(1);
                          }}
                          className="rounded-xl bg-gold hover:bg-amber-300 px-4 py-2.5 text-xs font-extrabold text-zinc-950 shrink-0"
                        >
                          + Add Dish
                        </button>
                      </div>
                    </div>

                    {/* 2. Cold Drinks / Bottles Dropdown */}
                    <div className="space-y-2.5 pt-3 border-t border-white/10">
                      <div className="text-xs font-extrabold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                        <CupSoda className="h-3.5 w-3.5" />
                        2. Select Cold Drinks / Bottles &amp; Quantity
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <select
                          value={selDrinkId}
                          onChange={(e) => {
                            const id = e.target.value;
                            setSelDrinkId(id);
                            const found = coldDrinksList.find((d) => d.id === id);
                            setSelDrinkVar(found?.variations?.[0]?.label || "");
                          }}
                          className="flex-1 min-w-[200px] rounded-xl bg-zinc-900 border border-white/15 px-3.5 py-2.5 text-xs text-white"
                        >
                          <option value="">-- Select Cold Drink / Bottle --</option>
                          {coldDrinksList.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name} ({formatRs(d.base_price)})
                            </option>
                          ))}
                        </select>

                        {(() => {
                          const d = coldDrinksList.find((x) => x.id === selDrinkId);
                          if (!d?.variations?.length) return null;
                          return (
                            <select
                              value={selDrinkVar}
                              onChange={(e) => setSelDrinkVar(e.target.value)}
                              className="rounded-xl bg-zinc-900 border border-white/15 px-3 py-2.5 text-xs text-white"
                            >
                              {d.variations.map((v) => (
                                <option key={v.label} value={v.label}>
                                  {v.label} ({formatRs(v.price)})
                                </option>
                              ))}
                            </select>
                          );
                        })()}

                        <input
                          type="number"
                          min={1}
                          value={selDrinkQty}
                          onChange={(e) => setSelDrinkQty(Math.max(1, Number(e.target.value) || 1))}
                          className="w-20 rounded-xl bg-white/10 border border-white/15 px-3 py-2.5 text-xs font-bold text-center"
                          title="Bottles Quantity"
                        />

                        <button
                          type="button"
                          onClick={() => {
                            const d = coldDrinksList.find((x) => x.id === selDrinkId);
                            if (!d) {
                              showToast("Pehle cold drink select karein!");
                              return;
                            }
                            const chosenVar = d.variations?.find((v) => v.label === selDrinkVar) || d.variations?.[0];
                            const varLabel = chosenVar ? chosenVar.label : "Standard";
                            const unitPrice = chosenVar ? chosenVar.price : d.base_price;
                            const qty = Math.max(1, selDrinkQty || 1);
                            setDealBundle((prev) => {
                              const existing = prev.find((b) => b.productId === d.id && b.variation === varLabel);
                              if (existing) {
                                return prev.map((b) =>
                                  b.productId === d.id && b.variation === varLabel
                                    ? { ...b, quantity: b.quantity + qty }
                                    : b
                                );
                              }
                              return [...prev, { productId: d.id, name: d.name, variation: varLabel, unitPrice, quantity: qty }];
                            });
                            setSelDrinkQty(1);
                          }}
                          className="rounded-xl bg-cyan-400 hover:bg-cyan-300 px-4 py-2.5 text-xs font-extrabold text-zinc-950 shrink-0"
                        >
                          + Add Bottle
                        </button>
                      </div>
                    </div>

                    {/* 3. Add-ons / Extras (Naan, Raita, Salad, etc.) */}
                    <div className="space-y-2.5 pt-3 border-t border-white/10">
                      <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                        <Plus className="h-3.5 w-3.5" />
                        3. Add-Ons / Extras (Roghni Naan, Raita, Salad)
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <input
                          value={extraName}
                          onChange={(e) => setExtraName(e.target.value)}
                          placeholder="Add-on Name (e.g. Roghni Naan)"
                          className="flex-1 min-w-[160px] rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                        />
                        <input
                          type="number"
                          min={0}
                          value={extraPrice}
                          onChange={(e) => setExtraPrice(Number(e.target.value) || 0)}
                          placeholder="Price Rs."
                          className="w-24 rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                        />
                        <input
                          type="number"
                          min={1}
                          value={extraQty}
                          onChange={(e) => setExtraQty(Math.max(1, Number(e.target.value) || 1))}
                          className="w-16 rounded-xl bg-white/10 border border-white/15 px-2.5 py-2 text-xs font-bold text-center"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!extraName.trim()) return;
                            const id = `extra-${extraName.trim().toLowerCase()}`;
                            setDealBundle((prev) => [
                              ...prev,
                              {
                                productId: id,
                                name: extraName.trim(),
                                variation: "Add-On",
                                unitPrice: extraPrice,
                                quantity: Math.max(1, extraQty || 1),
                              },
                            ]);
                            setExtraName("");
                            setExtraQty(1);
                          }}
                          className="rounded-xl bg-emerald-400 hover:bg-emerald-300 px-4 py-2 text-xs font-extrabold text-zinc-950 shrink-0"
                        >
                          + Add Extra
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Right: Clean Selected Items Rows + Total Deal Price */}
                  <form
                    onSubmit={handleCreateComboDeal}
                    className="glass-panel rounded-3xl p-5 space-y-4"
                  >
                    <h2 className="font-display text-base font-bold">
                      Deal Items ({dealBundle.length}) &amp; Total Price
                    </h2>

                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {dealBundle.map((b, idx) => (
                        <div
                          key={`${b.productId}-${b.variation}-${idx}`}
                          className="rounded-xl bg-white/[0.05] border border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-white truncate">{b.name}</div>
                            <div className="text-[10px] text-slate-400">
                              {b.variation} • {formatRs(b.unitPrice)} each
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setDealBundle((prev) =>
                                  prev
                                    .map((it, i) =>
                                      i === idx ? { ...it, quantity: it.quantity - 1 } : it
                                    )
                                    .filter((it) => it.quantity > 0)
                                )
                              }
                              className="p-1 rounded bg-white/10"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <input
                              type="number"
                              min={1}
                              value={b.quantity}
                              onChange={(e) => {
                                const q = Math.max(1, Number(e.target.value) || 1);
                                setDealBundle((prev) =>
                                  prev.map((it, i) => (i === idx ? { ...it, quantity: q } : it))
                                );
                              }}
                              className="w-11 text-center rounded bg-white/10 border border-white/15 py-0.5 text-xs font-bold"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setDealBundle((prev) =>
                                  prev.map((it, i) =>
                                    i === idx ? { ...it, quantity: it.quantity + 1 } : it
                                  )
                                )
                              }
                              className="p-1 rounded bg-white/10"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDealBundle((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="p-1 rounded bg-red-500/15 text-red-300 ml-1"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                      {dealBundle.length === 0 && (
                        <p className="text-xs text-slate-400 py-5 text-center">
                          Left dropdowns se dishes, bottles aur extras add karein.
                        </p>
                      )}
                    </div>

                    <div className="flex justify-between text-xs pt-2 border-t border-white/10">
                      <span className="text-slate-400">Combined Items Value:</span>
                      <span className="font-bold text-slate-200">{formatRs(dealOriginalTotal)}</span>
                    </div>

                    <input
                      required
                      value={dealName}
                      onChange={(e) => setDealName(e.target.value)}
                      placeholder="Deal Title (e.g. Family Shinwari Combo)"
                      className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                    />

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-1">
                          Total Deal Price (Rs.)
                        </label>
                        <input
                          type="number"
                          required
                          value={dealPrice}
                          onChange={(e) => setDealPrice(Number(e.target.value))}
                          placeholder="Deal Price (Rs.)"
                          className="w-full rounded-xl bg-white/10 border border-white/15 px-3 py-2.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-400 block mb-1">
                          Deal Badge
                        </label>
                        <input
                          value={dealBadge}
                          onChange={(e) => setDealBadge(e.target.value)}
                          placeholder="COMBO DEAL"
                          className="w-full rounded-xl bg-white/10 border border-white/15 px-3 py-2.5 text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <input
                        value={dealImageUrl}
                        onChange={(e) => setDealImageUrl(e.target.value)}
                        placeholder="Deal Image URL (Optional)"
                        className="flex-1 rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                      />
                      <label className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold cursor-pointer">
                        <Upload className="h-3.5 w-3.5" />
                        Upload
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleImageUpload(f, (url) => setDealImageUrl(url));
                          }}
                        />
                      </label>
                    </div>

                    <button
                      type="submit"
                      className="w-full rounded-xl bg-gold hover:bg-amber-300 py-3 text-xs font-extrabold text-zinc-950"
                    >
                      Publish Combo Deal
                    </button>
                  </form>
                </div>
              )}

              {dealsSubTab === "existing" && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {allDealsProducts.map((d) => (
                    <div
                      key={d.id}
                      className="glass-panel rounded-3xl p-4 flex flex-col justify-between gap-3"
                    >
                      {editingDealId === d.id ? (
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-goldSoft">Edit Combo Deal</span>
                            <button
                              type="button"
                              onClick={() => setEditingDealId(null)}
                              className="text-xs text-slate-400 font-bold"
                            >
                              Cancel
                            </button>
                          </div>
                          <input
                            value={editingDealForm.name}
                            onChange={(e) =>
                              setEditingDealForm({ ...editingDealForm, name: e.target.value })
                            }
                            placeholder="Deal Title"
                            className="w-full rounded-lg px-3 py-1.5 text-xs"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="number"
                              value={editingDealForm.base_price}
                              onChange={(e) =>
                                setEditingDealForm({
                                  ...editingDealForm,
                                  base_price: Number(e.target.value),
                                })
                              }
                              placeholder="Price Rs."
                              className="rounded-lg px-3 py-1.5 text-xs"
                            />
                            <input
                              value={editingDealForm.deal_badge}
                              onChange={(e) =>
                                setEditingDealForm({
                                  ...editingDealForm,
                                  deal_badge: e.target.value,
                                })
                              }
                              placeholder="Badge"
                              className="rounded-lg px-3 py-1.5 text-xs"
                            />
                          </div>
                          <textarea
                            rows={2}
                            value={editingDealForm.description}
                            onChange={(e) =>
                              setEditingDealForm({
                                ...editingDealForm,
                                description: e.target.value,
                              })
                            }
                            placeholder="Includes: 1x ... + 1x ..."
                            className="w-full rounded-lg px-3 py-1.5 text-xs"
                          />
                          <div className="flex gap-2">
                            <input
                              value={editingDealForm.image_url}
                              onChange={(e) =>
                                setEditingDealForm({
                                  ...editingDealForm,
                                  image_url: e.target.value,
                                })
                              }
                              placeholder="Image URL"
                              className="flex-1 rounded-lg px-2.5 py-1.5 text-xs"
                            />
                            <label className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-bold cursor-pointer">
                              <Upload className="h-3 w-3" />
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f)
                                    handleImageUpload(f, (url) =>
                                      setEditingDealForm((prev) => ({ ...prev, image_url: url }))
                                    );
                                }}
                              />
                            </label>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              const { error } = await supabase.rpc("staff_manage_product", {
                                p_staff_token: getStaffToken(),
                                p_action: "update",
                                p_id: d.id,
                                p_payload: {
                                  name: editingDealForm.name.trim(),
                                  base_price: Number(editingDealForm.base_price) || 0,
                                  deal_badge: editingDealForm.deal_badge.trim() || "COMBO DEAL",
                                  description: editingDealForm.description.trim(),
                                  image_url: editingDealForm.image_url.trim(),
                                },
                              });
                              if (error) showToast(error.message);
                              else {
                                showToast("Deal updated!");
                                setEditingDealId(null);
                                loadAll();
                              }
                            }}
                            className="w-full rounded-xl bg-gold py-2 text-xs font-extrabold text-zinc-950"
                          >
                            Update Deal
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                                {d.deal_badge || "DEAL"}
                              </span>
                              <span className="font-bold text-sm text-goldSoft">
                                {formatRs(d.base_price)}
                              </span>
                            </div>
                            <div className="font-bold text-sm text-white">{d.name}</div>
                            <div className="text-xs text-slate-400">{d.description}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingDealId(d.id);
                                setEditingDealForm({
                                  name: d.name,
                                  base_price: d.base_price,
                                  deal_badge: d.deal_badge || "COMBO DEAL",
                                  description: d.description || "",
                                  image_url: d.image_url || "",
                                });
                              }}
                              className="flex-1 rounded-xl bg-white/10 hover:bg-white/20 py-2 text-xs font-bold text-amber-200"
                            >
                              Edit Deal
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await supabase.rpc("staff_manage_product", {
                                  p_staff_token: getStaffToken(),
                                  p_action: "update",
                                  p_id: d.id,
                                  p_payload: { is_deal: false },
                                });
                                loadAll();
                              }}
                              className="rounded-xl bg-red-500/15 hover:bg-red-500/25 px-3 py-2 text-xs font-bold text-red-300"
                            >
                              Remove
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 4. TODAY'S LIVE DEALS */}
          {tab === "live_deals" && (
            <div className="glass-panel rounded-3xl p-6 space-y-5 max-w-4xl">
              <div>
                <h1 className="font-display text-2xl font-extrabold flex items-center gap-2">
                  <Flame className="h-6 w-6 text-amber-400" />
                  Today&apos;s Live Deals Builder
                </h1>
                <p className="text-xs text-slate-400 mt-1">
                  Dropdown se ek ya multiple dishes/bottles select kar ke quantities add karein, phir din aur total price set kar ke live karein.
                </p>
              </div>

              {/* Multi-Item Selector Row */}
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-3">
                <div className="flex flex-wrap gap-2.5">
                  <select
                    value={liveDealProductId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setLiveDealProductId(id);
                      const found = products.find((x) => x.id === id);
                      setLiveDealVar(found?.variations?.[0]?.label || "");
                    }}
                    className="flex-1 min-w-[220px] rounded-xl bg-zinc-900 border border-white/15 px-3.5 py-2.5 text-xs text-white"
                  >
                    <option value="">-- Select Dish, Cold Drink, or Deal --</option>
                    {categories.map((cat) => {
                      const catItems = products.filter((x) => x.category_id === cat.id);
                      if (catItems.length === 0) return null;
                      return (
                        <optgroup key={cat.id} label={cat.name}>
                          {catItems.map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.name} ({formatRs(x.base_price)})
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                    {products.filter((x) => !x.category_id || !categories.some((c) => c.id === x.category_id)).length > 0 && (
                      <optgroup label="All Other Items">
                        {products
                          .filter((x) => !x.category_id || !categories.some((c) => c.id === x.category_id))
                          .map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.name} ({formatRs(x.base_price)})
                            </option>
                          ))}
                      </optgroup>
                    )}
                  </select>

                  {(() => {
                    const pFound = products.find((x) => x.id === liveDealProductId);
                    if (!pFound?.variations?.length) return null;
                    return (
                      <select
                        value={liveDealVar}
                        onChange={(e) => setLiveDealVar(e.target.value)}
                        className="rounded-xl bg-zinc-900 border border-white/15 px-3 py-2.5 text-xs text-white"
                      >
                        {pFound.variations.map((v) => (
                          <option key={v.label} value={v.label}>
                            {v.label} ({formatRs(v.price)})
                          </option>
                        ))}
                      </select>
                    );
                  })()}

                  <input
                    type="number"
                    min={1}
                    value={liveDealQty}
                    onChange={(e) => setLiveDealQty(Math.max(1, Number(e.target.value) || 1))}
                    placeholder="Qty"
                    className="w-20 rounded-xl bg-white/10 border border-white/15 px-3 py-2.5 text-xs font-bold text-center"
                    title="Item Quantity"
                  />

                  <button
                    type="button"
                    onClick={addToLiveDealBundle}
                    className="rounded-xl bg-white/15 hover:bg-gold hover:text-zinc-950 px-4 py-2.5 text-xs font-extrabold transition"
                  >
                    + Add Item
                  </button>
                </div>

                {/* Selected Items List inside Today's Live Deal */}
                {liveDealBundle.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-white/10">
                    {liveDealBundle.map((b, idx) => (
                      <div
                        key={`${b.productId}-${b.variation}-${idx}`}
                        className="rounded-xl bg-white/[0.05] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-bold text-white truncate">
                          {b.name} {b.variation !== "Standard" ? `(${b.variation})` : ""} •{" "}
                          <span className="text-goldSoft">{formatRs(b.unitPrice)}</span>
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setLiveDealBundle((prev) =>
                                prev
                                  .map((it, i) => (i === idx ? { ...it, quantity: it.quantity - 1 } : it))
                                  .filter((it) => it.quantity > 0)
                              )
                            }
                            className="p-1 rounded bg-white/10"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-6 text-center font-bold">{b.quantity}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setLiveDealBundle((prev) =>
                                prev.map((it, i) => (i === idx ? { ...it, quantity: it.quantity + 1 } : it))
                              )
                            }
                            className="p-1 rounded bg-white/10"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setLiveDealBundle((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 rounded bg-red-500/15 text-red-300 ml-1"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Final Row: Deal Title (optional), Days, Total Price, Activate */}
                <div className="flex flex-wrap gap-2.5 pt-2 border-t border-white/10">
                  <input
                    value={liveDealTitle}
                    onChange={(e) => setLiveDealTitle(e.target.value)}
                    placeholder="Live Deal Title (Optional if 1 item)"
                    className="flex-1 min-w-[180px] rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                  />
                  <select
                    value={liveDealDays}
                    onChange={(e) => setLiveDealDays(Number(e.target.value))}
                    className="rounded-xl bg-zinc-900 border border-white/15 px-3.5 py-2.5 text-xs"
                  >
                    <option value={1}>1 Day (Today Only)</option>
                    <option value={2}>2 Days</option>
                    <option value={3}>3 Days</option>
                    <option value={7}>7 Days (1 Week)</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={liveDealPrice}
                    onChange={(e) => setLiveDealPrice(e.target.value)}
                    placeholder="Total Price Rs."
                    className="w-36 rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleActivateLiveDeal}
                    className="rounded-xl bg-gold hover:bg-amber-300 px-5 py-2.5 text-xs font-extrabold text-zinc-950"
                  >
                    Activate Live Deal
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {activeLiveDeals.map((ld) => {
                  const prod = products.find((p) => p.id === ld.product_id);
                  const expired = new Date(ld.expires_at).getTime() < Date.now();
                  return (
                    <div
                      key={ld.product_id}
                      className="rounded-2xl bg-white/[0.04] border border-white/10 px-4 py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-bold text-white">
                          {ld.quantity && ld.quantity > 1 ? `${ld.quantity}× ` : ""}
                          {prod?.name || "Removed Product"}
                          {ld.deal_price && ld.deal_price > 0 ? ` — ${formatRs(ld.deal_price)}` : ""}
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                          <Clock className="h-3 w-3" />
                          {ld.duration_days}d • Expires{" "}
                          {new Date(ld.expires_at).toLocaleDateString()}
                          {expired && (
                            <span className="text-red-300 font-bold">(Expired)</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {editingLiveDealId === ld.product_id ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <input
                              type="number"
                              value={editingLiveDealPrice}
                              onChange={(e) => setEditingLiveDealPrice(e.target.value)}
                              placeholder="Price Rs."
                              className="w-24 rounded px-2 py-1 text-xs"
                            />
                            <input
                              type="number"
                              min={1}
                              value={editingLiveDealQty}
                              onChange={(e) => setEditingLiveDealQty(Math.max(1, Number(e.target.value) || 1))}
                              className="w-14 rounded px-2 py-1 text-xs"
                            />
                            <select
                              value={editingLiveDealDays}
                              onChange={(e) => setEditingLiveDealDays(Number(e.target.value))}
                              className="rounded px-2 py-1 text-xs"
                            >
                              <option value={1}>1d</option>
                              <option value={2}>2d</option>
                              <option value={3}>3d</option>
                              <option value={7}>7d</option>
                            </select>
                            <button
                              type="button"
                              onClick={async () => {
                                const now = new Date();
                                const exp = new Date(
                                  now.getTime() + editingLiveDealDays * 24 * 60 * 60 * 1000
                                ).toISOString();
                                const nextLive = activeLiveDeals.map((item) =>
                                  item.product_id === ld.product_id
                                    ? {
                                        ...item,
                                        deal_price: Number(editingLiveDealPrice) || item.deal_price,
                                        quantity: editingLiveDealQty,
                                        duration_days: editingLiveDealDays,
                                        expires_at: exp,
                                      }
                                    : item
                                );
                                const updated: SiteSettings = {
                                  ...settings,
                                  sections: { ...settings.sections, live_deals: nextLive },
                                };
                                setSettings(updated);
                                await saveCmsSettings(updated);
                                setEditingLiveDealId(null);
                                showToast("Live Deal updated!");
                              }}
                              className="rounded-lg bg-gold px-2.5 py-1 text-xs font-bold text-zinc-950"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingLiveDealId(null)}
                              className="rounded-lg bg-white/10 px-2 py-1 text-xs"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingLiveDealId(ld.product_id);
                                setEditingLiveDealPrice(String(ld.deal_price || prod?.base_price || ""));
                                setEditingLiveDealQty(ld.quantity || 1);
                                setEditingLiveDealDays(ld.duration_days || 1);
                              }}
                              className="rounded-lg bg-white/10 px-3 py-1.5 font-bold text-amber-200"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveLiveDeal(ld.product_id)}
                              className="rounded-lg bg-red-500/20 px-3 py-1.5 font-bold text-red-300"
                            >
                              Remove
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
                {activeLiveDeals.length === 0 && (
                  <p className="text-xs text-slate-400 py-4 text-center">
                    Abhi koi Today&apos;s Live Deal active nahi hai.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* 5. STORY, OWNER & BRAND */}
          {tab === "media" && (
            <div className="glass-panel rounded-3xl p-6 space-y-5 max-w-3xl">
              <div className="flex items-center justify-between">
                <h1 className="font-display text-2xl font-extrabold">
                  Story, Owner &amp; Brand CMS
                </h1>
                <button
                  type="button"
                  onClick={() => saveCmsSettings()}
                  className="inline-flex items-center gap-2 rounded-xl bg-gold hover:bg-amber-300 px-5 py-2.5 text-xs font-extrabold text-zinc-950"
                >
                  <Save className="h-4 w-4" />
                  Save Changes
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  value={settings.hotel_name}
                  onChange={(e) =>
                    setSettings({ ...settings, hotel_name: e.target.value })
                  }
                  placeholder="Hotel Name"
                  className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                />
                <input
                  value={settings.location_label}
                  onChange={(e) =>
                    setSettings({ ...settings, location_label: e.target.value })
                  }
                  placeholder="Location Label"
                  className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {([
                  { id: "hero", label: "Hero & Slides" },
                  { id: "story", label: "Story & Owner" },
                  { id: "exterior", label: "Exterior & Location" },
                  { id: "videos", label: "Top Videos" },
                  { id: "reviews", label: "Reviews" },
                  { id: "faq", label: "FAQs" },
                  { id: "mission", label: "Mission & Vision" },
                ] as const).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setBrandSubTab(st.id)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                      brandSubTab === st.id
                        ? "!bg-amber-400 !text-zinc-950 shadow-sm"
                        : "!bg-zinc-800 !text-slate-100 hover:!bg-zinc-700 border border-white/10"
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              {/* Hero Fire Slideshow & Headline Editor */}
              {brandSubTab === "hero" && (
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-3">
                <div className="text-xs font-bold text-goldSoft uppercase tracking-wider">
                  Hero Slideshow Images &amp; Headline (Mobile + Desktop Identical)
                </div>
                <input
                  value={settings.sections.hero.headline}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sections: {
                        ...settings.sections,
                        hero: { ...settings.sections.hero, headline: e.target.value },
                      },
                    })
                  }
                  placeholder="Hero Headline (e.g. Authentic Peshawari Karahi, Served Hot.)"
                  className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                />
                <textarea
                  rows={2}
                  value={settings.sections.hero.subheadline}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sections: {
                        ...settings.sections,
                        hero: { ...settings.sections.hero, subheadline: e.target.value },
                      },
                    })
                  }
                  placeholder="Hero Subtitle"
                  className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                />
                <div className="flex flex-wrap gap-2 items-center pt-1">
                  <label className="inline-flex items-center gap-2 rounded-xl bg-gold hover:bg-amber-300 px-4 py-2 text-xs font-bold text-zinc-950 cursor-pointer">
                    <ImageIcon className="h-4 w-4" />
                    {uploadingHeroImg ? "Uploading..." : "Upload Hero Image"}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        try {
                          setUploadingHeroImg(true);
                          const url = await uploadToCloudinary(f);
                          const updated: SiteSettings = {
                            ...settings,
                            sections: {
                              ...settings.sections,
                              hero: {
                                ...settings.sections.hero,
                                images: [...settings.sections.hero.images, url],
                              },
                            },
                          };
                          setSettings(updated);
                          await saveCmsSettings(updated);
                        } catch (err: unknown) {
                          showToast(err instanceof Error ? err.message : "Image upload failed");
                        } finally {
                          setUploadingHeroImg(false);
                        }
                      }}
                    />
                  </label>
                  <input
                    value={newHeroImgUrl}
                    onChange={(e) => setNewHeroImgUrl(e.target.value)}
                    placeholder="Or paste Hero Image URL"
                    className="flex-1 min-w-[180px] rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newHeroImgUrl.trim()) return;
                      setSettings({
                        ...settings,
                        sections: {
                          ...settings.sections,
                          hero: {
                            ...settings.sections.hero,
                            images: [
                              ...settings.sections.hero.images,
                              newHeroImgUrl.trim(),
                            ],
                          },
                        },
                      });
                      setNewHeroImgUrl("");
                    }}
                    className="rounded-xl !bg-sky-600 hover:!bg-sky-700 px-4 py-2 text-xs font-extrabold !text-white"
                  >
                    Add URL
                  </button>
                </div>

                {settings.sections.hero.images.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2">
                    {settings.sections.hero.images.map((imgUrl, idx) => (
                      <div key={`${imgUrl}-${idx}`} className="relative rounded-xl overflow-hidden border border-white/15 h-24 bg-zinc-900">
                        <img src={imgUrl} alt={`Hero ${idx + 1}`} className="h-full w-full object-cover" />
                        <button
                          type="button"
                          onClick={() => {
                            const nextImgs = settings.sections.hero.images.filter((_, i) => i !== idx);
                            setSettings({
                              ...settings,
                              sections: {
                                ...settings.sections,
                                hero: { ...settings.sections.hero, images: nextImgs },
                              },
                            });
                          }}
                          className="absolute top-1.5 right-1.5 rounded-lg !bg-red-600 p-1 !text-white hover:!bg-red-500"
                          title="Remove Hero Image"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              )}

              {/* Story ("The Shinwari Fire") & Owner Profile */}
              {brandSubTab === "story" && (
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-3">
                <div className="text-xs font-bold text-goldSoft uppercase tracking-wider">
                  The Shinwari Fire Story &amp; Owner Profile
                </div>
                <input
                  value={settings.sections.about.title}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sections: {
                        ...settings.sections,
                        about: { ...settings.sections.about, title: e.target.value },
                      },
                    })
                  }
                  placeholder="Story Title (e.g. The Shinwari Fire)"
                  className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-xs"
                />
                <textarea
                  rows={3}
                  value={settings.sections.about.body}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sections: {
                        ...settings.sections,
                        about: { ...settings.sections.about, body: e.target.value },
                      },
                    })
                  }
                  placeholder="Story Description..."
                  className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-xs"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <input
                    value={settings.sections.owner?.name || ""}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        sections: {
                          ...settings.sections,
                          owner: { ...(settings.sections.owner || {}), name: e.target.value },
                        },
                      })
                    }
                    placeholder="Owner Name"
                    className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-xs"
                  />
                  <input
                    value={settings.sections.owner?.role || ""}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        sections: {
                          ...settings.sections,
                          owner: { ...(settings.sections.owner || {}), role: e.target.value },
                        },
                      })
                    }
                    placeholder="Owner Title (e.g. Founder & Host)"
                    className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-xs"
                  />
                </div>
                <textarea
                  rows={2}
                  value={settings.sections.owner?.bio || ""}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sections: {
                        ...settings.sections,
                        owner: { ...(settings.sections.owner || {}), bio: e.target.value },
                      },
                    })
                  }
                  placeholder="Owner Message / Bio..."
                  className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-xs"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-bold cursor-pointer">
                    <UserCheck className="h-4 w-4 text-goldSoft" />
                    {uploadingOwnerImg ? "Uploading Photo..." : "Upload Owner Photo"}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        try {
                          setUploadingOwnerImg(true);
                          const url = await uploadToCloudinary(f);
                          setSettings({
                            ...settings,
                            sections: {
                              ...settings.sections,
                              owner: { ...(settings.sections.owner || {}), image_url: url },
                            },
                          });
                          showToast("Owner photo uploaded — Save Changes dabayein!");
                        } catch (err: unknown) {
                          showToast(err instanceof Error ? err.message : "Photo upload failed");
                        } finally {
                          setUploadingOwnerImg(false);
                        }
                      }}
                    />
                  </label>
                  <input
                    value={settings.sections.owner?.image_url || ""}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        sections: {
                          ...settings.sections,
                          owner: { ...(settings.sections.owner || {}), image_url: e.target.value },
                        },
                      })
                    }
                    placeholder="Or Owner Photo URL"
                    className="flex-1 min-w-[180px] rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                  />
                  {settings.sections.owner?.image_url && (
                    <button
                      type="button"
                      onClick={() =>
                        setSettings({
                          ...settings,
                          sections: {
                            ...settings.sections,
                            owner: { ...(settings.sections.owner || {}), image_url: "" },
                          },
                        })
                      }
                      className="rounded-lg bg-red-500/15 px-3 py-2 text-xs font-bold text-red-300"
                    >
                      Clear Photo
                    </button>
                  )}
                </div>
              </div>

              )}

              {/* Hotel Exterior & Location Note */}
              {brandSubTab === "exterior" && (
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-3">
                <div className="text-xs font-bold text-goldSoft uppercase tracking-wider flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" />
                  Hotel Exterior Photo &amp; Location Showcase
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    value={settings.sections.exterior?.title || ""}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        sections: {
                          ...settings.sections,
                          exterior: { ...(settings.sections.exterior || {}), title: e.target.value },
                        },
                      })
                    }
                    placeholder="Exterior Title (e.g. Visit Shinwari Hotel)"
                    className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-xs"
                  />
                  <input
                    value={settings.sections.exterior?.location_note || ""}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        sections: {
                          ...settings.sections,
                          exterior: { ...(settings.sections.exterior || {}), location_note: e.target.value },
                        },
                      })
                    }
                    placeholder="Location Pin Label (e.g. Main GT Road, Rawalpindi)"
                    className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-xs"
                  />
                </div>
                <textarea
                  rows={2}
                  value={settings.sections.exterior?.description || ""}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sections: {
                        ...settings.sections,
                        exterior: { ...(settings.sections.exterior || {}), description: e.target.value },
                      },
                    })
                  }
                  placeholder="Hospitality & Exterior Description..."
                  className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-xs"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-bold cursor-pointer">
                    <ImageIcon className="h-4 w-4 text-goldSoft" />
                    {uploadingExteriorImg ? "Uploading Exterior..." : "Upload Exterior Photo"}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        try {
                          setUploadingExteriorImg(true);
                          const url = await uploadToCloudinary(f);
                          const updated: SiteSettings = {
                            ...settings,
                            sections: {
                              ...settings.sections,
                              exterior: { ...(settings.sections.exterior || {}), image_url: url },
                            },
                          };
                          setSettings(updated);
                          await saveCmsSettings(updated);
                          showToast("Exterior photo uploaded & live saved!");
                        } catch (err: unknown) {
                          showToast(err instanceof Error ? err.message : "Upload failed");
                        } finally {
                          setUploadingExteriorImg(false);
                        }
                      }}
                    />
                  </label>
                  <input
                    value={settings.sections.exterior?.image_url || ""}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        sections: {
                          ...settings.sections,
                          exterior: { ...(settings.sections.exterior || {}), image_url: e.target.value },
                        },
                      })
                    }
                    placeholder="Or Exterior Photo URL"
                    className="flex-1 min-w-[180px] rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              )}

              {/* Top Content Videos (9:16 Reels or 16:9 Widescreen) */}
              {brandSubTab === "videos" && (
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-goldSoft uppercase tracking-wider flex items-center gap-1.5">
                    <Video className="h-3.5 w-3.5" />
                    Top Content Videos (9:16 Reels / 16:9 Cinema)
                  </div>
                  <select
                    value={settings.sections.top_videos?.mode || "9:16"}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        sections: {
                          ...settings.sections,
                          top_videos: {
                            ...(settings.sections.top_videos || {}),
                            mode: e.target.value as "9:16" | "16:9",
                          },
                        },
                      })
                    }
                    className="rounded-lg bg-zinc-900 border border-white/15 px-3 py-1.5 text-xs font-bold"
                  >
                    <option value="9:16">9:16 Vertical Reels (4-Card Row)</option>
                    <option value="16:9">16:9 Single Widescreen Video</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    value={settings.sections.top_videos?.title || ""}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        sections: {
                          ...settings.sections,
                          top_videos: { ...(settings.sections.top_videos || {}), title: e.target.value },
                        },
                      })
                    }
                    placeholder="Section Title (e.g. Live From Our Charcoal Grill)"
                    className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-xs"
                  />
                  <input
                    value={settings.sections.top_videos?.subtitle || ""}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        sections: {
                          ...settings.sections,
                          top_videos: { ...(settings.sections.top_videos || {}), subtitle: e.target.value },
                        },
                      })
                    }
                    placeholder="Section Subtitle"
                    className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-xs"
                  />
                </div>

                {(settings.sections.top_videos?.mode || "9:16") === "16:9" ? (
                  <div className="space-y-2.5 pt-2 border-t border-white/10">
                    <input
                      value={settings.sections.top_videos?.widescreen_title || ""}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          sections: {
                            ...settings.sections,
                            top_videos: {
                              ...(settings.sections.top_videos || {}),
                              widescreen_title: e.target.value,
                            },
                          },
                        })
                      }
                      placeholder="16:9 Video Title"
                      className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-xs"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-2 rounded-xl bg-gold/20 border border-gold/40 hover:bg-gold/30 px-4 py-2 text-xs font-bold text-amber-200 cursor-pointer">
                        <Video className="h-4 w-4" />
                        {uploadingWidescreenVideo ? "Uploading 16:9..." : "Upload 16:9 Video"}
                        <input
                          type="file"
                          accept="video/*"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            try {
                              setUploadingWidescreenVideo(true);
                              const url = await uploadVideoToCloudinary(f);
                              setSettings({
                                ...settings,
                                sections: {
                                  ...settings.sections,
                                  top_videos: {
                                    ...(settings.sections.top_videos || {}),
                                    widescreen_url: url,
                                  },
                                },
                              });
                              showToast("16:9 video uploaded — Save Changes dabayein!");
                            } catch (err: unknown) {
                              showToast(err instanceof Error ? err.message : "Video upload failed");
                            } finally {
                              setUploadingWidescreenVideo(false);
                            }
                          }}
                        />
                      </label>
                      <input
                        value={settings.sections.top_videos?.widescreen_url || ""}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            sections: {
                              ...settings.sections,
                              top_videos: {
                                ...(settings.sections.top_videos || {}),
                                widescreen_url: e.target.value,
                              },
                            },
                          })
                        }
                        placeholder="Or 16:9 MP4 Video URL"
                        className="flex-1 min-w-[180px] rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5 pt-2 border-t border-white/10">
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={newReelLabel}
                        onChange={(e) => setNewReelLabel(e.target.value)}
                        className="rounded-xl bg-zinc-900 border border-white/15 px-3 py-2 text-xs font-bold"
                      >
                        <option value="VLOG">VLOG</option>
                        <option value="REEL">REEL</option>
                        <option value="PLATTER">PLATTER</option>
                        <option value="HIGHLIGHT">HIGHLIGHT</option>
                      </select>
                      <input
                        value={newReelCaption}
                        onChange={(e) => setNewReelCaption(e.target.value)}
                        placeholder="Short Caption (Optional)"
                        className="w-40 rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                      />
                      <label className="inline-flex items-center gap-1.5 rounded-xl bg-gold/20 border border-gold/40 hover:bg-gold/30 px-3.5 py-2 text-xs font-bold text-amber-200 cursor-pointer">
                        <Video className="h-3.5 w-3.5" />
                        {uploadingReelVideo ? "Uploading Reel..." : "Upload 9:16 Reel"}
                        <input
                          type="file"
                          accept="video/*"
                          className="hidden"
                          onChange={async (e) => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            try {
                              setUploadingReelVideo(true);
                              const url = await uploadVideoToCloudinary(f);
                              const existing = settings.sections.top_videos?.reels || [];
                              setSettings({
                                ...settings,
                                sections: {
                                  ...settings.sections,
                                  top_videos: {
                                    ...(settings.sections.top_videos || {}),
                                    reels: [
                                      ...existing,
                                      { url, label: newReelLabel, caption: newReelCaption.trim() || undefined },
                                    ],
                                  },
                                },
                              });
                              setNewReelCaption("");
                              showToast("9:16 Reel added — Save Changes dabayein!");
                            } catch (err: unknown) {
                              showToast(err instanceof Error ? err.message : "Reel upload failed");
                            } finally {
                              setUploadingReelVideo(false);
                            }
                          }}
                        />
                      </label>
                      <input
                        value={newReelUrl}
                        onChange={(e) => setNewReelUrl(e.target.value)}
                        placeholder="Or paste Reel MP4 URL"
                        className="flex-1 min-w-[140px] rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newReelUrl.trim()) return;
                          const existing = settings.sections.top_videos?.reels || [];
                          setSettings({
                            ...settings,
                            sections: {
                              ...settings.sections,
                              top_videos: {
                                ...(settings.sections.top_videos || {}),
                                reels: [
                                  ...existing,
                                  {
                                    url: newReelUrl.trim(),
                                    label: newReelLabel,
                                    caption: newReelCaption.trim() || undefined,
                                  },
                                ],
                              },
                            },
                          });
                          setNewReelUrl("");
                          setNewReelCaption("");
                        }}
                        className="rounded-xl bg-gold px-3.5 py-2 text-xs font-extrabold text-zinc-950"
                      >
                        + Add
                      </button>
                    </div>

                    {(settings.sections.top_videos?.reels || []).length > 0 && (
                      <div className="space-y-1.5">
                        {(settings.sections.top_videos?.reels || []).map((r, idx) => (
                          <div
                            key={`${r.url}-${idx}`}
                            className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.05] px-3 py-2 text-xs"
                          >
                            <div className="truncate">
                              <span className="font-extrabold text-amber-300 mr-2">[{r.label}]</span>
                              <span className="text-slate-300">{r.caption || r.url}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const next = (settings.sections.top_videos?.reels || []).filter(
                                  (_, i) => i !== idx
                                );
                                setSettings({
                                  ...settings,
                                  sections: {
                                    ...settings.sections,
                                    top_videos: { ...(settings.sections.top_videos || {}), reels: next },
                                  },
                                });
                              }}
                              className="p-1 rounded bg-red-500/20 text-red-300 shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              )}

              {/* Trusted By & Google Reviews */}
              {brandSubTab === "reviews" && (
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-goldSoft uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Trusted By &amp; Google Reviews
                  </div>
                  <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.sections.reviews?.enabled !== false}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          sections: {
                            ...settings.sections,
                            reviews: { ...(settings.sections.reviews || {}), enabled: e.target.checked },
                          },
                        })
                      }
                    />
                    Show Section
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    value={settings.sections.reviews?.rating_score || ""}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        sections: {
                          ...settings.sections,
                          reviews: { ...(settings.sections.reviews || {}), rating_score: e.target.value },
                        },
                      })
                    }
                    placeholder="Rating Score (e.g. 4.9 / 5.0)"
                    className="rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                  />
                  <input
                    value={settings.sections.reviews?.total_reviews || ""}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        sections: {
                          ...settings.sections,
                          reviews: { ...(settings.sections.reviews || {}), total_reviews: e.target.value },
                        },
                      })
                    }
                    placeholder="Count Label (e.g. 1,200+ Guests)"
                    className="rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                  />
                  <input
                    value={settings.sections.reviews?.google_review_url || ""}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        sections: {
                          ...settings.sections,
                          reviews: { ...(settings.sections.reviews || {}), google_review_url: e.target.value },
                        },
                      })
                    }
                    placeholder="Google Reviews URL"
                    className="rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-white/10">
                  <input
                    value={newReviewAuthor}
                    onChange={(e) => setNewReviewAuthor(e.target.value)}
                    placeholder="Guest Name"
                    className="rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                  />
                  <select
                    value={newReviewRating}
                    onChange={(e) => setNewReviewRating(Number(e.target.value))}
                    className="rounded-xl bg-zinc-900 border border-white/15 px-3 py-2 text-xs"
                  >
                    <option value={5}>5 Stars</option>
                    <option value={4}>4 Stars</option>
                    <option value={3}>3 Stars</option>
                  </select>
                  <input
                    value={newReviewText}
                    onChange={(e) => setNewReviewText(e.target.value)}
                    placeholder="Review Text..."
                    className="sm:col-span-2 rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!newReviewAuthor.trim() || !newReviewText.trim()) return;
                    const existing = settings.sections.reviews?.items || [];
                    setSettings({
                      ...settings,
                      sections: {
                        ...settings.sections,
                        reviews: {
                          ...(settings.sections.reviews || {}),
                          items: [
                            ...existing,
                            {
                              author: newReviewAuthor.trim(),
                              rating: newReviewRating,
                              text: newReviewText.trim(),
                              date: "Verified Guest",
                            },
                          ],
                        },
                      },
                    });
                    setNewReviewAuthor("");
                    setNewReviewText("");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-gold hover:text-zinc-950 px-3.5 py-2 text-xs font-extrabold transition"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Review
                </button>

                {(settings.sections.reviews?.items || []).length > 0 && (
                  <div className="space-y-1.5">
                    {(settings.sections.reviews?.items || []).map((rev, idx) => (
                      <div
                        key={`${rev.author}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.05] px-3 py-2 text-xs"
                      >
                        <div className="truncate">
                          <span className="font-bold text-white">{rev.author}</span> ({rev.rating}★) —{" "}
                          <span className="text-slate-400">{rev.text}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const next = (settings.sections.reviews?.items || []).filter(
                              (_, i) => i !== idx
                            );
                            setSettings({
                              ...settings,
                              sections: {
                                ...settings.sections,
                                reviews: { ...(settings.sections.reviews || {}), items: next },
                              },
                            });
                          }}
                          className="p-1 rounded bg-red-500/20 text-red-300 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              )}

              {/* FAQs Editor */}
              {brandSubTab === "faq" && (
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-3">
                <div className="text-xs font-bold text-goldSoft uppercase tracking-wider">
                  Frequently Asked Questions (FAQs)
                </div>
                <div className="grid grid-cols-1 gap-2">
                  <input
                    value={newFaqQ}
                    onChange={(e) => setNewFaqQ(e.target.value)}
                    placeholder="Question (e.g. Is all mutton 100% Halal?)"
                    className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-xs"
                  />
                  <textarea
                    rows={2}
                    value={newFaqA}
                    onChange={(e) => setNewFaqA(e.target.value)}
                    placeholder="Answer..."
                    className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newFaqQ.trim() || !newFaqA.trim()) return;
                      const existing = settings.sections.faqs || [];
                      setSettings({
                        ...settings,
                        sections: {
                          ...settings.sections,
                          faqs: [...existing, { question: newFaqQ.trim(), answer: newFaqA.trim() }],
                        },
                      });
                      setNewFaqQ("");
                      setNewFaqA("");
                    }}
                    className="w-fit inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-gold hover:text-zinc-950 px-3.5 py-2 text-xs font-extrabold transition"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add FAQ
                  </button>
                </div>

                {(settings.sections.faqs || []).length > 0 && (
                  <div className="space-y-1.5">
                    {(settings.sections.faqs || []).map((f, idx) => (
                      <div
                        key={`${f.question}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.05] px-3 py-2 text-xs"
                      >
                        <div className="truncate">
                          <span className="font-bold text-white">{f.question}</span> —{" "}
                          <span className="text-slate-400">{f.answer}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const next = (settings.sections.faqs || []).filter((_, i) => i !== idx);
                            setSettings({
                              ...settings,
                              sections: { ...settings.sections, faqs: next },
                            });
                          }}
                          className="p-1 rounded bg-red-500/20 text-red-300 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              )}

              {/* Mission & Vision */}
              {brandSubTab === "mission" && (
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-3">
                <div className="text-xs font-bold text-goldSoft uppercase tracking-wider">
                  Mission &amp; Vision (/about#mission-vision)
                </div>
                <textarea
                  rows={2}
                  value={settings.sections.mission || ""}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sections: { ...settings.sections, mission: e.target.value },
                    })
                  }
                  placeholder="Our Mission..."
                  className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-xs"
                />
                <textarea
                  rows={2}
                  value={settings.sections.vision || ""}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sections: { ...settings.sections, vision: e.target.value },
                    })
                  }
                  placeholder="Our Vision..."
                  className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2 text-xs"
                />
              </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <input
                  value={navCfg.menu_label || "Menu"}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sections: {
                        ...settings.sections,
                        navbar: { ...navCfg, menu_label: e.target.value },
                      },
                    })
                  }
                  placeholder="Nav: Menu"
                  className="rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                />
                <input
                  value={navCfg.deals_label || "Deals"}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sections: {
                        ...settings.sections,
                        navbar: { ...navCfg, deals_label: e.target.value },
                      },
                    })
                  }
                  placeholder="Nav: Deals"
                  className="rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                />
                <input
                  value={navCfg.track_label || "Track"}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      sections: {
                        ...settings.sections,
                        navbar: { ...navCfg, track_label: e.target.value },
                      },
                    })
                  }
                  placeholder="Nav: Track"
                  className="rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs"
                />
              </div>
            </div>
          )}

          {/* 6. SLA & DELIVERY RULES (STRUCTURED TABLE VIEW) */}
          {tab === "sla" && (
            <div className="max-w-4xl">
              <div className="bg-white border border-[#c3c4c7] rounded-sm shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#dcdcde] flex flex-wrap items-center justify-between gap-3 bg-[#f6f7f7]">
                  <div>
                    <h1 className="text-base font-bold text-[#1d2327]">
                      {sla.promised_minutes}-Min SLA &amp; Delivery Fees
                    </h1>
                    <p className="text-xs text-[#646970]">
                      Manage on-time guarantee rules, delivery radius, and fee thresholds in one place.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await saveSlaSettings();
                      await saveCmsSettings();
                    }}
                    className="inline-flex items-center gap-1.5 rounded bg-[#2271b1] hover:bg-[#135e96] px-4 py-1.5 text-xs font-bold text-white"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Rules
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#f6f7f7] border-b border-[#dcdcde] text-[#1d2327]">
                        <th className="px-5 py-2.5 font-semibold w-56">Rule / Setting</th>
                        <th className="px-5 py-2.5 font-semibold w-72">Value / Control</th>
                        <th className="px-5 py-2.5 font-semibold">Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#dcdcde] text-[#1d2327]">
                      <tr className="hover:bg-[#f9f9f9]">
                        <td className="px-5 py-3 font-semibold">On-Time Guarantee</td>
                        <td className="px-5 py-3">
                          <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                            <input
                              type="checkbox"
                              checked={sla.guarantee_enabled}
                              onChange={(e) => {
                                const updated = { ...sla, guarantee_enabled: e.target.checked };
                                setSla(updated);
                                saveSlaSettings(updated);
                              }}
                              className="h-4 w-4 accent-[#2271b1]"
                            />
                            <span className={sla.guarantee_enabled ? "text-emerald-700" : "text-amber-700"}>
                              {sla.guarantee_enabled ? "ACTIVE (Live)" : "PAUSED"}
                            </span>
                          </label>
                        </td>
                        <td className="px-5 py-3 text-[#646970]">
                          Applies live timer guarantee across orders and tracking.
                        </td>
                      </tr>
                      <tr className="hover:bg-[#f9f9f9]">
                        <td className="px-5 py-3 font-semibold">Guarantee Pause Banner</td>
                        <td className="px-5 py-3">
                          <input
                            value={sla.off_banner_message}
                            onChange={(e) =>
                              setSla({ ...sla, off_banner_message: e.target.value })
                            }
                            placeholder="e.g. Heavy Rain / Peak Rush"
                            className="w-full rounded border border-[#c3c4c7] bg-white px-3 py-1.5 text-xs focus:outline-none focus:border-[#2271b1]"
                          />
                        </td>
                        <td className="px-5 py-3 text-[#646970]">
                          Displayed when guarantee is paused.
                        </td>
                      </tr>
                      <tr className="hover:bg-[#f9f9f9]">
                        <td className="px-5 py-3 font-semibold">Promised Minutes</td>
                        <td className="px-5 py-3">
                          <input
                            type="number"
                            value={sla.promised_minutes}
                            onChange={(e) =>
                              setSla({ ...sla, promised_minutes: Number(e.target.value) })
                            }
                            className="w-32 rounded border border-[#c3c4c7] bg-white px-3 py-1.5 text-xs font-bold focus:outline-none focus:border-[#2271b1]"
                          />
                        </td>
                        <td className="px-5 py-3 text-[#646970]">
                          Auto-syncs with Homepage Stat #1 and live countdown rings.
                        </td>
                      </tr>
                      <tr className="hover:bg-[#f9f9f9]">
                        <td className="px-5 py-3 font-semibold">Max Radius (km)</td>
                        <td className="px-5 py-3">
                          <input
                            type="number"
                            value={sla.max_radius_km}
                            onChange={(e) =>
                              setSla({ ...sla, max_radius_km: Number(e.target.value) })
                            }
                            className="w-32 rounded border border-[#c3c4c7] bg-white px-3 py-1.5 text-xs font-bold focus:outline-none focus:border-[#2271b1]"
                          />
                        </td>
                        <td className="px-5 py-3 text-[#646970]">
                          Maximum delivery distance from kitchen.
                        </td>
                      </tr>
                      <tr className="hover:bg-[#f9f9f9]">
                        <td className="px-5 py-3 font-semibold">Charge Delivery Fee</td>
                        <td className="px-5 py-3">
                          <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                            <input
                              type="checkbox"
                              checked={settings.sections.delivery_fee_enabled === true}
                              onChange={(e) =>
                                setSettings({
                                  ...settings,
                                  sections: {
                                    ...settings.sections,
                                    delivery_fee_enabled: e.target.checked,
                                  },
                                })
                              }
                              className="h-4 w-4 accent-[#2271b1]"
                            />
                            <span className={settings.sections.delivery_fee_enabled ? "text-[#1d2327]" : "text-emerald-700"}>
                              {settings.sections.delivery_fee_enabled ? "Fee Enabled" : "Free Delivery (Default)"}
                            </span>
                          </label>
                        </td>
                        <td className="px-5 py-3 text-[#646970]">
                          Turn ON to apply Base Fee below minimum free threshold.
                        </td>
                      </tr>
                      <tr className="hover:bg-[#f9f9f9]">
                        <td className="px-5 py-3 font-semibold">Delivery Base Fee (Rs.)</td>
                        <td className="px-5 py-3">
                          <input
                            type="number"
                            value={settings.delivery_base_fee}
                            onChange={(e) =>
                              setSettings({
                                ...settings,
                                delivery_base_fee: Number(e.target.value),
                              })
                            }
                            className="w-32 rounded border border-[#c3c4c7] bg-white px-3 py-1.5 text-xs font-bold focus:outline-none focus:border-[#2271b1]"
                          />
                        </td>
                        <td className="px-5 py-3 text-[#646970]">
                          Charged when fee toggle is ON.
                        </td>
                      </tr>
                      <tr className="hover:bg-[#f9f9f9]">
                        <td className="px-5 py-3 font-semibold">Free Delivery Above (Rs.)</td>
                        <td className="px-5 py-3">
                          <input
                            type="number"
                            value={settings.free_delivery_above}
                            onChange={(e) =>
                              setSettings({
                                ...settings,
                                free_delivery_above: Number(e.target.value),
                              })
                            }
                            className="w-32 rounded border border-[#c3c4c7] bg-white px-3 py-1.5 text-xs font-bold focus:outline-none focus:border-[#2271b1]"
                          />
                        </td>
                        <td className="px-5 py-3 text-[#646970]">
                          Orders equal to or above this amount get free delivery.
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 7. LOCATION, MAP & FOOTER */}
          {tab === "footer" && (
            <div className="glass-panel rounded-3xl p-6 space-y-4 max-w-2xl">
              <div className="flex items-center justify-between">
                <h1 className="font-display text-2xl font-extrabold">
                  Location, Map &amp; Footer
                </h1>
                <button
                  type="button"
                  onClick={() => saveCmsSettings()}
                  className="inline-flex items-center gap-2 rounded-xl bg-gold px-5 py-2.5 text-xs font-extrabold text-zinc-950"
                >
                  <Save className="h-4 w-4" />
                  Save Footer
                </button>
              </div>

              <input
                value={settings.phone_number}
                onChange={(e) =>
                  setSettings({ ...settings, phone_number: e.target.value })
                }
                placeholder="Phone Number"
                className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
              />
              <input
                value={footerCfg.whatsapp_number || ""}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    sections: {
                      ...settings.sections,
                      footer: { ...footerCfg, whatsapp_number: e.target.value },
                    },
                  })
                }
                placeholder="WhatsApp Number"
                className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
              />
              <input
                value={footerCfg.map_link || ""}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    sections: {
                      ...settings.sections,
                      footer: { ...footerCfg, map_link: e.target.value },
                    },
                  })
                }
                placeholder="Google Maps Link"
                className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
              />
              <input
                value={footerCfg.hours_label || ""}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    sections: {
                      ...settings.sections,
                      footer: { ...footerCfg, hours_label: e.target.value },
                    },
                  })
                }
                placeholder="Opening Hours (e.g. 12:00 PM - 2:00 AM)"
                className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
              />
            </div>
          )}

          {/* 8. STAFF, PASSWORDS & RIDERS */}
          {tab === "riders" && (
            <div className="space-y-6">
              <div className="glass-panel rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold flex items-center gap-2">
                      <KeyRound className="h-5 w-5 text-goldSoft" />
                      Receptionist Login &amp; Admin Passcode
                    </h2>
                    <p className="text-xs text-slate-400">
                      Ek hi Receptionist account hai. Receptionist apni Login ID aur Password se /control par login karega, aur Admin Controls sirf Admin Passcode se unlock honge.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => saveCmsSettings()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-gold hover:bg-amber-300 px-4 py-2 text-xs font-extrabold text-zinc-950"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Credentials
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-300">
                      Receptionist Login ID
                    </label>
                    <input
                      type="text"
                      value={staffCreds.reception_login_id}
                      onChange={(e) =>
                        setStaffCreds({ ...staffCreds, reception_login_id: e.target.value })
                      }
                      placeholder="Receptionist Login ID"
                      className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-300">
                      Receptionist OTP Gmail
                    </label>
                    <input
                      type="email"
                      value={staffCreds.reception_email}
                      onChange={(e) =>
                        setStaffCreds({ ...staffCreds, reception_email: e.target.value })
                      }
                      placeholder="e.g. owner@gmail.com"
                      className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-300">
                      New Receptionist Password
                    </label>
                    <div className="relative">
                      <input
                        type={showCredRecPw ? "text" : "password"}
                        value={staffCreds.reception_passcode}
                        onChange={(e) =>
                          setStaffCreds({ ...staffCreds, reception_passcode: e.target.value })
                        }
                        placeholder="Leave blank to keep current"
                        className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 pr-9 py-2.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCredRecPw((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                      >
                        {showCredRecPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-300">
                      Optional Legacy Passcode (Unused)
                    </label>
                    <div className="relative">
                      <input
                        type={showCredAdminPw ? "text" : "password"}
                        value={staffCreds.admin_passcode}
                        onChange={(e) =>
                          setStaffCreds({ ...staffCreds, admin_passcode: e.target.value })
                        }
                        placeholder="Leave blank to keep current"
                        className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 pr-9 py-2.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCredAdminPw((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                      >
                        {showCredAdminPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6 items-start">
              <form
                onSubmit={handleAddRider}
                className="glass-panel rounded-3xl p-5 space-y-3.5"
              >
                <h2 className="font-display text-lg font-bold">Add Delivery Rider</h2>
                <input
                  required
                  value={riderForm.name}
                  onChange={(e) => setRiderForm({ ...riderForm, name: e.target.value })}
                  placeholder="Rider Name"
                  className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                />
                <input
                  required
                  value={riderForm.phone}
                  onChange={(e) => setRiderForm({ ...riderForm, phone: e.target.value })}
                  placeholder="Phone Number"
                  className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                />
                <input
                  value={riderForm.login_id}
                  onChange={(e) =>
                    setRiderForm({ ...riderForm, login_id: e.target.value })
                  }
                  placeholder="Rider Login ID (optional)"
                  className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                />
                <input
                  type="email"
                  required
                  value={riderForm.email}
                  onChange={(e) =>
                    setRiderForm({ ...riderForm, email: e.target.value })
                  }
                  placeholder="Rider Gmail (for Login & Reset OTP)"
                  className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs"
                />
                <div className="relative">
                  <input
                    required
                    type={showRiderPinInput ? "text" : "password"}
                    value={riderForm.pin_code}
                    onChange={(e) =>
                      setRiderForm({ ...riderForm, pin_code: e.target.value })
                    }
                    placeholder="4-Digit Rider PIN"
                    className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 pr-9 py-2.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRiderPinInput((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
                  >
                    {showRiderPinInput ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-xl bg-gold py-2.5 text-xs font-extrabold text-zinc-950"
                >
                  Save Rider
                </button>
              </form>

              <div className="glass-panel rounded-3xl p-5 space-y-3">
                <h2 className="font-display text-lg font-bold">
                  Active Riders ({riders.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {riders.map((r) => {
                    const riderOrders = orders.filter((o) => o.rider_id === r.id);
                    const riderDeliveredCount = riderOrders.filter(
                      (o) => o.status === "delivered"
                    ).length;
                    const riderLateOrders = riderOrders.filter((o) =>
                      isOrderPastSlaDeadline(o)
                    );
                    const riderLateCount = riderLateOrders.length;
                    const riderLatePaidCount = riderLateOrders.filter((o) => {
                      const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
                      return inv?.billing_status === "paid";
                    }).length;
                    return (
                    <div
                      key={r.id}
                      className="rounded-2xl bg-white/[0.04] border border-white/10 p-3.5 flex items-center justify-between text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-white">{r.name}</div>
                        <div className="text-slate-400">
                          {r.phone} • PIN: {r.pin_code}
                        </div>
                        {(r.email || r.login_id) && (
                          <div className="text-[10px] text-slate-400 truncate mt-0.5">
                            {r.login_id ? `ID: ${r.login_id}` : ""}
                            {r.login_id && r.email ? " • " : ""}
                            {r.email ? r.email : ""}
                          </div>
                        )}
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                          <span className="rounded-full bg-white/10 px-2 py-0.5 text-slate-300">
                            Delivered: {riderDeliveredCount}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 ${
                              riderLateCount > 0
                                ? "bg-red-500/20 text-red-300"
                                : "bg-emerald-500/20 text-emerald-300"
                            }`}
                          >
                            Late: {riderLateCount} {riderLateCount === 1 ? "time" : "times"}
                          </span>
                          {riderLatePaidCount > 0 && (
                            <span className="rounded-full bg-amber-500/20 text-amber-300 px-2 py-0.5">
                              Late But Paid: {riderLatePaidCount}
                            </span>
                          )}
                        </div>
                        {editingPinId === r.id && (
                          <div className="mt-2 flex items-center gap-1.5">
                            <input
                              value={editingPinVal}
                              onChange={(e) => setEditingPinVal(e.target.value)}
                              placeholder="New PIN"
                              className="w-24 rounded-lg bg-white/10 border border-white/20 px-2 py-1 text-xs"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                if (!editingPinVal.trim()) return;
                                await supabase.rpc("staff_manage_rider", {
                                  p_staff_token: getStaffToken(),
                                  p_action: "update",
                                  p_id: r.id,
                                  p_payload: { pin_code: editingPinVal.trim() },
                                });
                                setEditingPinId(null);
                                setEditingPinVal("");
                                broadcastOrderPulse("order_updated");
                                showToast("Rider PIN updated!");
                                loadAll();
                              }}
                              className="rounded-lg bg-gold px-2.5 py-1 text-[11px] font-bold text-zinc-950"
                            >
                              Save
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPinId(editingPinId === r.id ? null : r.id);
                            setEditingPinVal(r.pin_code || "");
                          }}
                          className="rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] font-bold text-amber-200"
                        >
                          PIN
                        </button>
                        <button
                          type="button"
                          title="Edit Rider"
                          onClick={() =>
                            setEditingRiderModal({
                              id: r.id,
                              name: r.name,
                              phone: r.phone,
                              login_id: r.login_id || "",
                              email: r.email || "",
                              pin_code: r.pin_code || "",
                            })
                          }
                          className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200 mr-1"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await supabase.rpc("staff_manage_rider", { p_staff_token: getStaffToken(), p_action: "delete", p_id: r.id });
                            loadAll();
                          }}
                          className="p-1.5 rounded-lg bg-red-500/15 text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    );
                  })}
                </div>
              </div>
              </div>
            </div>
          )}
          {/* COMPLAINTS & FEEDBACK TAB */}
          {tab === "complaints" && isAdminUnlocked && (
            <div className="space-y-4">
              <div className="glass-panel rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-extrabold">
                    Customer Complaints &amp; Feedback
                  </h2>
                  <p className="text-xs text-slate-400">
                    Website footer ke Complaints Desk se aane wali saari complaints aur feedback yahan show hoti hain.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs font-bold">
                  <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-3 py-1 text-amber-300">
                    Open: {complaints.filter((c) => c.status !== "resolved").length}
                  </span>
                  <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-1 text-emerald-300">
                    Resolved: {complaints.filter((c) => c.status === "resolved").length}
                  </span>
                </div>
              </div>

              {complaintsTableMissing && (
                <div className="rounded-2xl bg-amber-500/15 border border-amber-400/40 p-4 space-y-2 text-xs">
                  <div className="font-bold text-amber-200">
                    Supabase mein `complaints` table abhi create nahi hua (filhal browser fallback show ho raha hai). Live sync ke liye yeh SQL Supabase SQL Editor mein run karein:
                  </div>
                  <pre className="rounded-xl bg-black/50 p-3 text-[11px] text-amber-100 overflow-x-auto select-all">{`CREATE TABLE IF NOT EXISTS public.complaints (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  ticket_id text NOT NULL,
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  order_number text,
  message text NOT NULL,
  status text DEFAULT 'open',
  created_at timestamptz DEFAULT now()
);
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow public insert complaints" ON public.complaints FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Allow staff manage complaints" ON public.complaints FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);`}</pre>
                </div>
              )}

              {complaints.length === 0 ? (
                <div className="glass-panel rounded-3xl p-8 text-center text-xs text-slate-400">
                  Abhi tak koi complaint ya feedback receive nahi hui.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {complaints.map((c) => {
                    const waNum = (c.customer_phone || "").replace(/[^0-9]/g, "");
                    const waLink = waNum
                      ? `https://wa.me/${waNum.startsWith("0") ? "92" + waNum.slice(1) : waNum}?text=${encodeURIComponent(
                          `Assalam-o-Alaikum ${c.customer_name}, Shinwari Hotel Management ki taraf se aapki complaint (${c.ticket_id}) ke silsile mein rabta kar rahe hain.`
                        )}`
                      : undefined;
                    return (
                      <div
                        key={c.id}
                        className="glass-panel rounded-3xl p-5 space-y-3 border border-white/10"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="rounded-full bg-gold/20 border border-gold/40 px-2.5 py-0.5 text-[11px] font-extrabold text-goldSoft">
                                {c.ticket_id}
                              </span>
                              {c.order_number && (
                                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-slate-200">
                                  Order #{c.order_number}
                                </span>
                              )}
                            </div>
                            <h3 className="font-bold text-sm mt-1.5">{c.customer_name}</h3>
                            <div className="text-[11px] text-slate-400">
                              {c.customer_phone} • {new Date(c.created_at).toLocaleString()}
                            </div>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                              c.status === "resolved"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-red-500/20 text-red-300"
                            }`}
                          >
                            {c.status || "open"}
                          </span>
                        </div>

                        <p className="rounded-2xl bg-black/25 border border-white/10 p-3 text-xs text-slate-200 leading-relaxed">
                          {c.message}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {waLink && (
                            <a
                              href={waLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/35 px-3 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/30"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              WhatsApp Reply
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              const nextStatus = c.status === "resolved" ? "open" : "resolved";
                              if (!complaintsTableMissing) {
                                await supabase.rpc("staff_manage_complaint", {
                                  p_staff_token: getStaffToken(),
                                  p_action: "update",
                                  p_id: c.id,
                                  p_payload: { status: nextStatus },
                                });
                              }
                              setComplaints((prev) =>
                                prev.map((item) =>
                                  item.id === c.id ? { ...item, status: nextStatus } : item
                                )
                              );
                            }}
                            className="rounded-xl bg-white/10 hover:bg-white/20 px-3 py-1.5 text-[11px] font-bold"
                          >
                            {c.status === "resolved" ? "Reopen" : "Mark Resolved"}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!complaintsTableMissing) {
                                await supabase.rpc("staff_manage_complaint", { p_staff_token: getStaffToken(), p_action: "delete", p_id: c.id });
                              }
                              setComplaints((prev) => prev.filter((item) => item.id !== c.id));
                            }}
                            className="ml-auto p-1.5 rounded-xl bg-red-500/15 text-red-300 hover:bg-red-500/25"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

        </main>
      </div>

      {/* 80mm Thermal POS Receipt Print Area */}
      {printData && (() => {
        const inv = Array.isArray(printData.order.invoices)
          ? printData.order.invoices[0]
          : printData.order.invoices;
        const items = inv?.items_snapshot || [];
        const subtotalAmt = Number(inv?.subtotal || 0);
        const delFee = Number(inv?.delivery_fee || 0);
        const taxAmt = Number(inv?.tax_amount || 0);
        const grandAmt = Number(inv?.grand_total || 0);
        const printedAt = new Date(
          printData.order.ordered_at || Date.now()
        ).toLocaleString("en-PK", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        });
        const isKot = printData.mode === "kot";

        return (
          <div id="thermal-print-area" className="hidden print:block">
            <div style={{ textAlign: "center", borderBottom: "1px dashed #000", paddingBottom: "6px", marginBottom: "6px" }}>
              <div style={{ fontSize: "14px", fontWeight: 900, letterSpacing: "0.5px" }}>
                {settings.hotel_name.toUpperCase()}
              </div>
              <div style={{ fontSize: "10px" }}>{settings.location_label}</div>
              <div style={{ fontSize: "10px" }}>Tel: {settings.phone_number}</div>
              <div
                style={{
                  marginTop: "5px",
                  fontSize: "11px",
                  fontWeight: 900,
                  borderTop: "1px solid #000",
                  borderBottom: "1px solid #000",
                  padding: "2px 0",
                }}
              >
                {isKot ? "*** KITCHEN ORDER TICKET ***" : "*** CUSTOMER BILL / INVOICE ***"}
              </div>
            </div>

            <div style={{ fontSize: "10.5px", lineHeight: 1.4, marginBottom: "6px", borderBottom: "1px dashed #000", paddingBottom: "6px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 900, fontSize: "12px" }}>
                <span>Order #{printData.order.order_number}</span>
                <span>{printData.order.order_type.replace(/_/g, " ").toUpperCase()}</span>
              </div>
              <div>Date: {printedAt}</div>
              {inv?.invoice_number && !isKot && <div>Inv#: {inv.invoice_number}</div>}
              <div>Cust: {printData.order.customer_name}</div>
              <div>Ph:   {printData.order.customer_phone}</div>
              {printData.order.order_type === "delivery" && printData.order.delivery_address && (
                <div style={{ wordBreak: "break-word" }}>Addr: {printData.order.delivery_address}</div>
              )}
              {printData.order.cooking_notes && (
                <div style={{ marginTop: "3px", fontWeight: 900, border: "1px solid #000", padding: "2px 4px" }}>
                  NOTE: {printData.order.cooking_notes}
                </div>
              )}
            </div>

            <div style={{ borderBottom: "1px dashed #000", paddingBottom: "6px", marginBottom: "6px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 900, fontSize: "10px", borderBottom: "1px solid #000", paddingBottom: "2px", marginBottom: "4px" }}>
                <span>QTY &amp; ITEM</span>
                {!isKot && <span>AMOUNT</span>}
              </div>
              {items.map((it, i) => (
                <div key={i} style={{ marginBottom: "4px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "6px", fontWeight: isKot ? 900 : 700, fontSize: isKot ? "12px" : "11px" }}>
                    <span style={{ flex: 1, wordBreak: "break-word" }}>
                      {it.quantity}x {it.name}
                    </span>
                    {!isKot && (
                      <span style={{ whiteSpace: "nowrap", fontWeight: 700 }}>
                        {formatRs(Number(it.line_total || 0))}
                      </span>
                    )}
                  </div>
                  {it.variation && it.variation !== "Standard" && (
                    <div style={{ fontSize: "9.5px", paddingLeft: "10px" }}>• {it.variation}</div>
                  )}
                  {Array.isArray(it.addons) && it.addons.length > 0 && (
                    <div style={{ fontSize: "9.5px", paddingLeft: "10px" }}>
                      + {it.addons.map((a) => a.label).join(", ")}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {!isKot && (
              <div style={{ fontSize: "11px", lineHeight: 1.45, borderBottom: "1px dashed #000", paddingBottom: "6px", marginBottom: "6px" }}>
                {subtotalAmt > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Subtotal:</span>
                    <span>{formatRs(subtotalAmt)}</span>
                  </div>
                )}
                {delFee > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Delivery Fee:</span>
                    <span>{formatRs(delFee)}</span>
                  </div>
                )}
                {taxAmt > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>GST ({settings.gst_percent}%):</span>
                    <span>{formatRs(taxAmt)}</span>
                  </div>
                )}
                {Number(inv?.discount_amount || 0) > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span>Discount:</span>
                    <span>-{formatRs(Number(inv?.discount_amount || 0))}</span>
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 900, fontSize: "13px", borderTop: "1px solid #000", borderBottom: "1px solid #000", padding: "3px 0", marginTop: "3px" }}>
                  <span>GRAND TOTAL</span>
                  <span>{formatRs(grandAmt)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "10px", marginTop: "3px", fontWeight: 700 }}>
                  <span>Payment:</span>
                  <span>{inv?.billing_status === "free_late_guarantee" || printData.order.late_guarantee_triggered ? "FREE (35m LATE GUARANTEE)" : inv?.billing_status === "paid" ? "PAID" : "CASH ON DELIVERY / COUNTER"}</span>
                </div>
                {printData.order.delivery_otp && (
                  <div style={{ textAlign: "center", marginTop: "4px", fontWeight: 900, fontSize: "11px" }}>
                    OTP PASS: {printData.order.delivery_otp}
                  </div>
                )}
              </div>
            )}

            <div style={{ textAlign: "center", fontSize: "9.5px", lineHeight: 1.35 }}>
              <div style={{ fontWeight: 700 }}>Thank you for choosing {settings.hotel_name}!</div>
              <div>Fresh Charcoal Karahi &amp; BBQ</div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
