"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Compass, Eye, Flame, MapPin, ShieldCheck } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import CartCheckoutDrawer from "@/components/CartCheckoutDrawer";
import CookieConsentBanner from "@/components/CookieConsentBanner";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { useRealtimeStoreConfig } from "@/lib/useRealtimeStoreConfig";
import { CartItem, SiteSettings, SlaSettings } from "@/lib/types";
import { DEFAULT_SITE_SETTINGS, DEFAULT_SLA_SETTINGS } from "@/lib/utils";

export default function AboutPage() {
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
        // ignore
      }
    };
    syncCart();
    window.addEventListener("storage", syncCart);
    window.addEventListener("shinwari_cart_updated", syncCart);
    try {
      const cached = localStorage.getItem("shinwari_home_cache_v1");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed.settings) setSettings(parsed.settings);
        if (parsed.sla) setSla(parsed.sla);
      }
    } catch {
      // ignore storage errors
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

  const owner = settings.sections.owner;
  const exterior = settings.sections.exterior;
  const missionText =
    settings.sections.mission?.trim() ||
    "To serve authentic, 100% fresh Halal Peshawari Karahi and live charcoal BBQ cooked strictly to order with zero shortcuts — delivered piping hot to your dastarkhwan or served fresh in our family dining hall.";
  const visionText =
    settings.sections.vision?.trim() ||
    "To be Rawalpindi's most trusted name for traditional Shinwari hospitality, transparent kitchen standards, and punctual 35-minute home delivery.";

  return (
    <div className="min-h-screen bg-[#141210] text-white flex flex-col">
      <Navbar
        settings={settings}
        cartCount={cart.reduce((s, i) => s + i.quantity, 0)}
        onOpenCart={() => setCartOpen(true)}
      />

      <main className="flex-1 pt-28 pb-16 px-4 sm:px-6 mx-auto max-w-6xl w-full space-y-16">
        {/* 1. Our Story ("The Shinwari Fire") */}
        <section className="space-y-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-bold text-amber-300 hover:text-amber-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Home
          </Link>

          <div className="glass-panel rounded-3xl p-7 sm:p-12 border border-white/10 space-y-5">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-400">
              <Flame className="h-4 w-4" />
              <span>Our Story &amp; Heritage</span>
            </div>
            <h1 className="font-display text-3xl sm:text-5xl font-bold leading-tight">
              {settings.sections.about.title || "The Shinwari Fire"}
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl">
              {settings.sections.about.body}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                href="/menu"
                className="rounded-full bg-gold hover:bg-amber-300 px-6 py-3 text-xs font-extrabold text-zinc-950 transition"
              >
                Explore Full Menu
              </Link>
              <a
                href="#mission-vision"
                className="rounded-full bg-white/10 hover:bg-white/20 border border-white/15 px-6 py-3 text-xs font-bold text-white transition"
              >
                Read Mission &amp; Vision
              </a>
            </div>
          </div>
        </section>

        {/* 2. Owner & Founder Section */}
        <section className="glass-panel rounded-3xl p-7 sm:p-10 border border-white/10 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          {owner?.image_url?.trim() && (
            <div className="md:col-span-4 flex justify-center">
              <img
                src={owner.image_url}
                alt={owner.name || "Founder"}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = "none";
                }}
                className="h-56 w-56 rounded-3xl object-cover border border-amber-400/30 shadow-2xl"
              />
            </div>
          )}
          <div className={`${owner?.image_url?.trim() ? "md:col-span-8" : "md:col-span-12"} space-y-3`}>
            <div className="text-xs font-bold uppercase tracking-widest text-amber-400">
              {owner?.role || "Founder & Head Host"}
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold">
              {owner?.name || `${settings.hotel_name} Management`}
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-3xl">
              {owner?.bio ||
                "Every single karahi leaves our kitchen after passing personal quality checks — fresh meat, pure tomatoes, and live charcoal smoke."}
            </p>
            <div className="pt-2 inline-flex items-center gap-2 text-xs font-bold text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
              <span>100% Fresh Halal • Zero Artificial Flavors</span>
            </div>
          </div>
        </section>

        {/* 3. Mission & Vision Section */}
        <section id="mission-vision" className="scroll-mt-28 space-y-6">
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-amber-400">
              What Drives Our Kitchen
            </div>
            <h2 className="mt-1 font-display text-3xl sm:text-4xl font-bold">
              Our Mission &amp; Vision
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="glass-panel rounded-3xl p-7 border border-white/10 space-y-3">
              <div className="h-10 w-10 rounded-2xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-400">
                <Compass className="h-5 w-5" />
              </div>
              <h3 className="font-display text-2xl font-bold">Our Mission</h3>
              <p className="text-sm text-slate-300 leading-relaxed">{missionText}</p>
            </div>

            <div className="glass-panel rounded-3xl p-7 border border-white/10 space-y-3">
              <div className="h-10 w-10 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-400">
                <Eye className="h-5 w-5" />
              </div>
              <h3 className="font-display text-2xl font-bold">Our Vision</h3>
              <p className="text-sm text-slate-300 leading-relaxed">{visionText}</p>
            </div>
          </div>
        </section>

        {/* 4. Visit Shinwari Hotel (3D Interactive Model + Location) */}
        <section className="glass-panel rounded-3xl overflow-hidden border border-white/10 grid grid-cols-1 lg:grid-cols-12 items-center">
          <div className="lg:col-span-6 h-72 sm:h-96 bg-zinc-900 relative overflow-hidden">
            <img
              src={exterior?.image_url || "/images/kitchen-pass.jpg"}
              alt={exterior?.title || `${settings.hotel_name} Exterior`}
              className="h-full w-full object-cover"
            />
          </div>
          <div className="lg:col-span-6 p-7 sm:p-10 space-y-4">
            <h2 className="font-display text-2xl sm:text-3xl font-bold">
              {exterior?.title || `Visit ${settings.hotel_name}`}
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              {exterior?.description ||
                "Step into our family dining hall or pick up your fresh takeaway order right from our open charcoal kitchen."}
            </p>
            {settings.sections.footer.map_link && (
              <a
                href={settings.sections.footer.map_link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-gold hover:bg-amber-300 px-5 py-2.5 text-xs font-extrabold text-zinc-950"
              >
                <MapPin className="h-3.5 w-3.5" />
                Get Directions on Google Maps
              </a>
            )}
          </div>
        </section>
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
