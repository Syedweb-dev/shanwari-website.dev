"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Flame,
  KeyRound,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { OrderRecord } from "@/lib/types";
import LocalQrCode from "@/components/LocalQrCode";
import { formatRs } from "@/lib/utils";

function formatCountdown(deadline?: string | null, stoppedAt?: string | null) {
  if (!deadline) return null;
  const end = stoppedAt ? new Date(stoppedAt).getTime() : Date.now();
  const diff = new Date(deadline).getTime() - end;
  const abs = Math.abs(Math.floor(diff / 1000));
  const m = Math.floor(abs / 60);
  const s = abs % 60;
  const formatted = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return diff >= 0 ? `${formatted} left` : `Late by ${formatted}`;
}

function getOrderIdentityCode(order: OrderRecord): string {
  if (order.delivery_otp && order.delivery_otp.trim().length > 0) {
    return order.delivery_otp.trim();
  }
  return "";
}

function TrackOrderContent() {
  const searchParams = useSearchParams();
  const paramId = searchParams.get("id");
  const paramToken = searchParams.get("token");

  const [orderId, setOrderId] = useState<string | null>(paramId);
  const [token, setToken] = useState<string | null>(paramToken);
  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const [guaranteeEnabled, setGuaranteeEnabled] = useState(true);

  useEffect(() => {
    if (paramId && paramToken) {
      setOrderId(paramId);
      setToken(paramToken);
      return;
    }
    try {
      let parsed: Record<string, string> | null = null;
      const raw = localStorage.getItem("shinwari_active_order");
      if (raw) {
        parsed = JSON.parse(raw);
      } else {
        const rawList = localStorage.getItem("shinwari_active_orders");
        if (rawList) {
          const arr = JSON.parse(rawList);
          if (Array.isArray(arr) && arr.length > 0) parsed = arr[0];
        }
      }
      if (parsed) {
        const savedId = parsed.orderId || parsed.id || null;
        const savedToken = parsed.token || parsed.tracking_token || null;
        setOrderId(savedId);
        setToken(savedToken);
      } else {
        setLoading(false);
      }
    } catch {
      setLoading(false);
    }
  }, [paramId, paramToken]);

  const fetchOrder = useCallback(async () => {
    if (!orderId) {
      setLoading(false);
      return;
    }
    if (!isSupabaseConfigured || !token) {
      try {
        const raw = localStorage.getItem("shinwari_active_order");
        if (raw) {
          const p = JSON.parse(raw);
          setOrder({
            id: p.orderId || p.id || orderId,
            order_number: Number(p.orderNumber || p.order_number || 1000),
            tracking_token: p.token || p.tracking_token || "",
            order_type: p.orderType || p.order_type || "delivery",
            status: p.status || "pending",
            customer_name: p.customerName || "",
            customer_phone: p.customerPhone || "",
            delivery_address: "",
            cooking_notes: "",
            delivery_otp: p.otp || p.delivery_otp || "",
            sla_eligible: false,
            sla_promised_minutes: 35,
            late_guarantee_triggered: false,
            ordered_at: p.createdAt || new Date().toISOString(),
          } as unknown as OrderRecord);
        }
      } catch {
        // ignore
      }
      setLoading(false);
      return;
    }
    supabase
      .from("sla_settings")
      .select("guarantee_enabled")
      .eq("id", 1)
      .maybeSingle()
      .then(({ data: slaData }) => {
        if (typeof slaData?.guarantee_enabled === "boolean") {
          setGuaranteeEnabled(slaData.guarantee_enabled);
        }
      });

    const { data, error } = await supabase.rpc("get_customer_order", {
      p_order_id: orderId,
      p_tracking_token: token,
    });
    if (!error && data) {
      const rec = data as OrderRecord;
      setOrder(rec);
      if (rec.status === "delivered" || rec.status === "cancelled") {
        localStorage.removeItem("shinwari_active_order");
        window.dispatchEvent(new Event("shinwari_order_updated"));
      }
    }
    setLoading(false);
  }, [orderId, token]);

  useEffect(() => {
    fetchOrder();
    const poll = setInterval(fetchOrder, 6000);
    return () => clearInterval(poll);
  }, [fetchOrder]);

  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.22),transparent_50%),radial-gradient(ellipse_at_bottom_right,rgba(190,24,60,0.20),transparent_55%),linear-gradient(145deg,#1b1615_0%,#2b141a_55%,#122b23_100%)] text-white flex items-center justify-center p-6">
        <div className="glass-panel rounded-3xl p-8 text-center">
          <Flame className="h-8 w-8 text-goldSoft mx-auto mb-3 animate-pulse" />
          <p className="text-sm text-slate-300">Loading your live order...</p>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.22),transparent_50%),radial-gradient(ellipse_at_bottom_right,rgba(190,24,60,0.20),transparent_55%),linear-gradient(145deg,#1b1615_0%,#2b141a_55%,#122b23_100%)] text-white flex items-center justify-center p-6">
        <div className="glass-panel rounded-3xl p-8 max-w-md w-full text-center space-y-4">
          <Truck className="h-10 w-10 text-goldSoft mx-auto" />
          <h1 className="font-display text-2xl font-bold">No Active Order Found</h1>
          <p className="text-sm text-slate-300">
            Place a fresh order from our kitchen menu to track it live and view your 5-digit OTP or Pickup Pass here.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full bg-gold hover:bg-amber-300 px-6 py-2.5 text-xs font-extrabold text-zinc-950"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to Menu
          </Link>
        </div>
      </div>
    );
  }

  const isPickupOrDineIn =
    order.order_type === "takeaway";

  const steps = isPickupOrDineIn
    ? [
        { key: "pending", label: "Order Received" },
        { key: "cooking", label: "Preparing" },
        { key: "ready", label: "Ready for Check-In" },
        { key: "delivered", label: "Checked In & Paid" },
      ]
    : [
        { key: "out_for_delivery", label: "On the Way" },
        { key: "arrived", label: "At the Gate" },
        { key: "delivered", label: "Delivered" },
      ];

  const currentIdx = isPickupOrDineIn
    ? order.status === "delivered"
      ? 3
      : order.status === "ready"
      ? 2
      : order.status === "cooking"
      ? 1
      : 0
    : steps.findIndex((s) => s.key === order.status);

  const invoice = Array.isArray(order.invoices)
    ? order.invoices[0]
    : order.invoice || order.invoices;

  const identityCode = getOrderIdentityCode(order);
  const qrPayload = `SHINWARI|ORD:${order.order_number}|CODE:${identityCode}|BILL:${
    invoice?.invoice_number || order.order_number
  }`;

  const countdown =
    guaranteeEnabled && order.sla_eligible && order.order_type === "delivery" && order.status !== "cancelled" && order.deadline_at
      ? formatCountdown(
          order.deadline_at,
          order.arrived_at || order.delivered_at
        )
      : null;

  void tick;

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.22),transparent_50%),radial-gradient(ellipse_at_bottom_right,rgba(190,24,60,0.20),transparent_55%),linear-gradient(145deg,#1b1615_0%,#2b141a_55%,#122b23_100%)] text-white py-10 px-4 sm:px-6 relative overflow-hidden">
      <div
        className="fixed inset-0 bg-cover bg-center opacity-20 pointer-events-none"
        style={{ backgroundImage: "url('/images/dashboard-bg.jpg')" }}
      />

      <div className="relative z-10 mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Menu
          </Link>
          <button
            type="button"
            onClick={fetchOrder}
            className="inline-flex items-center gap-2 rounded-full bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-bold text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-goldSoft">
                Live Order #{order.order_number} • {order.order_type.replace(/_/g, " ")}
              </span>
              <h1 className="mt-1 font-display text-3xl font-bold text-white capitalize">
                {order.status === "cooking"
                  ? "Order Accepted & Preparing"
                  : order.status === "ready"
                  ? "Ready for Counter Check-In"
                  : order.status.replace(/_/g, " ")}
              </h1>
            </div>

            {countdown && (
              <div className="rounded-2xl bg-amber-400/15 border border-amber-300/30 px-4 py-3 text-right">
                <div className="text-[10px] font-bold uppercase tracking-widest text-amber-200 flex items-center justify-end gap-1">
                  <Clock className="h-3 w-3" />
                  SLA Guarantee ({order.sla_promised_minutes}m)
                </div>
                <div className="text-lg font-extrabold text-white">{countdown}</div>
              </div>
            )}
          </div>

          <div
            className={`grid gap-2 ${
              isPickupOrDineIn ? "grid-cols-4" : "grid-cols-5"
            }`}
          >
            {steps.map((s, idx) => {
              const active = idx <= currentIdx;
              return (
                <div key={s.key} className="space-y-1.5 text-center">
                  <div
                    className={`h-2 rounded-full transition-all ${
                      active
                        ? "bg-gold shadow-[0_0_12px_rgba(212,175,55,0.6)]"
                        : "bg-white/10"
                    }`}
                  />
                  <div
                    className={`text-[10px] sm:text-xs font-semibold ${
                      active ? "text-white" : "text-zinc-500"
                    }`}
                  >
                    {s.label}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Delivery 5-Digit OTP Card */}
          {order.order_type === "delivery" &&
            order.status !== "delivered" &&
            order.delivery_otp && (
              <div className="rounded-2xl bg-gradient-to-r from-amber-500/20 via-gold/15 to-amber-500/20 border border-gold/40 p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-2xl bg-gold/20 flex items-center justify-center text-goldSoft">
                    <KeyRound className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="text-xs font-bold uppercase tracking-widest text-amber-200">
                      Your 5-Digit Private Delivery OTP
                    </div>
                    <p className="text-xs text-slate-300">
                      Share this code with the rider at your gate to complete delivery.
                    </p>
                  </div>
                </div>
                <div className="font-mono text-3xl font-black tracking-[0.25em] text-white bg-black/45 px-5 py-2.5 rounded-2xl border border-white/15">
                  {order.delivery_otp}
                </div>
              </div>
            )}

          {/* Takeaway Pickup Identity Pass (QR Code + 5-Digit OTP + Order/Bill ID) */}
          {isPickupOrDineIn &&
            order.status !== "delivered" &&
            order.status !== "cancelled" && (
              <div className="rounded-3xl bg-gradient-to-br from-amber-500/20 via-[#1b202b] to-emerald-500/15 border border-gold/45 p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-6">
                <div className="space-y-3 flex-1">
                  <div className="inline-flex items-center gap-2 rounded-full bg-gold/20 border border-gold/40 px-3 py-1 text-[11px] font-extrabold uppercase tracking-widest text-amber-200">
                    <QrCode className="h-3.5 w-3.5" />
                    {order.order_type === "takeaway"
                      ? "Takeaway Pickup Identity Pass"
                      : "Dine-In Pre-Order Check-In Pass"}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                    Counter par pohanch kar Receptionist ko yeh{" "}
                    <span className="font-bold text-white">QR Code</span>,{" "}
                    <span className="font-bold text-white">5-Digit OTP</span>, ya{" "}
                    <span className="font-bold text-white">Order / Bill Number</span>{" "}
                    dikhayein taake aap ka order check-in aur live verify ho sake.
                  </p>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="rounded-2xl bg-black/45 border border-white/15 p-3">
                      <div className="text-[10px] uppercase tracking-widest text-slate-400">
                        Order / Bill ID
                      </div>
                      <div className="font-mono text-base font-extrabold text-white mt-0.5">
                        #{order.order_number}
                      </div>
                      {invoice?.invoice_number && (
                        <div className="font-mono text-[11px] text-goldSoft">
                          {invoice.invoice_number}
                        </div>
                      )}
                    </div>
                    <div className="rounded-2xl bg-black/45 border border-white/15 p-3">
                      <div className="text-[10px] uppercase tracking-widest text-slate-400">
                        Check-In OTP
                      </div>
                      <div className="font-mono text-2xl font-black tracking-[0.18em] text-emerald-300 mt-0.5">
                        {identityCode}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="shrink-0 flex flex-col items-center gap-2 rounded-2xl bg-white p-3 shadow-2xl">
                  <LocalQrCode
                    value={qrPayload}
                    size={144}
                    alt={`Order #${order.order_number} Check-In QR`}
                    className="h-36 w-36 object-contain"
                  />
                  <span className="text-[10px] font-extrabold tracking-widest text-zinc-900 uppercase">
                    Scan at Reception
                  </span>
                </div>
              </div>
            )}

          {order.late_guarantee_triggered && (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/40 p-4 flex items-center gap-3 text-emerald-300 text-sm font-semibold">
              <ShieldCheck className="h-5 w-5 shrink-0" />
              <span>
                On-Time Guarantee Applied! Your order exceeded the promised time and is FREE.
              </span>
            </div>
          )}
        </div>

        {invoice && (
          <div id="thermal-print-area" className="glass-panel rounded-3xl p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <div className="text-xs text-slate-400">Digital Invoice</div>
                <div className="font-mono text-lg font-bold text-white">
                  {invoice.invoice_number}
                </div>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-full bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-bold text-white"
              >
                <Printer className="h-3.5 w-3.5" />
                Download / Print Bill
              </button>
            </div>

            <div className="space-y-2.5 text-sm">
              {invoice.items_snapshot?.map((item, idx) => (
                <div key={idx} className="flex items-start justify-between gap-4">
                  <div>
                    <span className="font-semibold text-white">
                      {item.quantity}x {item.name}
                    </span>
                    {item.variation && (
                      <span className="ml-2 text-xs text-slate-400">({item.variation})</span>
                    )}
                  </div>
                  <span className="font-bold text-white">{formatRs(item.line_total)}</span>
                </div>
              ))}
            </div>

            <div className="border-t border-white/10 pt-4 space-y-1.5 text-sm">
              <div className="flex justify-between text-slate-300">
                <span>Subtotal</span>
                <span>{formatRs(invoice.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Delivery Fee</span>
                <span>{formatRs(invoice.delivery_fee)}</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>GST</span>
                <span>{formatRs(invoice.tax_amount)}</span>
              </div>
              <div className="flex justify-between text-base font-extrabold text-goldSoft pt-2 border-t border-white/10">
                <span>Total Payable</span>
                <span>
                  {invoice.billing_status === "free_late_guarantee"
                    ? "Rs. 0 (FREE - Late Guarantee)"
                    : formatRs(invoice.grand_total)}
                </span>
              </div>
            </div>

            {order.status === "delivered" && (
              <div className="inline-flex items-center gap-2 text-xs font-bold text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                Verified &amp; Completed
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function TrackOrderPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.22),transparent_50%),radial-gradient(ellipse_at_bottom_right,rgba(190,24,60,0.20),transparent_55%),linear-gradient(145deg,#1b1615_0%,#2b141a_55%,#122b23_100%)] text-white flex items-center justify-center">
          Loading...
        </div>
      }
    >
      <TrackOrderContent />
    </Suspense>
  );
}
