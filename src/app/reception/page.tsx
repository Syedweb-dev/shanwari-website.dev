"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BellRing,
  CheckCircle2,
  ClipboardList,
  LogOut,
  Plus,
  Printer,
  QrCode,
  Receipt,
  Search,
  Volume2,
  VolumeX,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { OrderRecord, Product, Rider } from "@/lib/types";
import { formatRs } from "@/lib/utils";

type ReceptionSection = "dispatch" | "pos" | "bills";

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

export default function ReceptionLiveDeskPage() {
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [staffPin, setStaffPin] = useState("");

  const [section, setSection] = useState<ReceptionSection>("dispatch");
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [activeTab, setActiveTab] = useState<string>("pending");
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
  const [posQty, setPosQty] = useState(1);
  const [posPaid, setPosPaid] = useState(true);
  const [posToast, setPosToast] = useState("");

  const loadAll = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    const [oRes, rRes, pRes] = await Promise.all([
      supabase
        .from("orders")
        .select("*, invoices(*)")
        .order("ordered_at", { ascending: false })
        .limit(120),
      supabase.from("riders").select("*").eq("is_active", true),
      supabase.from("products").select("*").eq("is_available", true),
    ]);
    if (oRes.data) setOrders(oRes.data as OrderRecord[]);
    if (rRes.data) setRiders(rRes.data as Rider[]);
    if (pRes.data) {
      const list = pRes.data as Product[];
      setProducts(list);
      if (list.length > 0 && !posProductId) setPosProductId(list[0].id);
    }
  }, [posProductId]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    if (sessionStorage.getItem("shinwari_reception_unlocked") === "true") {
      supabase.auth.getUser().then(({ data }) => {
        if (data.user?.email) {
          setUserEmail(data.user.email);
          loadAll();
        }
      });
    }
  }, [loadAll]);

  useEffect(() => {
    if (!userEmail || !isSupabaseConfigured) return;
    const ch = supabase
      .channel("reception-orders-live")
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
    const poll = setInterval(loadAll, 15000);
    return () => {
      supabase.removeChannel(ch);
      clearInterval(poll);
    };
  }, [userEmail, loadAll]);

  const pendingCount = orders.filter((o) => o.status === "pending").length;
  useEffect(() => {
    if (!soundEnabled || pendingCount === 0) return;
    const chime = setInterval(playOrderChime, 10000);
    return () => clearInterval(chime);
  }, [soundEnabled, pendingCount]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setAuthError(error.message);
      return;
    }
    sessionStorage.setItem("shinwari_reception_unlocked", "true");
    setUserEmail(data.user?.email || email);
    loadAll();
  };

  const handlePinUnlock = async () => {
    setAuthError("");
    const pin = staffPin.trim();
    if (!pin) return;
    const { data: sData } = await supabase
      .from("site_settings")
      .select("sections")
      .eq("id", 1)
      .maybeSingle();
    const sections = (sData?.sections || {}) as {
      reception_passcode?: string;
      receptionists?: Array<{ name: string; passcode: string; is_active: boolean }>;
    };
    const matchedStaff = (sections.receptionists || []).find(
      (r) => r.is_active && r.passcode === pin
    );
    const isMaster = sections.reception_passcode && sections.reception_passcode === pin;
    if (!matchedStaff && !isMaster) {
      setAuthError("Invalid or inactive Receptionist Passcode.");
      return;
    }
    sessionStorage.setItem("shinwari_reception_unlocked", "true");
    setUserEmail(matchedStaff ? `${matchedStaff.name} (Reception)` : "Reception Desk");
    loadAll();
  };

  const handleLogout = async () => {
    sessionStorage.removeItem("shinwari_reception_unlocked");
    await supabase.auth.signOut();
    setUserEmail(null);
  };

  const updateOrderStatus = async (
    orderId: string,
    status: OrderRecord["status"],
    extra: Record<string, unknown> = {}
  ) => {
    await supabase.from("orders").update({ status, ...extra }).eq("id", orderId);
    loadAll();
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
    if (match.status === "pending") setActiveTab("pending");
    else if (match.status === "cooking" || match.status === "ready") setActiveTab("cooking");
    else if (match.status === "out_for_delivery" || match.status === "arrived")
      setActiveTab("out_for_delivery");
    else setActiveTab("delivered");
  };

  const handleWalkInPos = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === posProductId);
    if (!prod) return;
    const { data, error } = await supabase.rpc("create_order", {
      p_idempotency_key: `walkin-${Date.now()}`,
      p_order_type: "walk_in",
      p_customer_name: posName,
      p_customer_phone: posPhone,
      p_delivery_address: "Walk-In Counter",
      p_delivery_lat: null,
      p_delivery_lng: null,
      p_cooking_notes: "",
      p_items: [
        {
          product_id: prod.id,
          variation_label: "Standard",
          addons: [],
          quantity: posQty,
        },
      ],
    });
    if (error) {
      setPosToast(`Error: ${error.message}`);
      return;
    }
    const createdId = data?.order_id || data?.id;
    if (posPaid && createdId) {
      await supabase
        .from("orders")
        .update({ status: "delivered", delivered_at: new Date().toISOString() })
        .eq("id", createdId);
      await supabase
        .from("invoices")
        .update({ billing_status: "paid" })
        .eq("order_id", createdId);
    }
    setPosToast(`Walk-In Order #${data?.order_number || ""} created!`);
    setTimeout(() => setPosToast(""), 3500);
    loadAll();
  };

  const paidOrders = useMemo(
    () =>
      orders.filter((o) => {
        const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
        return o.status === "delivered" || inv?.billing_status === "paid";
      }),
    [orders]
  );

  const paidTotal = useMemo(
    () =>
      paidOrders.reduce((sum, o) => {
        const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
        return sum + Number(inv?.grand_total || 0);
      }, 0),
    [paidOrders]
  );

  if (!userEmail) {
    return (
      <div className="min-h-screen bg-[#0a0c10] text-white flex items-center justify-center p-4 relative overflow-hidden">
        <div
          className="fixed inset-0 bg-cover bg-center opacity-35"
          style={{ backgroundImage: "url('/images/dashboard-bg.jpg')" }}
        />
        <form
          onSubmit={handleLogin}
          className="relative z-10 glass-panel rounded-3xl p-8 max-w-md w-full space-y-5"
        >
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-goldSoft">
              Live Kitchen Dispatch
            </span>
            <h1 className="font-display text-3xl font-bold mt-1">Receptionist Desk Login</h1>
          </div>
          {authError && (
            <div className="rounded-xl bg-red-500/20 border border-red-400/40 p-3 text-xs text-red-200">
              {authError}
            </div>
          )}
          <input
            type="email"
            required
            placeholder="receptionist@shanwari.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl bg-white/10 border border-white/15 px-4 py-3 text-sm text-white placeholder-zinc-400"
          />
          <input
            type="password"
            required
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl bg-white/10 border border-white/15 px-4 py-3 text-sm text-white placeholder-zinc-400"
          />
          <button
            type="submit"
            className="w-full rounded-xl bg-gold hover:bg-amber-300 py-3 text-sm font-extrabold text-zinc-950"
          >
            Open Reception Desk
          </button>

          <div className="pt-3 border-t border-white/10 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Or Staff Passcode Unlock
            </div>
            <div className="flex gap-2">
              <input
                type="password"
                value={staffPin}
                onChange={(e) => setStaffPin(e.target.value)}
                placeholder="Enter Staff Passcode"
                className="flex-1 rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs text-white placeholder-zinc-400"
              />
              <button
                type="button"
                onClick={handlePinUnlock}
                className="rounded-xl bg-white/15 hover:bg-white/25 px-4 py-2.5 text-xs font-bold text-white"
              >
                Unlock
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  const tabs = [
    { key: "pending", label: "Pending", count: orders.filter((o) => o.status === "pending").length },
    {
      key: "cooking",
      label: "Cooking / Ready",
      count: orders.filter((o) => o.status === "cooking" || o.status === "ready").length,
    },
    {
      key: "out_for_delivery",
      label: "Out for Delivery",
      count: orders.filter(
        (o) => o.status === "out_for_delivery" || o.status === "arrived"
      ).length,
    },
    { key: "delivered", label: "Completed", count: orders.filter((o) => o.status === "delivered").length },
  ];

  const filteredOrders = orders.filter((o) => {
    if (activeTab === "cooking") return o.status === "cooking" || o.status === "ready";
    if (activeTab === "out_for_delivery")
      return o.status === "out_for_delivery" || o.status === "arrived";
    return o.status === activeTab;
  });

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
      `}</style>

      {/* WordPress Top Admin Bar */}
      <header className="sticky top-0 z-40 h-10 bg-[#1d2327] text-[#f0f0f1] border-b border-[#2c3338] px-4 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2.5 font-semibold text-white">
          <BellRing className="h-4 w-4 text-[#72aee6]" />
          <span>Shinwari Reception Desk</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden sm:inline text-[#c3c4c7] truncate max-w-[180px]">{userEmail}</span>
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
        <aside className="lg:w-56 shrink-0 bg-[#1d2327] text-[#f0f0f1] py-2 lg:py-3 px-2 lg:px-0 flex flex-col justify-between gap-4">
          <div className="space-y-5">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-goldSoft">
                Live Dispatch
              </span>
              <h1 className="font-display text-lg font-extrabold flex items-center gap-2 mt-0.5">
                <BellRing className="h-5 w-5 text-goldSoft" />
                Reception Desk
              </h1>
            </div>

            <nav className="grid grid-cols-3 lg:grid-cols-1 gap-1.5">
              {[
                { id: "dispatch" as ReceptionSection, label: "Live Orders", icon: ClipboardList, badge: pendingCount },
                { id: "pos" as ReceptionSection, label: "Walk-In POS", icon: Plus },
                { id: "bills" as ReceptionSection, label: "Paid Bills", icon: Receipt, badge: paidOrders.length },
              ].map((nav) => {
                const Icon = nav.icon;
                const active = section === nav.id;
                return (
                  <button
                    key={nav.id}
                    type="button"
                    onClick={() => setSection(nav.id)}
                    className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold transition ${
                      active
                        ? "bg-gold text-zinc-950 shadow"
                        : "bg-white/[0.03] text-slate-300 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{nav.label}</span>
                    </span>
                    {nav.badge !== undefined && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          active ? "bg-zinc-950 text-white" : "bg-white/10 text-slate-300"
                        }`}
                      >
                        {nav.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex lg:flex-col gap-2 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold border ${
                soundEnabled
                  ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-300"
                  : "bg-white/5 border-white/10 text-slate-300"
              }`}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              {soundEnabled ? "Sound Alerts ON" : "Enable Alerts"}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-bold text-slate-200"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-6xl w-full space-y-5">
          {section === "dispatch" && (
            <>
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
                {tabs.map((t) => (
                  <button
                    key={t.key}
                    onClick={() => setActiveTab(t.key)}
                    className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                      activeTab === t.key
                        ? "bg-gold text-zinc-950"
                        : "glass-panel text-slate-200 hover:bg-white/10"
                    }`}
                  >
                    {t.label} ({t.count})
                  </button>
                ))}
              </div>

              {/* Order Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredOrders.map((o) => {
                  const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
                  const pickupCode = getOrderIdentityCode(o);
                  const isVerified = verifiedOrder?.id === o.id;
                  return (
                    <div
                      key={o.id}
                      className={`glass-panel rounded-3xl p-5 flex flex-col justify-between gap-4 ${
                        isVerified ? "ring-2 ring-emerald-400" : ""
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-lg font-extrabold text-goldSoft">
                            #{o.order_number}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {o.order_type === "takeaway" && o.status !== "delivered" && (
                              <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                                OTP Required
                              </span>
                            )}
                            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase">
                              {o.order_type}
                            </span>
                          </div>
                        </div>

                        <div className="text-xs space-y-1 text-slate-300">
                          <div className="font-bold text-white text-sm">{o.customer_name}</div>
                          <div>{o.customer_phone}</div>
                          <div className="text-slate-400">{o.delivery_address}</div>
                        </div>

                        <div className="border-t border-white/10 pt-2.5 space-y-1 text-xs">
                          {inv?.items_snapshot?.map((it, i) => (
                            <div key={i} className="flex justify-between">
                              <span>
                                {it.quantity}x {it.name}
                              </span>
                              <span className="font-bold">{formatRs(it.line_total)}</span>
                            </div>
                          ))}
                          <div className="flex justify-between pt-2 border-t border-white/10 font-extrabold text-goldSoft text-sm">
                            <span>Total</span>
                            <span>{formatRs(inv?.grand_total || 0)}</span>
                          </div>
                        </div>

                        {o.cooking_notes && (
                          <div className="rounded-xl bg-amber-500/15 border border-amber-400/30 p-2.5 text-xs text-amber-200">
                            Note: {o.cooking_notes}
                          </div>
                        )}
                      </div>

                      <div className="space-y-2 pt-2 border-t border-white/10">
                        <div className="flex gap-2">
                          <button
                            onClick={() => {
                              setPrintData({ mode: "kot", order: o });
                              setTimeout(() => window.print(), 150);
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-white/10 py-2 text-xs font-bold"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Print KOT
                          </button>
                          <button
                            onClick={() => {
                              setPrintData({ mode: "bill", order: o });
                              setTimeout(() => window.print(), 150);
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-white/10 py-2 text-xs font-bold"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Print Bill
                          </button>
                        </div>

                        {o.status === "pending" && o.order_type === "delivery" && (
                          <div className="space-y-2">
                            <select
                              value={selectedRiders[o.id] || ""}
                              onChange={(e) =>
                                setSelectedRiders({ ...selectedRiders, [o.id]: e.target.value })
                              }
                              className="w-full rounded-xl bg-zinc-900 border border-white/15 px-3 py-2 text-xs"
                            >
                              <option value="">Select Rider...</option>
                              {riders.map((r) => (
                                <option key={r.id} value={r.id}>
                                  {r.name} ({r.phone})
                                </option>
                              ))}
                            </select>
                            <button
                              disabled={!selectedRiders[o.id]}
                              onClick={() =>
                                updateOrderStatus(o.id, "out_for_delivery", {
                                  rider_id: selectedRiders[o.id],
                                  accepted_at: new Date().toISOString(),
                                })
                              }
                              className="w-full rounded-xl bg-gold disabled:opacity-40 py-2.5 text-xs font-extrabold text-zinc-950"
                            >
                              Accept &amp; Send Rider
                            </button>
                          </div>
                        )}

                        {o.status === "pending" && o.order_type !== "delivery" && (
                          <button
                            onClick={() =>
                              updateOrderStatus(o.id, "cooking", {
                                accepted_at: new Date().toISOString(),
                              })
                            }
                            className="w-full rounded-xl bg-gold py-2.5 text-xs font-extrabold text-zinc-950"
                          >
                            Accept &amp; Check-In Order
                          </button>
                        )}

                        {(o.status === "cooking" || o.status === "ready") && o.order_type === "takeaway" && (
                          <div className="space-y-2 rounded-2xl bg-amber-500/10 border border-amber-400/30 p-3">
                            <label className="block text-[10px] font-bold uppercase tracking-wider text-amber-300">
                              Verify Customer 5-Digit OTP / QR before Payment
                            </label>
                            <input
                              value={takeawayOtpInputs[o.id] || ""}
                              onChange={(e) => {
                                setTakeawayOtpInputs({ ...takeawayOtpInputs, [o.id]: e.target.value });
                                setTakeawayOtpErrors({ ...takeawayOtpErrors, [o.id]: "" });
                              }}
                              placeholder="Enter 5-digit OTP or scan QR..."
                              className="w-full rounded-xl bg-black/50 border border-white/15 px-3 py-2 font-mono text-xs text-white placeholder:text-slate-400"
                            />
                            {takeawayOtpErrors[o.id] && (
                              <p className="text-[11px] font-semibold text-red-300">
                                {takeawayOtpErrors[o.id]}
                              </p>
                            )}
                            <button
                              onClick={async () => {
                                const entered = (takeawayOtpInputs[o.id] || "").trim().toLowerCase();
                                const expected = pickupCode.toLowerCase();
                                const matched =
                                  entered === expected ||
                                  entered.includes(`code:${expected}`);
                                if (!matched) {
                                  setTakeawayOtpErrors({
                                    ...takeawayOtpErrors,
                                    [o.id]:
                                      "OTP match nahi hua — customer ka sahi 5-digit OTP ya QR code enter karein!",
                                  });
                                  return;
                                }
                                await supabase
                                  .from("invoices")
                                  .update({ billing_status: "paid" })
                                  .eq("order_id", o.id);
                                await updateOrderStatus(o.id, "delivered", {
                                  delivered_at: new Date().toISOString(),
                                });
                              }}
                              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 py-2.5 text-xs font-extrabold text-zinc-950 transition"
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              Verify OTP &amp; Complete Payment
                            </button>
                          </div>
                        )}

                        {(o.status === "cooking" || o.status === "ready") && o.order_type !== "takeaway" && (
                          <button
                            onClick={async () => {
                              await supabase
                                .from("invoices")
                                .update({ billing_status: "paid" })
                                .eq("order_id", o.id);
                              await updateOrderStatus(o.id, "delivered", {
                                delivered_at: new Date().toISOString(),
                              });
                            }}
                            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 py-2.5 text-xs font-bold text-emerald-300"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Payment Received &amp; Complete
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {section === "pos" && (
            <form
              onSubmit={handleWalkInPos}
              className="glass-panel rounded-3xl p-6 max-w-lg space-y-4"
            >
              <div>
                <h2 className="font-display text-xl font-extrabold">Walk-In Counter POS</h2>
                <p className="text-xs text-slate-400">
                  Counter par walk-in customer ka instant bill banayein.
                </p>
              </div>
              {posToast && (
                <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/40 p-3 text-xs font-bold text-emerald-300">
                  {posToast}
                </div>
              )}
              <input
                value={posName}
                onChange={(e) => setPosName(e.target.value)}
                placeholder="Customer Name"
                className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
              />
              <input
                value={posPhone}
                onChange={(e) => setPosPhone(e.target.value)}
                placeholder="Phone"
                className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
              />
              <select
                value={posProductId}
                onChange={(e) => setPosProductId(e.target.value)}
                className="w-full rounded-xl bg-zinc-900 border border-white/15 px-3.5 py-2.5 text-sm"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatRs(p.base_price)})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                value={posQty}
                onChange={(e) => setPosQty(Number(e.target.value))}
                className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-sm"
              />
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
                className="w-full rounded-xl bg-gold hover:bg-amber-300 py-3 text-xs font-extrabold text-zinc-950"
              >
                Create Walk-In Bill
              </button>
            </form>
          )}

          {section === "bills" && (
            <div className="space-y-4">
              <div className="glass-panel rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-extrabold">Paid &amp; Completed Bills</h2>
                  <p className="text-xs text-slate-400">
                    Total {paidOrders.length} settled orders
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-widest text-slate-400">
                    Total Settled
                  </div>
                  <div className="font-display text-2xl font-extrabold text-goldSoft">
                    {formatRs(paidTotal)}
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
                      {paidOrders.map((o) => {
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
            </div>
          )}
        </main>
      </div>

      {/* 80mm Thermal Print Area */}
      {printData && (
        <div id="thermal-print-area" className="hidden print:block">
          <div style={{ textAlign: "center", fontWeight: "bold", marginBottom: 8 }}>
            SHINWARI HOTEL RAWALPINDI
            <div>{printData.mode === "kot" ? "KITCHEN ORDER TICKET" : "CUSTOMER BILL"}</div>
          </div>
          <div>Order #{printData.order.order_number}</div>
          <div>Type: {printData.order.order_type.toUpperCase()}</div>
          <div>Customer: {printData.order.customer_name}</div>
          <div>Phone: {printData.order.customer_phone}</div>
          <hr />
          {(Array.isArray(printData.order.invoices)
            ? printData.order.invoices[0]
            : printData.order.invoices
          )?.items_snapshot?.map((it, i) => (
            <div key={i} style={{ display: "flex", justifyContent: "space-between" }}>
              <span>
                {it.quantity}x {it.name}
              </span>
              {printData.mode === "bill" && <span>{formatRs(it.line_total)}</span>}
            </div>
          ))}
          {printData.mode === "bill" && (
            <>
              <hr />
              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: "bold" }}>
                <span>TOTAL</span>
                <span>
                  {formatRs(
                    (Array.isArray(printData.order.invoices)
                      ? printData.order.invoices[0]
                      : printData.order.invoices
                    )?.grand_total || 0
                  )}
                </span>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
