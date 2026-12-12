"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Clock,
  ShieldCheck,
  Printer,
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  RefreshCw,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { OrderRecord } from "@/lib/types";
import { formatCountdown, formatRs } from "@/lib/utils";

function TrackOrderContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get("id") || "";
  const token = searchParams.get("token") || "";

  const [order, setOrder] = useState<OrderRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  const fetchOrder = async () => {
    if (!orderId || !token) {
      setLoading(false);
      return;
    }
    const { data } = await supabase.rpc("get_customer_order", {
      p_order_id: orderId,
      p_tracking_token: token,
    });
    if (data) setOrder(data as OrderRecord);
    setLoading(false);
  };

  useEffect(() => {
    fetchOrder();
    const poll = setInterval(fetchOrder, 6000);
    const timer = setInterval(() => setTick((t) => t + 1), 1000);
    return () => {
      clearInterval(poll);
      clearInterval(timer);
    };
  }, [orderId, token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-obsidian flex items-center justify-center text-zinc-400 text-sm">
        Loading live order status...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-obsidian flex items-center justify-center p-4">
        <div className="glass-panel max-w-md w-full rounded-3xl p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-white">
            Order Not Found
          </h1>
          <p className="text-sm text-zinc-400">
            Please open the tracking link created right after placing your order.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl bg-ember px-5 py-3 text-sm font-semibold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to Menu
          </Link>
        </div>
      </div>
    );
  }

  const countdown = formatCountdown(
    order.deadline_at,
    order.arrived_at || order.delivered_at
  );
  void tick;

  const steps = [
    { key: "pending", label: "Order Received" },
    { key: "accepted", label: "Accepted" },
    { key: "out_for_delivery", label: "Rider On Way" },
    { key: "arrived", label: "At Your Gate" },
    { key: "delivered", label: "Completed" },
  ];

  const mappedStatus =
    order.status === "cooking" || order.status === "ready"
      ? "accepted"
      : order.status;
  const currentIdx = steps.findIndex((s) => s.key === mappedStatus);

  return (
    <div className="min-h-screen bg-obsidian text-zinc-100 py-10 px-4">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-goldSoft hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Menu
          </Link>
          <button
            onClick={fetchOrder}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>

        {/* Live Header & SLA Countdown */}
        <div className="glass-panel rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-widest text-goldSoft">
                Order #{order.order_number} • {order.order_type.toUpperCase()}
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
                {order.status === "delivered"
                  ? "Order Completed"
                  : order.status === "arrived"
                  ? "Rider is at Your Gate — Share OTP!"
                  : order.status === "out_for_delivery"
                  ? "Order Accepted & Rider On The Way"
                  : order.status === "cooking" || order.status === "ready"
                  ? "Order Accepted"
                  : order.status === "cancelled"
                  ? "Order Cancelled"
                  : "Order Received — Waiting for Reception"}
              </h1>
            </div>

            {order.sla_eligible && order.status !== "cancelled" && (
              <div
                className={`rounded-2xl px-4 py-3 border text-right ${
                  countdown.isLate || order.late_guarantee_triggered
                    ? "border-red-500/40 bg-red-500/10"
                    : "border-emerald-500/40 bg-emerald-500/10"
                }`}
              >
                <div className="text-[11px] uppercase tracking-wider text-zinc-300 flex items-center justify-end gap-1">
                  <Clock className="h-3 w-3" />
                  {order.arrived_at ? "Timer Stopped at Gate" : "SLA Timer"}
                </div>
                <div className="text-xl font-bold font-mono text-white">
                  {countdown.text}
                </div>
              </div>
            )}
          </div>

          {/* Progress Bar */}
          {order.status !== "cancelled" && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2">
              {steps.map((s, idx) => {
                const done = idx <= currentIdx;
                return (
                  <div
                    key={s.key}
                    className={`rounded-xl p-2.5 text-center border text-[11px] font-semibold ${
                      done
                        ? "border-ember bg-ember/20 text-white"
                        : "border-white/10 bg-white/5 text-zinc-500"
                    }`}
                  >
                    {s.label}
                  </div>
                );
              })}
            </div>
          )}

          {/* 5-Digit Private OTP Card */}
          {order.order_type === "delivery" && order.status !== "delivered" && (
            <div className="rounded-2xl bg-gradient-to-r from-gold/15 via-ember/15 to-transparent border border-goldSoft/40 p-5 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-goldSoft">
                  <KeyRound className="h-4 w-4" />
                  Your Private 5-Digit Delivery OTP
                </div>
                <p className="text-xs text-zinc-300">
                  Share this code with the rider at your gate to complete delivery.
                </p>
              </div>
              <div className="font-mono text-3xl font-extrabold tracking-[0.2em] text-white bg-black/50 px-4 py-2 rounded-xl border border-white/15">
                {order.delivery_otp}
              </div>
            </div>
          )}

          {order.late_guarantee_triggered && (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-500/40 p-4 flex items-center gap-3 text-sm text-emerald-200">
              <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0" />
              <span>
                <strong>On-Time Guarantee Applied:</strong> Delivery exceeded{" "}
                {order.sla_promised_minutes} minutes — your invoice has been marked FREE!
              </span>
            </div>
          )}
        </div>

        {/* Downloadable / Printable Digital Invoice */}
        {order.invoice && (
          <div
            id="thermal-print-area"
            className="glass-panel rounded-3xl p-6 sm:p-8 space-y-5"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <div className="text-xs text-zinc-400">Digital Invoice</div>
                <div className="font-mono text-lg font-bold text-white">
                  {order.invoice.invoice_number}
                </div>
              </div>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-xl glass-pill hover:bg-white/10 px-4 py-2.5 text-xs font-semibold text-white"
              >
                <Printer className="h-4 w-4 text-goldSoft" />
                Download / Print Bill
              </button>
            </div>

            <div className="space-y-2.5 text-sm">
              {order.invoice.items_snapshot.map((item, idx) => (
                <div key={idx} className="flex justify-between gap-4">
                  <div className="text-zinc-200">
                    {item.quantity}x {item.name}{" "}
                    {item.variation ? `(${item.variation})` : ""}
                  </div>
                  <div className="font-semibold text-white">
                    {formatRs(item.line_total)}
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-white/10 pt-4 space-y-1.5 text-sm">
              <div className="flex justify-between text-zinc-400">
                <span>Subtotal</span>
                <span>{formatRs(order.invoice.subtotal)}</span>
              </div>
              {order.invoice.delivery_fee > 0 && (
                <div className="flex justify-between text-zinc-400">
                  <span>Delivery Fee</span>
                  <span>{formatRs(order.invoice.delivery_fee)}</span>
                </div>
              )}
              {order.invoice.tax_amount > 0 && (
                <div className="flex justify-between text-zinc-400">
                  <span>GST</span>
                  <span>{formatRs(order.invoice.tax_amount)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-white pt-2">
                <span>Total Payable</span>
                <span className="text-goldSoft">
                  {order.invoice.billing_status === "free_late_guarantee"
                    ? "Rs. 0 (FREE - Late Guarantee)"
                    : formatRs(order.invoice.grand_total)}
                </span>
              </div>
            </div>

            {order.status === "delivered" && (
              <div className="flex items-center gap-2 text-xs text-emerald-400 pt-2">
                <CheckCircle2 className="h-4 w-4" />
                <span>Verified & Delivered via 5-Digit Customer OTP</span>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function TrackPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-obsidian flex items-center justify-center text-zinc-400">
          Loading...
        </div>
      }
    >
      <TrackOrderContent />
    </Suspense>
  );
}
