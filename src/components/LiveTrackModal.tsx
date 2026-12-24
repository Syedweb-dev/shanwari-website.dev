"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Printer, RefreshCw, X } from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { subscribeOrderPulse } from "@/lib/realtimePulse";
import { OrderRecord } from "@/lib/types";
import LocalQrCode from "./LocalQrCode";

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

const RESET_EPOCH = "v68";

export function readStoredActiveOrders(): StoredActiveOrder[] {
  if (typeof window === "undefined") return [];
  try {
    if (localStorage.getItem("shinwari_reset_epoch") !== RESET_EPOCH) {
      localStorage.removeItem("shinwari_active_order");
      localStorage.removeItem("shinwari_active_orders");
      localStorage.setItem("shinwari_reset_epoch", RESET_EPOCH);
      return [];
    }
  } catch {
    // ignore
  }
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

/**
 * Security fix: never synthesize a predictable OTP from orderNumber.
 * Only returns the server-generated OTP stored for this order.
 */
export function getDeterministicOtp(_orderNumber: number, existingOtp?: string | null): string {
  if (existingOtp && /^\d{5}$/.test(existingOtp.trim())) return existingOtp.trim();
  if (existingOtp && existingOtp.trim().length > 0) return existingOtp.trim();
  return "";
}

interface LiveTrackModalProps {
  isOpen: boolean;
  onClose: () => void;
  hotelName?: string;
}

export default function LiveTrackModal({
  isOpen,
  onClose,
}: LiveTrackModalProps) {
  const [storedOrders, setStoredOrders] = useState<StoredActiveOrder[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [liveRecords, setLiveRecords] = useState<Record<string, OrderRecord>>({});
  const [loading, setLoading] = useState(false);
  const [promisedMinutes, setPromisedMinutes] = useState(35);
  const [guaranteeEnabled, setGuaranteeEnabled] = useState(true);
  const [offBannerMessage, setOffBannerMessage] = useState("");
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
      .select("promised_minutes, guarantee_enabled, off_banner_message")
      .eq("id", 1)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.promised_minutes) {
          setPromisedMinutes(Number(data.promised_minutes));
        }
        if (typeof data?.guarantee_enabled === "boolean") {
          setGuaranteeEnabled(data.guarantee_enabled);
        }
        if (typeof data?.off_banner_message === "string") {
          setOffBannerMessage(data.off_banner_message.trim());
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
    if (!isOpen) {
      setShowInvoicePopup(false);
      return;
    }
    syncOrders();
    const unsub = subscribeOrderPulse((payload) => {
      const slaObj = payload?.sla as {
        guarantee_enabled?: boolean;
        promised_minutes?: number;
        off_banner_message?: string;
      } | undefined;
      if (slaObj) {
        if (typeof slaObj.guarantee_enabled === "boolean") {
          setGuaranteeEnabled(slaObj.guarantee_enabled);
        }
        if (typeof slaObj.promised_minutes === "number" && slaObj.promised_minutes > 0) {
          setPromisedMinutes(slaObj.promised_minutes);
        }
        if (typeof slaObj.off_banner_message === "string") {
          setOffBannerMessage(slaObj.off_banner_message.trim());
        }
      }
      syncOrders();
    });
    const timer = setInterval(syncOrders, 20000);
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      unsub();
      clearInterval(timer);
      clearInterval(tick);
    };
  }, [isOpen, syncOrders]);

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
  const items = Array.isArray(invoice?.items_snapshot)
    ? invoice.items_snapshot
    : activeItem?.items || [];
  const totalAmount = Number(
    invoice?.grand_total ?? activeItem?.grandTotal ?? activeItem?.total ?? 0
  );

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

  // SLA timer ONLY when delivery + live guarantee enabled + order SLA eligible
  const showSlaTimer =
    !isTakeaway &&
    guaranteeEnabled &&
    status !== "cancelled";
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
  const ringRatio = isLate ? 1 : Math.max(0.05, Math.min(1, diffSec / totalSec));
  const ringDashOffset = ringCircumference * (1 - ringRatio);
  const ringColor = isLate
    ? "#f87171"
    : status === "delivered" || status === "arrived"
    ? "#34d399"
    : "#f59e0b";

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[390px] rounded-2xl border border-white/10 bg-[#0d1015] text-white shadow-2xl overflow-hidden"
      >
        {/* Minimal header: Order # left, Refresh + Close right */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/[0.07]">
          <span className="font-mono text-base font-semibold tracking-tight text-white">
            {activeItem ? `#${orderNumber}` : "Orders"}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={syncOrders}
              disabled={loading}
              aria-label="Refresh"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.07] transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.07] transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Multi-order switcher (only when >1 active order) */}
        {storedOrders.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto px-6 pt-4">
            {storedOrders.map((ord) => {
              const isSelected = ord.orderId === activeItem?.orderId;
              return (
                <button
                  key={ord.orderId}
                  type="button"
                  onClick={() => setSelectedId(ord.orderId)}
                  className={`rounded-md px-2.5 py-1 text-xs font-mono transition-colors shrink-0 ${
                    isSelected
                      ? "bg-white text-zinc-950 font-semibold"
                      : "text-slate-400 hover:text-white bg-white/[0.04]"
                  }`}
                >
                  #{ord.orderNumber || "Order"}
                </button>
              );
            })}
          </div>
        )}

        {/* Airy body */}
        <div className="px-6 py-7 space-y-8">
          {!activeItem ? (
            <div className="py-12 text-center text-sm text-slate-400">
              No active orders
            </div>
          ) : (
            <>
              {/* OTP (left) + Local QR (right) */}
              <div className="otp-protected select-none flex items-center justify-between gap-6">
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-slate-500">
                    OTP
                  </div>
                  {otpProtectedMask ? (
                    <div className="font-mono text-3xl font-semibold tracking-[0.22em] text-slate-600 blur-[3px]">
                      •••••
                    </div>
                  ) : (
                    <div className="font-mono text-3xl font-semibold tracking-[0.18em] text-white">
                      {otpCode || "—"}
                    </div>
                  )}
                </div>

                {!otpProtectedMask && otpCode ? (
                  <div className="rounded-lg bg-white p-1.5 shrink-0">
                    <LocalQrCode
                      value={`SHINWARI-${orderNumber}-${otpCode}`}
                      size={76}
                      alt={`QR #${orderNumber}`}
                      className="block rounded-sm"
                    />
                  </div>
                ) : null}
              </div>

              {/* Subtle divider */}
              <div className="h-px bg-white/[0.07]" />

              {/* Timer ring (when SLA active) OR minimal 3-step line (when SLA off) */}
              {showSlaTimer ? (
                <div className="flex flex-col items-center py-2 space-y-4">
                  <div className="relative h-32 w-32 flex items-center justify-center">
                    <svg className="h-32 w-32 -rotate-90" viewBox="0 0 140 140">
                      <circle
                        cx="70"
                        cy="70"
                        r={ringRadius}
                        fill="none"
                        stroke="rgba(255,255,255,0.08)"
                        strokeWidth="6"
                      />
                      <circle
                        cx="70"
                        cy="70"
                        r={ringRadius}
                        fill="none"
                        stroke={ringColor}
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringDashOffset}
                        className="transition-all duration-500"
                      />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center text-center px-4">
                      <span
                        className={`text-xs font-medium ${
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
                    className={`font-mono text-xs tracking-wide ${
                      isLate ? "text-red-400" : "text-slate-400"
                    }`}
                  >
                    {isLate
                      ? `${fmtMMSS(elapsedSec)} / ${effectivePromisedMins}m (+${fmtMMSS(diffSec)})`
                      : `${fmtMMSS(elapsedSec)} / ${effectivePromisedMins}:00`}
                  </div>
                </div>
              ) : (
                <div className="py-3 space-y-5">
                  {!isTakeaway && !guaranteeEnabled && (
                    <div className="overflow-hidden rounded-lg bg-amber-400/[0.07] px-3 py-1.5 text-[11px] text-amber-200/90">
                      {(() => {
                        const msg =
                          offBannerMessage || "On-time guarantee is currently paused.";
                        return msg.length > 42 ? (
                          <div className="whitespace-nowrap overflow-hidden">
                            <span
                              className="inline-block pl-[100%]"
                              style={{ animation: "shinwariMarquee 14s linear infinite" }}
                            >
                              {msg}
                            </span>
                          </div>
                        ) : (
                          <div className="text-center truncate">{msg}</div>
                        );
                      })()}
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    {simpleSteps.map((s, idx) => {
                      const isActive = idx === activeStepIdx;
                      const isDone = idx < activeStepIdx || status === "delivered";
                      return (
                        <React.Fragment key={s.key}>
                          <div className="flex flex-col items-center gap-2 shrink-0">
                            <span
                              className={`h-2.5 w-2.5 rounded-full transition-colors ${
                                isActive
                                  ? "bg-amber-400"
                                  : isDone
                                  ? "bg-emerald-400"
                                  : "bg-white/15"
                              }`}
                            />
                            <span
                              className={`text-[11px] font-medium whitespace-nowrap ${
                                isActive
                                  ? "text-white"
                                  : isDone
                                  ? "text-emerald-300/90"
                                  : "text-slate-500"
                              }`}
                            >
                              {s.label}
                            </span>
                          </div>
                          {idx < simpleSteps.length - 1 && (
                            <div
                              className={`h-px flex-1 mb-5 ${
                                idx < activeStepIdx ? "bg-emerald-400/50" : "bg-white/10"
                              }`}
                            />
                          )}
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Single clean summary trigger */}
              <button
                type="button"
                onClick={() => setShowInvoicePopup(true)}
                className="w-full flex items-center justify-between rounded-xl border border-white/10 hover:border-white/20 bg-white/[0.03] hover:bg-white/[0.06] px-4 py-3.5 text-sm transition-colors"
              >
                <span className="text-slate-300 font-medium">Order Summary</span>
                <span className="font-mono font-semibold text-white">
                  Rs. {totalAmount.toLocaleString("en-PK")}
                </span>
              </button>
            </>
          )}
        </div>

        {/* Clean Invoice Overlay */}
        {showInvoicePopup && activeItem && (
          <div
            onClick={() => setShowInvoicePopup(false)}
            className="absolute inset-0 z-20 flex items-center justify-center bg-black/80 p-5"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full rounded-2xl border border-white/10 bg-[#12161d] overflow-hidden shadow-2xl"
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.07]">
                <span className="font-mono text-sm font-semibold text-white">
                  #{orderNumber}
                </span>
                <button
                  type="button"
                  onClick={() => setShowInvoicePopup(false)}
                  aria-label="Close"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="px-5 py-4 max-h-60 overflow-y-auto space-y-3 text-xs">
                {items.length > 0 ? (
                  items.map((it, idx) => (
                    <div
                      key={idx}
                      className="flex items-start justify-between gap-3"
                    >
                      <div className="text-slate-200">
                        <span className="font-mono text-slate-400 mr-1.5">
                          {it.quantity}×
                        </span>
                        {it.name}
                        {it.variation ? (
                          <span className="text-slate-500"> ({it.variation})</span>
                        ) : null}
                      </div>
                      <span className="font-mono text-slate-200 shrink-0">
                        Rs. {Number(it.line_total || 0).toLocaleString("en-PK")}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="text-slate-500 text-center py-4">
                    —
                  </div>
                )}
              </div>

              <div className="border-t border-white/[0.07] px-5 py-4 space-y-2 text-xs">
                {invoice?.delivery_fee ? (
                  <div className="flex justify-between text-slate-400">
                    <span>Delivery</span>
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
                <div className="flex justify-between text-sm font-semibold text-white pt-2 border-t border-white/[0.06]">
                  <span>Total</span>
                  <span className="font-mono">
                    {invoice?.billing_status === "free_late_guarantee"
                      ? "Rs. 0"
                      : `Rs. ${totalAmount.toLocaleString("en-PK")}`}
                  </span>
                </div>

                <div className="flex gap-2.5 pt-3">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 hover:bg-white/[0.06] py-2.5 text-xs font-medium text-slate-200"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowInvoicePopup(false)}
                    className="flex-1 rounded-xl bg-white text-zinc-950 hover:bg-slate-200 py-2.5 text-xs font-semibold"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      <style jsx>{`
        @keyframes shinwariMarquee {
          0% { transform: translateX(0%); }
          100% { transform: translateX(-100%); }
        }
      `}</style>
    </div>
  );
}
