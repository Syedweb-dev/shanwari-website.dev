"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Flame,
  LayoutGrid,
  Plus,
  Search,
  Sparkles,
  UtensilsCrossed,
  X,
  ArrowRight,
  Clock,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  CartItem,
  Category,
  Product,
  ProductOption,
  SiteSettings,
  SlaSettings,
} from "@/lib/types";
import {
  DEFAULT_SITE_SETTINGS,
  DEFAULT_SLA_SETTINGS,
  formatRs,
} from "@/lib/utils";
import Navbar from "@/components/Navbar";
import HeroKenBurns from "@/components/HeroKenBurns";
import HeroFireBase from "@/components/HeroFireBase";
import MarqueeRow from "@/components/MarqueeRow";
import DeliveryGuaranteeShowcase from "@/components/DeliveryGuaranteeShowcase";
import ProductModal from "@/components/ProductModal";
import CartCheckoutDrawer from "@/components/CartCheckoutDrawer";
import Footer from "@/components/Footer";
import SeoStructuredData from "@/components/SeoStructuredData";
import KitchenDispatchAnimation, {
  KitchenDispatchPayload,
} from "@/components/KitchenDispatchAnimation";
import LiveDealsButton from "@/components/LiveDealsButton";
import {
  useShinwariTheme,
  FloatingThemeSwitcher,
} from "@/components/ThemeToggle";

function SectionAmbientGlow({ align = "left" }: { align?: "left" | "right" }) {
  return (
    <div className="relative h-14 w-full overflow-hidden pointer-events-none flex items-center justify-center">
      <div
        className={`shinwari-ambient-mist absolute top-1/2 -translate-y-1/2 h-44 w-[520px] rounded-full blur-[90px] transition-opacity duration-500 ${
          align === "left" ? "-left-24" : "-right-24"
        }`}
      />
      <div className="shinwari-ambient-mist absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-10 w-80 rounded-full blur-2xl" />
      <div className="relative mx-auto w-full max-w-5xl h-[2px] overflow-hidden rounded-full">
        <div className="shinwari-divider-track h-full w-full" />
        <div className="animate-shine absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white to-transparent opacity-90" />
      </div>
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-2 w-2 rounded-full bg-white shadow-[0_0_18px_4px_rgba(255,255,255,0.85)]" />
    </div>
  );
}

export default function HomePage() {
  const { theme, toggleTheme } = useShinwariTheme();
  const isDark = theme === "dark";

  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [sla, setSla] = useState<SlaSettings>(DEFAULT_SLA_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [viewAllMenu, setViewAllMenu] = useState(false);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [dealsDrawerOpen, setDealsDrawerOpen] = useState(false);
  const [kitchenDispatch, setKitchenDispatch] =
    useState<KitchenDispatchPayload | null>(null);

  const cartBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem("shinwari_cart");
    if (saved) {
      try {
        setCart(JSON.parse(saved));
      } catch {
        // ignore
      }
    }
  }, []);

  useEffect(() => {
    localStorage.setItem("shinwari_cart", JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;

    const loadData = async () => {
      const [settingsRes, slaRes, catRes, prodRes] = await Promise.all([
        supabase.from("site_settings").select("*").eq("id", 1).maybeSingle(),
        supabase.from("sla_settings").select("*").eq("id", 1).maybeSingle(),
        supabase
          .from("categories")
          .select("*")
          .eq("is_active", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("products")
          .select("*")
          .eq("is_available", true)
          .order("sort_order", { ascending: true }),
      ]);

      if (settingsRes.data) setSettings(settingsRes.data as SiteSettings);
      if (slaRes.data) setSla(slaRes.data as SlaSettings);
      if (catRes.data) setCategories(catRes.data as Category[]);
      if (prodRes.data) setProducts(prodRes.data as Product[]);
    };

    loadData();
  }, []);

  const triggerKitchenDispatch = (product: Product) => {
    const id = Date.now();
    setKitchenDispatch({ id, image: product.image_url, name: product.name });
    setTimeout(() => {
      setKitchenDispatch((curr) => (curr?.id === id ? null : curr));
    }, 3350);
  };

  const handleAddToCart = (
    product: Product,
    variationLabel: string,
    unitBasePrice: number,
    selectedAddons: ProductOption[],
    quantity: number
  ) => {
    const cartId = `${product.id}-${variationLabel}-${selectedAddons
      .map((a) => a.label)
      .sort()
      .join("|")}`;

    setCart((prev) => {
      const existing = prev.find((i) => i.cartId === cartId);
      if (existing) {
        return prev.map((i) =>
          i.cartId === cartId ? { ...i, quantity: i.quantity + quantity } : i
        );
      }
      return [
        ...prev,
        {
          cartId,
          product,
          variationLabel,
          unitBasePrice,
          selectedAddons,
          quantity,
        },
      ];
    });
    triggerKitchenDispatch(product);
  };

  // Overall Deals section (permanent/package deals)
  const allDeals = useMemo(() => products.filter((p) => p.is_deal), [products]);

  // Scheduled Today's Live Deals (date/duration-bound in site_settings.sections.live_deals)
  const activeLiveDeals = useMemo(() => {
    const schedules = settings.sections.live_deals || [];
    const now = Date.now();
    const valid = schedules.filter(
      (s) => new Date(s.expires_at).getTime() > now
    );
    return valid
      .map((sched) => {
        const prod = products.find((p) => p.id === sched.product_id);
        return prod ? { product: prod, schedule: sched } : null;
      })
      .filter(
        (x): x is { product: Product; schedule: NonNullable<typeof settings.sections.live_deals>[number] } =>
          x !== null
      );
  }, [settings.sections.live_deals, products]);

  const specials = products.filter((p) => p.is_special);
  const filteredMenu = products.filter((p) => {
    const matchesCategory =
      activeCategory === "all" || p.category_id === activeCategory;
    const matchesSearch =
      !searchQuery.trim() ||
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.description?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const totalCartItems = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cartRect = cartBtnRef.current?.getBoundingClientRect();

  const renderProductCard = (item: Product, isMarquee = false) => (
    <motion.div
      key={item.id}
      whileHover={{ y: -4 }}
      onClick={() => setSelectedProduct(item)}
      className={`glass-adaptive rounded-3xl overflow-hidden group cursor-pointer flex flex-col hover:shadow-2xl transition-shadow ${
        isMarquee ? "w-[285px] sm:w-[310px] shrink-0" : "w-full"
      }`}
    >
      <div className="relative h-48 bg-zinc-900 overflow-hidden">
        {item.image_url ? (
          <img
            src={item.image_url}
            alt={item.name}
            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center">
            <Flame className="h-10 w-10 text-goldSoft/40" />
          </div>
        )}
        {item.is_deal && item.deal_badge && (
          <span className="absolute top-3 left-3 rounded-full bg-gold px-3 py-1 text-[10px] font-extrabold tracking-wider uppercase text-zinc-950 shadow-md">
            {item.deal_badge}
          </span>
        )}
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          <h3
            className={`font-display text-lg sm:text-xl font-bold ${
              isDark ? "text-white" : "text-zinc-950"
            }`}
          >
            {item.name}
          </h3>
          {item.description && (
            <p
              className={`mt-1.5 text-xs sm:text-sm line-clamp-2 ${
                isDark ? "text-slate-300" : "text-zinc-600"
              }`}
            >
              {item.description}
            </p>
          )}
        </div>

        <div
          className={`mt-5 pt-3 border-t flex items-center justify-between ${
            isDark ? "border-white/15" : "border-zinc-200/80"
          }`}
        >
          <div>
            <span
              className={`text-[11px] block ${
                isDark ? "text-slate-300" : "text-zinc-500"
              }`}
            >
              Starting from
            </span>
            <span
              className={`text-base font-bold ${
                isDark ? "text-goldSoft" : "text-zinc-950"
              }`}
            >
              {formatRs(item.base_price)}
            </span>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedProduct(item);
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-gold hover:bg-amber-300 px-4 py-2 text-xs font-bold text-zinc-950 transition-all active:scale-95 shadow-md"
          >
            <Plus className="h-3.5 w-3.5" />
            Order
          </button>
        </div>
      </div>
    </motion.div>
  );

  return (
    <div
      className={`min-h-screen relative overflow-x-hidden transition-colors duration-300 ${
        isDark ? "bg-[#0F1218] text-white" : "bg-[#F5F7FB] text-zinc-900"
      }`}
    >
      {isDark && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <div className="absolute top-[28%] -left-40 h-96 w-96 rounded-full bg-white/[0.05] blur-[120px]" />
          <div className="absolute top-[62%] -right-40 h-96 w-96 rounded-full bg-white/[0.05] blur-[120px]" />
        </div>
      )}

      <SeoStructuredData settings={settings} sla={sla} products={products} categories={categories} pageType="home" />
      <Navbar
        settings={settings}
        cartCount={totalCartItems}
        onOpenCart={() => setCartOpen(true)}
        cartIconRef={cartBtnRef}
      />

      <KitchenDispatchAnimation
        activeDispatch={kitchenDispatch}
        targetRect={cartRect ?? null}
        hotelName={settings.hotel_name}
      />

      <FloatingThemeSwitcher theme={theme} onToggle={toggleTheme} />
      <LiveDealsButton
        count={activeLiveDeals.length}
        onClick={() => setDealsDrawerOpen(true)}
      />

      <div className="shinwari-hero-shell relative">
        <HeroKenBurns
        settings={settings}
        sla={sla}
        onOpenDealsDrawer={() => setDealsDrawerOpen(true)}
      />
      </div>

      {/* Continuous Fiery Charcoal Animation at Hero Base */}
      <HeroFireBase />

      {/* Section 1: All Deals (Overall Combo & Package Deals) */}
      <motion.section
        id="deals"
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.12 }}
        className="relative z-10 py-16 px-4 sm:px-6 mx-auto max-w-7xl"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-goldSoft">
              <Sparkles className="h-3.5 w-3.5" />
              Combo &amp; Family Packages
            </span>
            <h2
              className={`mt-1 font-display text-3xl sm:text-4xl font-bold ${
                isDark ? "text-white" : "text-zinc-950"
              }`}
            >
              All Deals
            </h2>
            <p
              className={`mt-1.5 text-sm ${
                isDark ? "text-slate-300" : "text-zinc-600"
              }`}
            >
              Complete Shinwari combo platters, karahi packages &amp; cold drink bundles.
            </p>
          </div>
          <Link
            href="/menu"
            className="inline-flex items-center gap-1.5 rounded-full bg-gold hover:bg-amber-300 px-5 py-2.5 text-xs font-extrabold text-zinc-950 shadow-md self-start sm:self-auto"
          >
            <span>Explore Full Menu</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {allDeals.length === 0 ? (
          <div className="glass-adaptive rounded-3xl p-10 text-center text-sm text-slate-400">
            Combo deals added in the Admin Panel will appear here.
          </div>
        ) : (
          <MarqueeRow speedSeconds={34}>
            {allDeals.map((d) => renderProductCard(d, true))}
          </MarqueeRow>
        )}
      </motion.section>

      {specials.length > 0 && (
        <>
          <SectionAmbientGlow align="right" />
          <motion.section
            id="specialties"
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.12 }}
            className="relative z-10 py-16 px-4 sm:px-6 mx-auto max-w-7xl"
          >
            <div className="mb-8">
              <span className="text-xs font-bold uppercase tracking-widest text-goldSoft">
                Peshawari Tradition
              </span>
              <h2
                className={`mt-1 font-display text-3xl sm:text-4xl font-bold ${
                  isDark ? "text-white" : "text-zinc-950"
                }`}
              >
                {settings.sections.specialties.title}
              </h2>
              <p
                className={`mt-1.5 text-sm ${
                  isDark ? "text-slate-300" : "text-zinc-600"
                }`}
              >
                {settings.sections.specialties.subtitle}
              </p>
            </div>
            <MarqueeRow speedSeconds={38}>
              {specials.map((s) => renderProductCard(s, true))}
            </MarqueeRow>
          </motion.section>
        </>
      )}

      <SectionAmbientGlow align="left" />

      <DeliveryGuaranteeShowcase sla={sla} theme={theme} />

      <SectionAmbientGlow align="right" />

      {/* Section 3: Full Menu */}
      <motion.section
        id="menu"
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.1 }}
        className="relative z-10 py-16 px-4 sm:px-6 mx-auto max-w-7xl"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-goldSoft">
              Fresh Off The Grill
            </span>
            <h2
              className={`mt-1 font-display text-3xl sm:text-4xl font-bold ${
                isDark ? "text-white" : "text-zinc-950"
              }`}
            >
              Full Kitchen Menu
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-60">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
              <input
                type="text"
                placeholder="Search dishes..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`w-full rounded-full pl-10 pr-4 py-2 text-xs sm:text-sm focus:outline-none ${
                  isDark
                    ? "bg-white/[0.1] text-white placeholder-slate-400"
                    : "bg-white text-zinc-900 placeholder-zinc-400 shadow-sm"
                }`}
              />
            </div>
            <button
              type="button"
              onClick={() => setViewAllMenu((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition-colors ${
                isDark
                  ? "bg-white/[0.1] hover:bg-white/[0.18] text-white"
                  : "bg-white hover:bg-zinc-950 hover:text-white text-zinc-900 shadow-sm"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              {viewAllMenu ? "Marquee View" : "View All"}
            </button>
            <Link
              href="/menu"
              className="inline-flex items-center gap-1.5 rounded-full bg-gold hover:bg-amber-300 px-4 py-2 text-xs font-extrabold text-zinc-950 shadow-md"
            >
              Open Full Menu
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {categories.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-6">
            <button
              onClick={() => setActiveCategory("all")}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold ${
                activeCategory === "all"
                  ? "bg-gold text-zinc-950 shadow-md"
                  : isDark
                  ? "bg-white/[0.1] text-zinc-100"
                  : "bg-white text-zinc-800 shadow-sm"
              }`}
            >
              All Dishes
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold ${
                  activeCategory === cat.id
                    ? "bg-gold text-zinc-950 shadow-md"
                    : isDark
                    ? "bg-white/[0.1] text-zinc-100"
                    : "bg-white text-zinc-800 shadow-sm"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}

        {filteredMenu.length === 0 ? (
          <div className="glass-adaptive rounded-3xl p-12 text-center">
            <UtensilsCrossed className="h-10 w-10 text-goldSoft mx-auto mb-3 opacity-80" />
            <p className="text-sm text-slate-400">
              No dishes found. Add dishes from the Admin Panel to populate the menu.
            </p>
          </div>
        ) : viewAllMenu ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredMenu.map((item) => renderProductCard(item, false))}
          </div>
        ) : (
          <MarqueeRow speedSeconds={40}>
            {filteredMenu.map((item) => renderProductCard(item, true))}
          </MarqueeRow>
        )}
      </motion.section>

      <SectionAmbientGlow align="left" />

      {/* Section 4: About */}
      <motion.section
        initial={{ opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        className="relative z-10 py-16 px-4 sm:px-6 mx-auto max-w-7xl"
      >
        <div className="glass-adaptive rounded-3xl p-8 sm:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <span className="text-xs font-bold uppercase tracking-widest text-goldSoft">
              Our Heritage
            </span>
            <h2
              className={`font-display text-3xl sm:text-4xl font-bold ${
                isDark ? "text-white" : "text-zinc-950"
              }`}
            >
              {settings.sections.about.title}
            </h2>
            <p
              className={`text-sm sm:text-base leading-relaxed ${
                isDark ? "text-slate-300" : "text-zinc-700"
              }`}
            >
              {settings.sections.about.body}
            </p>
          </div>
          <Link
            href={settings.sections.about.cta_url || "/about"}
            className="shrink-0 inline-flex items-center gap-2 rounded-full bg-gold hover:bg-amber-300 px-6 py-3 text-xs font-extrabold text-zinc-950 shadow-lg"
          >
            {settings.sections.about.cta_label || "Our Story"}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </motion.section>

      <Footer settings={settings} theme={theme} />

      <ProductModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
        theme={theme}
      />

      <CartCheckoutDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        onRemoveItem={(id) =>
          setCart((prev) => prev.filter((item) => item.cartId !== id))
        }
        onClearCart={() => setCart([])}
        settings={settings}
        sla={sla}
      />

      {/* Today's Live Deals Slide-Over Drawer (Scheduled Date/Duration Deals Only) */}
      <AnimatePresence>
        {dealsDrawerOpen && (
          <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 260 }}
              className={`w-full max-w-md h-full overflow-y-auto p-6 space-y-5 shadow-2xl ${
                isDark ? "bg-[#141821] text-white" : "bg-white text-zinc-900"
              }`}
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-widest text-emerald-400">
                    Limited-Time Live Specials
                  </span>
                  <h3 className="font-display text-2xl font-bold">
                    Today&apos;s Live Deals
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDealsDrawerOpen(false)}
                  className="rounded-full p-2 bg-white/10 hover:bg-white/20"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {activeLiveDeals.length === 0 ? (
                <div className="rounded-2xl border border-white/10 p-6 text-center space-y-2">
                  <p className="text-sm text-slate-400">
                    No timed Live Deals active right now.
                  </p>
                  <a
                    href="#deals"
                    onClick={() => setDealsDrawerOpen(false)}
                    className="inline-block text-xs font-bold text-goldSoft hover:underline"
                  >
                    Browse All Combo Deals →
                  </a>
                </div>
              ) : (
                <div className="space-y-4">
                  {activeLiveDeals.map(({ product: d, schedule }) => {
                    const hrsLeft = Math.max(
                      1,
                      Math.ceil(
                        (new Date(schedule.expires_at).getTime() - Date.now()) /
                          3600000
                      )
                    );
                    return (
                      <div
                        key={d.id}
                        onClick={() => {
                          setDealsDrawerOpen(false);
                          setSelectedProduct(d);
                        }}
                        className={`rounded-2xl p-4 border flex items-center gap-3.5 cursor-pointer transition-colors ${
                          isDark
                            ? "bg-white/[0.05] border-white/10 hover:bg-white/10"
                            : "bg-zinc-50 border-zinc-200 hover:bg-zinc-100"
                        }`}
                      >
                        {d.image_url && (
                          <img
                            src={d.image_url}
                            alt={d.name}
                            className="h-16 w-16 rounded-xl object-cover shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-sm truncate">{d.name}</div>
                          <div className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 mt-0.5">
                            <Clock className="h-3 w-3" />
                            <span>
                              {schedule.duration_days}-Day Live Deal • {hrsLeft}h left
                            </span>
                          </div>
                          <div className="text-xs font-extrabold text-goldSoft mt-1">
                            {formatRs(d.base_price)}
                          </div>
                        </div>
                        <span className="rounded-full bg-gold px-3 py-1.5 text-xs font-extrabold text-zinc-950">
                          Details
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
