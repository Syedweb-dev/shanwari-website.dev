"use client";

import React, { useState } from "react";
import { broadcastOrderPulse } from "@/lib/realtimePulse";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Trash2,
  Minus,
  Plus,
  MapPin,
  Navigation,
  Truck,
  ShoppingBag,
  CheckCircle2,
  Loader2,
  KeyRound,
  QrCode,
} from "lucide-react";
import { CartItem, OrderRecord, SiteSettings, SlaSettings, Product } from "@/lib/types";
import { formatRs, validateAndNormalizePkPhone } from "@/lib/utils";
import ColdDrinkPicker from "@/components/ColdDrinkPicker";
import { supabase } from "@/lib/supabase";
import {
  getDeterministicOtp,
  readStoredActiveOrders,
  StoredActiveOrder,
} from "@/components/LiveTrackModal";

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  onRemoveItem: (cartId: string) => void;
  onUpdateQuantity?: (cartId: string, delta: number) => void;
  onClearCart: () => void;
  settings: SiteSettings;
  sla: SlaSettings;
  coldDrinks?: Product[];
  onAddColdDrink?: (drink: Product, variationLabel: string, unitPrice: number) => void;
}

export default function CartCheckoutDrawer({
  isOpen,
  onClose,
  cart,
  onRemoveItem,
  onUpdateQuantity,
  onClearCart,
  settings,
  sla,
  coldDrinks = [],
  onAddColdDrink,
}: CartCheckoutDrawerProps) {
  const [orderType, setOrderType] = useState<"delivery" | "takeaway">("delivery");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [showGpsPrompt, setShowGpsPrompt] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<StoredActiveOrder | null>(
    null
  );

  const subtotal = cart.reduce((sum, item) => {
    const addonsSum = item.selectedAddons.reduce(
      (a, b) => a + Number(b.price),
      0
    );
    return sum + (item.unitBasePrice + addonsSum) * item.quantity;
  }, 0);

  const deliveryFeeEnabled = settings.sections?.delivery_fee_enabled === true;
  const deliveryFee =
    deliveryFeeEnabled && orderType === "delivery" && subtotal < settings.free_delivery_above
      ? settings.delivery_base_fee
      : 0;

  const taxAmount = Math.round((subtotal * settings.gst_percent) / 100);
  const grandTotal = subtotal + deliveryFee + taxAmount;

  const requestNativeGps = () => {
    setGpsStatus("Locating your exact pin...");
    if (!navigator.geolocation) {
      setGpsStatus("GPS not supported on this browser.");
      setShowGpsPrompt(false);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude);
        setLng(pos.coords.longitude);
        setGpsStatus("Exact GPS Location Locked!");
        setShowGpsPrompt(false);
      },
      () => {
        setGpsStatus("Location permission skipped — please write full address.");
        setShowGpsPrompt(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (cart.length === 0) return;
    if (!name.trim() || !phone.trim()) {
      setErrorMsg("Please enter your name and mobile/PTCL number.");
      return;
    }
    const phoneCheck = validateAndNormalizePkPhone(phone);
    if (!phoneCheck.valid) {
      setErrorMsg(phoneCheck.error || "Invalid Pakistani phone number.");
      return;
    }
    const normalizedPhone = phoneCheck.normalized;
    if (normalizedPhone !== phone.trim()) {
      setPhone(normalizedPhone);
    }
    if (orderType === "delivery" && !address.trim()) {
      setErrorMsg("Please enter your delivery address.");
      return;
    }
    if (orderType === "delivery" && (lat === null || lng === null)) {
      setErrorMsg(
        "Home Delivery ke liye Live GPS Location lock karna lazmi hai — neeche 'Lock Exact GPS Location (Required *)' button dabayein."
      );
      setShowGpsPrompt(true);
      return;
    }
    if (orderType === "delivery" && subtotal < settings.min_delivery_order) {
      setErrorMsg(
        `Minimum Home Delivery order is ${formatRs(settings.min_delivery_order)}.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey = `${normalizedPhone}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;

      const itemsPayload = cart.map((item) => ({
        product_id: item.product.id,
        variation_label: item.variationLabel,
        addons: item.selectedAddons,
        quantity: item.quantity,
      }));

      const { data, error } = await supabase.rpc("create_order", {
        p_idempotency_key: idempotencyKey,
        p_order_type: orderType,
        p_customer_name: name.trim(),
        p_customer_phone: normalizedPhone,
        p_delivery_address:
          orderType === "takeaway"
            ? "Takeaway Counter Pickup"
            : address.trim(),
        p_delivery_lat: orderType === "delivery" ? lat : null,
        p_delivery_lng: orderType === "delivery" ? lng : null,
        p_cooking_notes: notes.trim(),
        p_items: itemsPayload,
      });

      if (error) throw error;

      const orderId = String(data.order_id);
      const orderNumber = Number(data.order_number);
      const trackingToken = String(data.tracking_token);
      const serverTotal = Number(data.grand_total || grandTotal);

      // Fetch real delivery_otp generated by Postgres so Customer & Receptionist match 100%
      let realOtp = "";
      try {
        const { data: ordRes } = await supabase.rpc("get_customer_order", {
          p_order_id: orderId,
          p_tracking_token: trackingToken,
        });
        const ord = (Array.isArray(ordRes) ? ordRes[0] : ordRes) as OrderRecord | null;
        if (ord?.delivery_otp) {
          realOtp = String(ord.delivery_otp).trim();
        }
      } catch {
        // ignore and fallback
      }

      const finalOtp = getDeterministicOtp(orderNumber, realOtp);

      const storedEntry: StoredActiveOrder = {
        orderId,
        orderNumber,
        token: trackingToken,
        otp: finalOtp,
        orderType,
        customerName: name.trim(),
        customerPhone: normalizedPhone,
        grandTotal: serverTotal,
        status: "pending",
        createdAt: new Date().toISOString(),
        items: cart.map((item) => {
          const addonsSum = item.selectedAddons.reduce(
            (a, b) => a + Number(b.price),
            0
          );
          const unitPrice = item.unitBasePrice + addonsSum;
          return {
            name: item.product.name,
            variation: item.variationLabel,
            quantity: item.quantity,
            unit_price: unitPrice,
            line_total: unitPrice * item.quantity,
          };
        }),
      };

      try {
        const existing = readStoredActiveOrders().filter(
          (o) => o.orderId !== storedEntry.orderId
        );
        const updated = [storedEntry, ...existing].slice(0, 10);
        localStorage.setItem("shinwari_active_orders", JSON.stringify(updated));
        localStorage.setItem("shinwari_active_order", JSON.stringify(storedEntry));
        window.dispatchEvent(new Event("shinwari_order_updated"));
      } catch {
        // ignore storage errors
      }

      broadcastOrderPulse("new_order", { order_id: storedEntry.orderId });
      onClearCart();
      setErrorMsg("");
      setConsentAccepted(false);
      setConfirmedOrder(null);
      onClose();
      try {
        window.dispatchEvent(
          new CustomEvent("shinwari_open_track", {
            detail: { orderId: storedEntry.orderId },
          })
        );
      } catch {
        // ignore
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Order could not be placed.";
      setErrorMsg(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setConfirmedOrder(null);
    setErrorMsg("");
    setConsentAccepted(false);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-[70] flex justify-end bg-black/75"
          onClick={handleClose}
        >
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 36, mass: 0.9 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-panel w-full max-w-full sm:max-w-md h-full flex flex-col border-l border-white/15 overflow-x-hidden"
          >
            {/* Header */}
            <div className="px-4 sm:px-6 py-4 sm:py-5 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-xl font-bold text-white">
                  {confirmedOrder ? "Order Confirmed & OTP Pass" : "Your Kitchen Order"}
                </h3>
                <p className="text-xs text-zinc-400">
                  {sla.guarantee_enabled
                    ? `${sla.promised_minutes}-Min On-Time Guarantee`
                    : "Standard Live Kitchen Prep"}
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close Cart"
                className="h-9 w-9 shrink-0 rounded-full glass-pill flex items-center justify-center text-zinc-300 hover:text-white transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 sm:p-6 space-y-5">
              {confirmedOrder ? (
                <div className="space-y-5">
                  <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/40 p-4 flex items-center gap-3">
                    <CheckCircle2 className="h-6 w-6 text-emerald-300 shrink-0" />
                    <div>
                      <div className="text-sm font-extrabold text-white">
                        Order #{confirmedOrder.orderNumber} Confirmed!
                      </div>
                      <div className="text-xs text-emerald-200">
                        {confirmedOrder.orderType === "takeaway"
                          ? "Takeaway Pickup • Verify OTP at Counter Payment"
                          : "Home Delivery • Share OTP with Rider at Gate"}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-gradient-to-br from-amber-500/15 via-white/[0.04] to-amber-500/10 border border-amber-400/35 p-5 text-center space-y-3">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                      <KeyRound className="h-4 w-4" />
                      Your 5-Digit Security OTP
                    </div>
                    <div className="font-mono text-4xl font-black tracking-[0.28em] text-white">
                      {confirmedOrder.otp}
                    </div>
                    <div className="mx-auto w-36 h-36 bg-white rounded-2xl p-2.5 flex items-center justify-center">
                      <img
                        src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=${encodeURIComponent(
                          `SHINWARI|ORD:${confirmedOrder.orderNumber}|CODE:${confirmedOrder.otp}`
                        )}`}
                        alt="Order QR"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <p className="text-[11px] text-slate-300 flex items-center justify-center gap-1">
                      <QrCode className="h-3.5 w-3.5 text-amber-300" />
                      You can view this pass anytime from the Track button in the header.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleClose}
                    className="w-full rounded-2xl bg-amber-400 hover:bg-amber-300 py-3.5 text-sm font-extrabold text-zinc-950"
                  >
                    Done &amp; Continue
                  </button>
                </div>
              ) : cart.length === 0 ? (
                <div className="py-20 text-center text-zinc-400 text-sm">
                  Your order tray is empty. Select a sizzling dish from the menu!
                </div>
              ) : (
                <>
                  {/* Cart Items */}
                  <div className="space-y-3">
                    {cart.map((item) => {
                      const addonsSum = item.selectedAddons.reduce(
                        (a, b) => a + Number(b.price),
                        0
                      );
                      const lineTotal =
                        (item.unitBasePrice + addonsSum) * item.quantity;
                      return (
                        <div
                          key={item.cartId}
                          className="rounded-2xl bg-white/5 border border-white/10 p-3.5 flex items-start justify-between gap-2.5 min-w-0"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-sm text-white truncate">
                              {item.quantity}x {item.product.name}
                            </div>
                            <div className="text-xs text-zinc-400 break-words">
                              {item.variationLabel}
                              {item.selectedAddons.length > 0 &&
                                ` • + ${item.selectedAddons
                                  .map((a) => a.label)
                                  .join(", ")}`}
                            </div>
                            <div className="mt-1 text-xs font-semibold text-goldSoft">
                              {formatRs(lineTotal)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {onUpdateQuantity && (
                              <div className="inline-flex items-center rounded-full bg-white/10 border border-white/10 p-0.5">
                                <button
                                  type="button"
                                  aria-label="Decrease quantity"
                                  onClick={() => onUpdateQuantity(item.cartId, -1)}
                                  className="h-6 w-6 rounded-full flex items-center justify-center text-zinc-200 hover:bg-white/15 transition-colors"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="px-1.5 text-xs font-bold text-white min-w-[18px] text-center">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  aria-label="Increase quantity"
                                  onClick={() => onUpdateQuantity(item.cartId, 1)}
                                  className="h-6 w-6 rounded-full flex items-center justify-center text-zinc-200 hover:bg-white/15 transition-colors"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                            <button
                              type="button"
                              aria-label="Remove item"
                              onClick={() => onRemoveItem(item.cartId)}
                              className="p-1.5 text-zinc-400 hover:text-red-400 transition-colors"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {onAddColdDrink && coldDrinks.length > 0 && (
                    <ColdDrinkPicker
                      coldDrinks={coldDrinks}
                      onAddColdDrink={onAddColdDrink}
                      theme="dark"
                    />
                  )}

                                    {/* Order Mode Selector: Delivery & Takeaway ONLY (No Dine-In) */}
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                      Order Mode
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { id: "delivery", label: "Online Delivery", icon: Truck },
                        { id: "takeaway", label: "Takeaway Pickup", icon: ShoppingBag },
                      ].map((mode) => {
                        const Icon = mode.icon;
                        const active = orderType === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() =>
                              setOrderType(mode.id as "delivery" | "takeaway")
                            }
                            className={`rounded-xl py-2.5 px-3 flex items-center justify-center gap-2 border text-xs font-semibold transition-all ${
                              active
                                ? "border-ember bg-ember/20 text-white"
                                : "border-white/10 bg-white/5 text-zinc-400 hover:text-white"
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                            <span>{mode.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Checkout Form */}
                  <form id="checkout-form" onSubmit={handleCheckout} className="space-y-3.5">
                    <input
                      type="text"
                      required
                      placeholder="Full Name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-ember"
                    />
                    <div className="space-y-1">
                      <input
                        type="tel"
                        required
                        placeholder="03XXXXXXXXX, +923XXXXXXXXX, ya PTCL (051XXXXXXX)"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        onBlur={() => {
                          const res = validateAndNormalizePkPhone(phone);
                          if (res.valid && res.normalized !== phone.trim()) {
                            setPhone(res.normalized);
                          }
                        }}
                        className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-ember"
                      />
                      <p className="text-[10px] text-zinc-400 px-1">
                        11-digit Mobile (03... / +92...) ya valid PTCL number lazmi hai.
                      </p>
                    </div>

                    {orderType === "delivery" && (
                      <div className="space-y-2.5">
                        <textarea
                          required
                          rows={2}
                          placeholder="Full Delivery Address (House, Street, Sector/Area)"
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-ember"
                        />

                        {/* 2-Step Custom GPS Pre-Permission Trigger */}
                        <button
                          type="button"
                          onClick={() => setShowGpsPrompt(true)}
                          className={`w-full flex items-center justify-between rounded-xl px-4 py-2.5 text-xs font-semibold border transition-all ${
                            lat && lng
                              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                              : "border-goldSoft/30 bg-gold/10 text-goldSoft hover:bg-gold/15"
                          }`}
                        >
                          <span className="inline-flex items-center gap-2">
                            {lat && lng ? (
                              <CheckCircle2 className="h-4 w-4" />
                            ) : (
                              <Navigation className="h-4 w-4" />
                            )}
                            {lat !== null && lng !== null
                              ? "Exact GPS Location Locked (Required ✓)"
                              : "Lock Exact GPS Location (Required *)"}
                          </span>
                          <MapPin className="h-3.5 w-3.5" />
                        </button>
                        {gpsStatus && (
                          <p className="text-[11px] text-zinc-400">{gpsStatus}</p>
                        )}
                      </div>
                    )}

                    <input
                      type="text"
                      placeholder="Cooking notes (e.g. Kam mirch, extra ginger)"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-ember"
                    />

                    <label className="flex items-start gap-2.5 text-[11px] text-zinc-300 cursor-pointer select-none pt-1">
                      <input
                        type="checkbox"
                        required
                        checked={consentAccepted}
                        onChange={(e) => setConsentAccepted(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded accent-amber-400 shrink-0"
                      />
                      <span>
                        I consent to the processing of my order &amp; contact details per the{" "}
                        <a href="/privacy-policy" target="_blank" rel="noopener noreferrer" className="underline font-bold text-goldSoft hover:text-amber-200">
                          Privacy Policy &amp; Terms
                        </a>
                        .
                      </span>
                    </label>

                    {errorMsg && (
                      <div className="rounded-xl bg-red-500/15 border border-red-500/30 p-3 text-xs text-red-300">
                        {errorMsg}
                      </div>
                    )}
                  </form>

                  {/* Summary */}
                  <div className="rounded-2xl bg-white/5 border border-white/10 p-4 space-y-2 text-sm">
                    <div className="flex justify-between text-zinc-400">
                      <span>Subtotal</span>
                      <span>{formatRs(subtotal)}</span>
                    </div>
                    {orderType === "delivery" && (
                      <div className="flex justify-between text-zinc-400">
                        <span>Delivery Fee</span>
                        <span>
                          {deliveryFee === 0 ? "FREE" : formatRs(deliveryFee)}
                        </span>
                      </div>
                    )}
                    {taxAmount > 0 && (
                      <div className="flex justify-between text-zinc-400">
                        <span>GST ({settings.gst_percent}%)</span>
                        <span>{formatRs(taxAmount)}</span>
                      </div>
                    )}
                    <div className="pt-2 border-t border-white/10 flex justify-between font-bold text-white text-base">
                      <span>Grand Total</span>
                      <span className="text-goldSoft">{formatRs(grandTotal)}</span>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Footer Submit */}
            {!confirmedOrder && cart.length > 0 && (
              <div className="p-4 sm:p-6 border-t border-white/10 space-y-3 shrink-0">
                {settings.is_store_open === false && (
                  <div className="rounded-xl bg-red-500/15 border border-red-500/35 px-3.5 py-2.5 text-xs text-red-200 font-semibold">
                    Kitchen is currently closed —{" "}
                    {settings.sections.store_closed_reason?.trim() ||
                      "Online orders are temporarily paused."}
                  </div>
                )}
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting || settings.is_store_open === false}
                  className="w-full rounded-2xl bg-ember hover:bg-emberHover disabled:opacity-60 text-white font-semibold py-4 flex items-center justify-center gap-2 transition-all shadow-xl shadow-ember/25"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Sending to Kitchen...</span>
                    </>
                  ) : (
                    <span>Place Live Order • {formatRs(grandTotal)}</span>
                  )}
                </button>
              </div>
            )}
          </motion.div>

          {/* Custom 2-Step GPS Pre-Permission Modal */}
          {showGpsPrompt && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80"
            >
              <div className="glass-panel max-w-sm w-full rounded-3xl p-6 text-center space-y-4">
                <div className="mx-auto h-12 w-12 rounded-2xl bg-ember/20 border border-ember/40 flex items-center justify-center">
                  <Navigation className="h-6 w-6 text-ember" />
                </div>
                <h4 className="font-display text-xl font-bold text-white">
                  Share Exact Delivery Location
                </h4>
                <p className="text-sm text-zinc-300 leading-relaxed">
                  To help our rider reach your doorstep without calling for directions and activate our On-Time Guarantee, allow your browser to attach your GPS pin.
                </p>
                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowGpsPrompt(false)}
                    className="flex-1 rounded-xl glass-pill py-3 text-sm font-medium text-zinc-300"
                  >
                    Not Now
                  </button>
                  <button
                    type="button"
                    onClick={requestNativeGps}
                    className="flex-1 rounded-xl bg-ember hover:bg-emberHover py-3 text-sm font-semibold text-white"
                  >
                    Allow Location
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </AnimatePresence>
  );
}
