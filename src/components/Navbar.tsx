"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X, Phone, ShoppingBag, ArrowRight, Radio } from "lucide-react";
import { SiteSettings } from "@/lib/types";

interface NavbarProps {
  settings: SiteSettings;
  cartCount: number;
  onOpenCart: () => void;
  cartIconRef?: React.RefObject<HTMLButtonElement>;
}

interface ActiveOrderLocal {
  id?: string;
  orderId?: string;
  orderNumber?: number;
  order_number?: number;
  token?: string;
  tracking_token?: string;
  otp?: string;
}

export default function Navbar({
  settings,
  cartCount,
  onOpenCart,
  cartIconRef,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeOrder, setActiveOrder] = useState<ActiveOrderLocal | null>(null);

  useEffect(() => {
    const readActiveOrder = () => {
      try {
        const raw = localStorage.getItem("shinwari_active_order");
        if (!raw) {
          setActiveOrder(null);
          return;
        }
        const parsed = JSON.parse(raw) as ActiveOrderLocal;
        if (parsed && (parsed.orderId || parsed.id)) {
          setActiveOrder(parsed);
        } else {
          setActiveOrder(null);
        }
      } catch {
        setActiveOrder(null);
      }
    };

    readActiveOrder();
    window.addEventListener("storage", readActiveOrder);
    window.addEventListener("shinwari_order_updated", readActiveOrder);
    const timer = setInterval(readActiveOrder, 4000);
    return () => {
      window.removeEventListener("storage", readActiveOrder);
      window.removeEventListener("shinwari_order_updated", readActiveOrder);
      clearInterval(timer);
    };
  }, []);

  const navLabels = settings.sections.navbar || {};
  const menuLabel = navLabels.menu_label?.trim() || "Menu";
  const dealsLabel = navLabels.deals_label?.trim() || "Deals";
  const aboutLabel = navLabels.about_label?.trim() || "About";
  const trackLabel = navLabels.track_label?.trim() || "Track";
  const orderBtnLabel = navLabels.order_button_label?.trim() || "Order";

  const activeId = activeOrder?.orderId || activeOrder?.id;
  const activeNum = activeOrder?.orderNumber || activeOrder?.order_number;
  const activeToken = activeOrder?.token || activeOrder?.tracking_token;
  const trackHref =
    activeId && activeToken
      ? `/track?id=${encodeURIComponent(activeId)}&token=${encodeURIComponent(
          activeToken
        )}`
      : "/track";

  return (
    <header className="fixed top-3 inset-x-0 z-50 px-3 sm:px-6 pointer-events-none">
      <div className="mx-auto max-w-7xl pointer-events-auto rounded-full bg-zinc-950/80 backdrop-blur-2xl border border-white/15 shadow-[0_18px_45px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.22)] px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Brand */}
        <Link href="/" className="flex items-center gap-3 min-w-0">
          <img
            src={settings.logo_url || "/images/shinwari-logo.jpg"}
            alt={settings.hotel_name}
            className="h-10 w-10 rounded-full object-cover ring-2 ring-gold/60 shrink-0"
          />
          <div className="min-w-0">
            <div className="font-display text-sm sm:text-base font-extrabold tracking-wide text-white truncate">
              {settings.hotel_name}
            </div>
            <div className="text-[10px] font-semibold tracking-widest uppercase text-amber-200/80 truncate">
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
            href={trackHref}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition-all ${
              activeId
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 shadow-[0_0_18px_rgba(16,185,129,0.25)] hover:bg-emerald-500/30"
                : "text-zinc-200 hover:bg-white/10 hover:text-white"
            }`}
          >
            {activeId && <Radio className="h-3.5 w-3.5 animate-pulse" />}
            <span>{activeNum ? `${trackLabel} #${activeNum}` : trackLabel}</span>
          </Link>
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
            ref={cartIconRef}
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 rounded-full bg-gold hover:bg-amber-300 px-4 py-2 text-xs font-extrabold text-zinc-950 shadow-[0_8px_22px_rgba(212,175,55,0.4)] transition-all active:scale-95"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            <span>{orderBtnLabel}</span>
            <ArrowRight className="h-3.5 w-3.5 hidden sm:inline" />
            {cartCount > 0 && (
              <span className="ml-0.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-zinc-950 px-1.5 text-[11px] font-bold text-white">
                {cartCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle Menu"
            className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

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
            href={trackHref}
            onClick={() => setMobileOpen(false)}
            className="flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/25"
          >
            <span>
              {activeNum ? `${trackLabel} Live Order #${activeNum}` : `${trackLabel} Order`}
            </span>
            {activeOrder?.otp && (
              <span className="text-xs font-mono bg-black/40 px-2 py-0.5 rounded-lg">
                OTP: {activeOrder.otp}
              </span>
            )}
          </Link>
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
  );
}
