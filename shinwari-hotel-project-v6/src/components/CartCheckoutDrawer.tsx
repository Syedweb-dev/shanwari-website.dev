"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Trash2,
  MapPin,
  Navigation,
  Truck,
  ShoppingBag,
  Utensils,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { CartItem, SiteSettings, SlaSettings } from "@/lib/types";
import { formatRs } from "@/lib/utils";
import { supabase } from "@/lib/supabase";

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  onRemoveItem: (cartId: string) => void;
  onClearCart: () => void;
  settings: SiteSettings;
  sla: SlaSettings;
}

export default function CartCheckoutDrawer({
  isOpen,
  onClose,
  cart,
  onRemoveItem,
  onClearCart,
  settings,
  sla,
}: CartCheckoutDrawerProps) {
  const router = useRouter();
  const [orderType, setOrderType] = useState<"delivery" | "takeaway" | "dine_in">(
    "delivery"
  );
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [mapLinkInput, setMapLinkInput] = useState("");
  const [showGpsPrompt, setShowGpsPrompt] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string>("");
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const subtotal = cart.reduce((sum, item) => {
    const addonsSum = item.selectedAddons.reduce(
      (a, b) => a + Number(b.price),
      0
    );
    return sum + (item.unitBasePrice + addonsSum) * item.quantity;
  }, 0);

  const deliveryFee =
    orderType === "delivery" && subtotal < settings.free_delivery_above
      ? settings.delivery_base_fee
      : 0;

  const taxAmount = Math.round((subtotal * settings.gst_percent) / 100);
  const grandTotal = subtotal + deliveryFee + taxAmount;

  const parseGoogleMapsUrl = (url: string) => {
    setMapLinkInput(url);
    const atMatch = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    const qMatch = url.match(/[?&](?:q|ll)=(-?\d+\.\d+),(-?\d+\.\d+)/);
    const match = atMatch || qMatch;
    if (match) {
      const parsedLat = parseFloat(match[1]);
      const parsedLng = parseFloat(match[2]);
      setLat(parsedLat);
      setLng(parsedLng);
      setGpsAccuracy(15);
      setGpsStatus("Pin extracted from Google Maps link!");
    }
  };

  const requestNativeGps = () => {
    setShowGpsPrompt(false);
    if (!navigator.geolocation) {
      setGpsStatus("GPS not supported on this browser. Paste a Google Maps link below.");
      return;
    }
    setLocating(true);
    setGpsStatus("Refining exact GPS signal (please wait 3-5 seconds)...");
    let bestAcc = Infinity;
    let watchId: number | null = null;

    const finish = () => {
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      setLocating(false);
    };

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const acc = Math.round(pos.coords.accuracy);
        if (acc < bestAcc) {
          bestAcc = acc;
          setLat(pos.coords.latitude);
          setLng(pos.coords.longitude);
          setGpsAccuracy(acc);
          if (acc <= 150) {
            setGpsStatus(`Exact GPS Locked (±${acc}m accuracy)`);
            finish();
          } else {
            setGpsStatus(
              `Approximate PC/Wi-Fi location (±${(acc / 1000).toFixed(1)} km). Check map preview below or paste Google Maps link for exact pin.`
            );
          }
        }
      },
      () => {
        setGpsStatus("Location permission denied — please write full address or paste Google Maps link.");
        finish();
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 }
    );

    setTimeout(finish, 7000);
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (cart.length === 0) return;
    if (!name.trim() || !phone.trim()) {
      setErrorMsg("Please enter your name and mobile number.");
      return;
    }
    if (orderType === "delivery" && !address.trim()) {
      setErrorMsg("Please enter your delivery address.");
      return;
    }
    if (
      orderType === "delivery" &&
      subtotal < settings.min_delivery_order
    ) {
      setErrorMsg(
        `Minimum Home Delivery order is ${formatRs(settings.min_delivery_order)}.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey = `${phone.trim()}-${Date.now()}-${Math.random()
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
        p_customer_phone: phone.trim(),
        p_delivery_address: address.trim(),
        p_delivery_lat: lat,
        p_delivery_lng: lng,
        p_cooking_notes: notes.trim(),
        p_items: itemsPayload,
      });

      if (error) throw error;

      localStorage.setItem(
        "shinwari_active_order",
        JSON.stringify({
          orderId: data.order_id,
          trackingToken: data.tracking_token,
          orderNumber: data.order_number,
        })
      );
      onClearCart();
      onClose();
      router.push(
        `/track?id=${data.order_id}&token=${data.tracking_token}`
      );
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Order could not be placed.";
      setErrorMsg(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm">
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 260 }}
            className="bg-white text-zinc-900 w-full max-w-xl h-full flex flex-col border-l border-zinc-200 shadow-2xl"
          >
            {/* Header */}
            <div className="px-6 py-5 border-b border-zinc-200 flex items-center justify-between">
              <div>
                <h3 className="font-display text-xl font-bold text-zinc-950">
                  Your Kitchen Order
                </h3>
                <p className="text-xs text-zinc-500">
                  {sla.guarantee_enabled
                    ? `${sla.promised_minutes}-Min On-Time Guarantee`
                    : "Standard Live Kitchen Prep"}
                </p>
              </div>
              <button
                onClick={onClose}
                className="h-9 w-9 rounded-full bg-zinc-100 hover:bg-zinc-950 hover:text-white flex items-center justify-center text-zinc-700 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {cart.length === 0 ? (
                <div className="py-20 text-center text-zinc-500 text-sm">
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
                          className="rounded-2xl bg-zinc-50 border border-zinc-200 p-3.5 flex items-start justify-between gap-3"
                        >
                          <div>
                            <div className="font-semibold text-sm text-zinc-950">
                              {item.quantity}x {item.product.name}
                            </div>
                            <div className="text-xs text-zinc-500">
                              {item.variationLabel}
                              {item.selectedAddons.length > 0 &&
                                ` • + ${item.selectedAddons
                                  .map((a) => a.label)
                                  .join(", ")}`}
                            </div>
                            <div className="mt-1 text-xs font-bold text-amber-700">
                              {formatRs(lineTotal)}
                            </div>
                          </div>
                          <button
                            onClick={() => onRemoveItem(item.cartId)}
                            className="p-1.5 text-zinc-500 hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Order Mode Selector */}
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2">
                      Order Mode
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: "delivery", label: "Delivery", icon: Truck },
                        { id: "takeaway", label: "Takeaway", icon: ShoppingBag },
                        { id: "dine_in", label: "Dine-In", icon: Utensils },
                      ].map((mode) => {
                        const Icon = mode.icon;
                        const active = orderType === mode.id;
                        return (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() =>
                              setOrderType(
                                mode.id as "delivery" | "takeaway" | "dine_in"
                              )
                            }
                            className={`rounded-xl py-2.5 px-2 flex flex-col items-center gap-1 border text-xs font-semibold transition-all ${
                              active
                                ? "border-zinc-950 bg-zinc-950 text-white shadow-md"
                                : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-400"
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
                  <form id="checkout-form" onSubmit={handleCheckout} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                          Full Name *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Ahmed Khan"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          className="w-full rounded-2xl bg-zinc-50 border border-zinc-300 px-4 py-3.5 text-base text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-950"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                          Mobile Number *
                        </label>
                        <input
                          type="tel"
                          required
                          placeholder="03001234567"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          className="w-full rounded-2xl bg-zinc-50 border border-zinc-300 px-4 py-3.5 text-base text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-950"
                        />
                      </div>
                    </div>

                    {orderType === "delivery" && (
                      <div className="space-y-3">
                        <div>
                          <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                            Complete Delivery Address *
                          </label>
                          <textarea
                            required
                            rows={3}
                            placeholder="House #, Street #, Sector / Mohalla, Rawalpindi"
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                            className="w-full rounded-2xl bg-zinc-50 border border-zinc-300 px-4 py-3.5 text-base text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-950"
                          />
                        </div>

                        {/* Spacious 2-Step Custom GPS Pre-Permission Card + Map Preview */}
                        <div
                          className={`rounded-2xl p-4 border space-y-3 transition-all ${
                            lat && lng && (gpsAccuracy ?? 9999) <= 200
                              ? "border-emerald-300 bg-emerald-50"
                              : lat && lng
                              ? "border-amber-300 bg-amber-50"
                              : "border-amber-300 bg-amber-50/70"
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <div className="text-sm font-bold text-zinc-900 flex items-center gap-2">
                                {lat && lng ? (
                                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                                ) : (
                                  <Navigation className="h-4 w-4 text-zinc-950" />
                                )}
                                {lat && lng
                                  ? (gpsAccuracy ?? 9999) <= 200
                                    ? "Exact GPS Pin Locked!"
                                    : "Approximate Location Detected"
                                  : "Pin Live Location (Recommended)"}
                              </div>
                              <p className="text-xs text-zinc-600 mt-0.5">
                                {lat && lng
                                  ? `Pin: ${lat.toFixed(5)}, ${lng.toFixed(5)}`
                                  : "Use mobile GPS or paste Google Maps pin link"}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={locating}
                              onClick={() => setShowGpsPrompt(true)}
                              className={`shrink-0 rounded-xl px-4 py-2.5 text-xs font-bold transition-all ${
                                lat && lng
                                  ? "bg-emerald-600 text-white"
                                  : "bg-ember hover:bg-emberHover text-white"
                              }`}
                            >
                              {locating
                                ? "Locating..."
                                : lat && lng
                                ? "Refresh GPS"
                                : "Share Location"}
                            </button>
                          </div>

                          {gpsStatus && (
                            <p className="text-xs text-amber-800 font-medium">{gpsStatus}</p>
                          )}

                          {lat && lng && (
                            <div className="overflow-hidden rounded-xl border border-white/15 bg-black/40">
                              <iframe
                                title="Selected Delivery Pin"
                                width="100%"
                                height="160"
                                loading="lazy"
                                src={`https://maps.google.com/maps?q=${lat},${lng}&z=16&output=embed`}
                                className="border-0 w-full"
                              />
                            </div>
                          )}

                          <input
                            type="text"
                            value={mapLinkInput}
                            onChange={(e) => parseGoogleMapsUrl(e.target.value)}
                            placeholder="Or paste Google Maps link here (if on PC/laptop)"
                            className="w-full rounded-xl bg-white border border-zinc-300 px-3 py-2 text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-950"
                          />
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                        Cooking Notes (Optional)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Kam mirch, extra ginger, spicy"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="w-full rounded-2xl bg-zinc-50 border border-zinc-300 px-4 py-3.5 text-base text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-950"
                      />
                    </div>

                    {errorMsg && (
                      <div className="rounded-xl bg-red-500/15 border border-red-500/30 p-3 text-xs text-red-300">
                        {errorMsg}
                      </div>
                    )}
                  </form>

                  {/* Summary */}
                  <div className="rounded-2xl bg-zinc-50 border border-zinc-200 p-4 space-y-2 text-sm">
                    <div className="flex justify-between text-zinc-600">
                      <span>Subtotal</span>
                      <span>{formatRs(subtotal)}</span>
                    </div>
                    {orderType === "delivery" && (
                      <div className="flex justify-between text-zinc-600">
                        <span>Delivery Fee</span>
                        <span>
                          {deliveryFee === 0 ? "FREE" : formatRs(deliveryFee)}
                        </span>
                      </div>
                    )}
                    {taxAmount > 0 && (
                      <div className="flex justify-between text-zinc-600">
                        <span>GST ({settings.gst_percent}%)</span>
                        <span>{formatRs(taxAmount)}</span>
                      </div>
                    )}
                    <div className="pt-2 border-t border-zinc-200 flex justify-between font-bold text-zinc-950 text-base">
                      <span>Grand Total</span>
                      <span className="text-zinc-950">{formatRs(grandTotal)}</span>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Footer Submit */}
            {cart.length > 0 && (
              <div className="p-6 border-t border-zinc-200">
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={submitting}
                  className="w-full rounded-2xl bg-zinc-950 hover:bg-black border border-gold/50 disabled:opacity-60 text-white font-semibold py-4 flex items-center justify-center gap-2 transition-all shadow-xl"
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
            <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80">
              <div className="bg-white text-zinc-900 border border-zinc-200 max-w-sm w-full rounded-3xl p-6 text-center space-y-4 shadow-2xl">
                <div className="mx-auto h-12 w-12 rounded-2xl bg-ember/20 border border-ember/40 flex items-center justify-center">
                  <Navigation className="h-6 w-6 text-ember" />
                </div>
                <h4 className="font-display text-xl font-bold text-zinc-950">
                  Share Exact Delivery Location
                </h4>
                <p className="text-sm text-zinc-600 leading-relaxed">
                  To help our rider reach your doorstep without calling for directions and activate our On-Time Guarantee, allow your browser to attach your GPS pin.
                </p>
                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowGpsPrompt(false)}
                    className="flex-1 rounded-xl bg-zinc-100 hover:bg-zinc-200 py-3 text-sm font-medium text-zinc-800"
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
