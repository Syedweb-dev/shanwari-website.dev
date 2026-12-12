"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  MapPin,
  Phone,
  QrCode,
  ShoppingBag,
  Trash2,
  Truck,
  User,
  X,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { CartItem, SiteSettings, SlaSettings } from "@/lib/types";
import { formatRs } from "@/lib/utils";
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
  const [orderType, setOrderType] = useState<"delivery" | "takeaway">("delivery");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [cookingNotes, setCookingNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [confirmedOrder, setConfirmedOrder] = useState<StoredActiveOrder | null>(
    null
  );

  if (!isOpen) return null;

  const subtotal = cart.reduce((sum, item) => {
    const addonTotal = item.selectedAddons.reduce((a, b) => a + b.price, 0);
    return sum + (item.unitBasePrice + addonTotal) * item.quantity;
  }, 0);

  const deliveryFee =
    orderType === "delivery" &&
    sla.delivery_fee > 0 &&
    (sla.free_delivery_over <= 0 || subtotal < sla.free_delivery_over)
      ? sla.delivery_fee
      : 0;

  const grandTotal = subtotal + deliveryFee;

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!isSupabaseConfigured) {
      setErrorMsg("Backend configured nahi hai.");
      return;
    }
    if (cart.length === 0) {
      setErrorMsg("Aapka order bag khali hai.");
      return;
    }
    if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMsg("Apna naam aur phone number darj karein.");
      return;
    }
    if (orderType === "delivery" && !deliveryAddress.trim()) {
      setErrorMsg("Delivery address darj karein.");
      return;
    }

    setSubmitting(true);

    const itemsPayload = cart.map((item) => {
      const addonTotal = item.selectedAddons.reduce((a, b) => a + b.price, 0);
      const unitPrice = item.unitBasePrice + addonTotal;
      return {
        product_id: item.product.id,
        name: item.product.name,
        variation: item.variationLabel,
        addons: item.selectedAddons,
        unit_price: unitPrice,
        quantity: item.quantity,
      };
    });

    const { data, error } = await supabase.rpc("create_order", {
      p_idempotency_key: `web-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      p_order_type: orderType,
      p_customer_name: customerName.trim(),
      p_customer_phone: customerPhone.trim(),
      p_delivery_address:
        orderType === "takeaway"
          ? "Takeaway Counter Pickup"
          : deliveryAddress.trim(),
      p_cooking_notes: cookingNotes.trim(),
      p_items: itemsPayload,
    });

    setSubmitting(false);

    if (error || !data) {
      setErrorMsg(error?.message || "Order place karne mein masla aya. Dobara koshish karein.");
      return;
    }

    const rec = data as Record<string, unknown>;
    const orderId = String(rec.id || rec.order_id || "");
    const orderNumber = Number(rec.order_number || 1000);
    const token = String(rec.tracking_token || "");
    const otp = getDeterministicOtp(
      orderNumber,
      rec.delivery_otp ? String(rec.delivery_otp) : ""
    );

    const storedEntry: StoredActiveOrder = {
      orderId,
      orderNumber,
      token,
      otp,
      orderType,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      grandTotal,
      status: "pending",
      createdAt: new Date().toISOString(),
      items: itemsPayload.map((it) => ({
        name: it.name,
        variation: it.variation,
        quantity: it.quantity,
        unit_price: it.unit_price,
        line_total: it.unit_price * it.quantity,
      })),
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

    setConfirmedOrder(storedEntry);
    onClearCart();
  };

  const resetAndClose = () => {
    setConfirmedOrder(null);
    setErrorMsg("");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[85] bg-black/75 backdrop-blur-sm flex justify-end"
      onClick={resetAndClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full bg-[#0f131c] text-white border-l border-white/15 flex flex-col shadow-2xl"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
              {settings.hotel_name}
            </p>
            <h2 className="font-display text-lg font-extrabold">
              {confirmedOrder ? "Order Confirmed & OTP Pass" : "Your Order Bag"}
            </h2>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close"
            className="h-9 w-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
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
                      ? "Takeaway Counter Pickup • Pay & Verify OTP at Counter"
                      : "Home Delivery • Share OTP with Rider at Handover"}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-gradient-to-br from-amber-500/15 via-white/[0.04] to-amber-500/10 border border-amber-400/35 p-5 text-center space-y-3">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                  <KeyRound className="h-4 w-4" />
                  Your 5-Digit Verification OTP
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
                  Aap yeh pass upar header ke Track button se kisi bhi waqt dekh sakte hain.
                </p>
              </div>

              <button
                type="button"
                onClick={resetAndClose}
                className="w-full rounded-full bg-amber-400 hover:bg-amber-300 py-3 text-xs font-extrabold text-zinc-950"
              >
                Done &amp; Continue
              </button>
            </div>
          ) : cart.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <ShoppingBag className="h-10 w-10 text-amber-300 mx-auto opacity-80" />
              <p className="text-sm font-bold text-white">Your order bag is empty</p>
              <p className="text-xs text-slate-400">
                Menu se apni pasandida Karahi, BBQ ya Deal add karein.
              </p>
            </div>
          ) : (
            <form onSubmit={handlePlaceOrder} className="space-y-4">
              {/* Order Type Toggle: Delivery vs Takeaway ONLY (No Dine-In) */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-white/5 border border-white/10">
                <button
                  type="button"
                  onClick={() => setOrderType("delivery")}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-extrabold transition ${
                    orderType === "delivery"
                      ? "bg-amber-400 text-zinc-950 shadow"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  <Truck className="h-4 w-4" />
                  Online Delivery
                </button>
                <button
                  type="button"
                  onClick={() => setOrderType("takeaway")}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-extrabold transition ${
                    orderType === "takeaway"
                      ? "bg-amber-400 text-zinc-950 shadow"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  <ShoppingBag className="h-4 w-4" />
                  Takeaway Pickup
                </button>
              </div>

              {/* Cart Items */}
              <div className="space-y-2.5">
                {cart.map((item) => {
                  const addonSum = item.selectedAddons.reduce(
                    (a, b) => a + b.price,
                    0
                  );
                  const lineTotal =
                    (item.unitBasePrice + addonSum) * item.quantity;
                  return (
                    <div
                      key={item.cartId}
                      className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {item.quantity}x {item.product.name}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {item.variationLabel}
                          {item.selectedAddons.length > 0
                            ? ` + ${item.selectedAddons.map((a) => a.label).join(", ")}`
                            : ""}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-extrabold text-amber-300">
                          {formatRs(lineTotal)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.cartId)}
                          className="p-1.5 rounded-lg bg-red-500/15 text-red-300 hover:bg-red-500/25"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Customer Inputs */}
              <div className="space-y-3 pt-2 border-t border-white/10">
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Your Full Name"
                    className="w-full rounded-xl bg-white/10 border border-white/15 pl-10 pr-3.5 py-2.5 text-xs text-white placeholder:text-slate-400"
                  />
                </div>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Mobile Number (03xx-xxxxxxx)"
                    className="w-full rounded-xl bg-white/10 border border-white/15 pl-10 pr-3.5 py-2.5 text-xs text-white placeholder:text-slate-400"
                  />
                </div>
                {orderType === "delivery" && (
                  <div className="relative">
                    <MapPin className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <textarea
                      required
                      rows={2}
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Complete Delivery Address (House, Street, Sector)"
                      className="w-full rounded-xl bg-white/10 border border-white/15 pl-10 pr-3.5 py-2.5 text-xs text-white placeholder:text-slate-400"
                    />
                  </div>
                )}
                <input
                  value={cookingNotes}
                  onChange={(e) => setCookingNotes(e.target.value)}
                  placeholder="Special Kitchen Note (Optional)"
                  className="w-full rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-400"
                />
              </div>

              {/* Totals */}
              <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-4 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-300">
                  <span>Subtotal</span>
                  <span>{formatRs(subtotal)}</span>
                </div>
                {orderType === "delivery" && (
                  <div className="flex justify-between text-slate-300">
                    <span>Delivery Fee</span>
                    <span>{deliveryFee > 0 ? formatRs(deliveryFee) : "Free"}</span>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-white/10 text-sm font-extrabold text-amber-300">
                  <span>Grand Total</span>
                  <span>{formatRs(grandTotal)}</span>
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-xl bg-red-500/20 border border-red-400/40 p-3 text-xs text-red-200">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-full bg-amber-400 hover:bg-amber-300 disabled:opacity-50 py-3.5 text-xs font-extrabold text-zinc-950 shadow-lg"
              >
                {submitting
                  ? "Confirming Order..."
                  : `Confirm ${orderType === "takeaway" ? "Takeaway" : "Delivery"} Order • ${formatRs(grandTotal)}`}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
