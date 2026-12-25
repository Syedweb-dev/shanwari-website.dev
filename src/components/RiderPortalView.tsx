"use client";

import React, { useCallback, useEffect, useState } from "react";
import { broadcastOrderPulse, subscribeOrderPulse } from "@/lib/realtimePulse";
import {
  Banknote,
  QrCode,
  Bike,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  KeyRound,
  LogOut,
  MapPin,
  Navigation,
  Phone,
  ShieldAlert,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { OrderRecord } from "@/lib/types";

interface RiderOrderItem {
  name: string;
  variation?: string;
  quantity: number;
  unit_price?: number;
  line_total?: number;
  addons?: Array<{ label: string; price?: number }>;
}

type RiderOrderRecord = OrderRecord & {
  grand_total?: number;
  billing_status?: string;
  items?: RiderOrderItem[];
};
import { formatCountdown, formatRs } from "@/lib/utils";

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

  const [orders, setOrders] = useState<RiderOrderRecord[]>([]);
  const [guaranteeEnabled, setGuaranteeEnabled] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [otpModalOrder, setOtpModalOrder] = useState<RiderOrderRecord | null>(null);
  const [otpInput, setOtpInput] = useState("");
  const [verifyMode, setVerifyMode] = useState<"otp" | "qr">("otp");
  const [qrStatus, setQrStatus] = useState("");
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const scanLoopRef = React.useRef<number | null>(null);

  const stopQrCamera = React.useCallback(() => {
    if (scanLoopRef.current !== null) {
      cancelAnimationFrame(scanLoopRef.current);
      scanLoopRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const extractOtpFromRaw = (raw: string) => {
    const qrMatch = raw.match(/CODE:(\d{5})|-(\d{5})$/);
    if (qrMatch) return qrMatch[1] || qrMatch[2];
    const five = raw.match(/\b(\d{5})\b/);
    if (five) return five[1];
    return raw.replace(/\D/g, "").slice(0, 5);
  };

  const [cameraActive, setCameraActive] = useState(false);

  const startQrCameraNow = React.useCallback(async () => {
    stopQrCamera();
    setVerifyMode("qr");
    setActionMsg("");
    setQrStatus("Requesting camera permission...");
    setCameraActive(false);

    try {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setQrStatus("Camera API unavailable (HTTPS required). Please use Enter OTP.");
        return;
      }
      // Must be called directly inside click gesture so Android/iOS shows the permission prompt!
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }

      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.muted = true;
        videoRef.current.playsInline = true;
        await videoRef.current.play().catch(() => {});
      }

      type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => {
        detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
      };
      const BD = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
      if (!BD) {
        setQrStatus("Camera live — auto QR scan unsupported in this browser. Use Enter OTP.");
        return;
      }
      const detector = new BD({ formats: ["qr_code"] });
      setQrStatus("Point camera at customer's QR code");

      const loop = async () => {
        if (!streamRef.current) return;
        try {
          if (videoRef.current && videoRef.current.readyState >= 2) {
            const codes = await detector.detect(videoRef.current);
            if (codes.length > 0 && codes[0].rawValue) {
              const code = extractOtpFromRaw(codes[0].rawValue);
              if (code.length === 5) {
                setOtpInput(code);
                setActionMsg("");
                setQrStatus(`QR Verified! OTP ${code} loaded.`);
                stopQrCamera();
                setCameraActive(false);
                setVerifyMode("otp");
                return;
              }
            }
          }
        } catch {
          // keep scanning
        }
        scanLoopRef.current = requestAnimationFrame(loop);
      };
      scanLoopRef.current = requestAnimationFrame(loop);
    } catch (err) {
      setCameraActive(false);
      const errName = (err as { name?: string })?.name || "";
      if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
        setQrStatus("Camera permission denied in browser settings. Allow camera for this site or use Enter OTP.");
      } else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
        setQrStatus("No camera detected on this device. Please use Enter OTP.");
      } else if (errName === "NotReadableError" || errName === "TrackStartError") {
        setQrStatus("Camera is busy in another app. Close it and tap Allow Camera & Scan.");
      } else {
        setQrStatus(`Could not start camera (${errName || "error"}). Tap Allow Camera & Scan or use Enter OTP.`);
      }
    }
  }, [stopQrCamera]);

  React.useEffect(() => {
    if (cameraActive && verifyMode === "qr" && videoRef.current && streamRef.current) {
      const v = videoRef.current;
      if (v.srcObject !== streamRef.current) {
        v.srcObject = streamRef.current;
      }
      v.muted = true;
      v.playsInline = true;
      v.play().catch(() => {});
    }
  }, [cameraActive, verifyMode]);

  React.useEffect(() => {
    if (!otpModalOrder) {
      stopQrCamera();
      setCameraActive(false);
    }
  }, [otpModalOrder, stopQrCamera]);
  const [markPaidDespiteLate, setMarkPaidDespiteLate] = useState(false);
  const [actionMsg, setActionMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const isOrderPastDeadline = (o: RiderOrderRecord) => {
    if (!guaranteeEnabled) return false;
    const checkTime = o.arrived_at ? new Date(o.arrived_at).getTime() : Date.now();
    return Boolean(
      o.sla_eligible && o.deadline_at && checkTime > new Date(o.deadline_at).getTime()
    );
  };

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
    if (Array.isArray(data)) setOrders(data as RiderOrderRecord[]);
  }, [session, onSessionExpired]);

  useEffect(() => {
    fetchOrders();
    const ch = supabase
      .channel(`rider-orders-${session.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => fetchOrders()
      )
      .subscribe();
    const unsub = subscribeOrderPulse((payload) => {
      const slaObj = payload?.sla as { guarantee_enabled?: boolean } | undefined;
      if (typeof slaObj?.guarantee_enabled === "boolean") {
        setGuaranteeEnabled(slaObj.guarantee_enabled);
      }
      fetchOrders();
    });
    const onFocus = () => fetchOrders();
    const onVis = () => {
      if (document.visibilityState === "visible") fetchOrders();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);
    const poll = setInterval(fetchOrders, 60000);
    return () => {
      supabase.removeChannel(ch);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
      unsub();
      clearInterval(poll);
    };
  }, [fetchOrders, session.id]);

  const handleReachedGate = async (o: RiderOrderRecord) => {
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
      broadcastOrderPulse("order_updated", { order_id: o.id, status: "arrived" });
      fetchOrders();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !otpModalOrder) return;
    const isLate = isOrderPastDeadline(otpModalOrder);
    const { data, error } = await supabase.rpc("verify_delivery_otp", {
      p_order_id: otpModalOrder.id,
      p_rider_id: session.id,
      p_pin: session.pin,
      p_otp: otpInput.trim(),
      p_mark_paid_despite_late: isLate ? markPaidDespiteLate : false,
    });
    if (error) {
      setActionMsg(error.message);
    } else {
      const res = data as {
        late_guarantee_triggered?: boolean;
        paid_despite_late?: boolean;
      } | null;
      const lateTriggered = Boolean(res?.late_guarantee_triggered);
      const paidOverride = Boolean(res?.paid_despite_late);
      setSuccessMsg(
        lateTriggered && paidOverride
          ? `Order #${otpModalOrder.order_number} delivered! Late record save ho gaya aur Customer Paid ki wajah se bill PAID mark ho gaya.`
          : lateTriggered
          ? `Order #${otpModalOrder.order_number} delivered! 35m SLA Late Guarantee apply ho gayi — Bill Rs. 0 (Free).`
          : `Order #${otpModalOrder.order_number} delivered aur payment verify ho gayi!`
      );
      setTimeout(() => setSuccessMsg(""), 7000);
      broadcastOrderPulse("order_updated", { order_id: otpModalOrder.id, status: "delivered" });
      setOtpModalOrder(null);
      setOtpInput("");
      setMarkPaidDespiteLate(false);
      setActionMsg("");
      fetchOrders();
    }
  };

  return (
    <div className="rider-clean-shell min-h-screen bg-[#0c0f14] text-slate-100 font-sans">
      <style jsx global>{`
        .rider-clean-shell .glass-panel {
          background: #141922 !important;
          border: 1px solid rgba(255, 255, 255, 0.12) !important;
          border-radius: 16px !important;
          box-shadow: 0 12px 30px -12px rgba(0, 0, 0, 0.65) !important;
          backdrop-filter: none !important;
          color: #f1f5f9 !important;
        }
        .rider-clean-shell .text-slate-600,
        .rider-clean-shell .text-slate-500 {
          color: #94a3b8 !important;
        }
        .rider-clean-shell input:not([type="checkbox"]):not([type="radio"]),
        .rider-clean-shell select,
        .rider-clean-shell textarea {
          background-color: #0d1117 !important;
          color: #ffffff !important;
          border: 1px solid rgba(255, 255, 255, 0.16) !important;
          border-radius: 10px !important;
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
        .wp-admin-shell header .text-white {
          color: #ffffff !important;
        }
        .wp-admin-shell .fixed .bg-\[\#12161d\],
        .wp-admin-shell .fixed .bg-zinc-950,
        .wp-admin-shell .fixed .bg-slate-900 {
          background-color: #ffffff !important;
          border-color: #dcdcde !important;
          color: #1d2327 !important;
        }
        .wp-admin-shell button.bg-gold,
        .wp-admin-shell button.bg-sky-600,
        .wp-admin-shell button.bg-emerald-600,
        .wp-admin-shell button.bg-red-600,
        .wp-admin-shell button.bg-slate-800 {
          color: #ffffff !important;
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

        {successMsg && (
          <div className="rounded-xl bg-emerald-100 border border-emerald-300 p-3 text-xs font-semibold text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}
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
              const orderTotal = Number(o.grand_total ?? inv?.grand_total ?? 0);
              const orderItems = Array.isArray(o.items)
                ? o.items
                : Array.isArray(inv?.items_snapshot)
                ? inv.items_snapshot
                : [];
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
                        {(() => {
                          void tick;
                          if (!guaranteeEnabled) return null;
                          const effectiveDeadline =
                            o.deadline_at ||
                            (o.ordered_at
                              ? new Date(new Date(o.ordered_at).getTime() + 35 * 60000).toISOString()
                              : null);
                          if (!effectiveDeadline) return null;
                          const cd = formatCountdown(effectiveDeadline, o.arrived_at);
                          return (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                cd.isLate
                                  ? "bg-red-100 text-red-800"
                                  : "bg-sky-100 text-sky-800"
                              }`}
                            >
                              <Clock className="h-3 w-3" />
                              {cd.isLate ? `${cd.text} — Free Order (Rs. 0)` : `SLA: ${cd.text}`}
                            </span>
                          );
                        })()}
                      </div>
                      <div className="font-bold text-sm mt-1">{o.customer_name}</div>
                      <div className="text-xs text-slate-600 break-words">{o.delivery_address}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Total Bill
                      </div>
                      <div className="font-extrabold text-base text-[#2271b1]">
                        {formatRs(orderTotal)}
                      </div>
                      <ChevronDown
                        className={`h-4 w-4 ml-auto mt-1 transition-transform ${
                          expanded ? "rotate-180" : ""
                        }`}
                      />
                    </div>
                  </div>

                  {expanded && (
                    <div className="border-t border-slate-200 pt-3 text-xs space-y-2 text-slate-700 bg-slate-50 rounded-lg p-3">
                      <div className="font-bold uppercase tracking-wider text-[10px] text-slate-500">
                        Order Items &amp; Bill Details
                      </div>
                      {orderItems.length === 0 ? (
                        <div className="text-slate-500">No item breakdown available.</div>
                      ) : (
                        <div className="space-y-1.5">
                          {orderItems.map((it, idx) => (
                            <div key={idx} className="flex items-start justify-between gap-2">
                              <div>
                                <span className="font-semibold text-[#1d2327]">
                                  {it.quantity}x {it.name}
                                </span>
                                {it.variation && (
                                  <span className="text-slate-500"> ({it.variation})</span>
                                )}
                                {Array.isArray(it.addons) && it.addons.length > 0 && (
                                  <div className="text-[11px] text-slate-500">
                                    + {it.addons.map((a) => a.label).join(", ")}
                                  </div>
                                )}
                              </div>
                              <span className="font-bold text-[#1d2327] shrink-0">
                                {formatRs(Number(it.line_total ?? (it.unit_price || 0) * it.quantity))}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="border-t border-slate-200 pt-2 flex items-center justify-between font-extrabold text-sm text-[#2271b1]">
                        <span>Total Payable</span>
                        <span>{formatRs(orderTotal)}</span>
                      </div>
                      {o.cooking_notes && (
                        <div className="text-amber-700 font-semibold pt-1">
                          Cooking Note: {o.cooking_notes}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : o.id)}
                      className="inline-flex items-center justify-center gap-1.5 rounded border border-[#c3c4c7] bg-[#f6f7f7] hover:bg-[#e5e7eb] text-[#1d2327] py-2.5 text-xs font-bold"
                    >
                      <Eye className="h-3.5 w-3.5 text-[#2271b1]" />
                      {expanded ? "Hide Details" : "View Details"}
                    </button>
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
                      onClick={() => {
                        setMarkPaidDespiteLate(false);
                        setActionMsg("");
                        setOtpModalOrder(o);
                      }}
                      className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 rounded bg-emerald-600 hover:bg-emerald-700 py-2.5 px-2 text-xs font-extrabold text-white transition"
                    >
                      <Banknote className="h-3.5 w-3.5" />
                      Receive Payment
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {otpModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <form
            onSubmit={handleVerifyOtp}
            className="glass-panel rounded-2xl p-6 max-w-sm w-full space-y-4"
          >
            <div>
              <h2 className="font-display text-xl font-bold">
                Receive Payment &amp; Verify OTP (#{otpModalOrder.order_number})
              </h2>
              {isOrderPastDeadline(otpModalOrder) ? (
                <div className="mt-2 space-y-2">
                  <p className="text-xs font-extrabold text-red-700">
                    {markPaidDespiteLate
                      ? `Customer Paid Override — Collect Cash: ${formatRs(Number(otpModalOrder.grand_total ?? (Array.isArray(otpModalOrder.invoices) ? otpModalOrder.invoices[0]?.grand_total : otpModalOrder.invoices?.grand_total) ?? 0))}`
                      : "35m SLA Late Guarantee Triggered — Default: Rs. 0 (FREE)"}
                  </p>
                  <label className="flex items-start gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-2.5 cursor-pointer text-xs text-emerald-950">
                    <input
                      type="checkbox"
                      checked={markPaidDespiteLate}
                      onChange={(e) => setMarkPaidDespiteLate(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-emerald-600"
                    />
                    <span>
                      <strong className="block">Customer Paid — Mark as Paid</strong>
                      <span className="text-[11px] text-emerald-800">
                        Agar customer late hone ke bawajood payment de raha hai to isay check karein (Paid count hoga, late record phir bhi save rahega).
                      </span>
                    </span>
                  </label>
                </div>
              ) : (
                <p className="text-xs font-bold text-emerald-700 mt-1">
                  Collect Cash: {formatRs(Number(otpModalOrder.grand_total ?? (Array.isArray(otpModalOrder.invoices) ? otpModalOrder.invoices[0]?.grand_total : otpModalOrder.invoices?.grand_total) ?? 0))}
                </p>
              )}
            </div>
            {/* Dual Verification Tabs: Enter OTP | Scan QR Code */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setVerifyMode("otp");
                  stopQrCamera();
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  verifyMode === "otp"
                    ? "bg-[#1d2327] text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                Enter OTP
              </button>
              <button
                type="button"
                onClick={startQrCameraNow}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
                  verifyMode === "qr"
                    ? "bg-[#2271b1] text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <QrCode className="h-3.5 w-3.5" />
                Scan QR Code
              </button>
            </div>

            {verifyMode === "qr" ? (
              <div className="space-y-2">
                <div className="relative overflow-hidden rounded-xl bg-black aspect-square max-h-56 mx-auto w-full border-2 border-[#2271b1]/60">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className="h-full w-full object-cover"
                  />
                  {/* Framing corners */}
                  <div className="pointer-events-none absolute inset-6 rounded-lg border-2 border-amber-400/90 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" />
                  <div className="pointer-events-none absolute left-6 right-6 top-1/2 h-0.5 bg-amber-400 animate-pulse" />
                </div>
                <p className="text-[11px] font-semibold text-center text-slate-600">
                  {qrStatus || "Tap Allow Camera to start scanning"}
                </p>
                {!cameraActive && (
                  <button
                    type="button"
                    onClick={startQrCameraNow}
                    className="w-full rounded-lg bg-[#2271b1] hover:bg-[#135e96] py-2 text-xs font-bold text-white"
                  >
                    Allow Camera &amp; Scan
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-[11px] font-semibold text-slate-600">
                  Enter 5-digit OTP or paste scanned QR text
                </label>
                <input
                  required
                  value={otpInput}
                  onChange={(e) => {
                    setOtpInput(extractOtpFromRaw(e.target.value));
                  }}
                  placeholder="00000"
                  className="w-full rounded border border-[#c3c4c7] px-4 py-3 text-center font-mono text-xl tracking-[0.3em]"
                />
                {qrStatus && qrStatus.includes("Verified") && (
                  <div className="text-[11px] font-bold text-emerald-700 text-center">
                    ✓ {qrStatus}
                  </div>
                )}
              </div>
            )}
            {actionMsg && <div className="text-xs text-red-600">{actionMsg}</div>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  stopQrCamera();
                  setVerifyMode("otp");
                  setQrStatus("");
                  setMarkPaidDespiteLate(false);
                  setOtpModalOrder(null);
                }}
                className="flex-1 rounded border border-[#c3c4c7] bg-[#f6f7f7] py-2.5 text-xs font-bold text-[#1d2327]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 rounded bg-[#2271b1] py-2.5 text-xs font-extrabold text-white"
              >
                Confirm Payment &amp; Deliver
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
