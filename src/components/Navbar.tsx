"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X, Phone, ShoppingBag, ArrowRight, Radio, GripVertical } from "lucide-react";
import { OrderRecord, SiteSettings } from "@/lib/types";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import LiveTrackModal, {
  readStoredActiveOrders,
  StoredActiveOrder,
} from "@/components/LiveTrackModal";

interface NavbarProps {
  settings: SiteSettings;
  cartCount: number;
  onOpenCart: () => void;
  cartIconRef?: React.RefObject<HTMLButtonElement>;
}

export default function Navbar({
  settings,
  cartCount,
  onOpenCart,
  cartIconRef,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [trackOpen, setTrackOpen] = useState(false);
  const [activeOrders, setActiveOrders] = useState<StoredActiveOrder[]>([]);
  const draggedRef = useRef(false);

  useEffect(() => {
    const cap = (
      window as unknown as {
        Capacitor?: {
          isNativePlatform?: () => boolean;
          Plugins?: {
            StatusBar?: { setBackgroundColor?: (o: { color: string }) => void };
            App?: { addListener?: (ev: string, cb: (d: { canGoBack?: boolean }) => void) => { remove?: () => void } };
          };
        };
      }
    ).Capacitor;
    if (!cap?.isNativePlatform?.()) return;
    try {
      cap.Plugins?.StatusBar?.setBackgroundColor?.({ color: "#0b0e14" });
      const handle = cap.Plugins?.App?.addListener?.("backButton", ({ canGoBack }) => {
        if (trackOpen) setTrackOpen(false);
        else if (mobileOpen) setMobileOpen(false);
        else if (canGoBack) window.history.back();
      });
      return () => {
        handle?.remove?.();
      };
    } catch {
      // ignore on web
    }
  }, [trackOpen, mobileOpen]);

  useEffect(() => {
    const syncActive = async () => {
      const list = readStoredActiveOrders();
      setActiveOrders(list);

      if (!isSupabaseConfigured || list.length === 0) return;

      let changed = false;
      const refreshed: StoredActiveOrder[] = [];

      for (const item of list) {
        if (item.orderId && item.token) {
          const { data, error } = await supabase.rpc("get_customer_order", {
            p_order_id: item.orderId,
            p_tracking_token: item.token,
          });
          const rec = (Array.isArray(data) ? data[0] : data) as OrderRecord | null;
          if (!error && !rec) {
            // Order deleted from database -> prune from localStorage
            changed = true;
            continue;
          }
          if (!error && rec) {
            if (rec.status === "delivered" || rec.status === "cancelled") {
              changed = true;
              continue;
            }
            if (rec.status !== item.status || (rec.delivery_otp && rec.delivery_otp !== item.otp)) {
              changed = true;
            }
            refreshed.push({
              ...item,
              status: rec.status,
              otp: rec.delivery_otp || item.otp,
              orderNumber: rec.order_number || item.orderNumber,
            });
            continue;
          }
          refreshed.push(item);
        } else {
          changed = true;
        }
      }

      if (changed) {
        setActiveOrders(refreshed);
        try {
          localStorage.setItem("shinwari_active_orders", JSON.stringify(refreshed));
          if (refreshed.length > 0) {
            localStorage.setItem("shinwari_active_order", JSON.stringify(refreshed[0]));
          } else {
            localStorage.removeItem("shinwari_active_order");
          }
        } catch {
          // ignore
        }
      }
    };

    const openTrack = () => {
      syncActive();
      setTrackOpen(true);
    };
    syncActive();
    window.addEventListener("storage", syncActive);
    window.addEventListener("shinwari_order_updated", syncActive);
    window.addEventListener("shinwari_open_track", openTrack);
    const timer = setInterval(syncActive, 5000);
    return () => {
      window.removeEventListener("storage", syncActive);
      window.removeEventListener("shinwari_order_updated", syncActive);
      window.removeEventListener("shinwari_open_track", openTrack);
      clearInterval(timer);
    };
  }, []);

  const navLabels = settings.sections.navbar || {};
  const menuLabel = navLabels.menu_label?.trim() || "Menu";
  const dealsLabel = navLabels.deals_label?.trim() || "Deals";
  const aboutLabel = navLabels.about_label?.trim() || "About";
  const trackLabel = navLabels.track_label?.trim() || "Track";
  const orderBtnLabel = navLabels.order_button_label?.trim() || "Order";

  const primaryOrder = activeOrders[0] || null;
  const activeCount = activeOrders.length;
  const trackText =
    activeCount > 1
      ? `${trackLabel} (${activeCount})`
      : primaryOrder?.orderNumber
      ? `${trackLabel} #${primaryOrder.orderNumber}`
      : trackLabel;

  return (
    <>
      <header className="fixed top-3 inset-x-0 z-50 px-3 sm:px-6 pointer-events-none">
        <div className="mx-auto max-w-7xl pointer-events-auto rounded-full bg-zinc-950/85 backdrop-blur-2xl border border-white/15 shadow-[0_18px_45px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.22)] px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
          {/* Brand */}
          <Link href="/" className="flex items-center gap-3 min-w-0">
            <img
              src={
                settings.logo_url && settings.logo_url !== "/images/shinwari-logo.jpg"
                  ? settings.logo_url
                  : "/images/shinwari-logo.png"
              }
              alt={settings.hotel_name}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src = "/images/shinwari-logo.png";
              }}
              className="h-8 w-8 sm:h-10 sm:w-10 rounded-xl object-cover shrink-0"
            />
            <div className="min-w-0">
              <div className="font-display text-sm sm:text-base font-extrabold tracking-wide text-white truncate">
                {settings.hotel_name}
              </div>
              <div className="hidden sm:block text-[10px] font-semibold tracking-widest uppercase text-amber-200/80 truncate">
                {settings.location_label}
              </div>
            </div>
          </Link>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-1.5">
            <Link
              href="/#menu"
              className="rounded-full px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 hover:text-white transition-colors"
            >
              {menuLabel}
            </Link>
            <Link
              href="/#deals"
              className="rounded-full px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 hover:text-white transition-colors"
            >
              {dealsLabel}
            </Link>
            <Link
              href="/about"
              className="rounded-full px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 hover:text-white transition-colors"
            >
              {aboutLabel}
            </Link>
            <Link
              href="/about#mission-vision"
              className="rounded-full px-3.5 py-2 text-xs font-medium text-white/85 hover:bg-white/10 hover:text-white transition-colors"
            >
              Mission &amp; Vision
            </Link>
            <Link
              href="/privacy-policy"
              className="rounded-full px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 hover:text-white transition-colors"
            >
              Privacy Policy
            </Link>
            <button
              type="button"
              onClick={() => setTrackOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition-all ${
                activeCount > 0
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 shadow-[0_0_18px_rgba(16,185,129,0.25)] hover:bg-emerald-500/30"
                  : "text-zinc-200 hover:bg-white/10 hover:text-white"
              }`}
            >
              {activeCount > 0 && <Radio className="h-3.5 w-3.5 animate-pulse" />}
              <span>{trackText}</span>
            </button>
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2">
            <a
              href={`tel:${settings.phone_number}`}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
            >
              <Phone className="h-3.5 w-3.5 text-goldSoft" />
              <span>{settings.phone_number}</span>
            </a>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle Menu"
              className="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white shrink-0"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {settings.is_store_open === false && (
          <div className="mx-auto max-w-4xl mt-2 pointer-events-auto rounded-full bg-red-950/95 backdrop-blur-xl border border-red-500/45 shadow-[0_10px_30px_rgba(127,29,29,0.5)] overflow-hidden py-1.5 px-4">
            <div className="flex items-center gap-3 overflow-hidden whitespace-nowrap">
              <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-red-500/25 border border-red-400/40 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-red-200">
                <span className="h-1.5 w-1.5 rounded-full bg-red-400 animate-pulse" />
                Kitchen Closed
              </span>
              <div className="overflow-hidden flex-1">
                <div className="animate-marquee inline-block whitespace-nowrap text-xs font-bold text-red-100">
                  <span className="mr-12">
                    {settings.sections.store_closed_reason?.trim()
                      ? `Online Orders Paused — ${settings.sections.store_closed_reason.trim()}`
                      : `Kitchen is currently closed (${settings.opening_time} – ${settings.closing_time}). Online orders are temporarily paused.`}
                  </span>
                  <span className="mr-12">
                    {settings.sections.store_closed_reason?.trim()
                      ? `Online Orders Paused — ${settings.sections.store_closed_reason.trim()}`
                      : `Kitchen is currently closed (${settings.opening_time} – ${settings.closing_time}). Online orders are temporarily paused.`}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="md:hidden pointer-events-auto mt-2 mx-auto max-w-7xl rounded-3xl bg-zinc-950/95 backdrop-blur-2xl border border-white/15 p-4 shadow-2xl space-y-2">
            <Link
              href="/menu"
              onClick={() => setMobileOpen(false)}
              className="block rounded-2xl px-4 py-3 text-sm font-semibold text-white hover:bg-white/10"
            >
              Full {menuLabel}
            </Link>
            <Link
              href="/#deals"
              onClick={() => setMobileOpen(false)}
              className="block rounded-2xl px-4 py-3 text-sm font-semibold text-white hover:bg-white/10"
            >
              Live {dealsLabel}
            </Link>
            <Link
              href="/about"
              onClick={() => setMobileOpen(false)}
              className="block rounded-2xl px-4 py-3 text-sm font-semibold text-white hover:bg-white/10"
            >
              {aboutLabel} Us
            </Link>
            <Link
              href="/about#mission-vision"
              onClick={() => setMobileOpen(false)}
              className="block rounded-2xl px-4 py-3 text-sm font-medium text-white/90 hover:bg-white/10"
            >
              Mission &amp; Vision
            </Link>
            <Link
              href="/privacy-policy"
              onClick={() => setMobileOpen(false)}
              className="block rounded-2xl px-4 py-3 text-sm font-semibold text-zinc-200 hover:bg-white/10"
            >
              Privacy Policy
            </Link>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                setTrackOpen(true);
              }}
              className="w-full flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/25"
            >
              <span>
                {primaryOrder?.orderNumber
                  ? `${trackLabel} Live Order #${primaryOrder.orderNumber}`
                  : `${trackLabel} Order`}
              </span>
              {primaryOrder?.otp && (
                <span className="text-xs font-mono bg-black/40 px-2 py-0.5 rounded-lg">
                  OTP: {primaryOrder.otp}
                </span>
              )}
            </button>
            <a
              href={`tel:${settings.phone_number}`}
              className="flex items-center justify-center gap-2 rounded-2xl bg-white/10 px-4 py-3 text-sm font-bold text-white"
            >
              <Phone className="h-4 w-4 text-goldSoft" />
              Call {settings.phone_number}
            </a>
          </div>
        )}
      </header>

      {/* Draggable Floating Confirm Order Pill (only visible when cart has unconfirmed items) */}
      <AnimatePresence>
        {cartCount > 0 && (
          <motion.div
            drag
            dragMomentum={false}
            dragElastic={0.08}
            onDragStart={() => {
              draggedRef.current = true;
            }}
            onDragEnd={() => {
              setTimeout(() => {
                draggedRef.current = false;
              }, 120);
            }}
            initial={{ opacity: 0, y: 28, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.9 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            className="fixed bottom-5 right-4 sm:right-6 z-50 touch-none select-none cursor-grab active:cursor-grabbing"
          >
            <button
              ref={cartIconRef}
              type="button"
              onClick={() => {
                if (draggedRef.current) return;
                onOpenCart();
              }}
              className="group flex items-center gap-3 rounded-2xl bg-[#161311]/95 backdrop-blur-xl border border-amber-400/55 hover:border-amber-300 pl-2.5 pr-4 py-2.5 text-left shadow-[0_20px_55px_rgba(0,0,0,0.72),0_0_24px_rgba(245,158,11,0.18)] transition-all active:scale-95"
            >
              <span className="text-amber-300/60 group-hover:text-amber-300 transition-colors shrink-0">
                <GripVertical className="h-4 w-4" />
              </span>
              <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-amber-400 text-zinc-950 shrink-0 shadow-md">
                <ShoppingBag className="h-4.5 w-4.5" />
                <span className="absolute -top-1.5 -right-1.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-zinc-950 border border-amber-400/70 px-1 text-[10px] font-black text-amber-300">
                  {cartCount}
                </span>
              </span>
              <div className="min-w-0 pr-1">
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
                  <span className="text-xs sm:text-sm font-extrabold text-[#faf7f2] whitespace-nowrap">
                    Confirm Order
                  </span>
                </div>
                <div className="text-[10px] sm:text-[11px] text-amber-200/80 whitespace-nowrap">
                  {cartCount} {cartCount === 1 ? "item" : "items"} • Not confirmed yet
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-amber-300 shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <LiveTrackModal
        isOpen={trackOpen}
        onClose={() => setTrackOpen(false)}
        hotelName={settings.hotel_name}
      />
    </>
  );
}
