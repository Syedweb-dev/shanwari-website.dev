"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Printer,
  Receipt,
  RefreshCw,
  Truck,
  X,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { subscribeOrderPulse } from "@/lib/realtimePulse";
import { OrderRecord } from "@/lib/types";

export interface StoredActiveOrder {
  orderId: string;
  orderNumber: number;
  token: string;
  orderType: string;
  total?: number;
  grandTotal?: number;
  status: string;
  otp?: string;
  customerName?: string;
  customerPhone?: string;
  createdAt?: string;
  items?: Array<{
    name: string;
    variation?: string;
    quantity: number;
    unit_price: number;
    line_total: number;
  }>;
}

export function readStoredActiveOrders(): StoredActiveOrder[] {
  if (typeof window === "undefined") return [];
  const map = new Map<string, StoredActiveOrder>();

  const ingest = (item: unknown) => {
    if (!item || typeof item !== "object") return;
    const obj = item as Partial<StoredActiveOrder>;
    if (!obj.orderId) return;
    const existing = map.get(obj.orderId);
    map.set(obj.orderId, {
      orderId: String(obj.orderId),
      orderNumber: Number(obj.orderNumber || existing?.orderNumber || 0),
      token: String(obj.token || existing?.token || ""),
      orderType: String(obj.orderType || existing?.orderType || "delivery"),
      total: Number(obj.total ?? obj.grandTotal ?? existing?.total ?? 0),
      grandTotal: Number(obj.grandTotal ?? obj.total ?? existing?.grandTotal ?? 0),
      status: String(obj.status || existing?.status || "pending"),
      otp: obj.otp || existing?.otp,
      customerName: obj.customerName || existing?.customerName,
      customerPhone: obj.customerPhone || existing?.customerPhone,
      createdAt: obj.createdAt || existing?.createdAt,
      items: Array.isArray(obj.items) ? obj.items : existing?.items,
    });
  };

  try {
    const rawList = localStorage.getItem("shinwari_active_orders");
    if (rawList) {
      const parsed = JSON.parse(rawList);
      if (Array.isArray(parsed)) parsed.forEach(ingest);
    }
  } catch {
    // ignore
  }

  try {
    const rawSingle = localStorage.getItem("shinwari_active_order");
    if (rawSingle) ingest(JSON.parse(rawSingle));
  } catch {
    // ignore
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
  const [otpProtectedMask, setOtpProtectedMask] = useState(false);
  const [showInvoicePopup, setShowInvoicePopup] = useState(false);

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
          // Deleted from DB (e.g. TRUNCATE) — remove from local cache automatically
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
    if (!isOpen) {
      setShowInvoicePopup(false);
      return;
    }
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

  // Screenshot deterrence for OTP block
  useEffect(() => {
    if (!isOpen) {
      setOtpProtectedMask(false);
      return;
    }
    const onBlur = () => setOtpProtectedMask(true);
    const onFocus = () => setOtpProtectedMask(false);
    const onVisibility = () => setOtpProtectedMask(document.hidden);
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "PrintScreen" ||
        ((e.metaKey || e.ctrlKey) && e.shiftKey && ["3", "4", "5", "s", "S"].includes(e.key))
      ) {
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

  if (!isOpen) return null;

  const activeItem =
    storedOrders.find((o) => o.orderId === selectedId) || storedOrders[0] || null;
  const live = activeItem ? liveRecords[activeItem.orderId] : undefined;

  const orderNumber = live?.order_number || activeItem?.orderNumber || 0;
  const orderType = live?.order_type || activeItem?.orderType || "delivery";
  const status = live?.status || activeItem?.status || "pending";
  const isTakeaway = orderType === "takeaway" || orderType === "dine_in";
  const otpCode = getDeterministicOtp(orderNumber, live?.delivery_otp || activeItem?.otp);

  const invoice = live
    ? Array.isArray(live.invoices)
      ? live.invoices[0]
      : live.invoices
    : undefined;
  const items = Array.isArray(invoice?.items_snapshot) ? invoice.items_snapshot : [];
  const totalAmount = Number(invoice?.grand_total ?? activeItem?.total ?? 0);

  // Strict 3-stage label mapping (No "Assigning Rider")
  const stageLabel =
    status === "delivered"
      ? "Delivered"
      : status === "arrived"
      ? "At the Gate"
      : status === "out_for_delivery"
      ? "On the Way"
      : "Getting Ready";

  const simpleSteps = [
    { key: "ready", label: "Getting Ready" },
    { key: "way", label: status === "arrived" ? "At the Gate" : "On the Way" },
    { key: "done", label: "Delivered" },
  ];
  const activeStepIdx =
    status === "delivered"
      ? 2
      : status === "out_for_delivery" || status === "arrived"
      ? 1
      : 0;

  // SLA Timer ONLY shown when guarantee is enabled AND order is delivery AND sla_eligible !== false
  const showSlaTimer = !isTakeaway && guaranteeEnabled && live?.sla_eligible !== false;
  const effectivePromisedMins = live?.sla_promised_minutes || promisedMinutes;
  const totalSec = Math.max(60, effectivePromisedMins * 60);
  const startMs =
    live?.ordered_at || activeItem?.createdAt
      ? new Date(live?.ordered_at || activeItem?.createdAt || "").getTime()
      : nowMs;
  const deadlineMs = live?.deadline_at
    ? new Date(live.deadline_at).getTime()
    : startMs + totalSec * 1000;
  const frozenNowMs =
    live?.arrived_at || live?.delivered_at
      ? new Date(live.arrived_at || live.delivered_at || "").getTime()
      : nowMs;

  const elapsedSec = Math.max(0, Math.floor((frozenNowMs - startMs) / 1000));
  const diffSec = Math.floor((deadlineMs - frozenNowMs) / 1000);
  const isLate = showSlaTimer && diffSec < 0;

  const fmtMMSS = (s: number) => {
    const abs = Math.abs(Math.floor(s));
    return `${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
  };

  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringRatio = isLate ? 1 : Math.max(0.06, Math.min(1, diffSec / totalSec));
  const ringDashOffset = ringCircumference * (1 - ringRatio);
  const ringColor = isLate
    ? "#f87171"
    : status === "delivered" || status === "arrived"
    ? "#34d399"
    : "#f59e0b";

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-5 bg-black/80"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#0e1116] text-white shadow-2xl overflow-hidden"
      >
        {/* CLEAN HEADER: Order # next to Refresh & Close */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="text-sm font-bold text-slate-300 tracking-wide">
            {hotelName}
          </div>
          <div className="flex items-center gap-2">
            {activeItem && (
              <span className="font-mono text-sm font-black text-amber-300 mr-1">
                #{orderNumber}
              </span>
            )}
            <button
              type="button"
              onClick={syncOrders}
              disabled={loading}
              aria-label="Refresh"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-slate-200 transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-slate-200 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* MULTIPLE ORDER SELECTOR (only when > 1 active order) */}
        {storedOrders.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto px-5 pt-3">
            {storedOrders.map((ord) => {
              const isSelected = ord.orderId === activeItem?.orderId;
              return (
                <button
                  key={ord.orderId}
                  type="button"
                  onClick={() => setSelectedId(ord.orderId)}
                  className={`rounded-lg px-3 py-1 text-xs font-mono font-bold transition-colors shrink-0 ${
                    isSelected
                      ? "bg-amber-400 text-zinc-950"
                      : "bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10"
                  }`}
                >
                  #{ord.orderNumber || "Order"}
                </button>
              );
            })}
          </div>
        )}

        {/* MAIN CONTENT */}
        <div className="p-5 space-y-5">
          {!activeItem ? (
            <div className="py-10 text-center space-y-2.5">
              <div className="mx-auto h-11 w-11 rounded-xl bg-amber-400/10 border border-amber-400/25 flex items-center justify-center text-amber-300">
                <Truck className="h-5 w-5" />
              </div>
              <div className="text-base font-bold text-white">No Active Orders</div>
              <p className="text-xs text-slate-400 max-w-xs mx-auto">
                Order place karte hi aapka OTP, QR code aur live status yahan show ho jayega.
              </p>
            </div>
          ) : (
            <>
              {/* 1. CLEAN OTP (LEFT) + QR CODE (RIGHT) */}
              <div className="otp-protected select-none flex items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#141923] p-4">
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    OTP Code
                  </div>
                  {otpProtectedMask ? (
                    <div className="font-mono text-3xl font-black tracking-[0.2em] text-slate-500 blur-[2px]">
                      •••••
                    </div>
                  ) : (
                    <div className="font-mono text-3xl font-black tracking-[0.18em] text-white">
                      {otpCode}
                    </div>
                  )}
                </div>

                {!otpProtectedMask && (
                  <div className="rounded-lg bg-white p-1.5 shrink-0">
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=96x96&data=${encodeURIComponent(
                        `SHINWARI-${orderNumber}-${otpCode}`
                      )}`}
                      alt={`QR #${orderNumber}`}
                      className="h-[80px] w-[80px]"
                    />
                  </div>
                )}
              </div>

              {/* 2. TIMER RING (ONLY WHEN SLA ENABLED) OR 3 CLEAN STATUS PILLS (WHEN SLA OFF) */}
              {showSlaTimer ? (
                <div className="flex flex-col items-center py-2 space-y-3">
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
                        stroke={ringColor}
                        strokeWidth="8"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringDashOffset}
                        className="transition-all duration-500"
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                      <span
                        className={`text-sm font-extrabold ${
                          isLate
                            ? "text-red-400"
                            : status === "delivered" || status === "arrived"
                            ? "text-emerald-300"
                            : "text-white"
                        }`}
                      >
                        {stageLabel}
                      </span>
                    </div>
                  </div>

                  <div
                    className={`inline-flex items-center gap-1.5 font-mono text-xs font-semibold ${
                      isLate ? "text-red-400" : "text-slate-300"
                    }`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {isLate
                      ? `${fmtMMSS(elapsedSec)} / ${effectivePromisedMins}m (+${fmtMMSS(diffSec)} late)`
                      : `${fmtMMSS(elapsedSec)} / ${effectivePromisedMins}:00`}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 py-2">
                  {simpleSteps.map((s, idx) => {
                    const isActive = idx === activeStepIdx;
                    const isDone = idx < activeStepIdx || status === "delivered";
                    return (
                      <div
                        key={s.key}
                        className={`flex flex-col items-center justify-center rounded-xl border py-3 px-2 text-center transition-colors ${
                          isActive
                            ? "border-amber-400/60 bg-amber-400/15 text-amber-300"
                            : isDone
                            ? "border-emerald-400/35 bg-emerald-400/10 text-emerald-300"
                            : "border-white/10 bg-white/[0.03] text-slate-500"
                        }`}
                      >
                        <CheckCircle2
                          className={`h-4 w-4 mb-1 ${
                            isActive || isDone ? "opacity-100" : "opacity-30"
                          }`}
                        />
                        <span className="text-[11px] font-bold leading-tight">
                          {s.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* 3. ORDER SUMMARY BUTTON */}
              <button
                type="button"
                onClick={() => setShowInvoicePopup(true)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 py-3 text-sm font-bold text-white transition-colors"
              >
                <Receipt className="h-4 w-4 text-amber-300" />
                Order Summary • Rs. {totalAmount.toLocaleString("en-PK")}
              </button>
            </>
          )}
        </div>

        {/* INVOICE POPUP OVERLAY */}
        {showInvoicePopup && activeItem && (
          <div
            onClick={() => setShowInvoicePopup(false)}
            className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#141923] text-white shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
                <div>
                  <div className="text-sm font-extrabold">Order #{orderNumber}</div>
                  {invoice?.invoice_number && (
                    <div className="text-[10px] font-mono text-slate-400">
                      {invoice.invoice_number}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowInvoicePopup(false)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="p-4 max-h-60 overflow-y-auto space-y-2 text-xs">
                {items.length > 0 ? (
                  items.map((it, idx) => (
                    <div
                      key={idx}
                      className="flex items-start justify-between gap-2 border-b border-white/5 pb-2 last:border-0"
                    >
                      <div>
                        <span className="font-bold text-white">{it.quantity}×</span>{" "}
                        {it.name}
                        {it.variation ? (
                          <span className="text-slate-400"> ({it.variation})</span>
                        ) : null}
                      </div>
                      <span className="font-mono font-semibold text-slate-200 shrink-0">
                        Rs. {Number(it.line_total || 0).toLocaleString("en-PK")}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="text-slate-400 text-center py-4">
                    Invoice details syncing...
                  </div>
                )}
              </div>

              <div className="border-t border-white/10 px-4 py-3 space-y-1.5 text-xs bg-[#0e1116]">
                {invoice?.delivery_fee ? (
                  <div className="flex justify-between text-slate-400">
                    <span>Delivery Fee</span>
                    <span className="font-mono">
                      Rs. {Number(invoice.delivery_fee).toLocaleString("en-PK")}
                    </span>
                  </div>
                ) : null}
                {invoice?.discount_amount ? (
                  <div className="flex justify-between text-emerald-400">
                    <span>Discount</span>
                    <span className="font-mono">
                      -Rs. {Number(invoice.discount_amount).toLocaleString("en-PK")}
                    </span>
                  </div>
                ) : null}
                <div className="flex justify-between text-sm font-black text-amber-300 pt-1">
                  <span>Total Payable</span>
                  <span className="font-mono">
                    Rs. {totalAmount.toLocaleString("en-PK")}
                  </span>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 py-2 text-xs font-bold"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowInvoicePopup(false)}
                    className="flex-1 rounded-lg bg-amber-400 hover:bg-amber-300 py-2 text-xs font-extrabold text-zinc-950"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
