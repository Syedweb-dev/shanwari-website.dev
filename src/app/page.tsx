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
import BagDropAnimation, { BagDropPayload } from "@/components/BagDropAnimation";

export default function HomePage() {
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
  const [bagDrop, setBagDrop] = useState<BagDropPayload | null>(null);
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

  const triggerBagDrop = (product: Product) => {
    const id = Date.now();
    setBagDrop({ id, image: product.image_url, name: product.name });
    setTimeout(() => {
      setBagDrop((curr) => (curr?.id === id ? null : curr));
    }, 1300);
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
    triggerBagDrop(product);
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

  const renderMenuCard = (item: Product, isMarquee = false) => (
    <motion.div
      key={item.id}
      whileHover={{ y: -3 }}
      onClick={() => setSelectedProduct(item)}
      className={`glass-light rounded-3xl overflow-hidden group cursor-pointer flex flex-col hover:shadow-xl transition-shadow ${
        isMarquee ? "w-[290px] sm:w-[320px] shrink-0" : ""
      }`}
    >
      <div className="relative h-48 bg-zinc-100 overflow-hidden">
        {item.image_url ? (
          <img
            src={item.image_url}
            alt={item.name}
            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center">
            <Flame className="h-10 w-10 text-ember/35" />
          </div>
        )}
      </div>
      <div className="p-5 flex-1 flex flex-col justify-between">
        <div>
          <h3 className="font-display text-xl font-bold text-zinc-950 truncate">
            {item.name}
          </h3>
          {item.description && (
            <p className="mt-1.5 text-xs sm:text-sm text-zinc-600 line-clamp-2">
              {item.description}
            </p>
          )}
        </div>
        <div className="mt-5 pt-3 border-t border-zinc-100 flex items-center justify-between">
          <div>
            <span className="text-[11px] text-zinc-500 block">
              Starting from
            </span>
            <span className="text-base font-bold text-zinc-950">
              {formatRs(item.base_price)}
            </span>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedProduct(item);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-950 hover:bg-black border border-gold/40 px-4 py-2 text-xs font-semibold text-white transition-all active:scale-95"
          >
            <Plus className="h-3.5 w-3.5" />
            Order
          </button>
        </div>
      </div>
    </motion.div>
  );

  return (
    <div className="min-h-screen bg-[#F8F9FB] text-zinc-900">
      <Navbar
        settings={settings}
        cartCount={totalCartItems}
        onOpenCart={() => setCartOpen(true)}
        cartIconRef={cartBtnRef}
      />

      {/* MANTO-style 3D Takeaway Bag Drop-In + Fly-to-Order Animation */}
      <BagDropAnimation
        activeDrop={bagDrop}
        targetRect={cartRect}
        hotelName={settings.hotel_name}
      />

      {/* Floating Side "Live Deals" Quick Button */}
      <button
        onClick={() => setDealsDrawerOpen(true)}
        className="fixed right-0 top-1/2 -translate-y-1/2 z-40 glass-light border-r-0 rounded-l-2xl px-3 py-4 flex flex-col items-center gap-2 hover:bg-zinc-950 hover:text-white transition-all group shadow-lg text-zinc-900"
        aria-label="Open Today's Live Deals"
      >
        <Sparkles className="h-4 w-4 text-goldSoft animate-pulse" />
        <span
          className="text-[11px] font-bold tracking-[0.2em] uppercase text-zinc-900 group-hover:text-white"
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

      {/* Section 1: Today's Live Deals (Continuous Horizontal Marquee Only) */}
      <section id="deals" className="py-16 px-4 sm:px-6 mx-auto max-w-7xl">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-700 mb-1.5">
              Limited Time Combos
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-zinc-950">
              {settings.sections.deals.title}
            </h2>
            <p className="mt-1.5 text-sm text-zinc-600">
              {settings.sections.deals.subtitle}
            </p>
          </div>
          <Link
            href="/menu"
            className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-900 hover:text-black transition-colors"
          >
            <span>{settings.sections.deals.cta_label || "Explore Full Menu"}</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {deals.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 text-center border border-dashed border-zinc-300 shadow-sm">
            <Clock className="h-8 w-8 text-goldSoft mx-auto mb-3 opacity-80" />
            <h3 className="font-display text-xl font-semibold text-zinc-950">
              Live Deals Coming Soon
            </h3>
            <p className="mt-1.5 text-sm text-zinc-600 max-w-md mx-auto">
              Admin can mark any dish or platter as &ldquo;Today&apos;s Live Deal&rdquo; from the{" "}
              <Link href="/admin" className="text-zinc-950 font-semibold underline">
                Admin Panel
              </Link>{" "}
              and it will appear here in the live marquee.
            </p>
          </div>
        ) : (
          <MarqueeRow speedSeconds={30}>
            {deals.map((deal) => (
              <motion.div
                key={deal.id}
                whileHover={{ y: -4 }}
                className="w-[300px] sm:w-[330px] shrink-0 glass-light rounded-3xl overflow-hidden group cursor-pointer flex flex-col hover:shadow-xl transition-shadow"
                onClick={() => setSelectedProduct(deal)}
              >
                <div className="relative h-48 bg-zinc-100 overflow-hidden">
                  {deal.image_url ? (
                    <img
                      src={deal.image_url}
                      alt={deal.name}
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center">
                      <Flame className="h-10 w-10 text-ember/40" />
                    </div>
                  )}
                  {deal.deal_badge && (
                    <span className="absolute top-4 left-4 rounded-full bg-ember px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white shadow-lg">
                      {deal.deal_badge}
                    </span>
                  )}
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="font-display text-xl font-bold text-zinc-950 truncate">
                      {deal.name}
                    </h3>
                    <p className="mt-1 text-sm text-zinc-600 line-clamp-2">
                      {deal.description}
                    </p>
                  </div>
                  <div className="mt-4 flex items-center justify-between">
                    <span className="text-lg font-bold text-zinc-950">
                      {formatRs(deal.base_price)}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-950 group-hover:bg-black px-4 py-2 text-xs font-semibold text-white transition-colors">
                      <Plus className="h-3.5 w-3.5" />
                      Order Now
                    </span>
                  </div>
                </div>
              </motion.div>
            ))}
          </MarqueeRow>
        )}
      </section>

      {/* Section 2: Chef's Signature Cuts (Continuous Horizontal Marquee Only) */}
      {specials.length > 0 && (
        <section
          id="specialties"
          className="py-16 px-4 sm:px-6 mx-auto max-w-7xl border-t border-zinc-200/80"
        >
          <div className="mb-8">
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-ember mb-1.5">
              House Signatures
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-zinc-950">
              {settings.sections.specialties.title}
            </h2>
            <p className="mt-1.5 text-sm text-zinc-600">
              {settings.sections.specialties.subtitle}
            </p>
          </div>

          <MarqueeRow speedSeconds={34}>
            {specials.map((item) => (
              <motion.div
                key={item.id}
                whileHover={{ y: -3 }}
                onClick={() => setSelectedProduct(item)}
                className="w-[320px] sm:w-[360px] shrink-0 glass-light rounded-3xl p-5 flex items-center gap-4 cursor-pointer group hover:shadow-lg transition-shadow"
              >
                <div className="h-24 w-24 rounded-2xl overflow-hidden bg-zinc-100 shrink-0">
                  {item.image_url ? (
                    <img
                      src={item.image_url}
                      alt={item.name}
                      className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center">
                      <Flame className="h-7 w-7 text-ember/40" />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="font-display text-lg font-bold text-zinc-950 truncate">
                    {item.name}
                  </h3>
                  <p className="text-xs text-zinc-600 line-clamp-2 mt-1">
                    {item.description}
                  </p>
                  <div className="mt-2.5 flex items-center justify-between">
                    <span className="text-sm font-bold text-zinc-950">
                      {formatRs(item.base_price)}
                    </span>
                    <span className="text-xs font-semibold text-ember group-hover:underline">
                      Order +
                    </span>
                  </div>
                </div>
              </motion.div>
            ))}
          </MarqueeRow>
        </section>
      )}

      {/* Section 2.5: How On-Time Delivery Works (3-Image Animated Slideshow + Live Backend SLA) */}
      <DeliveryGuaranteeShowcase sla={sla} />

      {/* Section 3: Full Menu (Marquee by Default + View All Stacked Toggle + /menu + Download PDF/Card) */}
      <section
        id="menu"
        className="py-16 px-4 sm:px-6 mx-auto max-w-7xl border-t border-zinc-200/80"
      >
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 mb-8">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-700 mb-1.5">
              Freshly Prepared
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-zinc-950">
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
                className="w-full rounded-xl bg-white border border-zinc-200 pl-10 pr-4 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-zinc-950 shadow-sm"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                setMenuViewMode((m) => (m === "marquee" ? "stacked" : "marquee"))
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-950 hover:bg-black px-4 py-2.5 text-xs font-semibold text-white transition-all shadow-sm"
            >
              {menuViewMode === "marquee" ? (
                <>
                  <LayoutGrid className="h-3.5 w-3.5 text-goldSoft" />
                  <span>View All</span>
                </>
              ) : (
                <>
                  <Layers className="h-3.5 w-3.5 text-goldSoft" />
                  <span>Marquee View</span>
                </>
              )}
            </button>

            <Link
              href="/menu"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-zinc-300 hover:bg-zinc-950 hover:text-white px-4 py-2.5 text-xs font-semibold text-zinc-900 transition-all shadow-sm"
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-zinc-300 hover:bg-zinc-950 hover:text-white px-4 py-2.5 text-xs font-semibold text-zinc-900 transition-all shadow-sm"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download Menu</span>
              </a>
            ) : (
              <Link
                href="/menu?print=1"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-zinc-300 hover:bg-zinc-950 hover:text-white px-4 py-2.5 text-xs font-semibold text-zinc-900 transition-all shadow-sm"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Download PDF</span>
              </Link>
            )}
          </div>
        </div>

        {/* Category Filter Pills */}
        {categories.length > 0 && (
          <div className="flex items-center gap-2.5 overflow-x-auto pb-4 mb-6">
            <button
              onClick={() => setActiveCategory("all")}
              className={`shrink-0 rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                activeCategory === "all"
                  ? "bg-zinc-950 text-white shadow-md"
                  : "bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-950 hover:text-white"
              }`}
            >
              All Dishes
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`shrink-0 rounded-xl px-4 py-2 text-xs font-semibold transition-all ${
                  activeCategory === cat.id
                    ? "bg-zinc-950 text-white shadow-md"
                    : "bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-950 hover:text-white"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}

        {filteredMenu.length === 0 ? (
          <div className="bg-white rounded-3xl p-14 text-center border border-dashed border-zinc-300 shadow-sm">
            <UtensilsCrossed className="h-10 w-10 text-ember mx-auto mb-4 opacity-80" />
            <h3 className="font-display text-2xl font-bold text-zinc-950">
              Menu Ready for Your Dishes
            </h3>
            <p className="mt-2 text-sm text-zinc-600 max-w-md mx-auto">
              No dishes matched or added yet. Open the{" "}
              <Link href="/admin" className="text-zinc-950 font-semibold underline">
                Admin Panel (/admin)
              </Link>{" "}
              to manage categories, dishes, variations, and add-ons.
            </p>
          </div>
        ) : menuViewMode === "marquee" && !searchQuery.trim() ? (
          <MarqueeRow speedSeconds={38}>
            {filteredMenu.map((item) => renderMenuCard(item, true))}
          </MarqueeRow>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredMenu.map((item) => renderMenuCard(item, false))}
          </div>
        )}
      </section>

      {/* Section 4: About Shinwari Preview */}
      <section className="py-16 px-4 sm:px-6 mx-auto max-w-7xl border-t border-zinc-200/80">
        <div className="glass-light rounded-3xl p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
          <div className="space-y-4">
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-700">
              Heritage & Craft
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-zinc-950">
              {settings.sections.about.title}
            </h2>
            <p className="text-sm sm:text-base text-zinc-600 leading-relaxed">
              {settings.sections.about.body}
            </p>
            <Link
              href={settings.sections.about.cta_url || "/about"}
              className="inline-flex items-center gap-2 rounded-xl bg-zinc-950 hover:bg-black px-5 py-3 text-sm font-semibold text-white transition-all shadow-sm"
            >
              <span>{settings.sections.about.cta_label}</span>
              <ArrowRight className="h-4 w-4 text-goldSoft" />
            </Link>
          </div>
          <div className="relative h-64 sm:h-72 rounded-2xl overflow-hidden border border-zinc-200">
            <img
              src="/images/hero-spread.jpg"
              alt="Shinwari Table Spread"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </section>

      {activeOrderBanner && (
        <div className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-xl">
          <div className="bg-white/95 backdrop-blur-xl rounded-2xl border border-zinc-300 px-4 py-3 shadow-2xl text-zinc-950 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-amber-700 uppercase tracking-wider">
                Live Order #{activeOrderBanner.orderNumber} Active
              </div>
              <div className="text-sm font-semibold text-zinc-900">
                Your 5-Digit OTP:{" "}
                <span className="font-mono text-zinc-950 font-bold tracking-widest">
                  {activeOrderBanner.otp}
                </span>
              </div>
            </div>
            <Link
              href={`/track?id=${activeOrderBanner.orderId}&token=${activeOrderBanner.trackingToken}`}
              className="rounded-xl bg-zinc-950 hover:bg-black px-4 py-2 text-xs font-bold text-white"
            >
              View Live Order & OTP
            </Link>
          </div>
        </div>
      )}

      <Footer settings={settings} />

      {/* Product Customization Modal */}
      <ProductModal
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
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

      {/* Live Deals Slide-Over Drawer (Triggered from Hero or Side Floating Tab) */}
      <AnimatePresence>
        {dealsDrawerOpen && (
          <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-sm">
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 260 }}
              className="bg-white text-zinc-900 w-full max-w-md h-full flex flex-col border-l border-zinc-200 shadow-2xl"
            >
              <div className="px-6 py-5 border-b border-zinc-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-amber-600" />
                  <h3 className="font-display text-xl font-bold text-zinc-950">
                    Today&apos;s Live Deals
                  </h3>
                </div>
                <button
                  onClick={() => setDealsDrawerOpen(false)}
                  className="h-9 w-9 rounded-full bg-zinc-100 hover:bg-zinc-200 flex items-center justify-center text-zinc-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {deals.length === 0 ? (
                  <p className="text-sm text-zinc-600 text-center py-12">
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
                      className="rounded-2xl bg-zinc-50 border border-zinc-200 p-4 flex items-center gap-4 cursor-pointer hover:bg-zinc-100 transition-colors"
                    >
                      {deal.image_url && (
                        <img
                          src={deal.image_url}
                          alt={deal.name}
                          className="h-16 w-16 rounded-xl object-cover shrink-0"
                        />
                      )}
                      <div className="flex-1">
                        <div className="font-semibold text-zinc-950 text-sm">
                          {deal.name}
                        </div>
                        <div className="text-xs text-amber-700 font-bold mt-1">
                          {formatRs(deal.base_price)}
                        </div>
                      </div>
                      <span className="rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-white">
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
