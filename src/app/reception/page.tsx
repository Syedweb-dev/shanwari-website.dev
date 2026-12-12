"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  BellOff,
  Printer,
  Check,
  ChefHat,
  Truck,
  XCircle,
  Plus,
  LogOut,
  Phone,
  MapPin,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { InvoiceData, OrderRecord, Product, Rider } from "@/lib/types";
import { formatCountdown, formatRs } from "@/lib/utils";

function playOrderChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = new AudioCtx();
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = "sine";
    osc2.type = "triangle";
    osc1.frequency.setValueAtTime(660, ctx.currentTime);
    osc2.frequency.setValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc1.start();
    osc2.start(ctx.currentTime + 0.12);
    osc1.stop(ctx.currentTime + 0.55);
    osc2.stop(ctx.currentTime + 0.55);
  } catch {
    // Audio blocked until user interacts
  }
}

export default function ReceptionPage() {
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [activeTab, setActiveTab] = useState<string>("pending");
  const [selectedRiders, setSelectedRiders] = useState<Record<string, string>>({});
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [printData, setPrintData] = useState<{
    mode: "kot" | "bill";
    order: OrderRecord;
  } | null>(null);

  // Quick Walk-in POS Modal
  const [posOpen, setPosOpen] = useState(false);
  const [posName, setPosName] = useState("Walk-In Customer");
  const [posPhone, setPosPhone] = useState("03000000000");
  const [posProductId, setPosProductId] = useState("");
  const [posQty, setPosQty] = useState(1);
  const [posPaid, setPosPaid] = useState(true);

  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;

  useEffect(() => {
    const unlocked = sessionStorage.getItem("shinwari_reception_unlocked") === "true";
    if (!unlocked) return;
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) setUserEmail(data.user.email || "Staff");
    });
  }, []);

  const loadAll = async () => {
    const [ordersRes, ridersRes, prodRes] = await Promise.all([
      supabase
        .from("orders")
        .select("*, invoices(*)")
        .order("ordered_at", { ascending: false })
        .limit(120),
      supabase.from("riders").select("*").eq("is_active", true),
      supabase.from("products").select("*").eq("is_available", true),
    ]);

    if (ordersRes.data) setOrders(ordersRes.data as OrderRecord[]);
    if (ridersRes.data) setRiders(ridersRes.data as Rider[]);
    if (prodRes.data) {
      setProducts(prodRes.data as Product[]);
      if (prodRes.data.length > 0 && !posProductId) {
        setPosProductId(prodRes.data[0].id);
      }
    }
  };

  useEffect(() => {
    if (!userEmail) return;
    loadAll();

    const channel = supabase
      .channel("reception-orders-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        (payload) => {
          loadAll();
          if (payload.eventType === "INSERT" && soundRef.current) {
            playOrderChime();
          }
        }
      )
      .subscribe();

    const backupInterval = setInterval(loadAll, 15000);
    return () => {
      supabase.removeChannel(channel);
      clearInterval(backupInterval);
    };
  }, [userEmail]);

  const pendingCount = orders.filter((o) => o.status === "pending").length;

  useEffect(() => {
    document.title =
      pendingCount > 0
        ? `(${pendingCount}) New Orders! — Reception`
        : "Reception Live Desk — Shinwari Hotel";
  }, [pendingCount]);

  useEffect(() => {
    if (!soundEnabled || pendingCount === 0) return;
    const loop = setInterval(() => {
      playOrderChime();
    }, 10000);
    return () => clearInterval(loop);
  }, [soundEnabled, pendingCount]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) setAuthError(error.message);
    else {
      sessionStorage.setItem("shinwari_reception_unlocked", "true");
      setUserEmail(data.user?.email || "Staff");
    }
  };

  const updateOrderStatus = async (
    orderId: string,
    status: OrderRecord["status"],
    extra: Record<string, unknown> = {}
  ) => {
    await supabase
      .from("orders")
      .update({ status, ...extra })
      .eq("id", orderId);
    loadAll();
  };

  const triggerThermalPrint = (mode: "kot" | "bill", order: OrderRecord) => {
    setPrintData({ mode, order });
    setTimeout(() => window.print(), 150);
  };

  const handleCreateWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!posProductId) return;
    const { data, error } = await supabase.rpc("create_order", {
      p_idempotency_key: `pos-${Date.now()}`,
      p_order_type: "walk_in",
      p_customer_name: posName.trim() || "Walk-In",
      p_customer_phone: posPhone.trim() || "03000000000",
      p_delivery_address: "Counter Walk-In",
      p_delivery_lat: null,
      p_delivery_lng: null,
      p_cooking_notes: posPaid ? "Counter Walk-In (Paid)" : "Counter Walk-In",
      p_items: [{ product_id: posProductId, quantity: posQty, addons: [] }],
    });
    if (!error && data?.order_id && posPaid) {
      await Promise.all([
        supabase
          .from("orders")
          .update({ status: "delivered", delivered_at: new Date().toISOString() })
          .eq("id", data.order_id),
        supabase
          .from("invoices")
          .update({ billing_status: "paid" })
          .eq("order_id", data.order_id),
      ]);
    }
    setPosOpen(false);
    loadAll();
  };

  if (!userEmail) {
    return (
      <div className="min-h-screen bg-obsidian flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="glass-panel max-w-sm w-full rounded-3xl p-7 space-y-4"
        >
          <h1 className="font-display text-2xl font-bold text-white">
            Receptionist Desk Login
          </h1>
          <p className="text-xs text-zinc-400">
            Sign in with your Supabase Staff / Admin account.
          </p>
          <input
            type="email"
            required
            placeholder="Staff Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-white"
          />
          <input
            type="password"
            required
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-white"
          />
          {authError && <p className="text-xs text-red-400">{authError}</p>}
          <button
            type="submit"
            className="w-full rounded-xl bg-ember hover:bg-emberHover py-3 text-sm font-semibold text-white"
          >
            Open Live Desk
          </button>
        </form>
      </div>
    );
  }

  const getInvoice = (o: OrderRecord): InvoiceData | undefined => {
    if (!o.invoices) return o.invoice;
    return Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
  };

  const tabs = [
    { id: "pending", label: `New (${pendingCount})` },
    {
      id: "cooking",
      label: `Accepted (${orders.filter((o) => o.status === "cooking" || o.status === "ready").length})`,
    },
    {
      id: "out_for_delivery",
      label: `With Rider (${
        orders.filter(
          (o) => o.status === "out_for_delivery" || o.status === "arrived"
        ).length
      })`,
    },
    { id: "delivered", label: "Completed" },
  ];

  const visibleOrders = orders.filter((o) =>
    activeTab === "out_for_delivery"
      ? o.status === "out_for_delivery" || o.status === "arrived"
      : activeTab === "cooking"
      ? o.status === "cooking" || o.status === "ready"
      : o.status === activeTab
  );

  return (
    <div className="min-h-screen bg-obsidian text-zinc-100 p-4 sm:p-6">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Top Bar */}
        <div className="glass-panel rounded-2xl p-4 sm:px-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white">
              Reception Live Desk
            </h1>
            {pendingCount > 0 && (
              <span className="rounded-full bg-ember px-3 py-1 text-xs font-bold text-white animate-pulse">
                {pendingCount} New Order{pendingCount > 1 ? "s" : ""}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => {
                setSoundEnabled((v) => !v);
                if (!soundEnabled) playOrderChime();
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all ${
                soundEnabled
                  ? "bg-emerald-600 text-white"
                  : "bg-amber-600/80 hover:bg-amber-600 text-white"
              }`}
            >
              {soundEnabled ? (
                <>
                  <Bell className="h-4 w-4" /> Sound Alerts Active
                </>
              ) : (
                <>
                  <BellOff className="h-4 w-4" /> Start Shift (Enable Sound)
                </>
              )}
            </button>

            <button
              onClick={() => setPosOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl glass-pill hover:bg-white/10 px-4 py-2.5 text-xs font-semibold text-goldSoft"
            >
              <Plus className="h-4 w-4" /> Quick Walk-In Bill
            </button>

            <button
              onClick={async () => {
                sessionStorage.removeItem("shinwari_reception_unlocked");
                await supabase.auth.signOut();
                setUserEmail(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl glass-pill px-3.5 py-2.5 text-xs text-zinc-300"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Status Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`shrink-0 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all ${
                activeTab === t.id
                  ? "bg-ember text-white"
                  : "glass-pill text-zinc-300 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Orders Grid */}
        {visibleOrders.length === 0 ? (
          <div className="glass-panel rounded-3xl p-12 text-center text-zinc-400 text-sm">
            No orders in this queue.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {visibleOrders.map((order) => {
              const inv = getInvoice(order);
              const timer = formatCountdown(
                order.deadline_at,
                order.arrived_at || order.delivered_at
              );

              return (
                <div
                  key={order.id}
                  className="glass-panel rounded-3xl p-5 flex flex-col justify-between gap-4 border border-white/15"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold bg-ember/25 text-ember px-2.5 py-1 rounded-lg">
                          #{order.order_number}
                        </span>
                        <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-white/10 text-zinc-200">
                          {order.order_type}
                        </span>
                      </div>
                      {order.sla_eligible && (
                        <span className="font-mono text-xs font-bold text-goldSoft">
                          {timer.text}
                        </span>
                      )}
                    </div>

                    <div>
                      <div className="font-display text-lg font-bold text-white">
                        {order.customer_name}
                      </div>
                      <div className="text-xs text-zinc-400 flex items-center gap-1.5 mt-0.5">
                        <Phone className="h-3 w-3" /> {order.customer_phone}
                      </div>
                      {order.delivery_address && (
                        <div className="text-xs text-zinc-300 flex items-start gap-1.5 mt-1">
                          <MapPin className="h-3.5 w-3.5 text-ember shrink-0 mt-0.5" />
                          <span>{order.delivery_address}</span>
                        </div>
                      )}
                    </div>

                    {/* Items Snapshot */}
                    {inv && (
                      <div className="rounded-2xl bg-white/5 border border-white/10 p-3 text-xs space-y-1">
                        {inv.items_snapshot.map((it, i) => (
                          <div key={i} className="flex justify-between">
                            <span>
                              {it.quantity}x {it.name}{" "}
                              {it.variation ? `(${it.variation})` : ""}
                            </span>
                            <span className="text-zinc-300">
                              {formatRs(it.line_total)}
                            </span>
                          </div>
                        ))}
                        <div className="pt-1.5 mt-1.5 border-t border-white/10 flex justify-between font-bold text-goldSoft">
                          <span>{inv.invoice_number}</span>
                          <span>
                            {inv.billing_status === "free_late_guarantee"
                              ? "FREE (Late)"
                              : formatRs(inv.grand_total)}
                          </span>
                        </div>
                      </div>
                    )}

                    {order.cooking_notes && (
                      <div className="text-xs text-amber-300 bg-amber-500/10 rounded-xl px-3 py-2">
                        Note: {order.cooking_notes}
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => triggerThermalPrint("kot", order)}
                        className="rounded-xl glass-pill hover:bg-white/10 py-2 text-xs font-semibold text-white flex items-center justify-center gap-1.5"
                      >
                        <Printer className="h-3.5 w-3.5" /> Print KOT
                      </button>
                      <button
                        onClick={() => triggerThermalPrint("bill", order)}
                        className="rounded-xl glass-pill hover:bg-white/10 py-2 text-xs font-semibold text-goldSoft flex items-center justify-center gap-1.5"
                      >
                        <Printer className="h-3.5 w-3.5" /> Print Bill
                      </button>
                    </div>

                    {order.status === "pending" && (
                      <div className="space-y-2">
                        {order.order_type === "delivery" && (
                          <select
                            value={selectedRiders[order.id] || ""}
                            onChange={(e) =>
                              setSelectedRiders((prev) => ({
                                ...prev,
                                [order.id]: e.target.value,
                              }))
                            }
                            className="w-full rounded-xl bg-charcoal border border-goldSoft/40 px-3 py-2.5 text-xs text-white"
                          >
                            <option value="">Select Rider First (Required to Accept)...</option>
                            {riders.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name} ({r.phone})
                              </option>
                            ))}
                          </select>
                        )}
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            disabled={
                              order.order_type === "delivery" &&
                              !selectedRiders[order.id]
                            }
                            onClick={() => {
                              const chosenRider = selectedRiders[order.id];
                              const now = new Date().toISOString();
                              if (order.order_type === "delivery") {
                                if (!chosenRider) return;
                                updateOrderStatus(order.id, "out_for_delivery", {
                                  accepted_at: now,
                                  rider_id: chosenRider,
                                  dispatched_at: now,
                                });
                              } else {
                                updateOrderStatus(order.id, "cooking", {
                                  accepted_at: now,
                                });
                              }
                            }}
                            className="rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed py-2.5 px-2 text-xs font-semibold text-white flex items-center justify-center gap-1"
                          >
                            <Check className="h-3.5 w-3.5" />
                            {order.order_type === "delivery"
                              ? selectedRiders[order.id]
                                ? "Accept & Send Rider"
                                : "Select Rider First"
                              : "Accept Order"}
                          </button>
                          <button
                            onClick={() =>
                              updateOrderStatus(order.id, "cancelled", {
                                cancel_reason: "Cancelled by Reception",
                              })
                            }
                            className="rounded-xl bg-red-600/80 hover:bg-red-600 py-2.5 text-xs font-semibold text-white flex items-center justify-center gap-1"
                          >
                            <XCircle className="h-3.5 w-3.5" /> Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {(order.status === "cooking" || order.status === "ready") &&
                      order.order_type === "delivery" && (
                        <div className="flex gap-2">
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              if (!e.target.value) return;
                              updateOrderStatus(order.id, "out_for_delivery", {
                                rider_id: e.target.value,
                                dispatched_at: new Date().toISOString(),
                              });
                            }}
                            className="flex-1 rounded-xl bg-charcoal border border-emerald-500/40 px-3 py-2.5 text-xs font-semibold text-white"
                          >
                            <option value="">Assign Rider & Dispatch...</option>
                            {riders.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name} ({r.phone})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                    {(order.status === "cooking" || order.status === "ready") &&
                      order.order_type !== "delivery" && (
                        <button
                          onClick={async () => {
                            await supabase
                              .from("invoices")
                              .update({ billing_status: "paid" })
                              .eq("order_id", order.id);
                            await updateOrderStatus(order.id, "delivered", {
                              delivered_at: new Date().toISOString(),
                            });
                          }}
                          className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-500 py-2.5 text-xs font-semibold text-white flex items-center justify-center gap-1.5"
                        >
                          <Check className="h-4 w-4" /> Payment Received & Complete
                        </button>
                      )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Walk-In / Phone POS Modal */}
      {posOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
          <form
            onSubmit={handleCreateWalkIn}
            className="glass-panel max-w-sm w-full rounded-3xl p-6 space-y-4"
          >
            <h3 className="font-display text-xl font-bold text-white">
              Quick Walk-In / Phone Bill
            </h3>
            <input
              type="text"
              placeholder="Customer Name"
              value={posName}
              onChange={(e) => setPosName(e.target.value)}
              className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white"
            />
            <input
              type="tel"
              placeholder="Phone Number"
              value={posPhone}
              onChange={(e) => setPosPhone(e.target.value)}
              className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white"
            />
            <select
              value={posProductId}
              onChange={(e) => setPosProductId(e.target.value)}
              className="w-full rounded-xl bg-charcoal border border-white/10 px-4 py-2.5 text-sm text-white"
            >
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {formatRs(p.base_price)}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              value={posQty}
              onChange={(e) => setPosQty(Number(e.target.value))}
              className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-sm text-white"
            />
            <label className="flex items-center gap-2 text-xs text-emerald-300 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={posPaid}
                onChange={(e) => setPosPaid(e.target.checked)}
              />
              Payment Received (Mark Paid & Complete)
            </label>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setPosOpen(false)}
                className="flex-1 rounded-xl glass-pill py-2.5 text-xs font-semibold text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-ember py-2.5 text-xs font-semibold text-white"
              >
                Create Bill
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Hidden 80mm Thermal Print Container */}
      {printData && (
        <div id="thermal-print-area" className="hidden print:block">
          <div style={{ textAlign: "center", fontWeight: "bold", fontSize: "15px" }}>
            SHINWARI HOTEL RAWALPINDI
          </div>
          <div style={{ textAlign: "center", marginBottom: "6px" }}>
            {printData.mode === "kot" ? "*** KITCHEN KOT ***" : "CUSTOMER INVOICE"}
          </div>
          <div>Order: #{printData.order.order_number} ({printData.order.order_type})</div>
          <div>Customer: {printData.order.customer_name}</div>
          {printData.mode === "bill" && (
            <div>Phone: {printData.order.customer_phone}</div>
          )}
          <hr style={{ margin: "6px 0", borderStyle: "dashed" }} />
          {getInvoice(printData.order)?.items_snapshot.map((it, idx) => (
            <div key={idx} style={{ display: "flex", justifyContent: "space-between" }}>
              <span>
                {it.quantity}x {it.name} {it.variation ? `(${it.variation})` : ""}
              </span>
              {printData.mode === "bill" && <span>{formatRs(it.line_total)}</span>}
            </div>
          ))}
          {printData.order.cooking_notes && (
            <div style={{ marginTop: "6px", fontWeight: "bold" }}>
              NOTE: {printData.order.cooking_notes}
            </div>
          )}
          {printData.mode === "bill" && getInvoice(printData.order) && (
            <>
              <hr style={{ margin: "6px 0", borderStyle: "dashed" }} />
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: "bold" }}>
                <span>TOTAL:</span>
                <span>{formatRs(getInvoice(printData.order)!.grand_total)}</span>
              </div>
              <div style={{ textAlign: "center", marginTop: "8px", fontSize: "10px" }}>
                Thank you for dining with Shinwari Hotel!
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
