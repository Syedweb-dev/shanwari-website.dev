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

const RESET_EPOCH = "v91";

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
  const [passView, setPassView] = useState<"otp" | "qr">("otp");
  const [riderInfoMap, setRiderInfoMap] = useState<Record<string, { name: string; phone: string }>>({});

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

    // Resolve assigned rider name & phone (graceful fallback if RLS blocks direct read)
    const riderIds = Array.from(
      new Set(
        Object.values(updatedMap)
          .map((r) => (r as unknown as { assigned_rider_id?: string; rider_id?: string }).assigned_rider_id || (r as unknown as { rider_id?: string }).rider_id)
          .filter(Boolean) as string[]
      )
    );
    if (riderIds.length > 0) {
      supabase
        .from("riders")
        .select("id, name, phone")
        .in("id", riderIds)
        .then(({ data: rRows }) => {
          if (Array.isArray(rRows) && rRows.length > 0) {
            setRiderInfoMap((prev) => {
              const next = { ...prev };
              for (const row of rRows as Array<{ id: string; name?: string; phone?: string }>) {
                if (row?.id && row?.phone) {
                  next[row.id] = { name: row.name || "Delivery Rider", phone: row.phone };
                }
              }
              return next;
            });
          }
        });
    }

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
      : "Cooking";

  const simpleSteps = [
    { key: "cooking", label: "Cooking" },
    { key: "gate", label: "At the Gate" },
    { key: "done", label: "Delivered" },
  ];
  const activeStepIdx =
    status === "delivered"
      ? 2
      : status === "arrived"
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

  const ringRadius = 64;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const remainingSec = Math.max(0, diffSec);
  const ringRatio = isLate
    ? 1
    : status === "delivered" || status === "arrived"
    ? 1
    : Math.max(0.04, Math.min(1, remainingSec / totalSec));
  const ringDashOffset = ringCircumference * (1 - ringRatio);
  const ringColor = isLate
    ? "#ef4444"
    : status === "delivered" || status === "arrived"
    ? "#10b981"
    : "#f59e0b";

  const liveAny = live as unknown as {
    assigned_rider_id?: string;
    rider_id?: string;
    rider_name?: string;
    rider_phone?: string;
  } | null;
  const riderLookupKey = liveAny?.assigned_rider_id || liveAny?.rider_id || "";
  const assignedRider =
    (liveAny?.rider_phone
      ? { name: liveAny.rider_name || "Delivery Rider", phone: liveAny.rider_phone }
      : null) || (riderLookupKey ? riderInfoMap[riderLookupKey] || null : null);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/82 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[390px] rounded-[28px] shadow-[0_40px_110px_rgba(0,0,0,0.92)] overflow-hidden"
      >
        {/* ═══ TOP STUB: Crisp Warm Ivory Boarding-Pass Card ═══ */}
        <div className="bg-[#faf7f2] text-[#181512] px-6 pt-5 pb-6 relative">
          {/* Header Row */}
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-dashed border-stone-300">
            <div className="min-w-0">
              <div className="text-[9px] font-black uppercase tracking-[0.28em] text-amber-700">
                Shinwari Hotel • Pass
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span
                  className={`h-2 w-2 rounded-full ${
                    status === "delivered" || status === "arrived"
                      ? "bg-emerald-500"
                      : isLate
                      ? "bg-red-500 animate-pulse"
                      : "bg-amber-500 animate-pulse"
                  }`}
                />
                <span className="font-mono text-base font-black tracking-tight text-[#181512]">
                  {activeItem ? `ORDER #${orderNumber}` : "LIVE TRACK"}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={syncOrders}
                disabled={loading}
                aria-label="Refresh"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-stone-600 hover:text-stone-950 hover:bg-stone-200/70 transition"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-stone-600 hover:text-stone-950 hover:bg-stone-200/70 transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Multi-Order Pill Switcher */}
          {storedOrders.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pt-3 pb-1">
              {storedOrders.map((ord) => {
                const isSelected = ord.orderId === activeItem?.orderId;
                return (
                  <button
                    key={ord.orderId}
                    type="button"
                    onClick={() => setSelectedId(ord.orderId)}
                    className={`rounded-full px-3 py-1 text-[11px] font-mono font-bold whitespace-nowrap shrink-0 transition ${
                      isSelected
                        ? "bg-[#181512] text-amber-300"
                        : "bg-stone-200/80 text-stone-700 hover:bg-stone-300"
                    }`}
                  >
                    #{ord.orderNumber || "Order"}
                  </button>
                );
              })}
            </div>
          )}

          {activeItem ? (
            <>
              {/* Clean OTP / Big QR Toggle */}
              <div className="pt-4 space-y-3">
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-stone-200/80 p-1">
                  <button
                    type="button"
                    onClick={() => setPassView("otp")}
                    className={`rounded-lg py-1.5 text-[11px] font-extrabold transition ${
                      passView === "otp"
                        ? "bg-[#181512] text-amber-300 shadow-sm"
                        : "text-stone-600 hover:text-stone-900"
                    }`}
                  >
                    View OTP
                  </button>
                  <button
                    type="button"
                    onClick={() => setPassView("qr")}
                    className={`rounded-lg py-1.5 text-[11px] font-extrabold transition ${
                      passView === "qr"
                        ? "bg-[#181512] text-amber-300 shadow-sm"
                        : "text-stone-600 hover:text-stone-900"
                    }`}
                  >
                    View QR Code
                  </button>
                </div>

                {passView === "qr" ? (
                  <div className="flex flex-col items-center justify-center py-2 space-y-2">
                    {!otpProtectedMask && otpCode ? (
                      <button
                        type="button"
                        onClick={() => setPassView("otp")}
                        className="rounded-2xl bg-white p-3 border-2 border-[#181512] shadow-lg"
                      >
                        <LocalQrCode
                          value={`SHINWARI-${orderNumber}-${otpCode}`}
                          size={184}
                          alt={`QR #${orderNumber}`}
                          className="block rounded-md"
                        />
                      </button>
                    ) : (
                      <div className="h-44 w-44 rounded-2xl bg-stone-200 flex items-center justify-center text-xs text-stone-500">
                        QR Hidden
                      </div>
                    )}
                    <div className="text-[11px] font-bold text-stone-600">
                      Let rider scan this code • OTP:{" "}
                      <span className="font-mono font-black text-[#181512]">
                        {otpProtectedMask ? "•••••" : otpCode}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="otp-protected select-none flex items-center justify-between gap-4 pt-1">
                    <div className="space-y-1 min-w-0">
                      <div className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-stone-500">
                        Verification OTP
                      </div>
                      {otpProtectedMask ? (
                        <div className="font-mono text-3xl font-black tracking-[0.22em] text-stone-300 blur-[3px]">
                          •••••
                        </div>
                      ) : (
                        <div className="font-mono text-[38px] leading-none font-black tracking-[0.1em] text-[#181512]">
                          {otpCode || "—"}
                        </div>
                      )}
                      <div className="text-[11px] font-medium text-stone-500 pt-1">
                        {isTakeaway ? "Show at counter pickup" : "Share with rider at gate"}
                      </div>
                    </div>

                    {!otpProtectedMask && otpCode ? (
                      <button
                        type="button"
                        onClick={() => setPassView("qr")}
                        title="Tap to enlarge QR"
                        className="rounded-xl bg-white p-1.5 shrink-0 border-2 border-[#181512] shadow-md hover:scale-105 transition"
                      >
                        <LocalQrCode
                          value={`SHINWARI-${orderNumber}-${otpCode}`}
                          size={88}
                          alt={`QR #${orderNumber}`}
                          className="block rounded-sm"
                        />
                      </button>
                    ) : null}
                  </div>
                )}
              </div>

              {/* Assigned Rider Contact Strip (appears once rider is assigned!) */}
              {!isTakeaway && assignedRider && (
                <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-stone-900 text-[#faf7f2] px-3.5 py-2.5 shadow-sm">
                  <div className="min-w-0">
                    <div className="text-[9px] font-bold uppercase tracking-[0.2em] text-amber-300">
                      Assigned Rider
                    </div>
                    <div className="text-xs font-bold truncate">
                      {assignedRider.name} ·{" "}
                      <span className="font-mono text-amber-200">{assignedRider.phone}</span>
                    </div>
                  </div>
                  <a
                    href={`tel:${assignedRider.phone}`}
                    className="shrink-0 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 px-3 py-1.5 text-[11px] font-black transition"
                  >
                    Call
                  </a>
                </div>
              )}
            </>
          ) : (
            <div className="py-12 text-center text-sm text-stone-500">
              No active orders right now.
            </div>
          )}
        </div>

        {/* ═══ PERFORATED TICKET TEAR LINE (Semis + Dashed Seam) ═══ */}
        <div className="relative flex items-center bg-[#141210] h-5">
          <span className="absolute -left-2.5 h-5 w-5 rounded-full bg-black/90" />
          <div className="w-full border-t-2 border-dashed border-white/15 mx-4" />
          <span className="absolute -right-2.5 h-5 w-5 rounded-full bg-black/90" />
        </div>

        {/* ═══ LOWER STAGE: Deep Smoky Obsidian Live Timer ═══ */}
        {activeItem && (
          <div className="bg-[#141210] text-[#faf7f2]">
            <div className="px-6 py-6 flex flex-col items-center text-center space-y-3.5">
              {showSlaTimer ? (
                <div className="relative h-44 w-44 flex items-center justify-center">
                  <div
                    aria-hidden="true"
                    className="absolute inset-4 rounded-full blur-2xl opacity-35"
                    style={{ backgroundColor: ringColor }}
                  />
                  <svg className="relative h-44 w-44 -rotate-90" viewBox="0 0 156 156">
                    <circle
                      cx="78"
                      cy="78"
                      r={ringRadius}
                      fill="none"
                      stroke="rgba(255,255,255,0.08)"
                      strokeWidth="10"
                    />
                    <circle
                      cx="78"
                      cy="78"
                      r={ringRadius}
                      fill="none"
                      stroke={ringColor}
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringDashOffset}
                      className="transition-all duration-700"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center px-3">
                    <span
                      className={`font-mono text-3xl font-black tracking-tight leading-none ${
                        isLate
                          ? "text-red-400"
                          : status === "delivered" || status === "arrived"
                          ? "text-emerald-300"
                          : "text-[#faf7f2]"
                      }`}
                    >
                      {status === "delivered" || status === "arrived"
                        ? "✓"
                        : isLate
                        ? `+${fmtMMSS(diffSec)}`
                        : fmtMMSS(remainingSec)}
                    </span>
                    <span className="mt-1.5 text-[10px] font-bold uppercase tracking-[0.22em] text-white/55">
                      {status === "delivered"
                        ? "Done"
                        : status === "arrived"
                        ? "Arrived"
                        : isLate
                        ? "Late"
                        : "Remaining"}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="py-3 flex items-center gap-3">
                  {simpleSteps.map((s, idx) => {
                    const isActive = idx === activeStepIdx;
                    const isDone = idx < activeStepIdx || status === "delivered";
                    return (
                      <React.Fragment key={s.key}>
                        <span
                          className={`text-xs font-bold ${
                            isActive
                              ? "text-amber-300"
                              : isDone
                              ? "text-emerald-300"
                              : "text-white/35"
                          }`}
                        >
                          {s.label}
                        </span>
                        {idx < simpleSteps.length - 1 && (
                          <span className="h-px w-6 bg-white/15" />
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              )}

              <div className="space-y-1">
                <span
                  className={`inline-flex items-center rounded-full px-4 py-1 text-xs font-extrabold tracking-wide ${
                    isLate
                      ? "bg-red-500/20 text-red-300 border border-red-400/30"
                      : status === "delivered" || status === "arrived"
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                      : "bg-amber-400/20 text-amber-200 border border-amber-400/30"
                  }`}
                >
                  {stageLabel}
                </span>
                {showSlaTimer && (
                  <div className="font-mono text-[11px] text-white/50 pt-0.5">
                    {fmtMMSS(elapsedSec)} elapsed · {effectivePromisedMins}m promise
                  </div>
                )}
              </div>

              {!isTakeaway && !guaranteeEnabled && (
                <div className="text-[11px] text-amber-200/80">
                  {offBannerMessage || "On-time guarantee is currently paused."}
                </div>
              )}
            </div>

            {/* Bottom Summary Trigger */}
            <button
              type="button"
              onClick={() => setShowInvoicePopup(true)}
              className="w-full flex items-center justify-between border-t border-white/10 bg-white/[0.03] hover:bg-white/[0.08] px-6 py-4 text-sm transition"
            >
              <span className="text-[#faf7f2] font-bold flex items-center gap-2">
                View Receipt
                <span className="text-amber-300 text-xs">→</span>
              </span>
              <span className="font-mono text-base font-black text-amber-300">
                Rs. {totalAmount.toLocaleString("en-PK")}
              </span>
            </button>
          </div>
        )}

        {/* ═══ EDITORIAL THERMAL RECEIPT OVERLAY ═══ */}
        {showInvoicePopup && activeItem && (
          <div
            onClick={() => setShowInvoicePopup(false)}
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full rounded-2xl bg-[#faf7f2] text-[#181512] overflow-hidden shadow-[0_30px_70px_rgba(0,0,0,0.75)]"
            >
              {/* Receipt Header */}
              <div className="px-5 pt-5 pb-3.5 text-center relative border-b-2 border-dashed border-stone-300">
                <button
                  type="button"
                  onClick={() => setShowInvoicePopup(false)}
                  aria-label="Close"
                  className="absolute right-3.5 top-3.5 inline-flex h-7 w-7 items-center justify-center rounded-full text-stone-500 hover:text-stone-950 hover:bg-stone-200"
                >
                  <X className="h-4 w-4" />
                </button>
                <div className="text-[10px] font-black uppercase tracking-[0.26em] text-amber-700">
                  Shinwari Hotel
                </div>
                <div className="font-mono text-lg font-black text-[#181512] mt-0.5">
                  RECEIPT #{orderNumber}
                </div>
                <div className="text-[10px] font-semibold text-stone-500 uppercase tracking-wider mt-0.5">
                  {isTakeaway ? "Counter Takeaway" : "Home Delivery"}
                </div>
              </div>

              {/* Line Items */}
              <div className="px-5 py-4 max-h-52 overflow-y-auto space-y-3 text-xs">
                {items.length > 0 ? (
                  items.map((it, idx) => (
                    <div
                      key={idx}
                      className="flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded bg-[#181512] px-1 font-mono text-[10px] font-bold text-amber-300 mr-2">
                          {it.quantity}×
                        </span>
                        <span className="font-bold text-[#181512]">{it.name}</span>
                        {it.variation ? (
                          <span className="block text-[10px] text-stone-500 pl-7">
                            {it.variation}
                          </span>
                        ) : null}
                      </div>
                      <span className="font-mono font-bold text-[#181512] shrink-0">
                        Rs. {Number(it.line_total || 0).toLocaleString("en-PK")}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="text-stone-400 text-center py-4">No items</div>
                )}
              </div>

              {/* Totals Band */}
              <div className="px-5 pb-4 pt-3 border-t-2 border-dashed border-stone-300 space-y-1.5 text-xs">
                {invoice?.delivery_fee ? (
                  <div className="flex justify-between text-stone-600">
                    <span>Delivery Fee</span>
                    <span className="font-mono font-semibold">
                      Rs. {Number(invoice.delivery_fee).toLocaleString("en-PK")}
                    </span>
                  </div>
                ) : null}
                {invoice?.discount_amount ? (
                  <div className="flex justify-between text-emerald-700 font-semibold">
                    <span>Discount</span>
                    <span className="font-mono">
                      -Rs. {Number(invoice.discount_amount).toLocaleString("en-PK")}
                    </span>
                  </div>
                ) : null}

                <div className="mt-2 rounded-xl bg-[#181512] text-[#faf7f2] px-4 py-3 flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-amber-200">
                    Total Payable
                  </span>
                  <span className="font-mono text-base font-black text-amber-300">
                    {invoice?.billing_status === "free_late_guarantee"
                      ? "Rs. 0"
                      : `Rs. ${totalAmount.toLocaleString("en-PK")}`}
                  </span>
                </div>

                <div className="flex gap-2 pt-2.5">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-100 py-2.5 text-xs font-bold text-[#181512]"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowInvoicePopup(false)}
                    className="flex-1 rounded-xl bg-amber-400 text-zinc-950 hover:bg-amber-300 py-2.5 text-xs font-black"
                  >
                    Done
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
