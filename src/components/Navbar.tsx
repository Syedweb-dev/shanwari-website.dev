"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ShoppingBag, Phone, Menu, X, Flame } from "lucide-react";
import { SiteSettings } from "@/lib/types";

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

  return (
    <header className="fixed top-0 inset-x-0 z-50 transition-all duration-300">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-3">
        <div className="glass-panel rounded-2xl px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          {/* Brand / Editable Logo */}
          <Link href="/" className="flex items-center gap-3 group shrink-0">
            {settings.logo_url ? (
              <img
                src={settings.logo_url}
                alt={settings.hotel_name}
                className="h-10 w-10 rounded-xl object-cover border border-white/15"
              />
            ) : (
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-ember to-red-900 flex items-center justify-center border border-white/15 shadow-lg shadow-ember/20">
                <Flame className="h-5 w-5 text-goldSoft" />
              </div>
            )}
            <div className="leading-tight">
              <div className="font-display text-lg font-bold tracking-tight text-white group-hover:text-goldSoft transition-colors">
                {settings.hotel_name}
              </div>
              <div className="text-[11px] uppercase tracking-[0.18em] text-zinc-400">
                {settings.location_label}
              </div>
            </div>
          </Link>

          {/* Center Nav */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-zinc-300">
            <a href="/#deals" className="hover:text-white transition-colors">
              Live Deals
            </a>
            <a href="/#specialties" className="hover:text-white transition-colors">
              Specialties
            </a>
            <a href="/#menu" className="hover:text-white transition-colors">
              Full Menu
            </a>
            <Link href="/about" className="hover:text-white transition-colors">
              About
            </Link>
            <Link href="/track" className="hover:text-goldSoft transition-colors">
              Track Order
            </Link>
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2.5">
            <a
              href={`tel:${settings.phone_number.replace(/\s+/g, "")}`}
              className="hidden sm:inline-flex items-center gap-2 rounded-xl bg-ember hover:bg-emberHover text-white text-xs sm:text-sm font-semibold px-4 py-2.5 transition-all shadow-lg shadow-ember/25 active:scale-95"
            >
              <Phone className="h-4 w-4" />
              <span>{settings.phone_number}</span>
            </a>

            <button
              ref={cartIconRef}
              onClick={onOpenCart}
              aria-label="Open Order Cart"
              className="relative inline-flex items-center gap-2 rounded-xl glass-pill hover:bg-white/10 text-white text-sm font-semibold px-3.5 py-2.5 transition-all active:scale-95"
            >
              <ShoppingBag className="h-4 w-4 text-goldSoft" />
              <span className="hidden sm:inline">Order</span>
              {cartCount > 0 && (
                <span className="ml-0.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-ember px-1.5 text-[11px] font-bold text-white">
                  {cartCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle Menu"
              className="lg:hidden inline-flex items-center justify-center rounded-xl glass-pill p-2.5 text-zinc-200"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu Drawer */}
        {mobileOpen && (
          <div className="lg:hidden mt-2 glass-panel rounded-2xl p-4 flex flex-col gap-3 text-sm font-medium">
            <a
              href="/#deals"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2 rounded-xl hover:bg-white/5"
            >
              Live Deals
            </a>
            <a
              href="/#specialties"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2 rounded-xl hover:bg-white/5"
            >
              Chef&apos;s Specialties
            </a>
            <a
              href="/#menu"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2 rounded-xl hover:bg-white/5"
            >
              Full Menu
            </a>
            <Link
              href="/about"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2 rounded-xl hover:bg-white/5"
            >
              About Us
            </Link>
            <Link
              href="/track"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2 rounded-xl hover:bg-white/5 text-goldSoft"
            >
              Track Order
            </Link>
            <a
              href={`tel:${settings.phone_number.replace(/\s+/g, "")}`}
              className="mt-1 inline-flex items-center justify-center gap-2 rounded-xl bg-ember text-white py-2.5 font-semibold"
            >
              <Phone className="h-4 w-4" />
              <span>Call {settings.phone_number}</span>
            </a>
          </div>
        )}
      </div>
    </header>
  );
}
