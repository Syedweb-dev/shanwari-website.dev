"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Flame,
  Sparkles,
  Search,
  Plus,
  X,
  ArrowRight,
  Clock,
  UtensilsCrossed,
  Download,
  LayoutGrid,
  Layers,
} from "lucide-react";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  Category,
  Product,
  ProductOption,
  SiteSettings,
  SlaSettings,
  CartItem,
} from "@/lib/types";
import {
  DEFAULT_SITE_SETTINGS,
  DEFAULT_SLA_SETTINGS,
  formatRs,
} from "@/lib/utils";
import Navbar from "@/components/Navbar";
import HeroKenBurns from "@/components/HeroKenBurns";
import ProductModal from "@/components/ProductModal";
import CartCheckoutDrawer from "@/components/CartCheckoutDrawer";
import Footer from "@/components/Footer";
import MarqueeRow from "@/components/MarqueeRow";
import DeliveryGuaranteeShowcase from "@/components/DeliveryGuaranteeShowcase";
import KitchenDispatchAnimation, {
  KitchenDispatchPayload,
} from "@/components/KitchenDispatchAnimation";
import {
  useShinwariTheme,
  FloatingThemeSwitcher,
} from "@/components/ThemeToggle";

export default function HomePage() {
  const { theme, toggleTheme } = useShinwariTheme();
  const isDark = theme === "dark";

  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [sla, setSla] = useState<SlaSettings>(DEFAULT_SLA_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [menuViewMode, setMenuViewMode] = useState<"marquee" | "stacked">("marquee");
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [dealsDrawerOpen, setDealsDrawerOpen] = useState(false);
  const [kitchenDispatch, setKitchenDispatch] =
    useState<KitchenDispatchPayload | null>(null);
  const [activeOrderBanner, setActiveOrderBanner] = useState<{
    orderId: string;
    trackingToken: string;
    orderNumber: number;
    status: string;
    otp: string;
  } | null>(null);
  const cartBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const saved = localStorage.getItem("shinwari_cart");
    if (saved) {
      try {
        setCart(JSON.parse(saved));
      } catch {
        // ignore invalid saved cart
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

    const checkSavedOrder = async () => {
      const raw = localStorage.getItem("shinwari_active_order");
      if (!raw) {
        setActiveOrderBanner(null);
        return;
      }
      try {
        const parsed = JSON.parse(raw);
        if (!parsed.orderId || !parsed.trackingToken) return;
        const { data } = await supabase.rpc("get_customer_order", {
          p_order_id: parsed.orderId,
          p_tracking_token: parsed.trackingToken,
        });
        if (!data || data.status === "delivered" || data.status === "cancelled") {
          localStorage.removeItem("shinwari_active_order");
          setActiveOrderBanner(null);
        } else {
          setActiveOrderBanner({
            orderId: parsed.orderId,
            trackingToken: parsed.trackingToken,
            orderNumber: data.order_number,
            status: data.status,
            otp: data.delivery_otp,
          });
        }
      } catch {
        // ignore
      }
    };

    checkSavedOrder();
    const orderPoll = setInterval(checkSavedOrder, 12000);
    return () => clearInterval(orderPoll);
  }, []);

  const triggerKitchenDispatch = (product: Product) => {
    const id = Date.now();
    setKitchenDispatch({ id, image: product.image_url, name: product.name });
    setTimeout(() => {
      setKitchenDispatch((curr) => (curr?.id === id ? null : curr));
    }, 1400);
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

  const deals = products.filter((p) => p.is_deal);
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
  const menuDownloadUrl = settings.sections.menu_download_url?.trim();

  // Soft white ambient glow divider between sections
  const SectionAmbientGlow = ({ align = "left" }: { align?: "left" | "right" }) => (
    <div className="relative h-6 w-full overflow-visible pointer-events-none">
      <div
        className={`absolute top-1/2 -translate-y-1/2 h-44 w-[420px] rounded-full blur-[95px] transition-opacity duration-500 ${
          isDark ? "bg-white/[0.08]" : "bg-amber-200/30"
        } ${align === "left" ? "-left-28" : "-right-28"}`}
      />
      <div
        className={`mx-auto max-w-4xl h-px ${
          isDark
            ? "bg-gradient-to-r from-transparent via-white/20 to-transparent"
            : "bg-gradient-to-r from-transparent via-zinc-300 to-transparent"
        }`}
      />
    </div>
  );

  const renderMenuCard = (item: Product, isMarquee = false) => (
    <motion.div
      key={item.id}
      whileHover={{ y: -4 }}
      onClick={() => setSelectedProduct(item)}
      className={`glass-adaptive rounded-3xl overflow-hidden group cursor-pointer flex flex-col transition-shadow hover:shadow-2xl ${
        isMarquee ? "w-[290px] sm:w-[320px] shrink-0" : ""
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
      </div>
      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          <h3
            className={`font-display text-xl font-bold truncate ${
              isDark ? "text-white" : "text-zinc-950"
            }`}
          >
            {item.name}
          </h3>
          {item.description && (
            <p
              className={`mt-1.5 text-xs sm:text-sm line-clamp-2 ${
                isDark ? "text-zinc-400" : "text-zinc-600"
              }`}
            >
              {item.description}
            </p>
          )}
        </div>
        <div
          className={`mt-5 pt-3 border-t flex items-center justify-between ${
            isDark ? "border-white/10" : "border-zinc-200/70"
          }`}
        >
          <div>
            <span
              className={`text-[11px] block ${
                isDark ? "text-zinc-400" : "text-zinc-500"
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
        isDark ? "bg-[#111318] text-white" : "bg-[#F8F9FB] text-zinc-900"
      }`}
    >
      {/* Subtle Side White Lighting Mist for Bright Black Theme */}
      {isDark && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          <div className="absolute top-[28%] -left-40 h-96 w-96 rounded-full bg-white/[0.045] blur-[120px]" />
          <div className="absolute top-[62%] -right-40 h-96 w-96 rounded-full bg-white/[0.045] blur-[120px]" />
        </div>
      )}

      <Navbar
        settings={settings}
        cartCount={totalCartItems}
        onOpenCart={() => setCartOpen(true)}
        cartIconRef={cartBtnRef}
      />

      {/* Live Charcoal Kitchen Dispatch Animation */}
      <KitchenDispatchAnimation
        activeDispatch={kitchenDispatch}
        targetRect={cartRect}
        hotelName={settings.hotel_name}
      />

      {/* User Black / White Theme Switcher */}
      <FloatingThemeSwitcher theme={theme} onToggle={toggleTheme} />

      {/* Borderless Floating Side "Live Deals" Tab */}
      <button
        onClick={() => setDealsDrawerOpen(true)}
        className={`fixed right-0 top-1/2 -translate-y-1/2 z-40 rounded-l-2xl px-3 py-4 flex flex-col items-center gap-2 transition-all group shadow-xl backdrop-blur-xl ${
          isDark
            ? "bg-white/10 hover:bg-gold text-white hover:text-zinc-950"
            : "bg-white/90 hover:bg-zinc-950 text-zinc-900 hover:text-white"
        }`}
        aria-label="Open Today's Live Deals"
      >
        <Sparkles className="h-4 w-4 text-goldSoft group-hover:text-current animate-pulse" />
        <span
          className="text-[11px] font-bold tracking-[0.2em] uppercase"
          style={{ writingMode: "vertical-rl" }}
        >
          Live Deals
        </span>
      </button>

      {/* Hero Section */}
      <HeroKenBurns
        settings={settings}
        sla={sla}
        onOpenDealsDrawer={() => setDealsDrawerOpen(true)}
      />

      <SectionAmbientGlow align="left" />

      {/* Section 1: Today's Live Deals (Seamless Infinite Marquee) */}
      <motion.section
        id="deals"
        initial={{ opacity: 0, y: 28 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.6 }}
        className="relative z-10 py-16 px-4 sm:px-6 mx-auto max-w-7xl"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-goldSoft mb-1.5">
              Limited Time Combos
            </div>
            <h2
              className={`font-display text-3xl sm:text-4xl font-bold ${
                isDark ? "text-white" : "text-zinc-950"
              }`}
            >
              {settings.sections.deals.title}
            </h2>
            <p
              className={`mt-1.5 text-sm ${
                isDark ? "text-zinc-400" : "text-zinc-600"
              }`}
            >
              {settings.sections.deals.subtitle}
            </p>
          </div>
          <Link
            href="/menu"
            className={`inline-flex items-center gap-2 text-sm font-semibold transition-colors ${
              isDark
                ? "text-goldSoft hover:text-white"
                : "text-zinc-900 hover:text-black"
            }`}
          >
            <span>{settings.sections.deals.cta_label || "Explore Full Menu"}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {deals.length === 0 ? (
          <div className="glass-adaptive rounded-3xl p-10 text-center">
            <Clock className="h-8 w-8 text-goldSoft mx-auto mb-3 opacity-80" />
            <h3
              className={`font-display text-xl font-semibold ${
                isDark ? "text-white" : "text-zinc-950"
              }`}
            >
              Live Deals Coming Soon
            </h3>
            <p
              className={`mt-1.5 text-sm max-w-md mx-auto ${
                isDark ? "text-zinc-400" : "text-zinc-600"
              }`}
            >
              Admin can mark any dish or platter as &ldquo;Today&apos;s Live Deal&rdquo; from the{" "}
              <Link href="/admin" className="text-goldSoft font-semibold underline">
                Admin Panel
              </Link>{" "}
              and it will appear here in a continuous loop.
            </p>
          </div>
        ) : (
          <MarqueeRow speedSeconds={32}>
            {deals.map((deal) => (
              <motion.div
                key={deal.id}
                whileHover={{ y: -4 }}
                className="w-[300px] sm:w-[330px] shrink-0 glass-adaptive rounded-3xl overflow-hidden group cursor-pointer flex flex-col hover:shadow-2xl transition-shadow"
                onClick={() => setSelectedProduct(deal)}
              >
                <div className="relative h-48 bg-zinc-900 overflow-hidden">
                  {deal.image_url ? (
                    <img
                      src={deal.image_url}
                      alt={deal.name}
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center">
                      <Flame className="h-10 w-10 text-goldSoft/40" />
                    </div>
                  )}
                  {deal.deal_badge && (
                    <span className="absolute top-4 left-4 rounded-full bg-gold px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-zinc-950 shadow-lg">
                      {deal.deal_badge}
                    </span>
                  )}
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <h3
                      className={`font-display text-xl font-bold truncate ${
                        isDark ? "text-white" : "text-zinc-950"
                      }`}
                    >
                      {deal.name}
                    </h3>
                    <p
                      className={`mt-1 text-sm line-clamp-2 ${
                        isDark ? "text-zinc-400" : "text-zinc-600"
                      }`}
                    >
                      {deal.description}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-between">
                    <span
                      className={`text-lg font-bold ${
                        isDark ? "text-goldSoft" : "text-zinc-950"
                      }`}
                    >
                      {formatRs(deal.base_price)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-gold group-hover:bg-amber-300 px-4 py-2 text-xs font-bold text-zinc-950 transition-colors">
                      <Plus className="h-3.5 w-3.5" />
                      Order Now
                    </span>
                  </div>
                </div>
              </motion.div>
            ))}
          </MarqueeRow>
        )}
      </motion.section>

      {/* Section 2: Chef's Signature Cuts (Seamless Infinite Marquee) */}
      {specials.length > 0 && (
        <>
          <SectionAmbientGlow align="right" />
          <motion.section
            id="specialties"
            initial={{ opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.15 }}
            transition={{ duration: 0.6 }}
            className="relative z-10 py-16 px-4 sm:px-6 mx-auto max-w-7xl"
          >
            <div className="mb-8">
              <div className="text-xs font-semibold uppercase tracking-[0.2em] text-goldSoft mb-1.5">
                House Signatures
              </div>
              <h2
                className={`font-display text-3xl sm:text-4xl font-bold ${
                  isDark ? "text-white" : "text-zinc-950"
                }`}
              >
                {settings.sections.specialties.title}
              </h2>
              <p
                className={`mt-1.5 text-sm ${
                  isDark ? "text-zinc-400" : "text-zinc-600"
                }`}
              >
                {settings.sections.specialties.subtitle}
              </p>
            </div>

            <MarqueeRow speedSeconds={36}>
              {specials.map((item) => (
                <motion.div
                  key={item.id}
                  whileHover={{ y: -3 }}
                  onClick={() => setSelectedProduct(item)}
                  className="w-[320px] sm:w-[360px] shrink-0 glass-adaptive rounded-3xl p-5 flex items-center gap-4 cursor-pointer group hover:shadow-2xl transition-shadow"
                >
                  <div className="h-24 w-24 rounded-2xl overflow-hidden bg-zinc-900 shrink-0">
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.name}
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center">
                        <Flame className="h-7 w-7 text-goldSoft/40" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3
                      className={`font-display text-lg font-bold truncate ${
                        isDark ? "text-white" : "text-zinc-950"
                      }`}
                    >
                      {item.name}
                    </h3>
                    <p
                      className={`text-xs line-clamp-2 mt-1 ${
                        isDark ? "text-zinc-400" : "text-zinc-600"
                      }`}
                    >
                      {item.description}
                    </p>
                    <div className="mt-2.5 flex items-center justify-between">
                      <span
                        className={`text-sm font-bold ${
                          isDark ? "text-goldSoft" : "text-zinc-950"
                        }`}
                      >
                        {formatRs(item.base_price)}
                      </span>
                      <span className="text-xs font-semibold text-goldSoft group-hover:underline">
                        Order +
                      </span>
                    </div>
                  </div>
                </motion.div>
              ))}
            </MarqueeRow>
          </motion.section>
        </>
      )}

      <SectionAmbientGlow align="left" />

      {/* Section 2.5: How On-Time Delivery Works */}
      <DeliveryGuaranteeShowcase sla={sla} theme={theme} />

      <SectionAmbientGlow align="right" />

      {/* Section 3: Full Menu (Marquee by Default + View All Toggle + /menu + Download PDF/Card) */}
      <motion.section
        id="menu"
        initial={{ opacity: 0, y: 28 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.1 }}
        transition={{ duration: 0.6 }}
        className="relative z-10 py-16 px-4 sm:px-6 mx-auto max-w-7xl"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-8">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-goldSoft mb-1.5">
              Freshly Prepared
            </div>
            <h2
              className={`font-display text-3xl sm:text-4xl font-bold ${
                isDark ? "text-white" : "text-zinc-950"
              }`}
            >
              Full Menu
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
              <input
                type="text"
                placeholder="Search karahi, tikka, naan..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={`w-full rounded-full pl-10 pr-4 py-2.5 text-sm focus:outline-none shadow-sm ${
                  isDark
                    ? "bg-white/[0.08] text-white placeholder-zinc-400"
                    : "bg-white text-zinc-900 placeholder-zinc-400"
                }`}
              />
            </div>

            <button
              type="button"
              onClick={() =>
                setMenuViewMode((m) => (m === "marquee" ? "stacked" : "marquee"))
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-gold hover:bg-amber-300 px-4 py-2.5 text-xs font-bold text-zinc-950 transition-all shadow-sm"
            >
              {menuViewMode === "marquee" ? (
                <>
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>View All</span>
                </>
              ) : (
                <>
                  <Layers className="h-3.5 w-3.5" />
                  <span>Marquee View</span>
                </>
              )}
            </button>

            <Link
              href="/menu"
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold transition-all shadow-sm ${
                isDark
                  ? "bg-white/[0.08] hover:bg-white/[0.16] text-white"
                  : "bg-white hover:bg-zinc-950 hover:text-white text-zinc-900"
              }`}
            >
              <span>Full Page</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>

            {menuDownloadUrl ? (
              <a
                href={menuDownloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                download
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold transition-all shadow-sm ${
                  isDark
                    ? "bg-white/[0.08] hover:bg-white/[0.16] text-white"
                    : "bg-white hover:bg-zinc-950 hover:text-white text-zinc-900"
                }`}
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Menu</span>
              </a>
            ) : (
              <Link
                href="/menu?print=1"
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold transition-all shadow-sm ${
                  isDark
                    ? "bg-white/[0.08] hover:bg-white/[0.16] text-white"
                    : "bg-white hover:bg-zinc-950 hover:text-white text-zinc-900"
                }`}
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download PDF</span>
              </Link>
            )}
          </div>
        </div>

        {/* Borderless Category Filter Pills */}
        {categories.length > 0 && (
          <div className="flex items-center gap-2.5 overflow-x-auto pb-4 mb-6">
            <button
              onClick={() => setActiveCategory("all")}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition-all ${
                activeCategory === "all"
                  ? "bg-gold text-zinc-950 shadow-md"
                  : isDark
                  ? "bg-white/[0.08] text-zinc-200 hover:bg-white/[0.16]"
                  : "bg-white text-zinc-700 hover:bg-zinc-950 hover:text-white"
              }`}
            >
              All Dishes
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition-all ${
                  activeCategory === cat.id
                    ? "bg-gold text-zinc-950 shadow-md"
                    : isDark
                    ? "bg-white/[0.08] text-zinc-200 hover:bg-white/[0.16]"
                    : "bg-white text-zinc-700 hover:bg-zinc-950 hover:text-white"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}

        {filteredMenu.length === 0 ? (
          <div className="glass-adaptive rounded-3xl p-14 text-center">
            <UtensilsCrossed className="h-10 w-10 text-goldSoft mx-auto mb-4 opacity-80" />
            <h3
              className={`font-display text-2xl font-bold ${
                isDark ? "text-white" : "text-zinc-950"
              }`}
            >
              Menu Ready for Your Dishes
            </h3>
            <p
              className={`mt-2 text-sm max-w-md mx-auto ${
                isDark ? "text-zinc-400" : "text-zinc-600"
              }`}
            >
              No dishes matched or added yet. Open the{" "}
              <Link href="/admin" className="text-goldSoft font-semibold underline">
                Admin Panel (/admin)
              </Link>{" "}
              to manage categories, dishes, variations, and add-ons.
            </p>
          </div>
        ) : menuViewMode === "marquee" && !searchQuery.trim() ? (
          <MarqueeRow speedSeconds={40}>
            {filteredMenu.map((item) => renderMenuCard(item, true))}
          </MarqueeRow>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredMenu.map((item) => renderMenuCard(item, false))}
          </div>
        )}
      </motion.section>

      <SectionAmbientGlow align="left" />

      {/* Section 4: About Shinwari Preview */}
      <motion.section
        initial={{ opacity: 0, y: 28 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.6 }}
        className="relative z-10 py-16 px-4 sm:px-6 mx-auto max-w-7xl"
      >
        <div className="glass-adaptive rounded-3xl p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
          <div className="space-y-4">
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-goldSoft">
              Heritage & Craft
            </div>
            <h2
              className={`font-display text-3xl sm:text-4xl font-bold ${
                isDark ? "text-white" : "text-zinc-950"
              }`}
            >
              {settings.sections.about.title}
            </h2>
            <p
              className={`text-sm sm:text-base leading-relaxed ${
                isDark ? "text-zinc-300" : "text-zinc-600"
              }`}
            >
              {settings.sections.about.body}
            </p>
            <Link
              href={settings.sections.about.cta_url || "/about"}
              className="inline-flex items-center gap-2 rounded-full bg-gold hover:bg-amber-300 px-6 py-3 text-sm font-bold text-zinc-950 transition-all shadow-md"
            >
              <span>{settings.sections.about.cta_label}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="relative h-64 sm:h-72 rounded-2xl overflow-hidden shadow-lg">
            <img
              src="/images/hero-spread.jpg"
              alt="Shinwari Table Spread"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </motion.section>

      {activeOrderBanner && (
        <div className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-xl">
          <div
            className={`backdrop-blur-xl rounded-2xl px-4 py-3 shadow-2xl flex flex-wrap items-center justify-between gap-3 ${
              isDark
                ? "bg-[#191D26]/95 text-white"
                : "bg-white/95 text-zinc-950"
            }`}
          >
            <div>
              <div className="text-xs font-bold text-goldSoft uppercase tracking-wider">
                Live Order #{activeOrderBanner.orderNumber} Active
              </div>
              <div className="text-sm font-semibold">
                Your 5-Digit OTP:{" "}
                <span className="font-mono font-bold tracking-widest text-goldSoft">
                  {activeOrderBanner.otp}
                </span>
              </div>
            </div>
            <Link
              href={`/track?id=${activeOrderBanner.orderId}&token=${activeOrderBanner.trackingToken}`}
              className="rounded-full bg-gold hover:bg-amber-300 px-4 py-2 text-xs font-bold text-zinc-950"
            >
              View Live Order & OTP
            </Link>
          </div>
        </div>
      )}

      <Footer settings={settings} theme={theme} />

      {/* Product Customization Modal */}
      <ProductModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
        theme={theme}
      />

      {/* Cart & Checkout Drawer */}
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

      {/* Live Deals Slide-Over Drawer */}
      <AnimatePresence>
        {dealsDrawerOpen && (
          <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm">
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 260 }}
              className={`w-full max-w-md h-full flex flex-col shadow-2xl ${
                isDark ? "bg-[#151821] text-white" : "bg-white text-zinc-900"
              }`}
            >
              <div
                className={`px-6 py-5 border-b flex items-center justify-between ${
                  isDark ? "border-white/10" : "border-zinc-200"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-goldSoft" />
                  <h3 className="font-display text-xl font-bold">
                    Today&apos;s Live Deals
                  </h3>
                </div>
                <button
                  onClick={() => setDealsDrawerOpen(false)}
                  className={`h-9 w-9 rounded-full flex items-center justify-center ${
                    isDark
                      ? "bg-white/10 hover:bg-white/20 text-white"
                      : "bg-zinc-100 hover:bg-zinc-200 text-zinc-700"
                  }`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {deals.length === 0 ? (
                  <p className="text-sm text-zinc-400 text-center py-12">
                    No live deals active right now. Check our full menu or ask Admin to toggle Today&apos;s Deals!
                  </p>
                ) : (
                  deals.map((deal) => (
                    <div
                      key={deal.id}
                      onClick={() => {
                        setDealsDrawerOpen(false);
                        setSelectedProduct(deal);
                      }}
                      className={`rounded-2xl p-4 flex items-center gap-4 cursor-pointer transition-colors ${
                        isDark
                          ? "bg-white/[0.06] hover:bg-white/[0.12]"
                          : "bg-zinc-50 hover:bg-zinc-100"
                      }`}
                    >
                      {deal.image_url && (
                        <img
                          src={deal.image_url}
                          alt={deal.name}
                          className="h-16 w-16 rounded-xl object-cover shrink-0"
                        />
                      )}
                      <div className="flex-1">
                        <div className="font-semibold text-sm">{deal.name}</div>
                        <div className="text-xs text-goldSoft font-bold mt-1">
                          {formatRs(deal.base_price)}
                        </div>
                      </div>
                      <span className="rounded-full bg-gold px-3.5 py-1.5 text-xs font-bold text-zinc-950">
                        Order
                      </span>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
