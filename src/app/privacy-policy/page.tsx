"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, Lock, MapPin, Cookie } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CartCheckoutDrawer from "@/components/CartCheckoutDrawer";
import CookieConsentBanner from "@/components/CookieConsentBanner";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { useRealtimeStoreConfig } from "@/lib/useRealtimeStoreConfig";
import { CartItem, SiteSettings, SlaSettings } from "@/lib/types";
import { DEFAULT_SITE_SETTINGS, DEFAULT_SLA_SETTINGS } from "@/lib/utils";

export default function PrivacyPolicyPage() {
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [sla, setSla] = useState<SlaSettings>(DEFAULT_SLA_SETTINGS);

  useRealtimeStoreConfig({
    setSettings,
    setSla,
  });
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);

  useEffect(() => {
    const syncCart = () => {
      try {
        const saved = localStorage.getItem("shinwari_cart");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) setCart(parsed);
        }
      } catch {
        // ignore storage errors
      }
    };
    syncCart();
    window.addEventListener("storage", syncCart);
    window.addEventListener("shinwari_cart_updated", syncCart);

    try {
      const cached = localStorage.getItem("shinwari_catalog_cache_v1");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.settings) setSettings(parsed.settings);
        if (parsed.sla) setSla(parsed.sla);
      }
    } catch {
      // ignore
    }

    if (isSupabaseConfigured) {
      Promise.all([
        supabase.from("site_settings").select("*").eq("id", 1).maybeSingle(),
        supabase.from("sla_settings").select("*").eq("id", 1).maybeSingle(),
      ]).then(([sRes, slaRes]) => {
        if (sRes.data) setSettings(sRes.data as SiteSettings);
        if (slaRes.data) setSla(slaRes.data as SlaSettings);
      });
    }

    return () => {
      window.removeEventListener("storage", syncCart);
      window.removeEventListener("shinwari_cart_updated", syncCart);
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#141210] text-white flex flex-col">
      <Navbar
        settings={settings}
        cartCount={cart.reduce((s, i) => s + i.quantity, 0)}
        onOpenCart={() => setCartOpen(true)}
      />

      <main className="flex-1 pt-28 pb-16 px-4 sm:px-6 mx-auto max-w-4xl w-full space-y-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-bold text-amber-300 hover:text-amber-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Home
        </Link>

        <div className="glass-panel rounded-3xl p-7 sm:p-10 border border-white/10 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-400">
              <ShieldCheck className="h-4 w-4" />
              <span>Privacy Policy &amp; Terms</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold">
              {settings.hotel_name} — Privacy Policy
            </h1>
            <p className="text-xs text-slate-400">
              Last updated: December 2026 • {settings.location_label}
            </p>
          </div>

          <div className="space-y-5 text-sm text-slate-300 leading-relaxed">
            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Lock className="h-4 w-4 text-amber-400" />
                1. Information We Collect When You Order
              </h2>
              <p>
                To prepare and deliver your food accurately, we collect only the details you provide during checkout:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-slate-300">
                <li><strong>Name &amp; Mobile Number:</strong> Used to confirm your order, send your 5-digit OTP/QR verification pass, and contact you upon rider arrival.</li>
                <li><strong>Delivery Address &amp; Cooking Notes:</strong> Used by our kitchen and delivery rider to fulfill your order accurately.</li>
                <li><strong>Optional GPS Location (Latitude/Longitude):</strong> Collected only if you grant browser location permission during delivery checkout to verify our 35-Minute On-Time Delivery radius and help the rider reach your gate faster.</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <MapPin className="h-4 w-4 text-amber-400" />
                2. How We Use &amp; Protect Your Data
              </h2>
              <p>
                Your order details are stored securely in our database solely to process your order, generate your digital invoice/tracking pass, and verify delivery via OTP. We <strong>never sell, rent, or share</strong> your personal phone number or address with third-party marketers.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
                <Cookie className="h-4 w-4 text-amber-400" />
                3. Cookies &amp; Local Browser Storage
              </h2>
              <p>
                We use essential browser storage (localStorage and browser cookies) to keep items in your cart, remember your display preferences, and display your active Live Track order pass without requiring you to create an account.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-lg font-bold text-white">
                4. 35-Minute Delivery Guarantee Terms
              </h2>
              <p>
                When our On-Time Guarantee is active, orders placed within the eligible delivery radius carry a live countdown timer. Force majeure events, severe weather, or incorrect address/unreachable phone numbers may affect eligibility.
              </p>
            </section>

            <section className="space-y-2 pt-3 border-t border-white/10">
              <h2 className="font-display text-lg font-bold text-white">
                5. Contact Us
              </h2>
              <p>
                For any questions or to request removal of your order contact details, reach us at{" "}
                <a href={`tel:${settings.phone_number}`} className="text-amber-300 font-bold hover:underline">
                  {settings.phone_number}
                </a>{" "}
                or visit us at {settings.sections.footer.address}.
              </p>
            </section>
          </div>
        </div>
      </main>

      <Footer settings={settings} />
      <CookieConsentBanner />

      <CartCheckoutDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        onRemoveItem={(cartId) => {
          const next = cart.filter((c) => c.cartId !== cartId);
          setCart(next);
          localStorage.setItem("shinwari_cart", JSON.stringify(next));
          window.dispatchEvent(new Event("shinwari_cart_updated"));
        }}
        onUpdateQuantity={(cartId, delta) => {
          const next = cart
            .map((c) => (c.cartId === cartId ? { ...c, quantity: c.quantity + delta } : c))
            .filter((c) => c.quantity > 0);
          setCart(next);
          localStorage.setItem("shinwari_cart", JSON.stringify(next));
          window.dispatchEvent(new Event("shinwari_cart_updated"));
        }}
        onClearCart={() => {
          setCart([]);
          localStorage.setItem("shinwari_cart", "[]");
          window.dispatchEvent(new Event("shinwari_cart_updated"));
        }}
        settings={settings}
        sla={sla}
      />
    </div>
  );
}
