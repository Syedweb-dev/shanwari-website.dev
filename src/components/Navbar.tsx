"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ShoppingBag, Phone, Menu, X, ArrowRight } from "lucide-react";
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

  const navLinkCls =
    "rounded-full px-3.5 py-1.5 text-sm font-medium text-white/90 hover:bg-black hover:text-white hover:-translate-y-0.5 hover:shadow-[0_6px_18px_rgba(0,0,0,0.45)] transition-all duration-200";

  return (
    <header className="fixed top-0 inset-x-0 z-50 transition-all duration-300">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-3.5">
        <div className="rounded-full bg-white/[0.08] backdrop-blur-2xl border border-white/20 shadow-[0_10px_40px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.22)] px-4 sm:px-5 py-2.5 flex items-center justify-between gap-4">
          {/* Brand / Editable 3D Logo */}
          <Link href="/" className="flex items-center gap-3 group shrink-0">
            <img
              src={settings.logo_url || "/images/shinwari-logo.jpg"}
              alt={settings.hotel_name}
              className="h-10 w-10 rounded-full object-cover border border-gold/40 shadow-md group-hover:scale-105 transition-transform"
            />
            <div className="leading-tight">
              <div className="font-display text-base sm:text-lg font-bold tracking-wider uppercase text-white group-hover:text-goldSoft transition-colors">
                {settings.hotel_name}
              </div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-300 hidden sm:block">
                {settings.location_label}
              </div>
            </div>
          </Link>

          {/* Center Nav — Black Pill Hover Elevation (Text Never Disappears) */}
          <nav className="hidden lg:flex items-center gap-1.5">
            <a href="/#menu" className={navLinkCls}>
              Menu
            </a>
            <a href="/#deals" className={navLinkCls}>
              Deals
            </a>
            <Link href="/about" className={navLinkCls}>
              About
            </Link>
            <Link href="/track" className={navLinkCls}>
              Track
            </Link>
          </nav>

          {/* Right Formal Obsidian-Glass Actions */}
          <div className="flex items-center gap-2.5">
            <a
              href={`tel:${settings.phone_number.replace(/\s+/g, "")}`}
              className="hidden sm:inline-flex items-center gap-2 rounded-full bg-black/45 hover:bg-black hover:-translate-y-0.5 border border-white/20 hover:border-white/40 text-white text-xs font-semibold px-4 py-2 transition-all duration-200 shadow-sm hover:shadow-lg"
            >
              <Phone className="h-3.5 w-3.5 text-emerald-400" />
              <span>{settings.phone_number}</span>
            </a>

            <button
              ref={cartIconRef}
              onClick={onOpenCart}
              aria-label="Open Order Cart"
              className="relative inline-flex items-center gap-2 rounded-full bg-[#0B0E13]/95 hover:bg-black hover:-translate-y-0.5 border border-gold/50 hover:border-gold text-white text-xs sm:text-sm font-semibold px-4 py-2 transition-all duration-200 shadow-md hover:shadow-[0_10px_25px_rgba(212,175,55,0.25)] active:scale-95"
            >
              <ShoppingBag className="h-3.5 w-3.5 text-goldSoft sm:hidden" />
              <span className="hidden sm:inline">Order</span>
              <ArrowRight className="h-3.5 w-3.5 text-goldSoft hidden sm:inline" />
              {cartCount > 0 && (
                <span className="ml-0.5 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-gold text-black px-1.5 text-[11px] font-extrabold">
                  {cartCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle Menu"
              className="lg:hidden inline-flex items-center justify-center rounded-full bg-black/50 border border-white/20 p-2 text-white"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu Drawer */}
        {mobileOpen && (
          <div className="lg:hidden mt-2 rounded-3xl bg-black/85 backdrop-blur-2xl border border-white/15 p-4 flex flex-col gap-2 text-sm font-medium shadow-2xl">
            <a
              href="/#menu"
              onClick={() => setMobileOpen(false)}
              className="px-4 py-2.5 rounded-xl text-white hover:bg-white/10"
            >
              Full Menu
            </a>
            <a
              href="/#deals"
              onClick={() => setMobileOpen(false)}
              className="px-4 py-2.5 rounded-xl text-white hover:bg-white/10"
            >
              Live Deals
            </a>
            <Link
              href="/about"
              onClick={() => setMobileOpen(false)}
              className="px-4 py-2.5 rounded-xl text-white hover:bg-white/10"
            >
              About Us
            </Link>
            <Link
              href="/track"
              onClick={() => setMobileOpen(false)}
              className="px-4 py-2.5 rounded-xl text-goldSoft hover:bg-white/10"
            >
              Track Order
            </Link>
            <a
              href={`tel:${settings.phone_number.replace(/\s+/g, "")}`}
              className="mt-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#0B0E13] border border-gold/50 text-white py-2.5 font-semibold"
            >
              <Phone className="h-4 w-4 text-emerald-400" />
              <span>Call {settings.phone_number}</span>
            </a>
          </div>
        )}
      </div>
    </header>
  );
}
