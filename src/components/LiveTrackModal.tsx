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
  ShieldCheck,
  ShoppingBag,
  Truck,
  X,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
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
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [searchInput, setSearchInput] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [manualOrder, setManualOrder] = useState<OrderRecord | null>(null);

  const syncOrders = useCallback(async () => {
    const list = readStoredActiveOrders();
    setStoredOrders(list);
    if (list.length > 0 && (!selectedId || !list.some((o) => o.orderId === selectedId))) {
      setSelectedId(list[0].orderId);
    }

    if (!isSupabaseConfigured) return;

    supabase
      .from("sla_settings")
      .select("promised_minutes")
      .eq("id", 1)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.promised_minutes) {
          setPromisedMinutes(Number(data.promised_minutes));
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
          // Order no longer exists in database -> remove from localStorage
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
    const timer = setInterval(syncOrders, 4000);
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => {
      clearInterval(timer);
      clearInterval(tick);
    };
  }, [isOpen, syncOrders]);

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
      const isOrderNum = /^\d{1,6}$/.test(raw);
      let query = supabase.from("orders").select("*, invoices(*)");
      if (isOrderNum) {
        query = query.eq("order_number", Number(raw));
      } else {
        const digits = raw.replace(/[^0-9]/g, "");
        const pattern = digits.length >= 7 ? digits.slice(-10) : raw;
        query = query.ilike("customer_phone", `%${pattern}%`);
      }
      const { data, error } = await query
        .order("ordered_at", { ascending: false })
        .limit(1)
        .maybeSingle();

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
  const otpCode = getDeterministicOtp(
    orderNumber,
    live?.delivery_otp || activeItem?.otp
  );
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
  const steps = isTakeaway
    ? [
        { key: "pending", label: "Pending" },
        { key: "cooking", label: "Preparing" },
        { key: "ready", label: "Ready" },
        { key: "delivered", label: "Verified & Paid" },
      ]
    : [
        { key: "pending", label: "Pending" },
        { key: "cooking", label: "Preparing" },
        { key: "out_for_delivery", label: "On the Way" },
        { key: "arrived", label: "At the Gate" },
        { key: "delivered", label: "Delivered" },
      ];

  const stepIdx = isTakeaway
    ? status === "delivered"
      ? 3
      : status === "ready"
      ? 2
      : status === "cooking"
      ? 1
      : 0
    : status === "ready"
    ? 1
    : Math.max(
        0,
        steps.findIndex((s) => s.key === status)
      );

  // Circular Timer & Status Calculation
  const startIso = live?.accepted_at || live?.ordered_at || activeItem?.createdAt;
  const startMs = startIso ? new Date(startIso).getTime() : nowMs;
  const totalSec = Math.max(1, promisedMinutes * 60);
  const elapsedSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const remSec = Math.max(0, totalSec - elapsedSec);
  const minsLeft = String(Math.floor(remSec / 60)).padStart(2, "0");
  const secsLeft = String(remSec % 60).padStart(2, "0");

  const statusLabel =
    status === "pending"
      ? "Pending"
      : status === "cooking" || status === "ready"
      ? isTakeaway
        ? "Ready for Pickup"
        : "Preparing"
      : status === "out_for_delivery"
      ? "On the Way"
      : status === "arrived"
      ? "At the Gate"
      : "Delivered";

  const statusColor =
    status === "arrived"
      ? "#34d399"
      : status === "out_for_delivery"
      ? "#f59e0b"
      : status === "pending"
      ? "#94a3b8"
      : "#fbbf24";

  const ringRadius = 74;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const statusRatio =
    status === "delivered"
      ? 1
      : status === "arrived"
      ? 0.9
      : status === "out_for_delivery"
      ? 0.68
      : status === "cooking" || status === "ready"
      ? 0.42
      : 0.18;
  const ringRatio = !isTakeaway && startIso ? Math.max(0.08, remSec / totalSec) : statusRatio;
  const ringDashOffset = ringCircumference * (1 - ringRatio);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl bg-[#0e121a] border border-white/15 text-white shadow-[0_28px_80px_rgba(0,0,0,0.75)]"
      >
        {/* Formal Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 sm:px-6 py-4 bg-[#0e121a]/95 backdrop-blur-xl border-b border-white/10">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-amber-300">
              {hotelName} • Live Order Desk
            </p>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-white">
              Active Orders &amp; Verification Pass
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={syncOrders}
              title="Refresh Live Status"
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 px-3 py-1.5 text-xs font-semibold text-slate-200 transition"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white transition"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {/* Manual Order Lookup */}
          <form onSubmit={handleManualSearch} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by Order # (e.g. 1042) or Phone Number..."
                className="w-full rounded-xl bg-white/5 border border-white/15 pl-10 pr-4 py-2.5 text-xs sm:text-sm text-white placeholder-slate-400 focus:outline-none focus:border-amber-400"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={searching}
                className="rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 px-4 py-2.5 text-xs font-extrabold text-zinc-950 transition shrink-0"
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
                  className="rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2.5 text-xs font-semibold text-slate-200 transition shrink-0"
                >
                  Clear
                </button>
              )}
            </div>
          </form>

          {searchError && (
            <div className="rounded-xl bg-red-500/15 border border-red-400/35 px-3.5 py-2.5 text-xs text-red-200">
              {searchError}
            </div>
          )}

          {!hasDisplayOrder ? (
            <div className="py-8 text-center space-y-3">
              <div className="mx-auto h-14 w-14 rounded-2xl bg-amber-400/15 border border-amber-300/30 flex items-center justify-center text-amber-300">
                <Truck className="h-7 w-7" />
              </div>
              <h3 className="font-display text-xl font-bold text-white">
                No Active Orders Found
              </h3>
              <p className="text-xs sm:text-sm text-slate-400 max-w-sm mx-auto">
                Place a Delivery or Takeaway order to view its live status, 5-digit OTP, and QR pass here, or search above using your Order # or phone number.
              </p>
            </div>
          ) : (
            <>
              {/* Multiple Active Order Selector */}
              {!manualOrder && activeItem && storedOrders.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {storedOrders.map((ord) => {
                    const active = ord.orderId === activeItem?.orderId;
                    return (
                      <button
                        key={ord.orderId}
                        type="button"
                        onClick={() => setSelectedId(ord.orderId)}
                        className={`rounded-full px-3.5 py-1.5 text-xs font-bold border transition ${
                          active
                            ? "bg-amber-400 text-zinc-950 border-amber-300 shadow"
                            : "bg-white/5 text-slate-300 border-white/10 hover:bg-white/10"
                        }`}
                      >
                        Order #{ord.orderNumber} ({ord.orderType === "takeaway" ? "Takeaway" : "Delivery"})
                      </button>
                    );
                  })}
                </div>
              )}

              {/* TOP: Formal OTP + QR Code Verification Card */}
              <div className="rounded-2xl bg-gradient-to-br from-amber-500/15 via-[#171c28] to-emerald-500/10 border border-amber-400/35 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-4 items-center">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-xl font-extrabold text-amber-300">
                      Order #{orderNumber}
                    </span>
                    <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                      {isTakeaway ? "Takeaway Pickup" : "Home Delivery"}
                    </span>
                  </div>

                  <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 border border-amber-400/30 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    <KeyRound className="h-3 w-3" />
                    {isTakeaway
                      ? "Counter Payment & Pickup OTP"
                      : "Rider Handover 5-Digit OTP"}
                  </div>

                  <div className="font-mono text-3xl sm:text-4xl font-black tracking-[0.26em] text-white">
                    {otpCode}
                  </div>

                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    {isTakeaway
                      ? "Show this 5-digit OTP or QR code at the counter to pay and collect your order."
                      : "Share this 5-digit OTP with your rider upon arrival at your doorstep."}
                  </p>
                </div>

                <div className="flex flex-col items-center gap-1.5 bg-white rounded-2xl p-2.5 shadow-lg mx-auto sm:mx-0">
                  <img
                    src={qrUrl}
                    alt={`Order #${orderNumber} QR Pass`}
                    className="h-24 w-24 sm:h-28 sm:w-28 object-contain"
                  />
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-zinc-800">
                    <QrCode className="h-3 w-3" />
                    #{orderNumber} • {otpCode}
                  </span>
                </div>
              </div>

              {/* CIRCULAR TIMER & LIVE STATUS DIAL */}
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-5 flex flex-col items-center gap-5">
                <div className="relative h-44 w-44 flex items-center justify-center">
                  <svg className="h-44 w-44 -rotate-90" viewBox="0 0 180 180">
                    <circle
                      cx="90"
                      cy="90"
                      r={ringRadius}
                      fill="none"
                      stroke="rgba(255,255,255,0.08)"
                      strokeWidth="10"
                    />
                    <circle
                      cx="90"
                      cy="90"
                      r={ringRadius}
                      fill="none"
                      stroke={statusColor}
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringDashOffset}
                      className="transition-all duration-700"
                    />
                  </svg>

                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
                    {!isTakeaway && (
                      <div className="inline-flex items-center gap-1 font-mono text-2xl font-black text-white">
                        <Clock className="h-4 w-4 text-amber-300" />
                        <span>
                          {minsLeft}:{secsLeft}
                        </span>
                      </div>
                    )}
                    <div
                      className={`font-display text-sm font-extrabold uppercase tracking-wider mt-1 ${
                        status === "arrived"
                          ? "text-emerald-300"
                          : status === "out_for_delivery"
                          ? "text-amber-300"
                          : "text-slate-200"
                      }`}
                    >
                      {statusLabel}
                    </div>
                    {!isTakeaway && (
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {status === "pending"
                          ? "Confirming order..."
                          : status === "arrived"
                          ? "Rider is at your gate"
                          : `${promisedMinutes}m SLA Timer`}
                      </div>
                    )}
                  </div>
                </div>

                {/* Progress Bar */}
                <div
                  className={`w-full grid gap-2 ${
                    isTakeaway ? "grid-cols-4" : "grid-cols-5"
                  }`}
                >
                  {steps.map((s, idx) => {
                    const done = idx <= stepIdx;
                    return (
                      <div key={s.key} className="text-center space-y-1.5">
                        <div
                          className={`h-1.5 rounded-full transition-all ${
                            done
                              ? "bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.5)]"
                              : "bg-white/10"
                          }`}
                        />
                        <div
                          className={`text-[10px] font-semibold ${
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

              {/* Formal Itemized Summary */}
              {itemsList.length > 0 && (
                <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-4 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400 border-b border-white/10 pb-2">
                    <span className="inline-flex items-center gap-1.5">
                      <ShoppingBag className="h-3.5 w-3.5 text-amber-300" />
                      Order Summary
                    </span>
                    <span>Amount</span>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    {itemsList.map((it, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-2 text-slate-200">
                        <span>
                          {it.quantity}x {it.name}
                          {it.variation ? ` (${it.variation})` : ""}
                        </span>
                        <span className="font-semibold">
                          {formatRs(
                            Number(it.line_total || (it.unit_price || 0) * it.quantity)
                          )}
                        </span>
                      </div>
                    ))}
                  </div>

                  {totalAmount > 0 && (
                    <div className="flex items-center justify-between pt-2.5 border-t border-white/10 text-sm font-extrabold text-amber-300">
                      <span>Total Payable</span>
                      <span>{formatRs(totalAmount)}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] text-emerald-300 font-semibold">
                  <ShieldCheck className="h-4 w-4" />
                  Live synced with {hotelName} counter
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-bold text-white transition"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print Pass
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 hover:bg-amber-300 px-5 py-2 text-xs font-extrabold text-zinc-950 transition"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Done
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
