"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  KeyRound,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Truck,
  X,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { subscribeOrderPulse } from "@/lib/realtimePulse";
import { OrderRecord } from "@/lib/types";
import { formatRs } from "@/lib/utils";

export interface StoredActiveOrder {
  orderId: string;
  orderNumber: number;
  token?: string;
  otp?: string;
  orderType?: "delivery" | "takeaway" | "dine_in" | "walk_in";
  customerName?: string;
  customerPhone?: string;
  grandTotal?: number;
  status?: string;
  createdAt?: string;
  items?: Array<{
    name: string;
    variation?: string;
    quantity: number;
    line_total?: number;
    unit_price?: number;
  }>;
}

export function readStoredActiveOrders(): StoredActiveOrder[] {
  const map = new Map<string, StoredActiveOrder>();
  try {
    const rawList = localStorage.getItem("shinwari_active_orders");
    if (rawList) {
      const arr = JSON.parse(rawList);
      if (Array.isArray(arr)) {
        for (const item of arr) {
          const id = String(item?.orderId || item?.id || "");
          if (id) {
            map.set(id, {
              orderId: id,
              orderNumber: Number(item.orderNumber || item.order_number || 0),
              token: item.token || item.tracking_token || "",
              otp: item.otp || item.delivery_otp || "",
              orderType: item.orderType || item.order_type || "delivery",
              customerName: item.customerName || item.customer_name || "",
              customerPhone: item.customerPhone || item.customer_phone || "",
              grandTotal: Number(item.grandTotal || item.grand_total || 0),
              status: item.status || "pending",
              createdAt: item.createdAt || item.created_at || "",
              items: Array.isArray(item.items) ? item.items : [],
            });
          }
        }
      }
    }
    const rawSingle = localStorage.getItem("shinwari_active_order");
    if (rawSingle) {
      const single = JSON.parse(rawSingle);
      const id = String(single?.orderId || single?.id || "");
      if (id && !map.has(id)) {
        map.set(id, {
          orderId: id,
          orderNumber: Number(single.orderNumber || single.order_number || 0),
          token: single.token || single.tracking_token || "",
          otp: single.otp || single.delivery_otp || "",
          orderType: single.orderType || single.order_type || "delivery",
          customerName: single.customerName || single.customer_name || "",
          customerPhone: single.customerPhone || single.customer_phone || "",
          grandTotal: Number(single.grandTotal || single.grand_total || 0),
          status: single.status || "pending",
          createdAt: single.createdAt || single.created_at || "",
          items: Array.isArray(single.items) ? single.items : [],
        });
      }
    }
  } catch {
    // ignore malformed localStorage
  }
  return Array.from(map.values()).filter(
    (o) => o.status !== "delivered" && o.status !== "cancelled"
  );
}

export function getDeterministicOtp(orderNumber: number, existingOtp?: string | null): string {
  if (existingOtp && existingOtp.trim().length > 0) return existingOtp.trim();
  const num = Number(orderNumber) || 1000;
  return String(((num * 7919 + 104729) % 90000) + 10000);
}

interface LiveTrackModalProps {
  isOpen: boolean;
  onClose: () => void;
  hotelName?: string;
}

export default function LiveTrackModal({
  isOpen,
  onClose,
  hotelName = "Shinwari Hotel",
}: LiveTrackModalProps) {
  const [storedOrders, setStoredOrders] = useState<StoredActiveOrder[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [liveRecords, setLiveRecords] = useState<Record<string, OrderRecord>>({});
  const [loading, setLoading] = useState(false);
  const [promisedMinutes, setPromisedMinutes] = useState(35);
  const [guaranteeEnabled, setGuaranteeEnabled] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [searchInput, setSearchInput] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [manualOrder, setManualOrder] = useState<OrderRecord | null>(null);
  const [otpProtectedMask, setOtpProtectedMask] = useState(false);

  const syncOrders = useCallback(async () => {
    const list = readStoredActiveOrders();
    setStoredOrders(list);
    if (list.length > 0 && (!selectedId || !list.some((o) => o.orderId === selectedId))) {
      setSelectedId(list[0].orderId);
    }

    if (!isSupabaseConfigured) return;

    supabase
      .from("sla_settings")
      .select("promised_minutes, guarantee_enabled")
      .eq("id", 1)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.promised_minutes) {
          setPromisedMinutes(Number(data.promised_minutes));
        }
        if (typeof data?.guarantee_enabled === "boolean") {
          setGuaranteeEnabled(data.guarantee_enabled);
        }
      });

    if (list.length === 0) return;

    setLoading(true);
    const updatedMap: Record<string, OrderRecord> = {};
    const stillActive: StoredActiveOrder[] = [];

    for (const item of list) {
      if (item.orderId && item.token) {
        const { data, error } = await supabase.rpc("get_customer_order", {
          p_order_id: item.orderId,
          p_tracking_token: item.token,
        });
        const rec = (Array.isArray(data) ? data[0] : data) as OrderRecord | null;
        if (!error && !rec) {
          continue;
        }
        if (!error && rec) {
          updatedMap[item.orderId] = rec;
          if (rec.status !== "delivered" && rec.status !== "cancelled") {
            stillActive.push({
              ...item,
              status: rec.status,
              otp: rec.delivery_otp || item.otp,
              orderNumber: rec.order_number || item.orderNumber,
            });
          }
          continue;
        }
        stillActive.push(item);
      }
    }

    setLiveRecords((prev) => ({ ...prev, ...updatedMap }));

    if (stillActive.length !== list.length) {
      setStoredOrders(stillActive);
      try {
        localStorage.setItem("shinwari_active_orders", JSON.stringify(stillActive));
        if (stillActive.length > 0) {
          localStorage.setItem("shinwari_active_order", JSON.stringify(stillActive[0]));
        } else {
          localStorage.removeItem("shinwari_active_order");
        }
        window.dispatchEvent(new Event("shinwari_order_updated"));
      } catch {
        // ignore
      }
    }
    setLoading(false);
  }, [selectedId]);

  useEffect(() => {
    if (!isOpen) return;
    syncOrders();
    const unsub = subscribeOrderPulse(() => {
      syncOrders();
    });
    const timer = setInterval(syncOrders, 4000);
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      unsub();
      clearInterval(timer);
      clearInterval(tick);
    };
  }, [isOpen, syncOrders]);

  // Screenshot / screen-capture deterrence for OTP block
  useEffect(() => {
    if (!isOpen) {
      setOtpProtectedMask(false);
      return;
    }
    const onBlur = () => setOtpProtectedMask(true);
    const onFocus = () => setOtpProtectedMask(false);
    const onVisibility = () => {
      if (document.hidden) setOtpProtectedMask(true);
      else setOtpProtectedMask(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "PrintScreen" || ((e.metaKey || e.ctrlKey) && e.shiftKey && ["3", "4", "5", "s", "S"].includes(e.key))) {
        setOtpProtectedMask(true);
        setTimeout(() => setOtpProtectedMask(false), 3500);
      }
    };
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  const handleManualSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = searchInput.trim().replace(/^#/, "");
    if (!raw) return;
    if (!isSupabaseConfigured) {
      setSearchError("Live order lookup is currently unavailable.");
      return;
    }
    setSearching(true);
    setSearchError("");
    try {
      const { data, error } = await supabase.rpc("search_order_status", {
        p_query: raw,
      });

      if (error || !data) {
        setManualOrder(null);
        setSearchError("No order found matching that Order # or phone number.");
      } else {
        setManualOrder(data as OrderRecord);
      }
    } catch {
      setSearchError("Unable to search right now. Please try again.");
    } finally {
      setSearching(false);
    }
  };

  if (!isOpen) return null;

  const activeItem = manualOrder
    ? null
    : storedOrders.find((o) => o.orderId === selectedId) || storedOrders[0] || null;
  const live = manualOrder || (activeItem ? liveRecords[activeItem.orderId] : undefined);
  const hasDisplayOrder = Boolean(manualOrder || activeItem);

  const orderNumber = live?.order_number || activeItem?.orderNumber || 0;
  const orderType = live?.order_type || activeItem?.orderType || "delivery";
  const status = live?.status || activeItem?.status || "pending";
  const isManualView = Boolean(manualOrder);
  const otpCode = isManualView
    ? ""
    : getDeterministicOtp(orderNumber, live?.delivery_otp || activeItem?.otp);
  const invoice = live
    ? Array.isArray(live.invoices)
      ? live.invoices[0]
      : live.invoice || live.invoices
    : undefined;
  const itemsList = invoice?.items_snapshot || activeItem?.items || [];
  const totalAmount = invoice?.grand_total || activeItem?.grandTotal || 0;
  const identityNumber = invoice?.invoice_number || `SHW-${orderNumber}`;
  const qrPayload = `SHINWARI|ORD:${orderNumber}|CODE:${otpCode}|BILL:${identityNumber}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
    qrPayload
  )}`;

  const isTakeaway = orderType === "takeaway";
  // Delivery uses strictly 3 steps: On the Way -> At the Gate -> Delivered
  const steps = isTakeaway
    ? [
        { key: "cooking", label: "Preparing" },
        { key: "ready", label: "Ready" },
        { key: "delivered", label: "Verified & Paid" },
      ]
    : [
        { key: "out_for_delivery", label: "On the Way" },
        { key: "arrived", label: "At the Gate" },
        { key: "delivered", label: "Delivered" },
      ];

  const stepIdx = isTakeaway
    ? status === "delivered"
      ? 2
      : status === "ready"
      ? 1
      : status === "cooking"
      ? 0
      : -1
    : steps.findIndex((s) => s.key === status);

  // Synced SLA Timer: ALWAYS anchored to live.deadline_at (or ordered_at + promisedMinutes), NEVER reset on accepted_at
  const effectivePromisedMins = live?.sla_promised_minutes || promisedMinutes;
  const totalSec = Math.max(60, effectivePromisedMins * 60);
  const fallbackStartMs =
    live?.ordered_at || activeItem?.createdAt
      ? new Date(live?.ordered_at || activeItem?.createdAt || "").getTime()
      : nowMs;
  const deadlineMs = live?.deadline_at
    ? new Date(live.deadline_at).getTime()
    : fallbackStartMs + totalSec * 1000;
  const frozenNowMs =
    live?.arrived_at || live?.delivered_at
      ? new Date(live.arrived_at || live.delivered_at || "").getTime()
      : nowMs;
  const diffSec = Math.floor((deadlineMs - frozenNowMs) / 1000);
  const showSlaTimer = !isTakeaway && guaranteeEnabled && live?.sla_eligible !== false;
  const isLate = showSlaTimer && diffSec < 0;
  const absSec = Math.abs(diffSec);
  const minsText = String(Math.floor(absSec / 60)).padStart(2, "0");
  const secsText = String(absSec % 60).padStart(2, "0");
  const timerDisplay = isLate ? `+${minsText}:${secsText}` : `${minsText}:${secsText}`;

  const statusLabel =
    status === "delivered"
      ? "Delivered"
      : status === "arrived"
      ? "At the Gate"
      : status === "out_for_delivery"
      ? "On the Way"
      : isTakeaway && status === "ready"
      ? "Ready for Pickup"
      : "Assigning Rider";

  const statusColor = isLate
    ? "#f87171"
    : status === "arrived" || status === "delivered"
    ? "#34d399"
    : status === "out_for_delivery"
    ? "#f59e0b"
    : "#fbbf24";

  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringRatio = !showSlaTimer
    ? status === "delivered"
      ? 1
      : status === "arrived" || status === "ready"
      ? 0.66
      : 0.33
    : isLate
    ? 1
    : Math.max(0.06, Math.min(1, diffSec / totalSec));
  const ringDashOffset = ringCircumference * (1 - ringRatio);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-5 bg-black/80"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-lg bg-[#0d1117] border border-[#262f3d] text-white shadow-2xl"
      >
        {/* Crisp WP-Admin-Style Header in Brand Dark-Gold Theme */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 sm:px-5 py-3 bg-[#141923] border-b border-[#262f3d]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Truck className="h-4 w-4 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 truncate">
                {hotelName} • Live Order Desk
              </div>
              <h2 className="text-sm sm:text-base font-extrabold text-white truncate">
                Order Tracking &amp; Verification Pass
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={syncOrders}
              title="Refresh Live Status"
              className="inline-flex items-center gap-1.5 rounded border border-[#303a4a] bg-[#1c2330] hover:bg-[#252e3f] px-3 py-1.5 text-xs font-semibold text-slate-200 transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-8 w-8 items-center justify-center rounded border border-[#303a4a] bg-[#1c2330] hover:bg-[#252e3f] text-slate-200 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Manual Order Lookup */}
          <form onSubmit={handleManualSearch} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Order # (e.g. 1042) ya Phone Number se track karein..."
                className="w-full rounded border border-[#2b3545] bg-[#141923] pl-9 pr-3 py-2 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-amber-400"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={searching}
                className="rounded bg-amber-400 hover:bg-amber-300 disabled:opacity-60 px-4 py-2 text-xs font-extrabold text-zinc-950 transition-colors shrink-0"
              >
                {searching ? "Searching..." : "Track Order"}
              </button>
              {manualOrder && (
                <button
                  type="button"
                  onClick={() => {
                    setManualOrder(null);
                    setSearchInput("");
                    setSearchError("");
                  }}
                  className="rounded border border-[#303a4a] bg-[#1c2330] hover:bg-[#252e3f] px-3 py-2 text-xs font-semibold text-slate-200 transition-colors shrink-0"
                >
                  Clear
                </button>
              )}
            </div>
          </form>

          {searchError && (
            <div className="rounded border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {searchError}
            </div>
          )}

          {!hasDisplayOrder ? (
            <div className="rounded border border-[#262f3d] bg-[#141923] py-10 px-4 text-center space-y-2.5">
              <div className="mx-auto h-11 w-11 rounded bg-amber-400/15 border border-amber-400/30 flex items-center justify-center text-amber-300">
                <Truck className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold text-white">No Active Orders Found</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                Order place karte hi live timer, 3-step progress, 5-digit OTP aur QR pass yahan khul jayega.
              </p>
            </div>
          ) : (
            <>
              {!manualOrder && activeItem && storedOrders.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {storedOrders.map((ord) => {
                    const active = ord.orderId === activeItem?.orderId;
                    return (
                      <button
                        key={ord.orderId}
                        type="button"
                        onClick={() => setSelectedId(ord.orderId)}
                        className={`rounded px-3 py-1.5 text-xs font-bold border transition-colors ${
                          active
                            ? "bg-amber-400 text-zinc-950 border-amber-300"
                            : "bg-[#141923] text-slate-300 border-[#262f3d] hover:bg-[#1c2330]"
                        }`}
                      >
                        Order #{ord.orderNumber} ({ord.orderType === "takeaway" ? "Takeaway" : "Delivery"})
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Structured 2-Column Desk Layout */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
                {/* LEFT: Live SLA Timer + 3-Step Progress */}
                <div className="md:col-span-6 rounded border border-[#262f3d] bg-[#141923] p-4 flex flex-col justify-between gap-4">
                  <div className="flex items-center justify-between border-b border-[#262f3d] pb-2.5">
                    <div>
                      <span className="text-base font-extrabold text-amber-300">
                        Order #{orderNumber}
                      </span>
                      <span className="ml-2 rounded bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                        {isTakeaway ? "Takeaway" : "Home Delivery"}
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-400">
                      {identityNumber}
                    </span>
                  </div>

                  <div className="flex flex-col items-center justify-center py-1">
                    <div className="relative h-36 w-36 flex items-center justify-center">
                      <svg className="h-36 w-36 -rotate-90" viewBox="0 0 140 140">
                        <circle
                          cx="70"
                          cy="70"
                          r={ringRadius}
                          fill="none"
                          stroke="rgba(255,255,255,0.08)"
                          strokeWidth="8"
                        />
                        <circle
                          cx="70"
                          cy="70"
                          r={ringRadius}
                          fill="none"
                          stroke={statusColor}
                          strokeWidth="8"
                          strokeLinecap="round"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={ringDashOffset}
                          className="transition-all duration-500"
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                        {showSlaTimer && (
                          <div
                            className={`inline-flex items-center gap-1 font-mono text-xl font-black ${
                              isLate ? "text-red-400" : "text-white"
                            }`}
                          >
                            <Clock className={`h-3.5 w-3.5 ${isLate ? "text-red-400" : "text-amber-300"}`} />
                            <span>{timerDisplay}</span>
                          </div>
                        )}
                        <div
                          className={`text-xs font-extrabold uppercase tracking-wider mt-0.5 ${
                            isLate
                              ? "text-red-400"
                              : status === "arrived"
                              ? "text-emerald-300"
                              : status === "out_for_delivery"
                              ? "text-amber-300"
                              : "text-slate-200"
                          }`}
                        >
                          {isLate ? "SLA Late" : statusLabel}
                        </div>
                        {showSlaTimer ? (
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {isLate
                              ? "Free Guarantee Eligible"
                              : `${effectivePromisedMins}m SLA Timer`}
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {isTakeaway ? "Counter Pickup" : "Standard Delivery"}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Strictly 3-Step Progress Bar: On the Way -> At the Gate -> Delivered */}
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#262f3d]">
                    {steps.map((s, idx) => {
                      const done = stepIdx >= 0 && idx <= stepIdx;
                      return (
                        <div key={s.key} className="text-center space-y-1.5">
                          <div
                            className={`h-1.5 rounded-sm transition-colors ${
                              done ? "bg-amber-400" : "bg-[#262f3d]"
                            }`}
                          />
                          <div
                            className={`text-[11px] font-bold ${
                              done ? "text-white" : "text-slate-500"
                            }`}
                          >
                            {s.label}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* RIGHT: Screenshot-Protected OTP + QR Pass */}
                <div className="md:col-span-6 otp-protected select-none rounded border border-amber-400/35 bg-[#141923] p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between border-b border-[#262f3d] pb-2.5">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                      <KeyRound className="h-3.5 w-3.5" />
                      {isTakeaway ? "Counter Pickup OTP" : "Rider Handover OTP"}
                    </div>
                    <span className="inline-flex items-center gap-1 rounded bg-red-500/15 border border-red-500/30 px-2 py-0.5 text-[10px] font-bold text-red-300">
                      <ShieldAlert className="h-3 w-3" />
                      No-Screenshot
                    </span>
                  </div>

                  {isManualView ? (
                    <div className="my-auto rounded border border-emerald-400/25 bg-[#0d1117] p-6 text-center space-y-1.5">
                      <div className="font-mono text-2xl font-black tracking-[0.3em] text-slate-500">
                        •••••
                      </div>
                      <div className="text-[11px] font-semibold text-emerald-300">
                        Privacy Protected: Security OTP sirf usi device par show hota hai jahan se order place hua ho.
                      </div>
                    </div>
                  ) : otpProtectedMask ? (
                    <div className="my-auto rounded border border-amber-400/30 bg-[#0d1117] p-6 text-center space-y-1.5">
                      <div className="font-mono text-2xl font-black tracking-[0.3em] text-slate-500 blur-[2px]">
                        •••••
                      </div>
                      <div className="text-[11px] font-semibold text-amber-300">
                        OTP hidden while window inactive / capture detected
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row items-center justify-between gap-4 my-auto">
                      <div className="space-y-1.5 text-center sm:text-left">
                        <div className="text-[11px] font-semibold text-slate-400">
                          5-Digit Security Code
                        </div>
                        <div className="font-mono text-3xl sm:text-4xl font-black tracking-[0.22em] text-white">
                          {otpCode}
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed max-w-[220px]">
                          {isTakeaway
                            ? "Counter par ye OTP ya QR dikha kar payment aur pickup complete karein."
                            : "Rider ke gate par aane par ye 5-digit OTP share karein."}
                        </p>
                      </div>

                      <div className="flex flex-col items-center gap-1 bg-white rounded p-2 shrink-0">
                        <img
                          src={qrUrl}
                          alt={`Order #${orderNumber} QR Pass`}
                          draggable={false}
                          className="h-24 w-24 object-contain pointer-events-none"
                        />
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-zinc-900">
                          <QrCode className="h-3 w-3" />
                          #{orderNumber}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] text-emerald-300 font-semibold border-t border-[#262f3d] pt-2.5">
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Synced with {hotelName}
                    </span>
                    <span className="text-slate-400 font-normal">Live 4s Poll</span>
                  </div>
                </div>
              </div>

              {/* Clean Tabular Order Summary */}
              {itemsList.length > 0 && (
                <div className="rounded border border-[#262f3d] bg-[#141923] overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-2.5 bg-[#19202c] border-b border-[#262f3d] text-xs font-bold uppercase tracking-wider text-slate-300">
                    <span className="inline-flex items-center gap-1.5">
                      <ShoppingBag className="h-3.5 w-3.5 text-amber-300" />
                      Order Summary
                    </span>
                    <span>Amount</span>
                  </div>

                  <div className="divide-y divide-[#262f3d] text-xs">
                    {itemsList.map((it, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 px-4 py-2 text-slate-200">
                        <span>
                          {it.quantity}x {it.name}
                          {it.variation ? ` (${it.variation})` : ""}
                        </span>
                        <span className="font-bold">
                          {formatRs(
                            Number(it.line_total || (it.unit_price || 0) * it.quantity)
                          )}
                        </span>
                      </div>
                    ))}
                    {totalAmount > 0 && (
                      <div className="flex items-center justify-between px-4 py-2.5 bg-[#19202c] text-sm font-extrabold text-amber-300">
                        <span>Total Payable</span>
                        <span>{formatRs(totalAmount)}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded border border-[#303a4a] bg-[#1c2330] hover:bg-[#252e3f] px-4 py-2 text-xs font-bold text-white transition-colors"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print Summary
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 rounded bg-amber-400 hover:bg-amber-300 px-5 py-2 text-xs font-extrabold text-zinc-950 transition-colors"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Done
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
