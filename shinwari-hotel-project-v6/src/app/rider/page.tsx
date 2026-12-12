"use client";

import React, { useEffect, useState } from "react";
import {
  MapPin,
  Phone,
  CheckCircle2,
  Clock,
  KeyRound,
  LogOut,
  ChevronDown,
  ChevronUp,
  Navigation,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { OrderRecord } from "@/lib/types";
import { formatCountdown, formatRs } from "@/lib/utils";

interface RiderSession {
  id: string;
  name: string;
  phone: string;
  pin: string;
  session_token?: string;
}

function calcDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function RiderPortalPage() {
  const [session, setSession] = useState<RiderSession | null>(null);
  const [riderLat, setRiderLat] = useState<number | null>(null);
  const [riderLng, setRiderLng] = useState<number | null>(null);
  const [riderAcc, setRiderAcc] = useState<number | null>(null);
  const [gpsError, setGpsError] = useState<string>("");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [loginError, setLoginError] = useState("");
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [otpModalOrder, setOtpModalOrder] = useState<OrderRecord | null>(null);
  const [otpInput, setOtpInput] = useState("");
  const [actionMsg, setActionMsg] = useState("");

  useEffect(() => {
    const saved = localStorage.getItem("shinwari_rider_session");
    if (saved) {
      try {
        setSession(JSON.parse(saved));
      } catch {
        // ignore
      }
    }
  }, []);

  const loadAssignedOrders = async (s: RiderSession) => {
    const { data, error } = await supabase.rpc("get_rider_orders", {
      p_rider_id: s.id,
      p_pin: s.pin,
      p_session_token: s.session_token || null,
    });
    if (error && error.message.toLowerCase().includes("unauthorized")) {
      localStorage.removeItem("shinwari_rider_session");
      setSession(null);
      setLoginError("Session ended or reset by Admin. Please sign in again.");
      return;
    }
    if (!error && Array.isArray(data)) {
      setOrders(data as OrderRecord[]);
    }
  };

  const startRiderGps = () => {
    if (!navigator.geolocation) {
      setGpsError("GPS is not supported on this device/browser.");
      return;
    }
    setGpsError("");
    return navigator.geolocation.watchPosition(
      (pos) => {
        setRiderLat(pos.coords.latitude);
        setRiderLng(pos.coords.longitude);
        setRiderAcc(Math.round(pos.coords.accuracy));
        setGpsError("");
      },
      (err) => {
        setGpsError(
          err.code === 1
            ? "Location permission denied! Enable GPS in browser settings to mark Reached Gate."
            : "Waiting for GPS signal..."
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
  };

  useEffect(() => {
    if (!session) return;
    loadAssignedOrders(session);
    const poll = setInterval(() => loadAssignedOrders(session), 8000);
    const watchId = startRiderGps();
    return () => {
      clearInterval(poll);
      if (typeof watchId === "number") navigator.geolocation.clearWatch(watchId);
    };
  }, [session]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    const { data, error } = await supabase.rpc("rider_login", {
      p_phone: phone.trim(),
      p_pin: pin.trim(),
    });
    if (error || !data) {
      setLoginError(error?.message || "Invalid phone or 4-digit PIN.");
      return;
    }
    const newSession: RiderSession = {
      id: data.id,
      name: data.name,
      phone: data.phone,
      pin: pin.trim(),
      session_token: data.session_token,
    };
    localStorage.setItem("shinwari_rider_session", JSON.stringify(newSession));
    setSession(newSession);
  };

  const handleReachedGate = async (order: OrderRecord) => {
    if (!session) return;
    setActionMsg("");
    if (riderLat === null || riderLng === null) {
      setActionMsg("Please enable your Rider GPS first before marking Reached Gate.");
      startRiderGps();
      return;
    }
    if (order.delivery_lat && order.delivery_lng) {
      const dist = calcDistanceMeters(
        riderLat,
        riderLng,
        order.delivery_lat,
        order.delivery_lng
      );
      if (dist > 100) {
        setActionMsg(
          `You are ${Math.round(dist)}m away from customer gate. Reach within 100m first.`
        );
        return;
      }
    }
    const { error } = await supabase.rpc("rider_reached_gate", {
      p_order_id: order.id,
      p_rider_id: session.id,
      p_pin: session.pin,
      p_rider_lat: riderLat,
      p_rider_lng: riderLng,
    });
    if (error) setActionMsg(error.message);
    else loadAssignedOrders(session);
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !otpModalOrder) return;
    setActionMsg("");
    const { data, error } = await supabase.rpc("verify_delivery_otp", {
      p_order_id: otpModalOrder.id,
      p_rider_id: session.id,
      p_pin: session.pin,
      p_otp: otpInput.trim(),
    });
    if (error) {
      setActionMsg(error.message);
      loadAssignedOrders(session);
      return;
    }
    setOtpModalOrder(null);
    setOtpInput("");
    if (data?.late_guarantee_triggered) {
      alert("OTP Verified! Note: Order was late — Free Guarantee Applied.");
    } else {
      alert("OTP Verified! Order Delivered Successfully.");
    }
    loadAssignedOrders(session);
  };

  if (!session) {
    return (
      <div className="min-h-screen bg-obsidian flex items-center justify-center p-4">
        <form
          onSubmit={handleLogin}
          className="glass-panel max-w-sm w-full rounded-3xl p-7 space-y-5"
        >
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-goldSoft">
              Shinwari Delivery Team
            </span>
            <h1 className="font-display text-2xl font-bold text-white mt-1">
              Rider Login
            </h1>
            <p className="text-xs text-zinc-400 mt-1">
              1-time login with your phone number and 4-digit staff PIN.
            </p>
          </div>
          <input
            type="tel"
            required
            placeholder="Phone Number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-white"
          />
          <input
            type="password"
            required
            maxLength={4}
            placeholder="4-Digit Staff PIN"
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-white tracking-[0.3em]"
          />
          {loginError && (
            <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-xl p-3">
              {loginError}
            </div>
          )}
          <button
            type="submit"
            className="w-full rounded-xl bg-ember hover:bg-emberHover py-3.5 text-sm font-semibold text-white"
          >
            Sign In to Rider Desk
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-obsidian text-zinc-100 p-4 sm:p-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="glass-panel rounded-2xl px-5 py-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-goldSoft font-semibold">
              Rider Active
            </div>
            <div className="font-display text-lg font-bold text-white">
              {session.name}
            </div>
          </div>
          <button
            onClick={async () => {
              if (session) {
                await supabase.rpc("rider_logout", {
                  p_rider_id: session.id,
                  p_pin: session.pin,
                });
              }
              localStorage.removeItem("shinwari_rider_session");
              setSession(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl glass-pill px-3.5 py-2 text-xs text-zinc-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>

        {/* Live Rider GPS Bar */}
        <div
          className={`rounded-2xl px-4 py-3 border flex flex-wrap items-center justify-between gap-2 text-xs ${
            riderLat && riderLng
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-amber-500/40 bg-amber-500/10 text-amber-200"
          }`}
        >
          <div className="flex items-center gap-2">
            <Navigation className="h-4 w-4 shrink-0" />
            <span>
              {riderLat && riderLng
                ? `Live Rider GPS Active (±${riderAcc ?? 0}m)`
                : gpsError || "Rider GPS not active — allow location to unlock Reached Gate"}
            </span>
          </div>
          {(!riderLat || !riderLng) && (
            <button
              type="button"
              onClick={() => startRiderGps()}
              className="rounded-lg bg-amber-500 text-black font-bold px-3 py-1.5 text-[11px]"
            >
              Enable Rider GPS
            </button>
          )}
        </div>

        {actionMsg && (
          <div className="rounded-xl bg-red-500/15 border border-red-500/30 p-3 text-xs text-red-300">
            {actionMsg}
          </div>
        )}

        {orders.length === 0 ? (
          <div className="glass-panel rounded-3xl p-12 text-center text-zinc-400 text-sm">
            No active orders assigned to you right now.
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => {
              const countdown = formatCountdown(
                order.deadline_at,
                order.arrived_at
              );
              const isExpanded = expandedId === order.id;
              const mapsUrl =
                order.delivery_lat && order.delivery_lng
                  ? `https://www.google.com/maps/dir/?api=1&destination=${order.delivery_lat},${order.delivery_lng}`
                  : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      order.delivery_address
                    )}`;
              const distanceMeters =
                riderLat !== null &&
                riderLng !== null &&
                order.delivery_lat &&
                order.delivery_lng
                  ? Math.round(
                      calcDistanceMeters(
                        riderLat,
                        riderLng,
                        order.delivery_lat,
                        order.delivery_lng
                      )
                    )
                  : null;
              const isWithinGate =
                riderLat !== null &&
                riderLng !== null &&
                (distanceMeters === null || distanceMeters <= 100);

              return (
                <div
                  key={order.id}
                  className="glass-panel rounded-3xl p-5 space-y-4 border border-white/15"
                >
                  <div
                    onClick={() =>
                      setExpandedId(isExpanded ? null : order.id)
                    }
                    className="flex items-start justify-between gap-3 cursor-pointer"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold bg-ember/25 text-ember px-2.5 py-0.5 rounded-lg">
                          #{order.order_number}
                        </span>
                        <span className="font-display text-lg font-bold text-white">
                          {order.customer_name}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-300 mt-1.5 flex items-start gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-goldSoft shrink-0 mt-0.5" />
                        <span>{order.delivery_address}</span>
                      </p>
                      {distanceMeters !== null && (
                        <p
                          className={`text-[11px] font-semibold mt-1 ${
                            distanceMeters <= 100 ? "text-emerald-400" : "text-amber-300"
                          }`}
                        >
                          {distanceMeters <= 100
                            ? `At Customer Gate (${distanceMeters}m away)`
                            : `Distance to Customer: ${distanceMeters}m away`}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold text-goldSoft">
                        {formatRs(
                          (order as unknown as { grand_total: number })
                            .grand_total || 0
                        )}
                      </div>
                      {order.sla_eligible && (
                        <div className="text-[11px] font-mono text-emerald-400 mt-1 flex items-center justify-end gap-1">
                          <Clock className="h-3 w-3" />
                          {countdown.text}
                        </div>
                      )}
                      <div className="mt-1 text-zinc-500 flex justify-end">
                        {isExpanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Expanded Order Details */}
                  {isExpanded && (
                    <div className="rounded-2xl bg-white/5 border border-white/10 p-4 text-xs space-y-2">
                      <div className="font-semibold text-zinc-300">
                        Order Items:
                      </div>
                      {((
                        order as unknown as {
                          items?: Array<{
                            quantity: number;
                            name: string;
                            variation?: string;
                          }>;
                        }
                      ).items || []).map((it, idx) => (
                        <div key={idx} className="text-zinc-200">
                          • {it.quantity}x {it.name}{" "}
                          {it.variation ? `(${it.variation})` : ""}
                        </div>
                      ))}
                      {order.cooking_notes && (
                        <div className="text-amber-300 pt-1">
                          Note: {order.cooking_notes}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Quick Action Row */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-xl glass-pill hover:bg-white/10 py-2.5 px-3 text-xs font-semibold text-white flex items-center justify-center gap-1.5"
                    >
                      <Navigation className="h-3.5 w-3.5 text-goldSoft" />
                      Maps
                    </a>
                    <a
                      href={`tel:${order.customer_phone}`}
                      className="rounded-xl glass-pill hover:bg-white/10 py-2.5 px-3 text-xs font-semibold text-white flex items-center justify-center gap-1.5"
                    >
                      <Phone className="h-3.5 w-3.5 text-emerald-400" />
                      Call
                    </a>
                    <button
                      type="button"
                      disabled={order.status === "arrived" || !isWithinGate}
                      onClick={() => handleReachedGate(order)}
                      title={
                        !riderLat
                          ? "Enable Rider GPS first"
                          : !isWithinGate
                          ? "Reach within 100m of customer pin first"
                          : ""
                      }
                      className="rounded-xl bg-amber-600/80 hover:bg-amber-600 disabled:opacity-40 disabled:cursor-not-allowed py-2.5 px-3 text-xs font-semibold text-white"
                    >
                      {order.status === "arrived"
                        ? "Timer Frozen"
                        : !riderLat
                        ? "GPS Required"
                        : !isWithinGate && distanceMeters !== null
                        ? `${distanceMeters}m Away`
                        : "Reached Gate"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setOtpModalOrder(order);
                        setOtpInput("");
                        setActionMsg("");
                      }}
                      className="rounded-xl bg-ember hover:bg-emberHover py-2.5 px-3 text-xs font-semibold text-white flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Delivered
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5-Digit OTP Modal */}
      {otpModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form
            onSubmit={handleVerifyOtp}
            className="glass-panel max-w-sm w-full rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2 text-goldSoft">
              <KeyRound className="h-5 w-5" />
              <h3 className="font-display text-xl font-bold text-white">
                Verify 5-Digit OTP
              </h3>
            </div>
            <p className="text-xs text-zinc-300">
              Ask <strong>{otpModalOrder.customer_name}</strong> for their 5-digit OTP for Order #{otpModalOrder.order_number}.
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={5}
              required
              placeholder="5-Digit OTP"
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value)}
              className="w-full rounded-xl bg-white/5 border border-white/15 px-4 py-3.5 text-center font-mono text-2xl tracking-[0.35em] text-white"
            />
            {actionMsg && (
              <div className="text-xs text-red-400">{actionMsg}</div>
            )}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setOtpModalOrder(null)}
                className="flex-1 rounded-xl glass-pill py-3 text-xs font-semibold text-zinc-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-500 py-3 text-xs font-semibold text-white"
              >
                Verify & Close
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
