"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bike,
  CheckCircle2,
  ChevronDown,
  KeyRound,
  LogOut,
  MapPin,
  Navigation,
  Phone,
  ShieldAlert,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { OrderRecord } from "@/lib/types";
import { formatRs } from "@/lib/utils";

export interface RiderSession {
  id: string;
  name: string;
  phone: string;
  pin: string;
  session_token: string;
}

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export default function RiderPortalView({
  session,
  onLogout,
  onSessionExpired,
}: {
  session: RiderSession;
  onLogout: () => void;
  onSessionExpired: () => void;
}) {
  const [riderLat, setRiderLat] = useState<number | null>(null);
  const [riderLng, setRiderLng] = useState<number | null>(null);
  const [riderAcc, setRiderAcc] = useState<number | null>(null);
  const [gpsError, setGpsError] = useState("");

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [otpModalOrder, setOtpModalOrder] = useState<OrderRecord | null>(null);
  const [otpInput, setOtpInput] = useState("");
  const [actionMsg, setActionMsg] = useState("");

  const startGps = useCallback(() => {
    if (!navigator.geolocation) {
      setGpsError("GPS not supported");
      return;
    }
    navigator.geolocation.watchPosition(
      (pos) => {
        setRiderLat(pos.coords.latitude);
        setRiderLng(pos.coords.longitude);
        setRiderAcc(Math.round(pos.coords.accuracy));
        setGpsError("");
      },
      (err) => setGpsError(err.message),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
  }, []);

  useEffect(() => {
    startGps();
  }, [startGps]);

  const fetchOrders = useCallback(async () => {
    if (!isSupabaseConfigured || !session) return;
    const { data, error } = await supabase.rpc("get_rider_orders", {
      p_rider_id: session.id,
      p_pin: session.pin,
      p_session_token: session.session_token,
    });
    if (error) {
      if (error.message.toLowerCase().includes("unauthorized")) {
        onSessionExpired();
      }
      return;
    }
    if (Array.isArray(data)) setOrders(data as OrderRecord[]);
  }, [session, onSessionExpired]);

  useEffect(() => {
    fetchOrders();
    const poll = setInterval(fetchOrders, 8000);
    return () => clearInterval(poll);
  }, [fetchOrders]);

  const handleReachedGate = async (o: OrderRecord) => {
    if (!session || riderLat == null || riderLng == null) return;
    const { error } = await supabase.rpc("rider_reached_gate", {
      p_order_id: o.id,
      p_rider_id: session.id,
      p_pin: session.pin,
      p_rider_lat: riderLat,
      p_rider_lng: riderLng,
    });
    if (error) setActionMsg(error.message);
    else {
      setActionMsg("");
      fetchOrders();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !otpModalOrder) return;
    const { error } = await supabase.rpc("verify_delivery_otp", {
      p_order_id: otpModalOrder.id,
      p_rider_id: session.id,
      p_pin: session.pin,
      p_otp: otpInput.trim(),
    });
    if (error) setActionMsg(error.message);
    else {
      setOtpModalOrder(null);
      setOtpInput("");
      setActionMsg("");
      fetchOrders();
    }
  };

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
        .wp-admin-shell input:not([type="checkbox"]):not([type="radio"]),
        .wp-admin-shell select,
        .wp-admin-shell textarea {
          background-color: #ffffff !important;
          color: #1d2327 !important;
          border: 1px solid #8c8f94 !important;
          border-radius: 4px !important;
        }
        .wp-admin-shell .bg-gold {
          background-color: #2271b1 !important;
          color: #ffffff !important;
          border-radius: 4px !important;
        }
        .wp-admin-shell .bg-gold:hover {
          background-color: #135e96 !important;
        }
        .wp-admin-shell .text-white {
          color: #1d2327 !important;
        }
        .wp-admin-shell .text-slate-300,
        .wp-admin-shell .text-slate-400,
        .wp-admin-shell .text-slate-200 {
          color: #50575e !important;
        }
        .wp-admin-shell .text-goldSoft,
        .wp-admin-shell .text-amber-300 {
          color: #2271b1 !important;
        }
        .wp-admin-shell .bg-white\/\[0\.04\],
        .wp-admin-shell .bg-white\/5,
        .wp-admin-shell .bg-white\/10 {
          background-color: #f6f7f7 !important;
          border-color: #dcdcde !important;
          color: #1d2327 !important;
        }
        .wp-admin-shell .text-red-300,
        .wp-admin-shell .text-red-200 {
          color: #b32d2e !important;
        }
        .wp-admin-shell .text-emerald-300 {
          color: #007017 !important;
        }
      `}</style>

      {/* Top Bar */}
      <header className="sticky top-0 z-40 h-11 bg-[#1d2327] text-[#f0f0f1] border-b border-[#2c3338] px-4 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 font-semibold text-white truncate">
          <Bike className="h-4 w-4 text-[#72aee6] shrink-0" />
          <span className="truncate">Shinwari Rider Portal • {session.name}</span>
        </div>
        <button
          onClick={onLogout}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded hover:bg-[#2c3338] text-[#f0f0f1] hover:text-[#ff8085] font-semibold shrink-0"
        >
          <LogOut className="h-3.5 w-3.5" />
          Log Out
        </button>
      </header>

      <div className="mx-auto max-w-2xl px-4 py-5 space-y-4">
        <div className="glass-panel rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-emerald-600 shrink-0" />
            {gpsError ? (
              <span className="text-red-600 font-semibold">{gpsError}</span>
            ) : riderLat ? (
              <span className="text-emerald-700 font-semibold">
                Live GPS Active (±{riderAcc}m)
              </span>
            ) : (
              <span className="text-amber-700 font-semibold">Acquiring GPS...</span>
            )}
          </div>
          <button
            onClick={startGps}
            className="rounded bg-[#2271b1] text-white px-3 py-1.5 font-bold"
          >
            Refresh GPS
          </button>
        </div>

        {actionMsg && (
          <div className="rounded-xl bg-red-100 border border-red-300 p-3 text-xs text-red-800 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{actionMsg}</span>
          </div>
        )}

        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="glass-panel rounded-2xl p-10 text-center text-sm text-slate-500">
              No active delivery orders assigned yet.
            </div>
          ) : (
            orders.map((o) => {
              const distMeters =
                riderLat != null &&
                riderLng != null &&
                o.delivery_lat != null &&
                o.delivery_lng != null
                  ? haversineMeters(riderLat, riderLng, o.delivery_lat, o.delivery_lng)
                  : null;
              const within100m = distMeters !== null && distMeters <= 100;
              const inv = Array.isArray(o.invoices) ? o.invoices[0] : o.invoices;
              const expanded = expandedId === o.id;

              return (
                <div key={o.id} className="glass-panel rounded-2xl p-4 sm:p-5 space-y-4">
                  <div
                    onClick={() => setExpandedId(expanded ? null : o.id)}
                    className="flex items-start justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-lg font-extrabold text-[#2271b1]">
                          #{o.order_number}
                        </span>
                        {distMeters !== null && (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              within100m
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {distMeters}m away
                          </span>
                        )}
                      </div>
                      <div className="font-bold text-sm mt-1">{o.customer_name}</div>
                      <div className="text-xs text-slate-600 break-words">{o.delivery_address}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-sm text-[#2271b1]">
                        {formatRs(inv?.grand_total || 0)}
                      </div>
                      <ChevronDown
                        className={`h-4 w-4 ml-auto mt-2 transition-transform ${
                          expanded ? "rotate-180" : ""
                        }`}
                      />
                    </div>
                  </div>

                  {expanded && (
                    <div className="border-t border-slate-200 pt-3 text-xs space-y-1 text-slate-700">
                      {inv?.items_snapshot?.map((it, idx) => (
                        <div key={idx}>
                          {it.quantity}x {it.name}
                        </div>
                      ))}
                      {o.cooking_notes && (
                        <div className="text-amber-700 font-semibold pt-1">
                          Note: {o.cooking_notes}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${
                        o.delivery_lat && o.delivery_lng
                          ? `${o.delivery_lat},${o.delivery_lng}`
                          : encodeURIComponent(o.delivery_address)
                      }`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 rounded border border-[#c3c4c7] bg-[#f6f7f7] hover:bg-[#e5e7eb] text-[#1d2327] py-2.5 text-xs font-bold"
                    >
                      <Navigation className="h-3.5 w-3.5 text-sky-600" />
                      Maps
                    </a>
                    <a
                      href={`tel:${o.customer_phone}`}
                      className="inline-flex items-center justify-center gap-1.5 rounded border border-[#c3c4c7] bg-[#f6f7f7] hover:bg-[#e5e7eb] text-[#1d2327] py-2.5 text-xs font-bold"
                    >
                      <Phone className="h-3.5 w-3.5 text-emerald-600" />
                      Call
                    </a>
                    <button
                      disabled={!within100m || o.status === "arrived"}
                      onClick={() => handleReachedGate(o)}
                      className="inline-flex items-center justify-center gap-1.5 rounded bg-[#d97706] hover:bg-[#b45309] disabled:bg-[#e5e7eb] disabled:text-[#6b7280] disabled:border disabled:border-[#d1d5db] py-2.5 text-xs font-bold text-white transition"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Reached Gate
                    </button>
                    <button
                      onClick={() => setOtpModalOrder(o)}
                      className="inline-flex items-center justify-center gap-1.5 rounded bg-[#2271b1] hover:bg-[#135e96] py-2.5 text-xs font-extrabold text-white"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Delivered
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {otpModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleVerifyOtp}
            className="glass-panel rounded-2xl p-6 max-w-sm w-full space-y-4"
          >
            <h2 className="font-display text-xl font-bold">
              Verify 5-Digit OTP (#{otpModalOrder.order_number})
            </h2>
            <input
              required
              maxLength={5}
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value)}
              placeholder="Enter 5-digit OTP"
              className="w-full rounded px-4 py-3 text-center font-mono text-xl tracking-[0.3em]"
            />
            {actionMsg && <div className="text-xs text-red-600">{actionMsg}</div>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setOtpModalOrder(null)}
                className="flex-1 rounded border border-[#c3c4c7] bg-[#f6f7f7] py-2.5 text-xs font-bold text-[#1d2327]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 rounded bg-[#2271b1] py-2.5 text-xs font-extrabold text-white"
              >
                Verify &amp; Close
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
